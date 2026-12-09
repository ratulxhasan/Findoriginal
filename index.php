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

// ============================================================
// CLI MODE: Run directly in Termux without localhost server
// Usage:
//   php index.php
//   php index.php "https://example.com/playlist.m3u"
//   php index.php "https://example.com/playlist.m3u" "https://example.com/"
// ============================================================
if (PHP_SAPI === 'cli') {
    $args = $_SERVER['argv'] ?? ($argv ?? []);
    $url = isset($args[1]) ? trim((string) $args[1]) : '';
    $explicitReferer = isset($args[2]) ? trim((string) $args[2]) : '';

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
        if ($num < $total) {
            usleep(mt_rand(1500000, 3500000));
        }
    }

    $maxRetryRounds = 3;
    for ($round = 1; $round <= $maxRetryRounds && count($failed) > 0; $round++) {
        $qCount = count($failed);
        echo "[RETRY] Round {$round}/{$maxRetryRounds} — {$qCount} unresolved channels\n";
        $queue = $failed;
        $failed = [];
        foreach ($queue as $qIdx => $ch) {
            $qNum = $qIdx + 1;
            echo "[RETRYING] ({$qNum}/{$qCount}) {$ch['name']}\n";
            usleep(2000000);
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
            if ($qNum < $qCount) {
                usleep(mt_rand(2000000, 4000000));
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
    echo " Successful: " . count($successful) . "\n";
    echo " Permanently Failed: " . count($failed) . "\n";
    echo " Total: {$total}\n";
    echo "========================================\n";

    if (count($successful) === 0) {
        fwrite(STDERR, "[ERROR] No channels were resolved. Output file was not created.\n");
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
.referer-row { margin-bottom: 20px; }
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
    <div id="terminalLog" class="terminal-container"></div>
    <div id="resultArea"></div>
</div>
<script>
async function startProcess() {
    const url = document.getElementById('urlInput').value.trim();
    let activeReferer = document.getElementById('refererInput').value.trim();
    if (!url) { alert("Please enter a valid playlist URL."); return; }
    const startBtn = document.getElementById('startBtn');
    const term = document.getElementById('terminalLog');
    const resultArea = document.getElementById('resultArea');
    startBtn.disabled = true;
    startBtn.style.display = 'none';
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

    try {
        log('SYSTEM', 'Initialization started...', '#94a3b8');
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
            startBtn.style.display = 'block';
            return;
        }
        if (!content.includes('#EXT') && !/^EXTINF:/im.test(content)) {
            const snippet = content.replace(/\s+/g, ' ').trim().slice(0, 140);
            log('ERROR', 'Response did not contain #EXTM3U. Received: ' + (snippet || '(empty)'), '#ef4444');
            startBtn.disabled = false;
            startBtn.style.display = 'block';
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
            startBtn.style.display = 'block';
            return;
        }
        if (skippedPromoCount > 0) {
            log('FILTER', 'Skipped ' + skippedPromoCount + ' developer promo channel(s).', '#a855f7');
        }
        log('SUCCESS', 'Found ' + channels.length + ' channels.', '#22c55e');

        const successfulChannels = [];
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
            await sleep(Math.floor(Math.random() * 2001) + 1500);
        }

        const MAX_RETRY_ROUNDS = 3;
        for (let round = 1; round <= MAX_RETRY_ROUNDS && failedChannels.length > 0; round++) {
            log('RETRY', 'Starting retry round ' + round + '/' + MAX_RETRY_ROUNDS + ' — ' + failedChannels.length + ' unresolved', '#f97316');
            const retryQueue = failedChannels;
            failedChannels = [];
            for (let i = 0; i < retryQueue.length; i++) {
                const ch = retryQueue[i];
                log('RETRYING', '(' + (i + 1) + '/' + retryQueue.length + ') ' + ch.name, '#f97316');
                await sleep(2000);
                const result = await resolveChannel(ch);
                if (result.success) {
                    successfulChannels.push({ info: ch.info, url: result.url, name: ch.name });
                    log('RECOVERED', ch.name + ' -> ' + result.url, '#22c55e');
                } else {
                    failedChannels.push({ info: ch.info, url: ch.url, name: ch.name, retries: (ch.retries || 1) + 1 });
                    log('FAILED', ch.name + ' -> Retry ' + round + ' failed (' + result.error + ')', '#ef4444');
                }
                await sleep(Math.floor(Math.random() * 2001) + 2000);
            }
        }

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
        for (const ch of successfulChannels) {
            if (ch.info && ch.url) finalM3u += ch.info + '\n' + ch.url + '\n';
        }
        const blob = new Blob([finalM3u], { type: 'audio/x-mpegurl' });
        const downloadUrl = window.URL.createObjectURL(blob);

        const statsDiv = document.createElement('div');
        statsDiv.className = 'stats';
        const row1 = document.createElement('div');
        row1.textContent = 'Successful: ' + successfulChannels.length;
        const row2 = document.createElement('div');
        row2.textContent = 'Permanently Failed: ' + failedChannels.length;
        const row3 = document.createElement('div');
        row3.textContent = 'Total: ' + channels.length;
        statsDiv.appendChild(row1);
        statsDiv.appendChild(row2);
        statsDiv.appendChild(row3);
        resultArea.appendChild(statsDiv);

        if (successfulChannels.length > 0) {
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
    } catch (err) {
        log('ERROR', err.message || 'Unknown error', '#ef4444');
        startBtn.disabled = false;
        startBtn.style.display = 'block';
    }
}
</script>
</body>
</html>
