<?php
// =====================================================================
// FindOriginal — M3U Stream Validator & Redirect Resolver
// Copyright (c) 2026 ratulxhasan. All Rights Reserved.
//
// FindOriginal now runs as a standalone Termux/Linux binary (./findoriginal).
// Install & run:
//   bash install.sh
//   ./findoriginal
// =====================================================================

if (PHP_SAPI === 'cli') {
    echo "========================================\n";
    echo " FindOriginal — Binary Edition\n";
    echo "========================================\n";
    echo "PHP source mode is retired.\n";
    echo "Install and run the official binary instead:\n";
    echo "  bash install.sh && ./findoriginal\n";
    echo "Docs: https://github.com/ratulxhasan/Findoriginal\n";
    exit(0);
}
?><!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>FindOriginal — Official Binary Edition</title>
<style>
* { box-sizing: border-box; }
body {
    margin: 0;
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 24px;
    background: #0b1120;
    color: #e2e8f0;
    font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.card {
    width: 100%;
    max-width: 560px;
    padding: 28px;
    border-radius: 14px;
    background: #111827;
    border: 1px solid #1e293b;
}
h1 { margin: 0 0 8px; font-size: 22px; color: #f8fafc; }
p { margin: 0 0 14px; font-size: 14px; line-height: 1.6; color: #94a3b8; }
pre {
    margin: 0 0 16px;
    padding: 12px 14px;
    border-radius: 10px;
    background: #020617;
    border: 1px solid #334155;
    color: #38bdf8;
    font-family: monospace;
    font-size: 13px;
    overflow-x: auto;
}
.links { display: flex; flex-wrap: wrap; gap: 14px; font-size: 13px; }
a { color: #22d3ee; text-decoration: none; }
a:hover { text-decoration: underline; }
</style>
</head>
<body>
<main class="card">
    <h1>FindOriginal</h1>
    <p>FindOriginal now runs as a standalone compiled Termux &amp; Linux binary with zero PHP dependencies.</p>
    <pre>bash install.sh && ./findoriginal</pre>
    <div class="links">
        <a href="https://github.com/ratulxhasan/Findoriginal" target="_blank" rel="noreferrer">GitHub Repo</a>
        <a href="https://rebornlive.pages.dev" target="_blank" rel="noreferrer">rebornlive.pages.dev</a>
        <a href="https://t.me/allonebd" target="_blank" rel="noreferrer">@allonebd</a>
        <a href="https://t.me/itsmeratul" target="_blank" rel="noreferrer">@itsmeratul</a>
    </div>
</main>
</body>
</html>
