<div align="center">

<img src="./assets/banner.svg" alt="FindOriginal — M3U Stream Validator & Redirect Resolver" width="100%" />

<br /><br />

**ভাষা:** [English](./README.md) · **বাংলা**

<br />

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

## FindOriginal কী এবং কোন কাজের জন্য?

কোনো VPS বা পেইড হোস্টিং ছাড়াই সরাসরি আপনার Android ফোনের **Termux** (`index.php`) অথবা পিসিতে (**Node.js / React**) যেকোনো অনুমোদিত `.m3u` প্লেলিস্টের লিংক যাচাই করা, HTTP রিডাইরেক্ট (`301/302/307/308`) ট্রেস করে অরিজিনাল স্ট্রিম লিংক রিকভার করা এবং অচল চ্যানেল বাদ দিয়ে একদম ফ্রেশ `Resolved_Playlist.m3u` ফাইল তৈরি করার জন্য **FindOriginal** তৈরি করা হয়েছে।

<br />

<img src="./assets/workflow.svg" alt="FindOriginal Extraction Pipeline" width="100%" />

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## টুলসটি যেসব কাজ করে

| ফিচার | বিবরণ |
| :--- | :--- |
| **Direct Termux CLI Mode** | লোকালহোস্ট বা ব্রাউজার ছাড়াই সরাসরি টার্মিনাল থেকে `php index.php` রান করা যায়। |
| **Smart Redirect Resolver** | প্রতিটি চ্যানেলের `Location` হেডার ও `2xx` স্ট্যাটাস যাচাই করে আসল প্লেয়েবল লিংক বের করে। |
| **3-Pass Auto Retry Engine** | প্রথম ধাপে ফেইল করা লিংকগুলো আলাদা করে অটোমেটিক ৩ বার রিট্রাই করে রিকভার করে। |
| **Promo & Ad Channel Filter** | প্লেলিস্টের ভেতর থাকা ডেভেলপার প্রোমো বা অ্যাড চ্যানেল অটোমেটিক বাদ দেয়। |
| **Clean Default Logo** | প্রোমো ইমেজ বা লোগোহীন চ্যানেলগুলোতে অটোমেটিক ক্লিন ডিফল্ট `tvg-logo` সেট করে দেয়। |
| **Offline `.m3u` File Support** | কোনো সার্ভার Termux ব্লক করলে (`HTTP 403`) Chrome দিয়ে ডাউনলোড করা `.m3u` ফাইল সরাসরি প্রসেস করা যায়। |
| **Auto Save to Downloads** | কাজ শেষে `Resolved_Playlist.m3u` আপনার ফোল্ডারে ও `/sdcard/Download/`-এ অটোমেটিক সেভ হয়ে যায়। |

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## নতুনদের জন্য Termux সেটআপ গাইড (Step-by-Step)

> [!NOTE]
> **একদম নতুন?** কোডিং জানার কোনো প্রয়োজন নেই। নিচের প্রতিটি কমান্ড এক এক করে কপি করে Termux-এ পেস্ট করুন আর **Enter** চাপুন।

