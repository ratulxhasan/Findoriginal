<div align="center">

<img src="./assets/banner.svg" alt="FindOriginal — M3U Stream Validator & Redirect Resolver" width="100%" />

<br /><br />

**Language:** **English** · [বাংলা (Bangla Guide)](./README.bn.md)

<br />

[![Termux](https://img.shields.io/badge/Termux-ARM64_Binary-7C3AED?style=for-the-badge&logo=termux&logoColor=white)](https://termux.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Setup-1_Command-4F46E5?style=for-the-badge&logo=gnubash&logoColor=white)](#step-by-step-beginner-guide-android-termux)
[![Multi Save](https://img.shields.io/badge/Export-Randomized_.m3u-2563EB?style=for-the-badge&logo=vlcmediaplayer&logoColor=white)](#key-capabilities)
[![Website](https://img.shields.io/badge/Website-rebornlive.pages.dev-0891B2?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://rebornlive.pages.dev)

<br />

[![Telegram Personal](https://img.shields.io/badge/Telegram-@itsmeratul-6D28D9?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/itsmeratul)
[![Telegram Channel](https://img.shields.io/badge/Channel-@allonebd-1D4ED8?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/allonebd)
[![GitHub](https://img.shields.io/badge/GitHub-ratulxhasan-0F172A?style=for-the-badge&logo=github&logoColor=white)](https://github.com/ratulxhasan)

</div>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## What Is FindOriginal?

**FindOriginal** is a beginner-friendly, zero-VPS tool for **Android (Termux)** and **Linux** that cleans and validates `.m3u` playlists automatically.

When you give it a playlist link (or a `.m3u` file from your phone), it:
1. **Removes promo/ad channels** that playlist makers insert into playlists.
2. **Fixes missing or promo channel logos** with a clean default image.
3. **Checks every channel link**, follows HTTP redirects (`301/302/307/308`) to find the real working stream URL, and **retries failed channels up to 3 times**.
4. **Saves a brand-new, clean `.m3u` file** directly into your phone's **Downloads** folder (`Resolved_Playlist_YYYYMMDD_HHMMSS_xxxxxx.m3u`) — with a unique name every time so your old playlists are never overwritten!

<br />

<img src="./assets/workflow.svg" alt="FindOriginal Extraction Pipeline" width="100%" />

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Key Capabilities

| Feature | How It Helps You |
| :--- | :--- |
| **No PHP or Coding Needed** | Installs as a single standalone Termux binary (`./findoriginal`) via `install.sh` — runs fast with zero dependencies. |
| **Pre-Run Custom Controls** | Choose **Max Retry Rounds** (`0–10`), **Request Delay Pacing** (`Fast`, `Standard`, `Gentle`, or `Custom` seconds), and **FFmpeg Check** before the scan starts. |
| **FFmpeg Dead-Link Filter** | Optionally runs `ffmpeg` after scanning completes to probe real playback, drop dead/unplayable streams, and keep only working original links. |
| **Promo & Ad Channel Filter** | Automatically skips promo/banner entries (`Promo`, `Official - Visit`, `/promo-tv/...`) so only real channels remain. |
| **Clean Logo Replacement** | Automatically replaces promo/tracking `tvg-logo` links or blank logos with a clean default logo. |
| **Offline `.m3u` File Support** | If a website blocks Termux (`HTTP 403`), simply download the `.m3u` in Chrome and run `./findoriginal /sdcard/Download/file.m3u`. |
| **Randomized Multi-Save** | Every run saves a unique filename (`Resolved_Playlist_20261209_093510_a7f3c9.m3u`) so multiple playlists stay saved safely in **Downloads**. |

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Step-by-Step Beginner Guide (Android Termux)

> [!NOTE]
> **Total Beginner?** You do **not** need any coding knowledge. Just copy one command at a time, **tap and hold** inside Termux to **Paste**, and press **Enter** on your keyboard.

### Step 1 — Install the Real Termux App
1. **Do NOT install Termux from Google Play Store** — that version is outdated and broken.
2. Download and install the latest **Termux** APK from **[F-Droid](https://f-droid.org/en/packages/com.termux/)** or **[GitHub Releases](https://github.com/termux/termux-app/releases)**.
3. Open **Termux** on your phone.

### Step 2 — Allow Phone Storage Access *(So Files Save to Downloads)*
Run this command so FindOriginal can save your finished playlists straight to your phone's **Downloads** folder:
```bash
termux-setup-storage
```
> When a popup appears on your screen, tap **Allow**.

### Step 3 — Update Termux & Install Basic Tools (+ Optional FFmpeg)
Copy this entire line, paste it into Termux, and press **Enter**:
```bash
pkg update -y && pkg upgrade -y && pkg install curl git ffmpeg -y
```
> **If Termux stops and asks `[Y/n]` or `(default=N)`:** just press **Enter** on your keyboard until the `$` prompt returns.
> *(Installing `ffmpeg` lets you automatically remove dead/unplayable streams after scanning finishes.)*

### Step 4 — Download & Install FindOriginal
Copy and paste these commands one by one (or all together):
```bash
git clone https://github.com/ratulxhasan/Findoriginal.git
cd Findoriginal
bash install.sh
```
When it finishes, you will see `[SUCCESS] Installed ./findoriginal`.

*(Prefer a 1-line quick install without cloning? Run: `curl -fsSL https://raw.githubusercontent.com/ratulxhasan/Findoriginal/main/install.sh | bash`)*

---

### Step 5 — How to Use FindOriginal (3 Simple Ways)

> [!TIP]
> Always make sure you are inside the `Findoriginal` folder before running it (`cd ~/Findoriginal`).

#### Way 1 — Interactive Mode *(Easiest for Beginners)*
Type this command and press **Enter**:
```bash
./findoriginal
```
Before scanning starts, it will ask you to choose your preferences *(or just press **Enter** to keep the defaults)*:
1. **`Playlist URL or local .m3u file path:`** → Paste your `.m3u` link (or a downloaded file path like `/sdcard/Download/list.m3u`).
2. **`Optional Referer (press Enter to auto-detect):`** → Press **Enter** to auto-detect.
3. **`Max Retry Rounds (0-10):`** → Choose how many times to retry failed channels (default `3`).
4. **`Request Delay Pacing:`** → Pick `1) Fast (0.3s-0.8s)`, `2) Standard (1.5s-3.5s)`, `3) Gentle (2.5s-4.5s)`, or `4) Custom` (e.g. `0.5-1.5` seconds).
5. **`FFmpeg Dead-Link Verification:`** → Pick `1) Off`, `2) Auto` (run automatically after scan), or `3) Ask` (confirm `[y/N]` once the scan finishes to drop dead links and save only verified original URLs).

Sit back and wait — you will see `[CAPTURED]`, `[RETRYING]`, `[RECOVERED]`, and `[FFMPEG OK]` / `[FFMPEG DEAD]` live on screen!

#### Way 2 — One-Line URL Mode (With Optional Flags)
Run directly with your link inside quotes (you can also pass `--retries=`, `--delay=`, `--ffmpeg=`):
```bash
./findoriginal "https://example.com/playlist.m3u" --retries=3 --delay=0.5-1.5 --ffmpeg=auto
```

#### Way 3 — Downloaded `.m3u` File Mode *(Use This If Any Site Gives `HTTP 403`)*
Some websites block terminal downloads and only let **Chrome** download the `.m3u` file. If that happens:
1. Open the playlist link in **Chrome** so the `.m3u` file downloads to your phone's **Downloads** folder.
2. Check the exact filename (for example, `myplaylist.m3u`).
3. Run FindOriginal on that downloaded file:
   ```bash
   ./findoriginal /sdcard/Download/myplaylist.m3u
   ```

---

### Step 6 — Where to Find & Play Your Saved Playlist
When finished, FindOriginal prints two `[SAVED]` lines like:
```text
[SAVED] /data/data/com.termux/files/home/Findoriginal/Resolved_Playlist_20261209_093510_a7f3c9.m3u
[SAVED] /sdcard/Download/Resolved_Playlist_20261209_093510_a7f3c9.m3u
```
- Open your phone's **Files / File Manager → Downloads** folder.
- Open the newest `Resolved_Playlist_...m3u` file with **VLC**, **OTT Navigator**, **TiviMate**, or **Televizo**!
- Every run creates a unique timestamp + random ID filename, so you can validate multiple playlists without ever losing previous ones.

---

### Step 7 — How to Update Anytime
Whenever a new update is released, run:
```bash
cd ~/Findoriginal
git pull && bash install.sh
```

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Beginner Troubleshooting (Quick Fixes)

<details>
<summary><b>1. Error: <code>bash: ./findoriginal: Permission denied</code></b></summary>

Give execute permission once and run again:
```bash
chmod +x findoriginal
./findoriginal
```

</details>

<details>
<summary><b>2. Error: <code>HTTP 403: Access Denied</code> or <code>Invalid or Expired Playlist Signature</code></b></summary>

- **Expired Link:** Playlist URLs with `?s=...` or temporary tokens expire quickly. Generate a fresh link and run it immediately.
- **Server Blocks Termux/cURL:** Open the link in **Chrome** to download the `.m3u` file, then pass that downloaded file to FindOriginal:
  ```bash
  ./findoriginal /sdcard/Download/your_file.m3u
  ```

</details>

<details>
<summary><b>3. Error: <code>curl: (22) The requested URL returned error: 404</code> during <code>install.sh</code></b></summary>

Make sure you have internet access and that a compiled binary release exists under **GitHub → Releases** on `ratulxhasan/Findoriginal`. If your Termux mirrors are failing before `curl` installs, run:
```bash
termux-change-repo
```
Select **Main repository**, press **OK**, and run `pkg update -y && pkg install curl git -y`.

</details>

<details>
<summary><b>4. File didn't appear in Phone Downloads folder</b></summary>

Run `termux-setup-storage` in Termux and tap **Allow**, then run `./findoriginal` again. Your file is still saved inside `~/Findoriginal/` regardless.

</details>

<details>
<summary><b>5. Optional: Legacy PHP CLI / Chrome Localhost Mode (if <code>index.php</code> is used)</b></summary>

If you are running the standalone PHP edition (`index.php`):
- Install PHP: `pkg install php curl -y`
- Direct Terminal CLI: `php index.php` or `php index.php "https://example.com/playlist.m3u"`
- Localhost Browser UI: `php -S 127.0.0.1:8080` → open `http://127.0.0.1:8080` in Chrome (`CTRL + C` to stop).
- If Termux throws `library "libicuio.so.79" not found`, fix it with: `pkg update -y && pkg upgrade -y && pkg reinstall libicu php -y`.

</details>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## Disclaimer & Acceptable Use

> [!CAUTION]
> Read these rules carefully before using **FindOriginal**.

### What This Tool Is For
- Checking whether channels inside an **authorized** `.m3u` playlist are active and reachable.
- Tracing standard HTTP `3xx` redirects (`Location` headers) to recover direct playable stream endpoints.
- Filtering out dead streams, promo entries, and broken logos to export a clean `Resolved_Playlist_*.m3u` file.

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

---

## License

**All Rights Reserved © 2026 [ratulxhasan](https://github.com/ratulxhasan)**

This project is proprietary software. Unauthorized copying, redistribution, modification, or re-uploading of any binary or file in this repository without explicit permission from the author is strictly prohibited. See the [LICENSE](./LICENSE) file for full terms.

<div align="center">

<br />

<img src="./assets/divider.svg" alt="" width="100%" />

**FindOriginal** · Built by **[ratulxhasan](https://github.com/ratulxhasan)** · **[rebornlive.pages.dev](https://rebornlive.pages.dev)** · **[@allonebd](https://t.me/allonebd)** · **[@itsmeratul](https://t.me/itsmeratul)**

</div>
