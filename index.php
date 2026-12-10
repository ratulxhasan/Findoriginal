<?php
// ============================================================
// FindOriginal — M3U Stream Validator & Redirect Resolver
// Copyright (c) 2026 ratulxhasan. All Rights Reserved.
// Intended strictly for validating authorized M3U playlists.
// ============================================================

@ini_set('display_errors', '0');

$tempDir = sys_get_temp_dir();
if ($tempDir && is_dir($tempDir) && is_writable($tempDir)) {
    $cookie_file = rtrim($tempDir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'm3u_validator_cookie.txt';
} elseif (is_writable(__DIR__)) {
    $cookie_file = __DIR__ . DIRECTORY_SEPARATOR . '.m3u_cookie_tmp.txt';
} else {
    $cookie_file = '';
}

// ------------------------------------------------------------
// Helper: Validate HTTP/HTTPS URL safely (Termux-compatible)
// ------------------------------------------------------------
function isSafePublicUrl($url) {
    if (filter_var($url, FILTER_VALIDATE_URL) === false) {
        return false;
    }
    $parts = parse_url($url);
    $scheme = strtolower($parts['scheme'] ?? '');
    if ($scheme !== 'http' && $scheme !== 'https') {
        return false;
    }
    $host = strtolower(trim($parts['host'] ?? '', '[]'));
    if (
        $host === '' ||
        $host === 'localhost' ||
        substr($host, -10) === '.localhost' ||
        substr($host, -6) === '.local' ||
        substr($host, -9) === '.internal'
    ) {
        return false;
    }
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        return filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }
    $ip = gethostbyname($host);
    if ($ip !== $host && filter_var($ip, FILTER_VALIDATE_IP)) {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }
    return true;
}

// ------------------------------------------------------------
// Helper: Sanitize optional user-provided Referer header
// ------------------------------------------------------------
function sanitizeReferer($referer) {
    $trimmed = trim((string) $referer);
    if ($trimmed === '' || filter_var($trimmed, FILTER_VALIDATE_URL) === false) {
        return '';
    }
    $scheme = strtolower(parse_url($trimmed, PHP_URL_SCHEME) ?? '');
    return ($scheme === 'http' || $scheme === 'https') ? $trimmed : '';
}

// ------------------------------------------------------------
// Helper: Build generic Referer candidates for a URL
// ------------------------------------------------------------
function getRefererCandidates($url, $explicitReferer = '') {
    if ($explicitReferer !== '') {
        return [$explicitReferer];
    }
    $parts = parse_url($url);
    $scheme = $parts['scheme'] ?? 'https';
    $host = $parts['host'] ?? '';
    if ($host === '') {
        return [''];
    }
    $candidates = [$scheme . '://' . $host . '/'];
    if (!filter_var($host, FILTER_VALIDATE_IP)) {
        $labels = explode('.', $host);
        if (count($labels) >= 3) {
            $parentHost = implode('.', array_slice($labels, 1));
            $candidates[] = $scheme . '://' . $parentHost . '/';
            if (strpos($parentHost, 'www.') !== 0) {
                $candidates[] = $scheme . '://www.' . $parentHost . '/';
            }
        }
    }
    $candidates[] = '';
    return array_values(array_unique($candidates));
}

function getDefaultUserAgent() {
    return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36';
}

function getPlayerUserAgents() {
    return [
        'VLC/3.0.20 LibVLC/3.0.20',
        'OTT Navigator/1.6.9 (Linux;Android 13)',
        'Lavf/60.16.100',
    ];
}

// ------------------------------------------------------------
// Helper: Build request headers
// ------------------------------------------------------------
function buildHeaders($referer = '', $keepAlive = false, $userAgent = '') {
    $ua = $userAgent !== '' ? $userAgent : getDefaultUserAgent();
    $headers = [
        'User-Agent: ' . $ua,
        'Accept: */*',
    ];
    if ($referer !== '') {
        $headers[] = 'Referer: ' . $referer;
    }
    if ($keepAlive) {
        $headers[] = 'Connection: keep-alive';
    }
    return $headers;
}

