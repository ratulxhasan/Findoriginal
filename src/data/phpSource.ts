export const CLEAN_PHP_SOURCE = `<?php
// ============================================================
// SkyM3U Smart Extractor
// Failed channels are not added immediately.
// They are retried after the initial complete pass.
// ============================================================

$cookie_file = sys_get_temp_dir() . '/skym3u_cookie.txt';

// ------------------------------------------------------------
// Helper: Validate a URL safely
// ------------------------------------------------------------
function isValidUrl($url) {
    return filter_var($url, FILTER_VALIDATE_URL) !== false;
}

// ------------------------------------------------------------
// Helper: Resolve a single URL
// ------------------------------------------------------------
function resolveUrl($url, $cookie_file) {

    if (!isValidUrl($url)) {
        return [
            'success' => false,
            'url' => $url,
            'code' => 0,
            'error' => 'Invalid URL'
        ];
    }

    $ch = curl_init($url);

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_NOBODY => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,

        CURLOPT_COOKIEJAR => $cookie_file,
        CURLOPT_COOKIEFILE => $cookie_file,

        CURLOPT_HTTPHEADER => [
            'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/139.0 Safari/537.36',
            'Referer: https://skym3u.dev/',
            'Accept: */*',
            'Connection: keep-alive'
        ]
    ]);

    $response = curl_exec($ch);

    $curl_error = curl_error($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);

    curl_close($ch);

    if ($response === false) {
        return [
            'success' => false,
            'url' => $url,
            'code' => $code,
            'error' => $curl_error ?: 'cURL request failed'
        ];
    }

    // Extract the redirect URL
    if (in_array($code, [301, 302, 303, 307, 308], true)) {

        if (preg_match('/^Location:\\s*(.+)$/im', $response, $matches)) {

            $location = trim($matches[1]);

            if (strpos($location, '//') === 0) {
                $parsed = parse_url($url);
                $location = ($parsed['scheme'] ?? 'https') . ':' . $location;
            }
            elseif (strpos($location, '/') === 0) {
                $parsed = parse_url($url);
                $origin = ($parsed['scheme'] ?? 'https') . '://' . ($parsed['host'] ?? '');
                $location = $origin . $location;
            }

            if (isValidUrl($location)) {
                return [
                    'success' => true,
                    'url' => $location,
                    'code' => $code,
                    'error' => null
                ];
            }
        }

        return [
            'success' => false,
            'url' => $url,
            'code' => $code,
            'error' => 'Redirect detected, but the Location header is missing'
        ];
    }

    // 2xx responses indicate that the URL was accepted
    if ($code >= 200 && $code < 300) {
        return [
            'success' => true,
            'url' => $url,
            'code' => $code,
            'error' => null
        ];
    }

    return [
        'success' => false,
        'url' => $url,
        'code' => $code,
        'error' => 'HTTP ' . $code
    ];
}

// ============================================================
// API 1: Fetch the original playlist
// ============================================================
if (isset($_GET['action']) && $_GET['action'] === 'fetch_playlist') {

    $url = isset($_POST['url']) ? trim($_POST['url']) : '';

    if (!isValidUrl($url)) {
        http_response_code(400);
        echo 'Invalid playlist URL';
        exit;
    }

    $ch = curl_init($url);

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_COOKIEJAR => $cookie_file,
        CURLOPT_COOKIEFILE => $cookie_file,
        CURLOPT_HTTPHEADER => [
            'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/139.0 Safari/537.36',
            'Referer: https://skym3u.dev/',
            'Accept: */*'
        ]
    ]);

    $content = curl_exec($ch);

    if ($content === false) {
        http_response_code(502);
        echo 'Failed to fetch the playlist: ' . curl_error($ch);
        curl_close($ch);
        exit;
    }

    curl_close($ch);

    header('Content-Type: text/plain; charset=UTF-8');
    echo $content;
    exit;
}

// ============================================================
// API 2: Resolve a single URL
// ============================================================
if (isset($_GET['action']) && $_GET['action'] === 'resolve_link') {

    $url = isset($_POST['url']) ? trim($_POST['url']) : '';
    $result = resolveUrl($url, $cookie_file);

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
<html lang="bn">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>SkyM3U Smart Extractor</title>
<style>
:root {
    --bg: #07111f;
    --text: #f8fafc;
    --muted: #a8b6c8;
    --primary: #67e8f9;
    --primary-strong: #22d3ee;
    --border: rgba(255, 255, 255, 0.18);
    --shadow: rgba(0, 0, 0, 0.35);
}
* { box-sizing: border-box; }
html { min-height: 100%; background: var(--bg); }
body {
    font-family: 'Segoe UI', Tahoma, sans-serif;
    background: linear-gradient(135deg, #07111f 0%, #101b32 48%, #07111f 100%);
    color: var(--text);
    margin: 0;
    padding: 24px;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
}
.app-container {
    background: rgba(255, 255, 255, 0.08);
    backdrop-filter: blur(24px);
    width: 100%;
    max-width: 860px;
    padding: clamp(22px, 5vw, 42px);
    border-radius: 28px;
    box-shadow: 0 28px 80px var(--shadow);
    border: 1px solid var(--border);
}
.header { text-align: center; margin-bottom: 28px; }
.header h2 { color: var(--primary); margin: 0; font-size: clamp(22px, 4vw, 30px); }
.input-group { display: flex; gap: 12px; margin-bottom: 22px; }
input[type="url"] {
    flex: 1;
    min-width: 0;
    padding: 15px 18px;
    background: rgba(3, 10, 22, 0.48);
    border: 1px solid var(--border);
    color: #fff;
    border-radius: 14px;
    font-size: 15px;
    outline: none;
}
button {
    background: linear-gradient(135deg, var(--primary), var(--primary-strong));
    color: #06202a;
    font-weight: 800;
    border: none;
    padding: 0 26px;
    min-height: 52px;
    border-radius: 14px;
    cursor: pointer;
    font-size: 15px;
}
.terminal-container {
    background: rgba(0, 0, 0, 0.42);
    border-radius: 16px;
    border: 1px solid var(--border);
    padding: 16px;
    height: 400px;
    overflow-y: auto;
    font-family: monospace;
    font-size: 13px;
    display: none;
    line-height: 1.6;
}
.btn-download {
    display: block;
    text-align: center;
    background: linear-gradient(135deg, #34d399, #10b981);
    color: white;
    text-decoration: none;
    padding: 15px;
    border-radius: 14px;
    font-weight: bold;
    font-size: 16px;
    margin-top: 16px;
}
.stats {
    margin-top: 16px;
    padding: 15px;
    background: rgba(3, 10, 22, 0.38);
    border-radius: 16px;
    border: 1px solid var(--border);
    font-family: monospace;
    font-size: 13px;
    line-height: 1.8;
}
</style>
</head>
<body>
<div class="app-container">
    <div class="header">
        <h2>Core URL Extractor</h2>
    </div>
    <div class="input-group">
        <input type="url" id="urlInput" placeholder="https://go.skym3u.dev/..." required>
        <button id="startBtn" onclick="startProcess()">EXTRACT</button>
    </div>
    <div id="terminalLog" class="terminal-container"></div>
    <div id="resultArea"></div>
</div>
<script>
async function startProcess() {
    const url = document.getElementById('urlInput').value.trim();
    if (!url) { alert("দয়া করে লিংক দিন!"); return; }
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
        log('SYSTEM', 'Initialization started...', '#6b7280');
        log('FETCHING', 'Downloading the master playlist...', '#a855f7');
        const fd = new FormData();
        fd.append('url', url);
        const res = await fetch('?action=fetch_playlist', { method: 'POST', body: fd, cache: 'no-store' });
        const content = await res.text();
        if (!content.includes('#EXT')) {
            log('ERROR', 'Failed to retrieve a valid M3U playlist.', '#ef4444');
            startBtn.disabled = false;
            startBtn.style.display = 'block';
            return;
        }
        const lines = content.split(/\\r?\\n/);
        let currentInfo = '';
        let channelName = 'Unknown';
        const channels = [];
        for (let line of lines) {
            line = line.trim();
            if (!line) continue;
            if (line.startsWith('#EXTINF')) {
                currentInfo = line;
                const match = line.match(/,([^,]+)$/);
                channelName = match ? match[1].trim() : 'Unknown';
            } else if (line.startsWith('http://') || line.startsWith('https://')) {
                channels.push({ info: currentInfo, url: line, name: channelName });
                currentInfo = '';
            }
        }
        if (channels.length === 0) {
            log('ERROR', 'No channels were found.', '#ef4444');
            return;
        }
        log('SUCCESS', 'Found ' + channels.length + ' channels.', '#22c55e');

        const successfulChannels = [];
        let failedChannels = [];

        log('SYSTEM', 'Starting the initial extraction pass...', '#6b7280');
        for (let i = 0; i < channels.length; i++) {
            const ch = channels[i];
            log('EXTRACTING', '(' + (i + 1) + '/' + channels.length + ') ' + ch.name, '#eab308');
            const result = await resolveChannel(ch);
            if (result.success) {
                successfulChannels.push({ info: ch.info, url: result.url, name: ch.name });
                log('CAPTURED', ch.name + ' -> ' + result.url, '#0ea5e9');
            } else {
                failedChannels.push({ info: ch.info, url: ch.url, name: ch.name, retries: 1 });
                log('FAILED', ch.name + ' -> ' + result.error, '#ef4444');
            }
            await sleep(Math.floor(Math.random() * 2001) + 1500);
        }

        const MAX_RETRY_ROUNDS = 3;
        for (let round = 1; round <= MAX_RETRY_ROUNDS && failedChannels.length > 0; round++) {
            log('RETRY', 'Starting retry round ' + round + '/' + MAX_RETRY_ROUNDS + ' — ' + failedChannels.length + ' channels failed', '#f97316');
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

        let finalM3u = '#EXTM3U\\n';
        for (const ch of successfulChannels) {
            if (ch.info && ch.url) finalM3u += ch.info + '\\n' + ch.url + '\\n';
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
            const dl = document.createElement('a');
            dl.href = downloadUrl;
            dl.download = 'SkyM3U_Original.m3u';
            dl.className = 'btn-download';
            dl.textContent = 'DOWNLOAD ORIGINAL PLAYLIST';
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
`;
