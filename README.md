<div align="center">

# ⚡ FindOriginal — M3U Stream Validator & Redirect Resolver

**Automated M3U Playlist Redirect Inspector & Multi-Pass Stream Validator**

[![PHP](https://img.shields.io/badge/PHP-8.x-777BB4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![cURL](https://img.shields.io/badge/cURL-Enabled-073551?style=for-the-badge&logo=curl&logoColor=white)](https://curl.se/)
[![Termux](https://img.shields.io/badge/Termux-Ready-000000?style=for-the-badge&logo=termux&logoColor=white)](https://termux.dev/)
[![Localhost](https://img.shields.io/badge/Server-127.0.0.1%3A8080-22D3EE?style=for-the-badge)](#)

</div>

---

## Overview

**FindOriginal** is a lightweight PHP + cURL utility and modern web console designed to parse master `.m3u` playlists, trace HTTP redirects (`301`, `302`, `303`, `307`, `308`), and recover direct original stream URLs.

Instead of immediately discarding failing streams or polluting the output file, it isolates unresolved channels and automatically runs **multi-round retry passes** before generating a clean `Resolved_Playlist.m3u` playlist.

---

## Key Capabilities

| Feature | Description |
| :--- | :--- |
| **Smart Redirect Extraction** | Inspects `Location` headers without auto-following, converting relative/protocol-relative paths into clean absolute URLs. |
| **Session & Cookie Persistence** | Maintains a server-side cookie jar and custom headers (`User-Agent`, `Referer`) across requests. |
| **Multi-Pass Retry Engine** | Separates failed channels on Pass 1 and automatically runs up to **3 recovery rounds** with randomized request pacing. |
| **Clean Playlist Output** | Builds `#EXTM3U` containing **only verified & recovered channels**—broken links are excluded automatically. |
| **Live Extraction Console** | Real-time status log (`FETCHING`, `EXTRACTING`, `CAPTURED`, `RETRYING`, `RECOVERED`, `FAILED`) with final summary stats. |
| **Zero-VPS Local Execution** | Runs natively on Android via **Termux PHP Localhost** (`index.php`) or as a full-stack Node/React web app. |

---

## Extraction Pipeline

```text
[ Master M3U URL ]
        │
        ▼
  Fetch & Parse (#EXTINF + Stream URLs)
        │
        ▼
  Initial Pass (Resolve Each Channel)
   ├── 2xx / 3xx Location ──▶ [ Successful Pool ]
   └── Error / Timeout    ──▶ [ Failed Queue ]
                                    │
                                    ▼
                        Retry Rounds (Up to 3x)
                         ├── Recovered ──▶ [ Successful Pool ]
                         └── Unresolved ──▶ Skipped
                                    │
                                    ▼
                      [ Resolved_Playlist.m3u ]
```

---

## Package Requirements

### 1. Termux Packages (Android)
| Package | Purpose |
| :--- | :--- |
| `git` | Clone and update the repository (`git clone`, `git pull`) |
| `php` | Built-in PHP localhost server (`php -S`) and runtime |
| `curl` | Network transfer support and diagnostics |
| `nano` | Optional terminal text editor |

**Install all Termux packages in one command:**
```bash
pkg update -y && pkg upgrade -y && pkg install git php curl nano -y
```

### 2. Required PHP Extensions (`index.php`)
| Extension | Purpose |
| :--- | :--- |
| `curl` | Fetches master `.m3u` playlists and inspects HTTP `3xx` `Location` headers |
| `json` | Encodes API responses (`/resolve_link`) |

*(These extensions are included by default in Termux `php`. Verify with the command below.)*

**Check active PHP extensions:**
```bash
php -m | grep -E "curl|json"
```

**On Ubuntu / Debian Linux (if not using Termux):**
```bash
sudo apt update && sudo apt install -y git php php-curl
```

### 3. Node.js Requirements *(Optional Web UI Mode)*
Required only if running the React + Express dashboard (`server.ts`):
- **Node.js `v20+` / `v22+`** and **npm**

**Install Node.js in Termux:**
```bash
pkg install nodejs -y
```

**Install project dependencies:**
```bash
npm install
```

---

## Termux Localhost Setup (Android)

### 1. Update & Install Packages
```bash
pkg update -y && pkg upgrade -y
pkg install git php nano curl -y
```

### 2. Verify Installation
```bash
php -v
git --version
```

### 3. Clone This Repository
```bash
git clone https://github.com/ratulxhasan/Findoriginal.git
cd Findoriginal
ls -la
```

### 4. Locate PHP Entry File
```bash
find . -maxdepth 3 -name "*.php"
```

### 5. Run Directly in Termux Terminal *(Recommended — No Localhost or Browser Needed)*
Run `index.php` directly inside Termux CLI. It extracts all channels, retries failures, and saves `Resolved_Playlist.m3u` straight to your folder (and `/sdcard/Download/` if storage permission is granted via `termux-setup-storage`):
```bash
php index.php
```
Or pass the playlist URL directly as an argument:
```bash
php index.php "https://example.com/playlist.m3u"
```

### 6. Or Start PHP Localhost Server *(Optional Browser UI)*
- With `index.php` in the **root** directory:
  ```bash
  php -S 127.0.0.1:8080
  ```
- If `index.php` is inside a **`public/`** directory:
  ```bash
  php -S 127.0.0.1:8080 -t public
  ```

Keep Termux running in the background and open Chrome to:
```text
http://127.0.0.1:8080
```

### 7. Stop or Update
- **Stop Server:** Press `CTRL + C` in Termux.
- **Update Code:**
  ```bash
  git pull
  ```
  Then restart the PHP server.

---

## Troubleshooting (Beginner Fixes)

### Error: `CANNOT LINK EXECUTABLE "php": library "libicuio.so.79" not found`
This happens when `php` is updated in Termux while its `libicu` dependency is still on an older version.

**Fix 1 — Upgrade & Reinstall `libicu` + `php`:**
```bash
pkg update -y && pkg upgrade -y
pkg reinstall libicu php -y
```

**Fix 2 — If the error persists, switch the Termux repository mirror:**
```bash
termux-change-repo
```
Select **Main repository** (or a fresh official mirror) and press **OK**, then run:
```bash
pkg update -y && pkg upgrade -y
pkg reinstall libicu php -y
php -v
```

> **Note:** Make sure you installed Termux from **GitHub Releases** or **F-Droid**, not the outdated Google Play Store version.

---

### Error: `404 Not Found` or Blank Page at `http://127.0.0.1:8080`
- Make sure you ran `cd Findoriginal` **before** starting `php -S 127.0.0.1:8080`.
- In this repository, `index.php` is in the **root** folder—do **not** add `-t public`.
- Check that `index.php` is present in your current folder:
  ```bash
  ls -la
  ```

### Error: `Address already in use`
Another server is already running on port `8080`. Either stop it with `CTRL + C` or use another port (e.g., `8081`):
```bash
php -S 127.0.0.1:8081
```
Then open `http://127.0.0.1:8081` in Chrome.

---

## Node.js Web App Mode (Optional)

If running the React + Express interface in a Node.js environment:

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000` in your browser.

---

## Important Notes

- Keep **Termux** active in the background while using Chrome on Android.
- **No VPS or external hosting** is required—everything runs locally on `127.0.0.1:8080`.
- Ensure the PHP `cURL` extension is enabled (included by default in Termux `php`).
- If future updates include Composer packages, run `composer install` before starting the server.
- Always review third-party scripts before executing them on your device.

---

## Disclaimer & Acceptable Use

This tool is provided strictly as a **technical HTTP redirect inspector and M3U playlist validation utility** for playlists that you own, maintain, or have explicit authorization to test.

- It does **not** bypass DRM, encryption, paywalls, or access-controlled media services.
- Users are solely responsible for ensuring they have legal permission to access and validate any playlist URLs processed with this tool.

---

## Backup & Private Mirroring

To keep a personal backup outside a single host, maintain a local copy on your device or mirror the repository to a private Git remote (such as a private GitLab or Codeberg repo):

```bash
git remote add backup https://your-private-git-host/username/Findoriginal.git
git push backup main
```

---

## License

**All Rights Reserved © 2026 [ratulxhasan](https://github.com/ratulxhasan)**

This project is proprietary software. Unauthorized copying, redistribution, modification, or re-uploading of any script in this repository without explicit permission from the author is strictly prohibited. See the [LICENSE](./LICENSE) file for full terms.

---

<div align="center">

Made for fast local M3U resolution · [ratulxhasan/Findoriginal](https://github.com/ratulxhasan/Findoriginal)

</div>