### Step 1 — সঠিক Termux অ্যাপ ডাউনলোড করুন
1. **Google Play Store থেকে Termux ইনস্টল করবেন না** (ওটা অনেক পুরোনো ভার্সন, প্যাকেজ ইনস্টলে এরর আসে)।
2. **[F-Droid](https://f-droid.org/en/packages/com.termux/)** অথবা **[GitHub Releases](https://github.com/termux/termux-app/releases)** থেকে লেটেস্ট Termux APK ডাউনলোড করে ইনস্টল করুন।
3. ফোনে **Termux** ওপেন করুন।

### Step 2 — ফোনের স্টোরেজ পারমিশন দিন *(যাতে ডাউনলোড ফোল্ডারে সেভ হয়)*
```bash
termux-setup-storage
```
> স্ক্রিনে পারমিশন চাইলে **Allow** চাপুন।

### Step 3 — Termux আপডেট ও দরকারি প্যাকেজ ইনস্টল করুন
```bash
pkg update -y && pkg upgrade -y && pkg install git php curl nano -y
```
> **টিপস:** ইনস্টলের মাঝে `[Y/n]` বা `(default=N)` লিখে থামলে শুধু **Enter** চাপুন।

### Step 4 — PHP ও Git ঠিকমতো ইনস্টল হয়েছে কি না চেক করুন
```bash
php -v && git --version
```

### Step 5 — GitHub থেকে প্রজেক্ট ডাউনলোড করুন
```bash
git clone https://github.com/ratulxhasan/Findoriginal.git
cd Findoriginal
ls -la
```

---

### Step 6 — টুলসটি চালানোর উপায় (যেকোনো ১টি বেছে নিন)

#### অপশন A — সরাসরি Termux টার্মিনালে চালান *(সবচেয়ে সহজ · Chrome লাগবে না)*

**১. সাধারণ মোড:**
```bash
php index.php
```
- `.m3u` লিংক বা লোকাল ফাইল পাথ পেস্ট করে **Enter** চাপুন।
- `Optional Referer` চাইলে শুধু **Enter** চাপুন।

**২. এক লাইনে সরাসরি URL দিয়ে:**
```bash
php index.php "https://example.com/playlist.m3u"
```

**৩. ডাউনলোড করা লোকাল `.m3u` ফাইল দিয়ে:**
```bash
php index.php /sdcard/Download/playlist.m3u
```

কাজ শেষে ফাইল সেভ হবে: `~/Findoriginal/Resolved_Playlist.m3u` এবং `/sdcard/Download/Resolved_Playlist.m3u`।

---

#### অপশন B — Chrome ব্রাউজারে Localhost UI দিয়ে চালান *(ঐচ্ছিক)*
```bash
php -S 127.0.0.1:8080
```
Chrome-এ খুলুন: `http://127.0.0.1:8080`। বন্ধ করতে Termux-এ **`CTRL + C`** চাপুন।

---

### Step 7 — আপডেট করতে
```bash
cd ~/Findoriginal
git pull
```

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## কমন এরর ও সমাধান (Troubleshooting)

<details>
<summary><b>1. <code>library "libicuio.so.79" not found</code> এরর আসলে</b></summary>

```bash
pkg update -y && pkg upgrade -y && pkg reinstall libicu php -y
```
কাজ না হলে `termux-change-repo` দিয়ে মিরর বদলে আবার চালান।

</details>

<details>
<summary><b>2. <code>HTTP 403: Access Denied</code> বা <code>Invalid or Expired Playlist Signature</code> আসলে</b></summary>

সোর্স সাইট থেকে ফ্রেশ লিংক নিন; আর সাইট Termux ব্লক করলে Chrome দিয়ে `.m3u` ডাউনলোড করে চালান:
```bash
php index.php /sdcard/Download/your_playlist.m3u
```

</details>

<br />
<img src="./assets/divider.svg" alt="" width="100%" />

## ব্যবহারের নিয়ম ও যা যা নিষিদ্ধ

> [!CAUTION]
> **FindOriginal** ব্যবহারের আগে নিচের নিয়মগুলো অবশ্যই মেনে চলবেন।

- **বৈধ ব্যবহার:** আপনার নিজস্ব বা অনুমোদিত `.m3u` প্লেলিস্টের চ্যানেল ভ্যালিডেট ও অচল লিংক বাদ দিয়ে পরিচ্ছন্ন `.m3u` তৈরি করা।
- **কঠোরভাবে নিষিদ্ধ:** পাইরেটেড/কপিরাইটযুক্ত চ্যানেল স্ট্রিমিং, DRM বা পে-ওয়াল বাইপাস, অনুমতি ছাড়া অন্যের সোর্স স্ক্র্যাপিং এবং বাণিজ্যিক রিডিস্ট্রিবিউশন সম্পূর্ণ নিষিদ্ধ।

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