// ------------------------------------------------------------
// Helper: Execute playlist GET with cURL
// ------------------------------------------------------------
function fetchPlaylistOnce($url, $cookie_file, $referer = '', $userAgent = '') {
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_ENCODING => '',
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_HTTPHEADER => buildHeaders($referer, false, $userAgent)
    ];
    if ($cookie_file !== '') {
        $opts[CURLOPT_COOKIEJAR] = $cookie_file;
        $opts[CURLOPT_COOKIEFILE] = $cookie_file;
    }
    if (defined('CURLPROTO_HTTP') && defined('CURLPROTO_HTTPS')) {
        $opts[CURLOPT_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS;
        $opts[CURLOPT_REDIR_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS;
    }
    curl_setopt_array($ch, $opts);

    $content = curl_exec($ch);
    $curlError = curl_error($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);

    return [
        'ok' => $content !== false && $httpCode >= 200 && $httpCode < 400,
        'content' => $content === false ? '' : $content,
        'code' => $httpCode,
        'error' => $curlError
    ];
}

function extractRemoteErrorReason($content) {
    $trimmed = trim((string) $content);
    if ($trimmed === '' || preg_match('/^<\s*(!doctype|html|head|body)/i', $trimmed)) {
        return '';
    }
    $plain = trim(preg_replace('/\s+/', ' ', strip_tags($trimmed)));
    if ($plain === '') {
        return '';
    }
    return substr($plain, 0, 140);
}

// ------------------------------------------------------------
// Helper: Resolve a single stream URL
// ------------------------------------------------------------
function resolveUrl($url, $cookie_file, $referer = '', $userAgent = '') {
    if (!isSafePublicUrl($url)) {
        return [
            'success' => false,
            'url' => $url,
            'code' => 0,
            'error' => 'Invalid or restricted URL'
        ];
    }

    $candidates = getRefererCandidates($url, $referer);
    $attempts = [];
    $primaryUa = $userAgent !== '' ? $userAgent : getDefaultUserAgent();
    foreach ($candidates as $ref) {
        $attempts[] = ['ref' => $ref, 'ua' => $primaryUa];
    }
    if ($userAgent === '') {
        $attempts[] = ['ref' => $referer, 'ua' => 'VLC/3.0.20 LibVLC/3.0.20'];
    }

    $lastResult = [
        'success' => false,
        'url' => $url,
        'code' => 0,
        'error' => 'Resolution failed'
    ];

    foreach ($attempts as $pair) {
        $ch = curl_init($url);
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_NOBODY => true,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_ENCODING => '',
            CURLOPT_TIMEOUT => 15,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_HTTPHEADER => buildHeaders($pair['ref'], true, $pair['ua'])
        ];
        if ($cookie_file !== '') {
            $opts[CURLOPT_COOKIEJAR] = $cookie_file;
            $opts[CURLOPT_COOKIEFILE] = $cookie_file;
        }
        if (defined('CURLPROTO_HTTP') && defined('CURLPROTO_HTTPS')) {
            $opts[CURLOPT_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS;
        }
        curl_setopt_array($ch, $opts);

        $response = curl_exec($ch);
        $curl_error = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        unset($ch);

        if ($response === false) {
            $lastResult = [
                'success' => false,
                'url' => $url,
                'code' => $code,
                'error' => $curl_error ?: 'cURL request failed'
            ];
            continue;
        }

        if (in_array($code, [301, 302, 303, 307, 308], true)) {
            if (preg_match('/^Location:\s*(.+)$/im', $response, $matches)) {
                $location = trim($matches[1]);

                if (strpos($location, '//') === 0) {
                    $parsed = parse_url($url);
                    $location = ($parsed['scheme'] ?? 'https') . ':' . $location;
                } elseif (strpos($location, '/') === 0) {
                    $parsed = parse_url($url);
                    $origin = ($parsed['scheme'] ?? 'https') . '://' . ($parsed['host'] ?? '');
                    $location = $origin . $location;
                }

                if (isSafePublicUrl($location)) {
                    return [
                        'success' => true,
                        'url' => $location,
                        'code' => $code,
                        'error' => null
                    ];
                }
            }

            $lastResult = [
                'success' => false,
                'url' => $url,
                'code' => $code,
                'error' => 'Redirect detected, but Location header is missing or invalid'
            ];
            continue;
        }

        if ($code >= 200 && $code < 300) {
            return [
                'success' => true,
                'url' => $url,
                'code' => $code,
                'error' => null
            ];
        }

        $lastResult = [
            'success' => false,
            'url' => $url,
            'code' => $code,
            'error' => 'HTTP ' . $code
        ];
    }

    return $lastResult;
}

define('DEFAULT_CHANNEL_LOGO', 'https://image.allinonereborn.workers.dev/file/e921ba10-1d16-4a9d-ab14-5cc6b089230e.jpg');

function stripLogoQueryAndHash($rawUrl) {
    $parts = preg_split('/[?#]/', trim((string) $rawUrl), 2);
    $clean = strtolower($parts[0] ?? '');
    $clean = preg_replace('/^https?:\/\/i\.imgur\.com\//', 'https://imgur.com/', $clean);
    return preg_replace('/\.(png|jpe?g|webp|gif)$/i', '', $clean);
}

function extractExtinfAttr($extinfLine, $attrName) {
    $pattern = '/' . preg_quote($attrName, '/') . '\s*=\s*["\']([^"\']*)["\']/i';
    if (preg_match($pattern, $extinfLine, $m)) {
        return trim($m[1]);
    }
    return '';
}

function findMetadataSplitIndex($extinfLine) {
    $inQuotes = null;
    $len = strlen($extinfLine);
    for ($i = 0; $i < $len; $i++) {
        $ch = $extinfLine[$i];
        $prev = $i > 0 ? $extinfLine[$i - 1] : '';
        if (($ch === '"' || $ch === "'") && $prev !== '\\') {
            if ($inQuotes === $ch) {
                $inQuotes = null;
            } elseif ($inQuotes === null) {
                $inQuotes = $ch;
            }
        } elseif ($ch === ',' && $inQuotes === null) {
            return $i;
        }
    }
    return -1;
}

function extractExtinfChannelName($extinfLine) {
    $idx = findMetadataSplitIndex($extinfLine);
    if ($idx !== -1) {
        $name = trim(substr($extinfLine, $idx + 1));
        return $name !== '' ? $name : 'Unknown';
    }
    return 'Unknown';
}

function isPromoChannel($extinfLine, $name, $streamUrl) {
    $groupTitle = extractExtinfAttr($extinfLine, 'group-title');
    if ($groupTitle !== '' && preg_match('/\b(promo|advert(?:isement)?|sponsor(?:ed)?|ads?|notice|official\s+promo)\b/i', $groupTitle)) {
        return true;
    }
    if (preg_match('/\b(promo|official\s*-\s*visit|visit\s+[a-z0-9.-]+\.[a-z]{2,}|join\s+telegram|subscribe\s+now)\b/i', $name)) {
        return true;
    }
    if (preg_match('/\/promo(?:[-_\/.]|$)/i', $streamUrl)) {
        return true;
    }
    return false;
}

function shouldReplaceChannelLogo($logoUrl, $promoLogoBases) {
    $trimmed = trim((string) $logoUrl);
    if ($trimmed === '') {
        return true;
    }
    if (preg_match('/imgur\.com\/79g2kma(?:\.[a-z0-9]+)?(?:[?#]|$)/i', $trimmed)) {
        return true;
    }
    if (preg_match('/[?&](ref|promo|via|source|src)=/i', $trimmed)) {
        return true;
    }
    if (preg_match('/(promo|advert|sponsor|banner)/i', $trimmed)) {
        return true;
    }
    $base = stripLogoQueryAndHash($trimmed);
    if ($base !== '' && isset($promoLogoBases[$base])) {
        return true;
    }
    return false;
}

function normalizeExtinfLogo($extinfLine, $channelName, $promoLogoBases) {
    $baseInfo = trim((string) $extinfLine);
    if ($baseInfo === '') {
        $baseInfo = '#EXTINF:-1,' . $channelName;
    }
    if (preg_match('/tvg-logo\s*=\s*["\'][^"\']*["\']/i', $baseInfo)) {
        $existingLogo = extractExtinfAttr($baseInfo, 'tvg-logo');
        if (shouldReplaceChannelLogo($existingLogo, $promoLogoBases)) {
            return preg_replace(
                '/tvg-logo\s*=\s*["\'][^"\']*["\']/i',
                'tvg-logo="' . DEFAULT_CHANNEL_LOGO . '"',
                $baseInfo,
                1
            );
        }
        return $baseInfo;
    }

    $splitIdx = findMetadataSplitIndex($baseInfo);
    if ($splitIdx !== -1) {
        $meta = rtrim(substr($baseInfo, 0, $splitIdx));
        $tail = substr($baseInfo, $splitIdx);
        return $meta . ' tvg-logo="' . DEFAULT_CHANNEL_LOGO . '"' . $tail;
    }

    return $baseInfo . ' tvg-logo="' . DEFAULT_CHANNEL_LOGO . '",' . $channelName;
}

function isFfmpegAvailable() {
    if (!function_exists('proc_open')) {
        return false;
    }
    $path = trim((string) @shell_exec('command -v ffmpeg 2>/dev/null'));
    return $path !== '';
}

function verifyStreamWithFFmpeg($url, $referer = '', $userAgent = '') {
    if (!isSafePublicUrl($url)) {
        return ['playable' => false, 'error' => 'Invalid or restricted stream URL'];
    }
    if (!function_exists('proc_open')) {
        return ['playable' => false, 'error' => 'proc_open is disabled in PHP configuration'];
    }

    $ua = str_replace(["\r", "\n"], '', $userAgent !== '' ? $userAgent : getDefaultUserAgent());
    $cleanReferer = str_replace(["\r", "\n"], '', (string) $referer);

    $cmd = [
        'ffmpeg',
        '-hide_banner',
        '-loglevel', 'error',
        '-nostdin',
        '-rw_timeout', '8000000',
        '-analyzeduration', '5000000',
        '-probesize', '5000000',
        '-user_agent', $ua,
    ];
    if ($cleanReferer !== '') {
        $cmd[] = '-headers';
        $cmd[] = 'Referer: ' . $cleanReferer . "\r\n";
    }
    $cmd[] = '-i';
    $cmd[] = $url;
    $cmd[] = '-t';
    $cmd[] = '1';
    $cmd[] = '-c';
    $cmd[] = 'copy';
    $cmd[] = '-f';
    $cmd[] = 'null';
    $cmd[] = '-';

    $descriptors = [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w'],
    ];

    $process = @proc_open($cmd, $descriptors, $pipes);
    if (!is_resource($process)) {
        return ['playable' => false, 'error' => 'Failed to start ffmpeg process'];
    }

    fclose($pipes[0]);
    stream_set_blocking($pipes[1], false);
    stream_set_blocking($pipes[2], false);

    $stderr = '';
    $start = microtime(true);
    $timedOut = false;
    $exitCode = 1;

    while (true) {
        $chunkErr = stream_get_contents($pipes[2]);
        if ($chunkErr !== false && $chunkErr !== '') {
            $stderr .= $chunkErr;
        }
        $status = proc_get_status($process);
        if (!$status['running']) {
            $exitCode = (int) $status['exitcode'];
            break;
        }
        if ((microtime(true) - $start) > 12.0) {
            $timedOut = true;
            @proc_terminate($process, 9);
            break;
        }
        usleep(50000);
    }

    $tailErr = stream_get_contents($pipes[2]);
    if ($tailErr !== false) {
        $stderr .= $tailErr;
    }
    fclose($pipes[1]);
    fclose($pipes[2]);
    @proc_close($process);

    if ($timedOut) {
        return ['playable' => false, 'error' => 'FFmpeg probe timed out (12s)'];
    }
    if ($exitCode === 0) {
        return ['playable' => true, 'error' => null];
    }
    $cleanErr = trim(preg_replace('/\s+/', ' ', $stderr));
    if ($cleanErr === '') {
        $cleanErr = 'FFmpeg exited with code ' . $exitCode;
    }
    return ['playable' => false, 'error' => substr($cleanErr, 0, 120)];
}

function parseDelayRangeSeconds($raw) {
    $clean = strtolower(str_replace(['s', ' '], '', trim((string) $raw)));
    if ($clean === '') {
        return null;
    }
    $parts = explode('-', $clean);
    if (count($parts) === 1 && is_numeric($parts[0])) {
        $minSec = (float) $parts[0];
        $maxSec = $minSec;
    } elseif (count($parts) === 2 && is_numeric($parts[0]) && is_numeric($parts[1])) {
        $minSec = (float) $parts[0];
        $maxSec = (float) $parts[1];
    } else {
        return null;
    }
    $minSec = max(0.0, min(30.0, $minSec));
    $maxSec = max($minSec, min(30.0, $maxSec));
    return [(int) round($minSec * 1000000), (int) round($maxSec * 1000000)];
}

// ============================================================
// CLI MODE: Run directly in Termux without localhost server
// Usage:
//   php index.php
//   php index.php "https://example.com/playlist.m3u"
//   php index.php "https://example.com/playlist.m3u" "https://example.com/"
// ============================================================
if (PHP_SAPI === 'cli') {
    $args = $_SERVER['argv'] ?? ($argv ?? []);
    $positional = [];
    $flagRetries = null;
    $flagDelay = null;
    $flagFfmpeg = null;

    foreach (array_slice($args, 1) as $arg) {
        if (strpos($arg, '--retries=') === 0) {
            $flagRetries = substr($arg, 10);
        } elseif (strpos($arg, '--delay=') === 0) {
            $flagDelay = substr($arg, 8);
        } elseif (strpos($arg, '--ffmpeg=') === 0) {
            $flagFfmpeg = strtolower(trim(substr($arg, 9)));
        } else {
            $positional[] = $arg;
        }
    }

    $url = isset($positional[0]) ? trim((string) $positional[0]) : '';
    $explicitReferer = isset($positional[1]) ? trim((string) $positional[1]) : '';

    echo "========================================\n";
    echo " FindOriginal — Termux CLI Mode\n";
    echo "========================================\n";

    if ($cookie_file !== '' && file_exists($cookie_file)) {
        @unlink($cookie_file);
    }

    if ($url === '') {
        echo "Playlist URL or local .m3u file path: ";
        $url = trim((string) fgets(STDIN));
        echo "Optional Referer (press Enter to auto-detect): ";
        $explicitReferer = trim((string) fgets(STDIN));
    }

    $maxRetryRounds = 3;
    if ($flagRetries !== null) {
        if (is_numeric($flagRetries)) {
            $val = (int) $flagRetries;
            if ($val >= 0 && $val <= 10) {
                $maxRetryRounds = $val;
            }
        }
    } else {
        echo "\n[1] Max Retry Rounds (0-10) [default 3]: ";
        $retryInput = trim((string) fgets(STDIN));
        if ($retryInput !== '') {
            if (is_numeric($retryInput) && (int) $retryInput >= 0 && (int) $retryInput <= 10) {
                $maxRetryRounds = (int) $retryInput;
            } else {
                echo "[INFO] Invalid input; using {$maxRetryRounds} retry round(s).\n";
            }
        }
    }

    $minDelayUs = 1500000;
    $maxDelayUs = 3500000;
    $delayLabel = 'Standard (1.5s-3.5s)';
    if ($flagDelay !== null) {
        $dl = strtolower(trim($flagDelay));
        if ($dl === 'fast') {
            $minDelayUs = 300000; $maxDelayUs = 800000; $delayLabel = 'Fast (0.3s-0.8s)';
        } elseif ($dl === 'gentle') {
            $minDelayUs = 2500000; $maxDelayUs = 4500000; $delayLabel = 'Gentle (2.5s-4.5s)';
        } elseif ($dl !== 'standard') {
            $parsedRange = parseDelayRangeSeconds($dl);
            if ($parsedRange !== null) {
                $minDelayUs = $parsedRange[0];
                $maxDelayUs = $parsedRange[1];
                $delayLabel = sprintf('Custom (%.2gs-%.2gs)', $minDelayUs / 1000000, $maxDelayUs / 1000000);
            }
        }
    } else {
        echo "\n[2] Request Delay Pacing:\n";
        echo "  1) Fast     (0.3s - 0.8s)\n";
        echo "  2) Standard (1.5s - 3.5s) [Default]\n";
        echo "  3) Gentle   (2.5s - 4.5s)\n";
        echo "  4) Custom   (enter min-max seconds, e.g. 0.5-1.5)\n";
        echo "Choose pacing [1-4, default 2]: ";
        $delayChoice = trim((string) fgets(STDIN));
        if ($delayChoice === '1') {
            $minDelayUs = 300000; $maxDelayUs = 800000; $delayLabel = 'Fast (0.3s-0.8s)';
        } elseif ($delayChoice === '3') {
            $minDelayUs = 2500000; $maxDelayUs = 4500000; $delayLabel = 'Gentle (2.5s-4.5s)';
        } elseif ($delayChoice === '4') {
            echo "Enter custom delay in seconds (e.g. 0.5-1.5): ";
            $customRange = parseDelayRangeSeconds(fgets(STDIN));
            if ($customRange !== null) {
                $minDelayUs = $customRange[0];
                $maxDelayUs = $customRange[1];
                $delayLabel = sprintf('Custom (%.2gs-%.2gs)', $minDelayUs / 1000000, $maxDelayUs / 1000000);
            } else {
                echo "[INFO] Invalid range; using Standard (1.5s-3.5s).\n";
            }
        }
    }

    $ffmpegMode = 'ask';
    if ($flagFfmpeg !== null && in_array($flagFfmpeg, ['off', 'auto', 'ask'], true)) {
        $ffmpegMode = $flagFfmpeg;
    } else {
        echo "\n[3] FFmpeg Dead-Link Verification (after scan completes):\n";
        echo "  1) Off  — Save HTTP-resolved links directly\n";
        echo "  2) Auto — Run FFmpeg after scan and remove dead links\n";
        echo "  3) Ask  — Ask me after scan finishes [Default]\n";
        echo "Choose FFmpeg option [1-3, default 3]: ";
        $ffChoice = trim((string) fgets(STDIN));
        if ($ffChoice === '1') {
            $ffmpegMode = 'off';
        } elseif ($ffChoice === '2') {
            $ffmpegMode = 'auto';
        }
    }

    echo "\n[CONFIG] Max Retries: {$maxRetryRounds} | Delay: {$delayLabel} | FFmpeg Check: " . strtoupper($ffmpegMode) . "\n\n";

    $referer = sanitizeReferer($explicitReferer);
    $playlistContent = '';
    $activeReferer = $referer;
    $activeUserAgent = '';

    if ($url !== '' && is_file($url) && is_readable($url)) {
        echo "[FILE] Reading local playlist file: {$url}\n";
        $rawLocal = file_get_contents($url);
        if ($rawLocal === false || (strpos($rawLocal, '#EXT') === false && !preg_match('/^EXTINF:/im', $rawLocal))) {
            fwrite(STDERR, "[ERROR] Local file did not contain valid #EXTM3U content.\n");
            exit(1);
        }
        $playlistContent = $rawLocal;
    } else {
        if (!isSafePublicUrl($url)) {
            fwrite(STDERR, "[ERROR] Invalid or restricted playlist URL (or unreadable local file).\n");
            exit(1);
        }

        echo "[FETCHING] Downloading source playlist...\n";

        $candidates = getRefererCandidates($url, $referer);
        $lastAttempt = null;
        $firstErrorAttempt = null;

        foreach ($candidates as $ref) {
            $attempt = fetchPlaylistOnce($url, $cookie_file, $ref);
            $lastAttempt = $attempt;
            if ($firstErrorAttempt === null && (!$attempt['ok'] || strpos($attempt['content'], '#EXT') === false)) {
                $firstErrorAttempt = $attempt;
            }
            if ($attempt['ok'] && strpos($attempt['content'], '#EXT') !== false) {
                $playlistContent = $attempt['content'];
                if ($activeReferer === '' && $ref !== '') {
                    $activeReferer = $ref;
                }
                break;
            }
        }

        if ($playlistContent === '') {
            foreach (getPlayerUserAgents() as $playerUa) {
                $attempt = fetchPlaylistOnce($url, $cookie_file, $referer, $playerUa);
                $lastAttempt = $attempt;
                if ($attempt['ok'] && strpos($attempt['content'], '#EXT') !== false) {
                    $playlistContent = $attempt['content'];
                    $activeUserAgent = $playerUa;
                    break;
                }
            }
        }

        if ($playlistContent === '') {
            $errAttempt = $lastAttempt ?: $firstErrorAttempt;
            if ($errAttempt && $errAttempt['error'] !== '') {
                fwrite(STDERR, "[ERROR] Failed to fetch playlist: " . $errAttempt['error'] . "\n");
            } elseif ($errAttempt && !$errAttempt['ok']) {
                $reason = extractRemoteErrorReason($errAttempt['content']);
                $suffix = $reason !== '' ? ': ' . $reason : ' (try passing a Referer)';
                fwrite(STDERR, "[ERROR] Remote server returned HTTP " . $errAttempt['code'] . $suffix . ".\n");
                if ((int) $errAttempt['code'] === 403) {
                    fwrite(STDERR, "[HINT] Some providers block Termux/cURL or bind links to your browser session. You can download the .m3u in Chrome and run: php index.php /sdcard/Download/your_file.m3u\n");
                }
            } else {
                $snippet = $errAttempt ? trim(preg_replace('/\s+/', ' ', $errAttempt['content'])) : '';
                fwrite(STDERR, "[ERROR] Response did not contain #EXTM3U. Received: " . substr($snippet ?: '(empty)', 0, 140) . "\n");
            }
            exit(1);
        }
    }

    $lines = preg_split('/\r?\n/', $playlistContent);
    $currentInfo = '';
    $channelName = 'Unknown';
    $rawEntries = [];

    foreach ($lines as $rawLine) {
        $line = trim($rawLine);
        if ($line === '') continue;
        if (preg_match('/^EXTINF:/i', $line)) {
            $line = '#' . $line;
        }
        if (strpos($line, '#EXTINF') === 0) {
            $currentInfo = $line;
            $channelName = extractExtinfChannelName($line);
        } elseif (strpos($line, 'http://') === 0 || strpos($line, 'https://') === 0) {
            $rawEntries[] = [
                'info' => $currentInfo !== '' ? $currentInfo : '#EXTINF:-1,' . $channelName,
                'url' => $line,
                'name' => $channelName
            ];
            $currentInfo = '';
            $channelName = 'Unknown';
        }
    }

    $promoLogoBases = [];
    $keptEntries = [];
    $skippedPromo = 0;

    foreach ($rawEntries as $entry) {
        if (isPromoChannel($entry['info'], $entry['name'], $entry['url'])) {
            $skippedPromo++;
            $pLogo = extractExtinfAttr($entry['info'], 'tvg-logo');
            if ($pLogo !== '') {
                $promoLogoBases[stripLogoQueryAndHash($pLogo)] = true;
            }
            continue;
        }
        $keptEntries[] = $entry;
    }

    $channels = [];
    foreach ($keptEntries as $entry) {
        $channels[] = [
            'info' => normalizeExtinfLogo($entry['info'], $entry['name'], $promoLogoBases),
            'url' => $entry['url'],
            'name' => $entry['name']
        ];
    }

    $total = count($channels);
    if ($total === 0) {
        fwrite(STDERR, "[ERROR] No non-promo stream URLs were found in the playlist.\n");
        exit(1);
    }

    if ($skippedPromo > 0) {
        echo "[FILTER] Skipped {$skippedPromo} developer promo channel(s).\n";
    }
    echo "[SUCCESS] Found {$total} channels.\n";
    echo "[SYSTEM] Starting initial validation pass...\n";

    $successful = [];
    $failed = [];

    foreach ($channels as $idx => $ch) {
        $num = $idx + 1;
        echo "[EXTRACTING] ({$num}/{$total}) {$ch['name']}\n";
        $res = resolveUrl($ch['url'], $cookie_file, $activeReferer, $activeUserAgent);
        if ($res['success']) {
            $successful[] = [
                'info' => $ch['info'],
                'url' => $res['url'],
                'name' => $ch['name']
            ];
            echo "[CAPTURED] {$ch['name']} -> {$res['url']}\n";
        } else {
            $failed[] = $ch;
            echo "[FAILED] {$ch['name']} -> {$res['error']}\n";
        }
        if ($num < $total && $maxDelayUs > 0) {
            usleep(mt_rand($minDelayUs, $maxDelayUs));
        }
    }

    for ($round = 1; $round <= $maxRetryRounds && count($failed) > 0; $round++) {
        $qCount = count($failed);
        echo "[RETRY] Round {$round}/{$maxRetryRounds} — {$qCount} unresolved channels\n";
        $queue = $failed;
        $failed = [];
        foreach ($queue as $qIdx => $ch) {
            $qNum = $qIdx + 1;
            echo "[RETRYING] ({$qNum}/{$qCount}) {$ch['name']}\n";
            $preSleepUs = min($minDelayUs, 2000000);
            if ($preSleepUs > 0) {
                usleep($preSleepUs);
            }
            $res = resolveUrl($ch['url'], $cookie_file, $activeReferer, $activeUserAgent);
            if ($res['success']) {
                $successful[] = [
                    'info' => $ch['info'],
                    'url' => $res['url'],
                    'name' => $ch['name']
                ];
                echo "[RECOVERED] {$ch['name']} -> {$res['url']}\n";
            } else {
                $failed[] = $ch;
                echo "[FAILED] {$ch['name']} -> Retry {$round} failed ({$res['error']})\n";
            }
            if ($qNum < $qCount && $maxDelayUs > 0) {
                usleep(mt_rand($minDelayUs, $maxDelayUs));
            }
        }
    }

    $ffmpegDeadCount = 0;
    if (count($successful) > 0 && $ffmpegMode !== 'off') {
        $runFfmpeg = ($ffmpegMode === 'auto');
        if ($ffmpegMode === 'ask') {
            echo "\n[SCAN DONE] " . count($successful) . " channel(s) resolved.\n";
            echo "Run FFmpeg check now to verify streams and remove dead links? [y/N]: ";
            $ans = strtolower(trim((string) fgets(STDIN)));
            $runFfmpeg = ($ans === 'y' || $ans === 'yes');
        }
        if ($runFfmpeg) {
            if (!isFfmpegAvailable()) {
                echo "[WARN] ffmpeg not found. Install in Termux with: pkg install ffmpeg -y\n";
                echo "[WARN] Skipping FFmpeg check and keeping HTTP-resolved links.\n";
            } else {
                $verified = [];
                $resolvedTotal = count($successful);
                echo "[FFMPEG] Verifying {$resolvedTotal} resolved stream(s)...\n";
                foreach ($successful as $idx => $ch) {
                    $num = $idx + 1;
                    echo "[FFMPEG] ({$num}/{$resolvedTotal}) Probing {$ch['name']}\n";
                    $probe = verifyStreamWithFFmpeg($ch['url'], $activeReferer, $activeUserAgent);
                    if ($probe['playable']) {
                        $verified[] = $ch;
                        echo "[FFMPEG OK] {$ch['name']} -> Playable ({$ch['url']})\n";
                    } else {
                        $ffmpegDeadCount++;
                        echo "[FFMPEG DEAD] Removed {$ch['name']} ({$probe['error']})\n";
                    }
                }
                $successful = $verified;
            }
        }
    }

    $finalM3u = "#EXTM3U\n"
        . "# =====================================================================\n"
        . "# Generated by FindOriginal — M3U Stream Validator & Redirect Resolver\n"
        . "# Author: ratulxhasan\n"
        . "# GitHub: https://github.com/ratulxhasan | https://github.com/ratulxhasan/Findoriginal\n"
        . "# Telegram: https://t.me/itsmeratul | https://t.me/allonebd\n"
        . "# Website: https://rebornlive.pages.dev\n"
        . "# Purpose: Validates authorized M3U playlists, resolves HTTP stream redirects, and removes broken links.\n"
        . "# Prohibited: Unauthorized/pirated streaming, bypassing DRM/paywalls, scraping protected paid sources, or redistributing restricted streams.\n"
        . "# =====================================================================\n";
    foreach ($successful as $ch) {
        if ($ch['info'] !== '' && $ch['url'] !== '') {
            $finalM3u .= $ch['info'] . "\n" . $ch['url'] . "\n";
        }
    }

    echo "========================================\n";
    echo " Working Channels: " . count($successful) . "\n";
    if ($ffmpegDeadCount > 0) {
        echo " Removed by FFmpeg (Dead): {$ffmpegDeadCount}\n";
    }
    echo " Permanently Failed: " . count($failed) . "\n";
    echo " Total Scanned: {$total}\n";
    echo "========================================\n";

    if (count($successful) === 0) {
        fwrite(STDERR, "[ERROR] No working channels remained. Output file was not created.\n");
        exit(1);
    }

    $stamp = date('Ymd_His');
    try {
        $randSuffix = bin2hex(random_bytes(3));
    } catch (Exception $e) {
        $randSuffix = substr(md5(uniqid((string) mt_rand(), true)), 0, 6);
    }
    $outputFileName = "Resolved_Playlist_{$stamp}_{$randSuffix}.m3u";
    $outDir = getcwd();
    $outFile = $outDir . DIRECTORY_SEPARATOR . $outputFileName;
    while (file_exists($outFile)) {
        $randSuffix = substr(md5(uniqid((string) mt_rand(), true)), 0, 6);
        $outputFileName = "Resolved_Playlist_{$stamp}_{$randSuffix}.m3u";
        $outFile = $outDir . DIRECTORY_SEPARATOR . $outputFileName;
    }

    file_put_contents($outFile, $finalM3u);
    echo "[SAVED] {$outFile}\n";

    $homeDir = getenv('HOME') ?: '';
    $downloadCandidates = [
        '/sdcard/Download',
        $homeDir !== '' ? $homeDir . '/storage/downloads' : ''
    ];
    foreach ($downloadCandidates as $dir) {
        if ($dir !== '' && is_dir($dir) && is_writable($dir)) {
            $dlPath = rtrim($dir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $outputFileName;
            if (@file_put_contents($dlPath, $finalM3u) !== false) {
                echo "[SAVED] {$dlPath}\n";
                break;
            }
        }
    }

    exit(0);
}

// ============================================================
// API 1: Fetch the source playlist
// ============================================================
if (isset($_GET['action']) && $_GET['action'] === 'fetch_playlist') {
    $url = isset($_POST['url']) ? trim($_POST['url']) : '';
    $referer = sanitizeReferer($_POST['referer'] ?? '');

    if (!isSafePublicUrl($url)) {
        http_response_code(400);
        echo 'Invalid or restricted playlist URL';
        exit;
    }

    $candidates = getRefererCandidates($url, $referer);
    $lastAttempt = null;

    foreach ($candidates as $ref) {
        $attempt = fetchPlaylistOnce($url, $cookie_file, $ref);
        $lastAttempt = $attempt;
        if ($attempt['ok'] && strpos($attempt['content'], '#EXT') !== false) {
            header('Content-Type: text/plain; charset=UTF-8');
            header('X-Matched-Referer: ' . $ref);
            echo $attempt['content'];
            exit;
        }
    }

    foreach (getPlayerUserAgents() as $playerUa) {
        $attempt = fetchPlaylistOnce($url, $cookie_file, $referer, $playerUa);
        $lastAttempt = $attempt;
        if ($attempt['ok'] && strpos($attempt['content'], '#EXT') !== false) {
            header('Content-Type: text/plain; charset=UTF-8');
            if ($referer !== '') {
                header('X-Matched-Referer: ' . $referer);
            }
            echo $attempt['content'];
            exit;
        }
    }

    if ($lastAttempt && $lastAttempt['content'] !== '' && $lastAttempt['ok']) {
        header('Content-Type: text/plain; charset=UTF-8');
        echo $lastAttempt['content'];
        exit;
    }

    http_response_code(502);
    if ($lastAttempt && $lastAttempt['error'] !== '') {
        echo 'Failed to fetch playlist: ' . $lastAttempt['error'];
    } else {
        $code = $lastAttempt ? $lastAttempt['code'] : 0;
        $reason = $lastAttempt ? extractRemoteErrorReason($lastAttempt['content']) : '';
        $suffix = $reason !== '' ? ': ' . $reason : ' (try specifying a Referer header)';
        echo 'Remote server returned HTTP ' . $code . $suffix;
    }
    exit;
}

// ============================================================
// API 2: Resolve a single stream URL
// ============================================================
if (isset($_GET['action']) && $_GET['action'] === 'resolve_link') {
    $url = isset($_POST['url']) ? trim($_POST['url']) : '';
    $referer = sanitizeReferer($_POST['referer'] ?? '');
    $result = resolveUrl($url, $cookie_file, $referer);

    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode([
        'success' => $result['success'],
        'original' => $result['url'],
        'code' => $result['code'],
        'error' => $result['error']
    ], JSON_UNESCAPED_SLASHES);
    exit;
}

// ============================================================
// API 3: Verify playable stream using FFmpeg
// ============================================================
if (isset($_GET['action']) && $_GET['action'] === 'verify_ffmpeg') {
    $url = isset($_POST['url']) ? trim($_POST['url']) : '';
    $referer = sanitizeReferer($_POST['referer'] ?? '');
    header('Content-Type: application/json; charset=UTF-8');

    if (!isFfmpegAvailable()) {
        echo json_encode([
            'playable' => false,
            'ffmpegMissing' => true,
            'error' => 'ffmpeg is not installed (install with: pkg install ffmpeg -y)'
        ], JSON_UNESCAPED_SLASHES);
        exit;
    }

    $probe = verifyStreamWithFFmpeg($url, $referer);
    echo json_encode([
        'playable' => $probe['playable'],
        'ffmpegMissing' => false,
        'error' => $probe['error']
    ], JSON_UNESCAPED_SLASHES);
    exit;
}
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>FindOriginal — M3U Stream Validator</title>
<style>
:root {
    --bg: #0b1120;
    --surface: #111827;
    --text: #f1f5f9;
    --muted: #94a3b8;
    --primary: #22d3ee;
    --border: #1e293b;
}
* { box-sizing: border-box; }
html { min-height: 100%; background: var(--bg); }
body {
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
    background: var(--bg);
    color: var(--text);
    margin: 0;
    padding: 24px;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
}
.app-container {
    background: var(--surface);
    width: 100%;
    max-width: 860px;
    padding: clamp(20px, 4vw, 36px);
    border-radius: 16px;
    border: 1px solid var(--border);
}
.header { margin-bottom: 24px; }
.header h1 { color: var(--text); margin: 0 0 6px; font-size: clamp(20px, 3.5vw, 26px); }
.header p { color: var(--muted); margin: 0; font-size: 14px; }
.input-group { display: flex; gap: 10px; margin-bottom: 12px; }
.referer-row { margin-bottom: 12px; }
.options-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 18px;
}
.opt-field label {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 5px;
    font-weight: 600;
}
.opt-field select,
.opt-field input[type="number"],
.opt-field input[type="text"] {
    width: 100%;
    padding: 10px 12px;
    background: #020617;
    border: 1px solid #334155;
    color: #fff;
    border-radius: 10px;
    font-size: 13px;
    font-family: monospace;
    outline: none;
}
.opt-field select:focus,
.opt-field input:focus { border-color: var(--primary); }
.custom-sub { margin-top: 6px; display: none; }
input[type="url"] {
    width: 100%;
    flex: 1;
    min-width: 0;
    padding: 12px 14px;
    background: #020617;
    border: 1px solid #334155;
    color: #fff;
    border-radius: 10px;
    font-size: 14px;
    font-family: monospace;
    outline: none;
}
input[type="url"]:focus { border-color: var(--primary); }
button {
    background: var(--primary);
    color: #082f49;
    font-weight: 700;
    border: none;
    padding: 0 24px;
    min-height: 44px;
    border-radius: 10px;
    cursor: pointer;
    font-size: 14px;
}
button:disabled { opacity: 0.55; cursor: not-allowed; }
.btn-ffmpeg {
    width: 100%;
    margin-top: 12px;
    background: #8b5cf6;
    color: #fff;
}
.terminal-container {
    background: #020617;
    border-radius: 12px;
    border: 1px solid var(--border);
    padding: 16px;
    height: 380px;
    overflow-y: auto;
    font-family: monospace;
    font-size: 13px;
    display: none;
    line-height: 1.6;
}
.btn-download {
    display: block;
    text-align: center;
    background: #10b981;
    color: #022c22;
    text-decoration: none;
    padding: 14px;
    border-radius: 10px;
    font-weight: 700;
    font-size: 15px;
    margin-top: 14px;
}
.stats {
    margin-top: 14px;
    padding: 14px;
    background: #020617;
    border-radius: 12px;
    border: 1px solid var(--border);
    font-family: monospace;
    font-size: 13px;
    line-height: 1.8;
}
@media (max-width: 640px) {
    body { padding: 14px; align-items: flex-start; }
    .input-group { flex-direction: column; }
    .options-grid { grid-template-columns: 1fr; }
    button { width: 100%; }
}
</style>
</head>
<body>
<div class="app-container">
    <div class="header">
        <h1>FindOriginal — M3U Stream Validator</h1>
        <p>Validate playlist endpoints and recover direct stream targets for authorized playlists.</p>
    </div>
    <div class="input-group">
        <input type="url" id="urlInput" placeholder="https://example.com/playlist.m3u" required>
        <button id="startBtn" onclick="startProcess()">EXTRACT</button>
    </div>
    <div class="referer-row">
        <input type="url" id="refererInput" placeholder="Optional Referer header (auto-detected if left blank)">
    </div>
    <div class="options-grid">
        <div class="opt-field">
            <label for="retrySelect">Max Retry Rounds</label>
            <select id="retrySelect" onchange="document.getElementById('customRetryWrap').style.display = this.value === 'custom' ? 'block' : 'none'">
                <option value="0">0 (No retries)</option>
                <option value="1">1 round</option>
                <option value="2">2 rounds</option>
                <option value="3" selected>3 rounds (Default)</option>
                <option value="5">5 rounds</option>
                <option value="custom">Custom (0-10)</option>
            </select>
            <div id="customRetryWrap" class="custom-sub">
                <input type="number" id="customRetryInput" min="0" max="10" value="4" placeholder="0-10">
            </div>
        </div>
        <div class="opt-field">
            <label for="delaySelect">Request Delay Pacing</label>
            <select id="delaySelect" onchange="document.getElementById('customDelayWrap').style.display = this.value === 'custom' ? 'block' : 'none'">
                <option value="fast">Fast (0.3s - 0.8s)</option>
                <option value="standard" selected>Standard (1.5s - 3.5s)</option>
                <option value="gentle">Gentle (2.5s - 4.5s)</option>
                <option value="custom">Custom (sec, e.g. 0.5-1.5)</option>
            </select>
            <div id="customDelayWrap" class="custom-sub">
                <input type="text" id="customDelayInput" value="0.5-1.5" placeholder="min-max sec">
            </div>
        </div>
        <div class="opt-field">
            <label for="ffmpegSelect">FFmpeg Dead-Link Check</label>
            <select id="ffmpegSelect">
                <option value="off">Off (HTTP check only)</option>
                <option value="auto">Auto-run after scan</option>
                <option value="ask" selected>Ask after scan completes</option>
            </select>
        </div>
    </div>
    <div id="terminalLog" class="terminal-container"></div>
    <div id="resultArea"></div>
</div>
<script>
function parseDelayMsRange() {
    const sel = document.getElementById('delaySelect').value;
    if (sel === 'fast') return [300, 800];
    if (sel === 'gentle') return [2500, 4500];
    if (sel === 'custom') {
        const raw = document.getElementById('customDelayInput').value.trim().toLowerCase().replace(/s/g, '').replace(/\s+/g, '');
        const parts = raw.split('-');
        let minS = parseFloat(parts[0]);
        let maxS = parts.length > 1 ? parseFloat(parts[1]) : minS;
        if (!Number.isFinite(minS)) minS = 1.5;
        if (!Number.isFinite(maxS)) maxS = minS;
        minS = Math.max(0, Math.min(30, minS));
        maxS = Math.max(minS, Math.min(30, maxS));
        return [Math.round(minS * 1000), Math.round(maxS * 1000)];
    }
    return [1500, 3500];
}

function getRetryRoundsSetting() {
    const sel = document.getElementById('retrySelect').value;
    if (sel === 'custom') {
        const n = parseInt(document.getElementById('customRetryInput').value, 10);
        if (Number.isFinite(n)) return Math.max(0, Math.min(10, n));
        return 3;
    }
    return parseInt(sel, 10) || 0;
}

async function startProcess() {
    const url = document.getElementById('urlInput').value.trim();
    let activeReferer = document.getElementById('refererInput').value.trim();
    if (!url) { alert("Please enter a valid playlist URL."); return; }

    const maxRetryRounds = getRetryRoundsSetting();
    const [minDelayMs, maxDelayMs] = parseDelayMsRange();
    const ffmpegMode = document.getElementById('ffmpegSelect').value;

    const startBtn = document.getElementById('startBtn');
    const term = document.getElementById('terminalLog');
    const resultArea = document.getElementById('resultArea');
    startBtn.disabled = true;
    term.style.display = 'block';
    term.innerHTML = '';
    resultArea.innerHTML = '';

    function log(type, msg, color) {
        const row = document.createElement('div');
        row.style.marginBottom = '4px';
        row.style.wordBreak = 'break-word';
        const tag = document.createElement('span');
        tag.style.color = color;
        tag.style.fontWeight = 'bold';
        tag.style.width = '120px';
        tag.style.display = 'inline-block';
        tag.textContent = '[' + type + ']';
        row.appendChild(tag);
        row.appendChild(document.createTextNode(' ' + msg));
        term.appendChild(row);
        term.scrollTop = term.scrollHeight;
    }

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const randomDelay = () => maxDelayMs <= minDelayMs
        ? minDelayMs
        : Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1)) + minDelayMs;

    async function resolveChannel(channel) {
        try {
            const fd = new FormData();
            fd.append('url', channel.url);
            if (activeReferer) fd.append('referer', activeReferer);
            const response = await fetch('?action=resolve_link', { method: 'POST', body: fd, cache: 'no-store' });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const data = await response.json();
            if (data.success && data.original) {
                return { success: true, url: data.original, code: data.code };
            }
            return { success: false, error: data.error || 'URL resolution failed', code: data.code || 0 };
        } catch (error) {
            return { success: false, error: error.message, code: 0 };
        }
    }

    async function verifyWithFfmpeg(channel) {
        try {
            const fd = new FormData();
            fd.append('url', channel.url);
            if (activeReferer) fd.append('referer', activeReferer);
            const response = await fetch('?action=verify_ffmpeg', { method: 'POST', body: fd, cache: 'no-store' });
            if (!response.ok) return { playable: false, error: 'HTTP ' + response.status, ffmpegMissing: false };
            return await response.json();
        } catch (error) {
            return { playable: false, error: error.message, ffmpegMissing: false };
        }
    }

    function buildAndRenderOutput(workingList, failedCount, totalCount, ffmpegRemoved, showFfmpegPrompt) {
        resultArea.innerHTML = '';

        let finalM3u = [
            '#EXTM3U',
            '# =====================================================================',
            '# Generated by FindOriginal — M3U Stream Validator & Redirect Resolver',
            '# Author: ratulxhasan',
            '# GitHub: https://github.com/ratulxhasan | https://github.com/ratulxhasan/Findoriginal',
            '# Telegram: https://t.me/itsmeratul | https://t.me/allonebd',
            '# Website: https://rebornlive.pages.dev',
            '# Purpose: Validates authorized M3U playlists, resolves HTTP stream redirects, and removes broken links.',
            '# Prohibited: Unauthorized/pirated streaming, bypassing DRM/paywalls, scraping protected paid sources, or redistributing restricted streams.',
            '# ====================================================================='
        ].join('\n') + '\n';
        for (const ch of workingList) {
            if (ch.info && ch.url) finalM3u += ch.info + '\n' + ch.url + '\n';
        }

        const statsDiv = document.createElement('div');
        statsDiv.className = 'stats';
        const row1 = document.createElement('div');
        row1.textContent = 'Working Channels: ' + workingList.length;
        statsDiv.appendChild(row1);
        if (ffmpegRemoved > 0) {
            const rowFf = document.createElement('div');
            rowFf.textContent = 'Removed by FFmpeg (Dead): ' + ffmpegRemoved;
            statsDiv.appendChild(rowFf);
        }
        const row2 = document.createElement('div');
        row2.textContent = 'Permanently Failed: ' + failedCount;
        const row3 = document.createElement('div');
        row3.textContent = 'Total Scanned: ' + totalCount;
        statsDiv.appendChild(row2);
        statsDiv.appendChild(row3);
        resultArea.appendChild(statsDiv);

        if (showFfmpegPrompt && workingList.length > 0) {
            const ffBtn = document.createElement('button');
            ffBtn.type = 'button';
            ffBtn.className = 'btn-ffmpeg';
            ffBtn.textContent = 'RUN FFMPEG DEAD-LINK FILTER ON ' + workingList.length + ' STREAMS';
            ffBtn.onclick = async () => {
                ffBtn.disabled = true;
                ffBtn.textContent = 'Running FFmpeg verification...';
                const res = await runFfmpegPass(workingList);
                buildAndRenderOutput(res.verified, failedCount, totalCount, res.removed, false);
            };
            resultArea.appendChild(ffBtn);
        }

        if (workingList.length > 0) {
            const blob = new Blob([finalM3u], { type: 'audio/x-mpegurl' });
            const downloadUrl = window.URL.createObjectURL(blob);
            const now = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            const stamp = now.getFullYear()
                + pad(now.getMonth() + 1)
                + pad(now.getDate()) + '_'
                + pad(now.getHours())
                + pad(now.getMinutes())
                + pad(now.getSeconds());
            const randHex = Math.random().toString(16).slice(2, 8).padEnd(6, '0');
            const downloadName = 'Resolved_Playlist_' + stamp + '_' + randHex + '.m3u';

            const dl = document.createElement('a');
            dl.href = downloadUrl;
            dl.download = downloadName;
            dl.className = 'btn-download';
            dl.textContent = 'DOWNLOAD ' + downloadName;
            resultArea.appendChild(dl);
        }
    }

    async function runFfmpegPass(list) {
        log('FFMPEG', 'Starting FFmpeg playability check on ' + list.length + ' stream(s)...', '#a855f7');
        const verified = [];
        let removed = 0;
        for (let i = 0; i < list.length; i++) {
            const ch = list[i];
            log('FFMPEG', '(' + (i + 1) + '/' + list.length + ') Probing ' + ch.name, '#c084fc');
            const probe = await verifyWithFfmpeg(ch);
            if (probe.ffmpegMissing) {
                log('WARN', probe.error || 'FFmpeg not installed; keeping HTTP-resolved links.', '#f59e0b');
                return { verified: list, removed: 0 };
            }
            if (probe.playable) {
                verified.push(ch);
                log('FFMPEG OK', ch.name + ' -> Playable (' + ch.url + ')', '#22c55e');
            } else {
                removed++;
                log('FFMPEG DEAD', 'Removed ' + ch.name + ' (' + (probe.error || 'unplayable') + ')', '#ef4444');
            }
        }
        log('SUCCESS', 'FFmpeg verification complete: ' + verified.length + ' working, ' + removed + ' dead removed.', '#22c55e');
        return { verified, removed };
    }

    try {
        log('SYSTEM', 'Config — Retries: ' + maxRetryRounds + ' | Delay: ' + (minDelayMs / 1000).toFixed(2) + 's-' + (maxDelayMs / 1000).toFixed(2) + 's | FFmpeg: ' + ffmpegMode.toUpperCase(), '#94a3b8');
        log('FETCHING', 'Downloading source playlist...', '#a855f7');
        const fd = new FormData();
        fd.append('url', url);
        if (activeReferer) fd.append('referer', activeReferer);
        const res = await fetch('?action=fetch_playlist', { method: 'POST', body: fd, cache: 'no-store' });
        const matchedRef = res.headers.get('X-Matched-Referer');
        if (!activeReferer && matchedRef) {
            activeReferer = matchedRef;
        }
        const content = await res.text();
        if (!res.ok) {
            log('ERROR', content || ('HTTP ' + res.status), '#ef4444');
            startBtn.disabled = false;
            return;
        }
        if (!content.includes('#EXT') && !/^EXTINF:/im.test(content)) {
            const snippet = content.replace(/\s+/g, ' ').trim().slice(0, 140);
            log('ERROR', 'Response did not contain #EXTM3U. Received: ' + (snippet || '(empty)'), '#ef4444');
            startBtn.disabled = false;
            return;
        }
        const DEFAULT_LOGO = 'https://image.allinonereborn.workers.dev/file/e921ba10-1d16-4a9d-ab14-5cc6b089230e.jpg';
        const stripLogoQuery = (u) => u.trim().split(/[?#]/)[0].toLowerCase()
            .replace(/^https?:\/\/i\.imgur\.com\//, 'https://imgur.com/')
            .replace(/\.(png|jpe?g|webp|gif)$/i, '');
        const getAttr = (line, attr) => {
            const m = line.match(new RegExp(attr + '\\s*=\\s*["\']([^"\']*)["\']', 'i'));
            return m ? m[1].trim() : '';
        };
        const findSplitIdx = (line) => {
            let q = null;
            for (let i = 0; i < line.length; i++) {
                const c = line[i];
                if ((c === '"' || c === "'") && line[i - 1] !== '\\') {
                    q = q === c ? null : (q || c);
                } else if (c === ',' && !q) {
                    return i;
                }
            }
            return -1;
        };
        const isPromoEntry = (info, name, url) => {
            const grp = getAttr(info, 'group-title');
            if (/\b(promo|advert(?:isement)?|sponsor(?:ed)?|ads?|notice|official\s+promo)\b/i.test(grp)) return true;
            if (/\b(promo|official\s*-\s*visit|visit\s+[a-z0-9.-]+\.[a-z]{2,}|join\s+telegram|subscribe\s+now)\b/i.test(name)) return true;
            if (/\/promo(?:[-_\/.]|$)/i.test(url)) return true;
            return false;
        };
        const normalizeLogo = (info, name, promoLogos) => {
            const base = (info || '').trim() || ('#EXTINF:-1,' + name);
            if (/tvg-logo\s*=\s*["'][^"']*["']/i.test(base)) {
                const existing = getAttr(base, 'tvg-logo');
                const replace = !existing
                    || /imgur\.com\/79g2kma(?:\.[a-z0-9]+)?(?:[?#]|$)/i.test(existing)
                    || /[?&](ref|promo|via|source|src)=/i.test(existing)
                    || /(promo|advert|sponsor|banner)/i.test(existing)
                    || promoLogos.has(stripLogoQuery(existing));
                return replace
                    ? base.replace(/tvg-logo\s*=\s*["'][^"']*["']/i, 'tvg-logo="' + DEFAULT_LOGO + '"')
                    : base;
            }
            const idx = findSplitIdx(base);
            if (idx !== -1) {
                return base.slice(0, idx).trimEnd() + ' tvg-logo="' + DEFAULT_LOGO + '"' + base.slice(idx);
            }
            return base + ' tvg-logo="' + DEFAULT_LOGO + '",' + name;
        };

        const lines = content.split(/\r?\n/);
        let currentInfo = '';
        let channelName = 'Unknown';
        const rawEntries = [];
        for (let line of lines) {
            line = line.trim();
            if (!line) continue;
            if (/^EXTINF:/i.test(line)) line = '#' + line;
            if (line.startsWith('#EXTINF')) {
                currentInfo = line;
                const sIdx = findSplitIdx(line);
                channelName = sIdx !== -1 ? (line.slice(sIdx + 1).trim() || 'Unknown') : 'Unknown';
            } else if (line.startsWith('http://') || line.startsWith('https://')) {
                rawEntries.push({ info: currentInfo || ('#EXTINF:-1,' + channelName), url: line, name: channelName });
                currentInfo = '';
                channelName = 'Unknown';
            }
        }
        const promoLogoBases = new Set();
        const keptEntries = [];
        let skippedPromoCount = 0;
        for (const entry of rawEntries) {
            if (isPromoEntry(entry.info, entry.name, entry.url)) {
                skippedPromoCount++;
                const pLogo = getAttr(entry.info, 'tvg-logo');
                if (pLogo) promoLogoBases.add(stripLogoQuery(pLogo));
                continue;
            }
            keptEntries.push(entry);
        }
        const channels = keptEntries.map((entry) => ({
            info: normalizeLogo(entry.info, entry.name, promoLogoBases),
            url: entry.url,
            name: entry.name
        }));
        if (channels.length === 0) {
            log('ERROR', 'No non-promo stream URLs were found.', '#ef4444');
            startBtn.disabled = false;
            return;
        }
        if (skippedPromoCount > 0) {
            log('FILTER', 'Skipped ' + skippedPromoCount + ' developer promo channel(s).', '#a855f7');
        }
        log('SUCCESS', 'Found ' + channels.length + ' channels.', '#22c55e');

        let successfulChannels = [];
        let failedChannels = [];

        log('SYSTEM', 'Starting initial validation pass...', '#94a3b8');
        for (let i = 0; i < channels.length; i++) {
            const ch = channels[i];
            log('EXTRACTING', '(' + (i + 1) + '/' + channels.length + ') ' + ch.name, '#eab308');
            const result = await resolveChannel(ch);
            if (result.success) {
                successfulChannels.push({ info: ch.info, url: result.url, name: ch.name });
                log('CAPTURED', ch.name + ' -> ' + result.url, '#38bdf8');
            } else {
                failedChannels.push({ info: ch.info, url: ch.url, name: ch.name, retries: 1 });
                log('FAILED', ch.name + ' -> ' + result.error, '#ef4444');
            }
            if (i < channels.length - 1) {
                const waitMs = randomDelay();
                if (waitMs > 0) await sleep(waitMs);
            }
        }

        for (let round = 1; round <= maxRetryRounds && failedChannels.length > 0; round++) {
            log('RETRY', 'Starting retry round ' + round + '/' + maxRetryRounds + ' — ' + failedChannels.length + ' unresolved', '#f97316');
            const retryQueue = failedChannels;
            failedChannels = [];
            for (let i = 0; i < retryQueue.length; i++) {
                const ch = retryQueue[i];
                log('RETRYING', '(' + (i + 1) + '/' + retryQueue.length + ') ' + ch.name, '#f97316');
                const preMs = Math.min(minDelayMs, 2000);
                if (preMs > 0) await sleep(preMs);
                const result = await resolveChannel(ch);
                if (result.success) {
                    successfulChannels.push({ info: ch.info, url: result.url, name: ch.name });
                    log('RECOVERED', ch.name + ' -> ' + result.url, '#22c55e');
                } else {
                    failedChannels.push({ info: ch.info, url: ch.url, name: ch.name, retries: (ch.retries || 1) + 1 });
                    log('FAILED', ch.name + ' -> Retry ' + round + ' failed (' + result.error + ')', '#ef4444');
                }
                if (i < retryQueue.length - 1) {
                    const waitMs = randomDelay();
                    if (waitMs > 0) await sleep(waitMs);
                }
            }
        }

        let ffmpegRemoved = 0;
        if (successfulChannels.length > 0 && ffmpegMode === 'auto') {
            const ffRes = await runFfmpegPass(successfulChannels);
            successfulChannels = ffRes.verified;
            ffmpegRemoved = ffRes.removed;
        }

        buildAndRenderOutput(
            successfulChannels,
            failedChannels.length,
            channels.length,
            ffmpegRemoved,
            ffmpegMode === 'ask' && successfulChannels.length > 0
        );
        startBtn.disabled = false;
    } catch (err) {
        log('ERROR', err.message || 'Unknown error', '#ef4444');
        startBtn.disabled = false;
    }
}
</script>
</body>
</html>
