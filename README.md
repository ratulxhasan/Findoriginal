<div align="center">

<img src="./assets/banner.svg" alt="FindOriginal — M3U Stream Validator & Redirect Resolver" width="100%" />

<br /><br />

[![PHP](https://img.shields.io/badge/PHP-8.x_Ready-7C3AED?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![Termux](https://img.shields.io/badge/Termux-Direct_CLI-4F46E5?style=for-the-badge&logo=termux&logoColor=white)](https://termux.dev/)
[![cURL](https://img.shields.io/badge/cURL-Redirect_Engine-2563EB?style=for-the-badge&logo=curl&logoColor=white)](https://curl.se/)
[![Website](https://img.shields.io/badge/Website-rebornlive.pages.dev-0891B2?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://rebornlive.pages.dev)

<br />

[![Telegram Personal](https://img.shields.io/badge/Telegram-@itsmeratul-6D28D9?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/itsmeratul)
[![Telegram Channel](https://img.shields.io/badge/Channel-@allonebd-1D4ED8?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/allonebd)
[![GitHub](https://img.shields.io/badge/GitHub-ratulxhasan-0F172A?style=for-the-badge&logo=github&logoColor=white)](https://github.com/ratulxhasan)

</div>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Overview

**FindOriginal** is a fast, zero-VPS M3U playlist validator and redirect resolver built for **Android Termux** (`index.php`) and **Node.js / React** (`server.ts`).

It reads any authorized `.m3u` playlist URL or local `.m3u` file, removes promo/advertisement entries, normalizes missing or promo channel logos, traces HTTP `3xx` redirects (`Location` headers), retries failed links up to **3 automatic recovery rounds**, and exports a clean `Resolved_Playlist.m3u` file containing **only working channels**.

<br />

<img src="./assets/workflow.svg" alt="FindOriginal Extraction Pipeline" width="100%" />

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Features at a Glance

| Capability | What It Does |
| :--- | :--- |
| **Direct Termux CLI Mode** | Run `php index.php` straight in Termux without opening a browser or starting a localhost server. |
| **Promo & Ad Filter** | Automatically skips developer promo/banner entries (`Promo`, `Official - Visit`, `/promo-tv/...`) so only real channels remain. |
| **Clean Logo Normalization** | Replaces promo/tracking `tvg-logo` links or missing channel logos with a clean default fallback logo. |
| **Multi-Pass Retry Engine** | Isolates failed channels on Pass 1 and automatically runs **3 retry rounds** with randomized pacing. |
| **Local `.m3u` File Support** | Even if a host blocks automated downloads (`HTTP 403`), download the `.m3u` in Chrome and process it offline with `php index.php /sdcard/Download/file.m3u`. |
| **Auto Save to Phone Downloads** | Automatically saves `Resolved_Playlist.m3u` both in your project folder and in `/sdcard/Download/` (when storage permission is granted). |

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Step-by-Step Beginner Guide (Android Termux)

> [!NOTE]
> **New to Termux?** No coding experience is needed. Just copy and paste each command below in order and press **Enter**.

### Step 1 — Install the Correct Termux App
1. **Do NOT install Termux from Google Play Store** (that version is outdated and packages fail).
2. Download and install the latest **Termux** APK from **[F-Droid](https://f-droid.org/en/packages/com.termux/)** or **[GitHub Releases](https://github.com/termux/termux-app/releases)**.
3. Open **Termux** on your phone.

### Step 2 — Give Termux Storage Permission *(Recommended)*
Run this command so FindOriginal can save `Resolved_Playlist.m3u` directly into your phone's **Downloads** folder:
```bash
termux-setup-storage
```
> Tap **Allow** when Android asks for storage permission.

### Step 3 — Update Termux & Install Required Packages
Copy and paste this single line and press **Enter**:
```bash
pkg update -y && pkg upgrade -y && pkg install git php curl nano -y
```
> **Tip for beginners:** If Termux pauses and asks a question like `[Y/n]` or `(default=N)`, just press **Enter** to continue.

### Step 4 — Verify PHP & Git Installed Properly
```bash
php -v && git --version
```
You should see PHP `8.x` and Git version numbers with no errors.

### Step 5 — Download FindOriginal from GitHub
```bash
git clone https://github.com/ratulxhasan/Findoriginal.git
cd Findoriginal
ls -la
```
You should see `index.php` inside the folder list.

---

### Step 6 — Run FindOriginal (Choose Either Method A or Method B)

#### Method A — Direct Termux Terminal *(Easiest · No Browser Needed)*

**Option 1: Interactive Mode**
```bash
php index.php
```
- Paste your `.m3u` playlist link (or local file path like `/sdcard/Download/list.m3u`) and press **Enter**.
- When it asks for `Optional Referer`, simply press **Enter** to auto-detect (or paste a Referer URL if required).

**Option 2: One-Line URL Mode**
```bash
php index.php "https://example.com/playlist.m3u"
```

**Option 3: Local `.m3u` File Mode** *(Best if a website returns `HTTP 403` to Termux)*
```bash
php index.php /sdcard/Download/playlist.m3u
```

When finished, your clean playlist is saved automatically as:
- `~/Findoriginal/Resolved_Playlist.m3u`
- `/sdcard/Download/Resolved_Playlist.m3u`

---

#### Method B — Localhost Web UI in Chrome *(Optional)*
1. Inside the `Findoriginal` folder, start the local PHP server:
   ```bash
   php -S 127.0.0.1:8080
   ```
2. Keep Termux running in the background and open **Chrome** on your phone to:
   ```text
   http://127.0.0.1:8080
   ```
3. Paste your `.m3u` URL, tap **EXTRACT**, wait for the passes to complete, and tap **DOWNLOAD RESOLVED PLAYLIST**.
4. To stop the server later, go back to Termux and press **`CTRL + C`**.

---

### Step 7 — How to Update to the Latest Version Anytime
```bash
cd ~/Findoriginal
git pull
```

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Beginner Troubleshooting (Quick Fixes)

<details>
<summary><b>1. Error: <code>CANNOT LINK EXECUTABLE "php": library "libicuio.so.79" not found</code></b></summary>

This happens when Termux `php` and `libicu` versions are out of sync.

**Fix:**
```bash
pkg update -y && pkg upgrade -y && pkg reinstall libicu php -y
```
If it still happens, switch your Termux mirror:
```bash
termux-change-repo
```
Pick **Main repository** (or another official mirror), press **OK**, then run:
```bash
pkg update -y && pkg upgrade -y && pkg reinstall libicu php -y
```

</details>

<details>
<summary><b>2. Error: <code>HTTP 403: Access Denied</code> or <code>Invalid or Expired Playlist Signature</code></b></summary>

- **Expired Token:** Many `.m3u?s=...` links expire quickly. Generate a fresh link from your source and run it immediately.
- **Termux / cURL Blocked by Server:** Download the `.m3u` file using **Chrome** on your phone, then validate the downloaded file locally in Termux:
  ```bash
  php index.php /sdcard/Download/your_playlist.m3u
  ```

</details>

<details>
<summary><b>3. Error: <code>404 Not Found</code> or Blank Page on <code>127.0.0.1:8080</code></b></summary>

Make sure you entered the `Findoriginal` folder first (`cd ~/Findoriginal`), and do **not** add `-t public`:
```bash
cd ~/Findoriginal
php -S 127.0.0.1:8080
```

</details>

<details>
<summary><b>4. Error: <code>Address already in use</code></b></summary>

Port `8080` is already running in another session. Stop it with `CTRL + C` or use port `8081`:
```bash
php -S 127.0.0.1:8081
```
Then open `http://127.0.0.1:8081` in Chrome.

</details>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Optional: Node.js Full-Stack Web App

If you want to run the React + Express dashboard on Linux/Termux/PC (`Node.js 20+` required):

```bash
npm install
npm run dev
```
Then open `http://127.0.0.1:3000` in your browser.

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Disclaimer & Acceptable Use

> [!CAUTION]
> Read these rules carefully before using **FindOriginal**.

### What This Tool Is For
- Checking whether channels inside an **authorized** `.m3u` playlist are active and reachable.
- Tracing standard HTTP `3xx` redirects (`Location` headers) to recover direct playable stream endpoints.
- Filtering out dead streams and promo banners to export a clean `Resolved_Playlist.m3u` file.

### Strictly Prohibited Uses
- **No Piracy or Copyright Infringement:** Do not use this tool to extract, host, or redistribute unauthorized TV channels, copyrighted broadcasts, or paid IPTV streams.
- **No Bypassing Protections:** Do not use this tool to bypass DRM, encryption, paywalls, authentication tokens, or rate limits.
- **No Commercial Scraping or Redistribution:** Do not scrape protected third-party services without permission or resell generated playlists.
- Users are solely responsible for ensuring they have legal authorization for any playlist processed with this utility.

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Author & Official Links

| Platform | Official Link |
| :--- | :--- |
| **Developer** | **ratulxhasan** |
| **GitHub Profile** | [github.com/ratulxhasan](https://github.com/ratulxhasan) |
| **Repository** | [github.com/ratulxhasan/Findoriginal](https://github.com/ratulxhasan/Findoriginal) |
| **Telegram (Personal)** | [t.me/itsmeratul](https://t.me/itsmeratul) |
| **Telegram Channel** | [t.me/allonebd](https://t.me/allonebd) |
| **Website** | [rebornlive.pages.dev](https://rebornlive.pages.dev) |

### Private Backup Tip
```bash
git remote add backup https://your-private-git-host/username/Findoriginal.git
git push backup main
```

---

## License

**All Rights Reserved © 2026 [ratulxhasan](https://github.com/ratulxhasan)**

This project is proprietary software. Unauthorized copying, redistribution, modification, or re-uploading of any script in this repository without explicit permission from the author is strictly prohibited. See the [LICENSE](./LICENSE) file for full terms.

<div align="center">

<br />

<img src="./assets/divider.svg" alt="" width="100%" />

**FindOriginal** · Built by **[ratulxhasan](https://github.com/ratulxhasan)** · **[rebornlive.pages.dev](https://rebornlive.pages.dev)** · **[@allonebd](https://t.me/allonebd)**

</div>
