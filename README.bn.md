<div align="center">

<img src="./assets/banner.svg" alt="FindOriginal — M3U Stream Validator & Redirect Resolver" width="100%" />

<br /><br />

**ভাষা:** [English](./README.md) · **বাংলা**

<br />

[![Termux](https://img.shields.io/badge/Termux-ARM64_Binary-7C3AED?style=for-the-badge&logo=termux&logoColor=white)](https://termux.dev/)
[![Zero Dependencies](https://img.shields.io/badge/Setup-1_Command-4F46E5?style=for-the-badge&logo=gnubash&logoColor=white)](#একদম-নতুনদের-জন্য-ধাপে-ধাপে-গাইড-android-termux)
[![Multi Save](https://img.shields.io/badge/Export-Randomized_.m3u-2563EB?style=for-the-badge&logo=vlcmediaplayer&logoColor=white)](#টুলসটি-যেসব-কাজ-করে)
[![Website](https://img.shields.io/badge/Website-rebornlive.pages.dev-0891B2?style=for-the-badge&logo=cloudflarepages&logoColor=white)](https://rebornlive.pages.dev)

<br />

[![Telegram Personal](https://img.shields.io/badge/Telegram-@itsmeratul-6D28D9?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/itsmeratul)
[![Telegram Channel](https://img.shields.io/badge/Channel-@allonebd-1D4ED8?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/allonebd)
[![GitHub](https://img.shields.io/badge/GitHub-ratulxhasan-0F172A?style=for-the-badge&logo=github&logoColor=white)](https://github.com/ratulxhasan)

</div>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## FindOriginal কী এবং কীভাবে কাজ করে?

**FindOriginal** হলো **Android (Termux)** ও **Linux**-এর জন্য তৈরি একদম সহজ ও ফ্রি একটি টুলস—যা চালানোর জন্য কোনো VPS বা পেইড সার্ভার লাগে না।

যেকোনো অনুমোদিত `.m3u` প্লেলিস্ট লিংক (বা ফোনে ডাউনলোড করা `.m3u` ফাইল) দিলে এটি:
১. প্লেলিস্টের ভেতর থাকা **প্রোমো ও অ্যাড চ্যানেলগুলো** অটোমেটিক বাদ দেয়।
২. প্রোমো ইমেজ বা লোগোহীন চ্যানেলগুলোতে **ক্লিন ডিফল্ট লোগো** বসিয়ে দেয়।
৩. প্রতিটি চ্যানেল চেক করে HTTP রিডাইরেক্ট (`301/302/307/308`) থেকে আসল প্লেয়েবল লিংক বের করে এবং ফেইল করা লিংক **৩ বার অটো রিট্রাই** করে।
৪. সবশেষে পরিচ্ছন্ন `.m3u` ফাইলটি আপনার ফোনের **Downloads** ফোল্ডারে সেভ করে (`Resolved_Playlist_YYYYMMDD_HHMMSS_xxxxxx.m3u`)—প্রতিবার ইউনিক র‍্যান্ডম নামে সেভ হওয়ায় আগের কোনো ফাইল মুছে যায় না!

<br />

<img src="./assets/workflow.svg" alt="FindOriginal Extraction Pipeline" width="100%" />

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## টুলসটি যেসব কাজ করে

| ফিচার | আপনার কী কাজে আসবে |
| :--- | :--- |
| **PHP বা কোডিং ছাড়াই চলে** | `install.sh` দিয়ে সরাসরি বাইনারি (`./findoriginal`) ইনস্টল হয়—কোনো বাড়তি সেটআপ লাগে না। |
| **শুরুতেই কাস্টম সেটিংস** | স্ক্যান শুরুর আগেই **Max Retry (`0–10`)**, **Request Delay Pacing** (`Fast/Standard/Gentle/Custom`) ও **FFmpeg মোড** বেছে নিতে পারবেন। |
| **FFmpeg ডেড-লিংক ফিল্টার** | স্ক্যান শেষ হলে চাইলে `ffmpeg` চালিয়ে প্লে হয় না এমন ডেড লিংক বাদ দিয়ে শুধু আসল প্লেয়েবল লিংকে প্লেলিস্ট তৈরি করে। |
| **প্রোমো ও অ্যাড ফিল্টার** | ডেভেলপার প্রোমো বা ব্যানার চ্যানেল (`Promo`, `Official - Visit`, `/promo-tv/...`) অটোমেটিক বাদ দেয়। |
| **অটো ক্লিন লোগো** | প্রোমো ইমেজ বা ফাঁকা `tvg-logo`-র বদলে সুন্দর ডিফল্ট লোগো বসিয়ে দেয়। |
| **অফলাইন `.m3u` ফাইল সাপোর্ট** | কোনো সাইট Termux ব্লক করলে (`HTTP 403`), Chrome দিয়ে ডাউনলোড করা `.m3u` ফাইল সরাসরি প্রসেস করা যায়। |
| **র‍্যান্ডমাইজড মাল্টি-সেভ** | প্রতিবার আলাদা ইউনিক নামে সেভ হয়, তাই একসাথে যত খুশি প্লেলিস্ট **Downloads**-এ সেভ রাখতে পারবেন। |

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## একদম নতুনদের জন্য ধাপে ধাপে গাইড (Android Termux)

> [!NOTE]
> **আগে কখনো Termux ব্যবহার করেননি?** ভয়ের কিছু নেই! নিচের প্রতিটি কমান্ড এক এক করে কপি করুন, Termux-এর স্ক্রিনে আঙুল চেপে ধরে **Paste** করুন আর কিবোর্ডের **Enter** চাপুন।

### Step 1 — সঠিক Termux অ্যাপ ডাউনলোড করুন
1. **Google Play Store থেকে Termux নামাবেন না** — ওটা অনেক পুরোনো, কাজ করে না।
2. **[F-Droid](https://f-droid.org/en/packages/com.termux/)** অথবা **[GitHub Releases](https://github.com/termux/termux-app/releases)** থেকে লেটেস্ট Termux APK ইনস্টল করুন।
3. ফোনে **Termux** অ্যাপটি খুলুন।

### Step 2 — ফোনের স্টোরেজ পারমিশন দিন *(যাতে Downloads ফোল্ডারে সেভ হয়)*
নিচের কমান্ডটি লিখে **Enter** চাপুন:
```bash
termux-setup-storage
```
> স্ক্রিনে পপআপ আসলে **Allow** চাপুন।

### Step 3 — Termux আপডেট ও বেসিক টুলস ইনস্টল করুন (+ ঐচ্ছিক FFmpeg)
পুরো লাইনটি কপি করে পেস্ট করুন এবং **Enter** চাপুন:
```bash
pkg update -y && pkg upgrade -y && pkg install curl git ffmpeg -y
```
> **টিপস:** ইনস্টলের মাঝে যদি `[Y/n]` বা `(default=N)` লিখে থামে, শুধু কিবোর্ডের **Enter** চাপুন।
> *(সাথে `ffmpeg` ইনস্টল থাকলে স্ক্যান শেষে অচল/ডেড চ্যানেল বাদ দিয়ে একদম চালু লিংকের প্লেলিস্ট বানাতে পারবেন।)*

### Step 4 — FindOriginal ডাউনলোড ও ইনস্টল করুন
নিচের কমান্ডগুলো একে একে দিন:
```bash
git clone https://github.com/ratulxhasan/Findoriginal.git
cd Findoriginal
bash install.sh
```
শেষ হলে স্ক্রিনে `[SUCCESS] Installed ./findoriginal` দেখাবে।

*(চাইলে মাত্র ১ লাইনে সরাসরি ইনস্টল করতে পারেন: `curl -fsSL https://raw.githubusercontent.com/ratulxhasan/Findoriginal/main/install.sh | bash`)*

---

### Step 5 — যেভাবে ব্যবহার করবেন (৩টি সহজ উপায়)

> [!TIP]
> কাজ শুরু করার আগে নিশ্চিত করুন আপনি `Findoriginal` ফোল্ডারের ভেতরে আছেন (`cd ~/Findoriginal`)।

#### উপায় ১ — সাধারণ মোড *(নতুনদের জন্য সবচেয়ে সহজ)*
শুধু নিচের কমান্ডটি লিখে **Enter** চাপুন:
```bash
./findoriginal
```
কাজ শুরু হওয়ার আগেই স্ক্রিনে পছন্দ বেছে নেওয়ার অপশন আসবে *(না বদলাতে চাইলে শুধু **Enter** চাপলেই ডিফল্ট নেবে)*:
1. **`Playlist URL or local .m3u file path:`** → আপনার `.m3u` লিংক বা ডাউনলোড করা ফাইলের পাথ দিন।
2. **`Optional Referer:`** → কিছু না লিখে **Enter** চাপুন (অটো-ডিটেক্ট হবে)।
3. **`Max Retry Rounds (0-10):`** → ফেইল হওয়া লিংক কতবার রিট্রাই করবে লিখুন (ডিফল্ট `3`)।
4. **`Request Delay Pacing:`** → `1) Fast (0.3s-0.8s)`, `2) Standard (1.5s-3.5s)`, `3) Gentle (2.5s-4.5s)` অথবা `4) Custom` বেছে কাস্টম সেকেন্ড দিন (যেমন `0.5-1.5`)।
5. **`FFmpeg Dead-Link Verification:`** → `1) Off`, `2) Auto` (স্ক্যান শেষে অটো FFmpeg চলবে), অথবা `3) Ask` (স্ক্যান শেষে `[y/N]` জিজ্ঞেস করে ডেড লিংক বাদ দিয়ে শুধু আসল চালু লিংক দিয়ে `.m3u` বানাবে)।

এরপর একটু অপেক্ষা করুন—স্ক্রিনেই প্রতিটি চ্যানেল চেক ও FFmpeg ভেরিফিকেশন দেখা যাবে!

#### উপায় ২ — এক লাইনে সরাসরি লিংক ও ফ্ল্যাগ দিয়ে
```bash
./findoriginal "https://example.com/playlist.m3u" --retries=3 --delay=0.5-1.5 --ffmpeg=auto
```

#### উপায় ৩ — ডাউনলোড করা `.m3u` ফাইল দিয়ে *(কোনো সাইট `HTTP 403` দিলে ব্যবহার করুন)*
অনেক ওয়েবসাইট টার্মিনাল থেকে লিংক ডাউনলোড ব্লক করে, শুধু **Chrome**-এ কাজ করে। সেক্ষেত্রে:
1. আপনার **Chrome** ব্রাউজার দিয়ে লিংকটি খুলে `.m3u` ফাইলটি ফোনের **Downloads** ফোল্ডারে ডাউনলোড করুন।
2. ফাইলের নাম দেখে নিন (যেমন: `myplaylist.m3u`)।
3. Termux-এ চালান:
   ```bash
   ./findoriginal /sdcard/Download/myplaylist.m3u
   ```

---

### Step 6 — সেভ হওয়া প্লেলিস্ট কোথায় পাবেন ও কীভাবে চালাবেন?
কাজ শেষ হলে স্ক্রিনে এমন `[SAVED]` দেখাবে:
```text
[SAVED] /data/data/com.termux/files/home/Findoriginal/Resolved_Playlist_20261209_093510_a7f3c9.m3u
[SAVED] /sdcard/Download/Resolved_Playlist_20261209_093510_a7f3c9.m3u
```
- ফোনের **Files / File Manager → Downloads** ফোল্ডারে যান।
- `Resolved_Playlist_...m3u` ফাইলটি **VLC**, **OTT Navigator**, **TiviMate** বা **Televizo** দিয়ে ওপেন করে চালান!
- প্রতিবার নতুন ইউনিক নামে সেভ হওয়ায় আপনার আগের কোনো ফাইল নষ্ট হবে না।

---

### Step 7 — আপডেট করবেন যেভাবে
নতুন আপডেট আসলে লিখুন:
```bash
cd ~/Findoriginal
git pull && bash install.sh
```

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## কমন সমস্যার সমাধান (Troubleshooting)

<details>
<summary><b>১. <code>Permission denied</code> এরর দেখালে</b></summary>

```bash
chmod +x findoriginal
./findoriginal
```

</details>

<details>
<summary><b>২. <code>HTTP 403: Access Denied</code> বা <code>Invalid or Expired Playlist Signature</code> আসলে</b></summary>

- **মেয়াদ শেষ:** `?s=...` যুক্ত লিংকের মেয়াদ দ্রুত শেষ হয়—নতুন লিংক নিয়ে সাথে সাথে চালান।
- **সার্ভার Termux ব্লক করলে:** Chrome দিয়ে `.m3u` ফাইল ডাউনলোড করে লোকাল ফাইল মোডে চালান:
  ```bash
  ./findoriginal /sdcard/Download/your_file.m3u
  ```

</details>

<details>
<summary><b>৩. Downloads ফোল্ডারে ফাইল না পেলে</b></summary>

Termux-এ `termux-setup-storage` লিখে **Allow** দিন, তারপর আবার `./findoriginal` চালান।

</details>

<details>
<summary><b>৪. ঐচ্ছিক: যদি PHP ভার্সন (`index.php`) ব্যবহার করেন</b></summary>

- প্যাকেজ: `pkg install php curl -y`
- ডিরেক্ট CLI: `php index.php` অথবা `php index.php "https://example.com/playlist.m3u"`
- Chrome UI: `php -S 127.0.0.1:8080` → Chrome-এ খুলুন `http://127.0.0.1:8080`।

</details>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## ব্যবহারের নিয়ম ও যা যা নিষিদ্ধ

> [!CAUTION]
> **FindOriginal** ব্যবহারের আগে নিচের নিয়মগুলো অবশ্যই মেনে চলবেন।

- **বৈধ ব্যবহার:** নিজস্ব বা অনুমোদিত `.m3u` প্লেলিস্টের চ্যানেল সচল কি না চেক করা, রিডাইরেক্ট রিজলভ করা এবং অচল লিংক/প্রোমো বাদ দিয়ে পরিচ্ছন্ন `.m3u` তৈরি করা।
- **কঠোরভাবে নিষিদ্ধ:** অনুমোদন ছাড়া কপিরাইটযুক্ত টিভি চ্যানেল/পেইড স্ট্রিম এক্সট্র্যাক্ট বা শেয়ার করা, DRM/পে-ওয়াল/টোকেন বাইপাস করা, অনুমতি ছাড়া স্ক্র্যাপিং এবং বাণিজ্যিক রি-সেল সম্পূর্ণ নিষিদ্ধ।

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## অফিশিয়াল লিংকসমূহ

| প্ল্যাটফর্ম | অফিশিয়াল লিংক |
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

See [LICENSE](./LICENSE) for full terms.
