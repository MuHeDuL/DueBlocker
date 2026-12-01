# DueBlocker

**Official Repository:** [https://github.com/MuHeDuL/DueBlocker](https://github.com/MuHeDuL/DueBlocker)

A fast, lightweight, zero-dependency **Manifest V3** browser extension for **Chromium**, **Firefox / Gecko**, and **Safari** — combining a **787-rule native DNR Web & Search Ad Blocker**, YouTube Premium-style ad & Shorts removal, **Return YouTube Dislike**, **SponsorBlock**, **DeArrow**, **Facebook Sponsored/Reels/Right-Rail ad blocking**, **Bypass Paywalls Clean**, optional No-Autoplay media gating, tracking URL stripping, Global Privacy Control (`Sec-GPC: 1`), and an interactive Element Zapper.

---

## Which Folder Should I Use?

Pick the folder or package that matches your browser:

| Browser | Folder (Unpacked) | Package File | Notes |
| --- | --- | --- | --- |
| **Google Chrome** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Brave** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Disable Brave Shields on YouTube to avoid double-blocking |
| **Microsoft Edge** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Vivaldi / Opera / Arc** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Firefox / Zen / Floorp / LibreWolf** | [`firefox/`](./firefox) | [`packages/dueblocker-signed.xpi`](./packages/dueblocker-signed.xpi) | Mozilla-signed `v1.0.0` (1-click install); latest `v1.3.0` in `packages/dueblocker.xpi` |
| **Safari (macOS / iOS)** | [`safari/`](./safari) | [`packages/dueblocker-safari.zip`](./packages/dueblocker-safari.zip) | Convert with Xcode on macOS — see [SAFARI_SETUP.md](./SAFARI_SETUP.md) |

---

## Quick Start (Clone & Install)

### Step 1: Download or Clone This Repository
```bash
git clone https://github.com/MuHeDuL/DueBlocker.git
cd DueBlocker
```
*(Or click **Code → Download ZIP** on [GitHub](https://github.com/MuHeDuL/DueBlocker) and extract it.)*

---

### Step 2A: Install on Chrome / Brave / Edge / Vivaldi / Opera
1. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
2. Turn ON **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the **`chromium/`** folder inside `DueBlocker/`.
5. Pin **DueBlocker** to your toolbar and refresh any open tabs.

> **Brave Users:** On YouTube, turn **off** Brave Shields (click the lion icon in the address bar) if you use DueBlocker's YouTube Ad Blocker, so two adblockers don't conflict and trigger YouTube's *"Experiencing interruptions?"* delay.

---

### Step 2B: Install on Firefox / Zen / Floorp / LibreWolf / Waterfox
- **Latest `v1.3.0` (with Universal Web & Google Search Ad Blocker, NYTimes/The Athletic & Facebook Ad Blocker, Return YouTube Dislike, Bypass Paywalls Clean & Autoplay ON by default):**
  - On **Zen, Floorp, LibreWolf, Waterfox, Firefox Dev / Nightly:** set `xpinstall.signatures.required` = `false` in `about:config`, then install **`packages/dueblocker.xpi`** from `about:addons` → Gear icon → *Install Add-on From File...*
  - On **Standard Firefox Release:** load **`firefox/manifest.json`** via `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on...* (until `v1.3.0` is signed on AMO).
- **Signed `v1.0.0` (1-click permanent install on Standard Firefox Release):**
  - Install **`packages/dueblocker-signed.xpi`** from `about:addons` → Gear icon → *Install Add-on From File...* (no `about:config` needed).
- Make sure **"Access your data for all websites"** is enabled under `about:addons` → **DueBlocker** → **Permissions**.

---

### Step 2C: Build & Run on Safari (macOS / iOS)
Follow the step-by-step Xcode conversion guide in **[SAFARI_SETUP.md](./SAFARI_SETUP.md)** using the pre-configured [`safari/`](./safari) folder.

---

## How to Use

Click the **DueBlocker** icon in your browser toolbar at any time to control everything:

- **Master Switch (top-right):** Instantly pause or resume the entire extension (including static DNR rulesets).
- **Pause Site:** Disable all features and inject high-priority `allow` DNR overrides on the current website only.
- **Allow Play:** Allow media autoplay on the current website when *Block Media Autoplay* is enabled.
- **Zap Element:** Click this button (or right-click anywhere on a page → **Zap Element (DueBlocker)**), hover over any annoying banner/box/sidebar, press `↑` to expand to its parent container, and click to permanently hide it on that site.
- **YouTube Suite:**
  - **YouTube Ad Blocker:** Prunes player & feed ad data (`MAIN` world) before playback without triggering DNR `"Experiencing interruptions?"` delays, and removes blank ad slots on the Home feed.
  - **Shorts Blocker + Redirect `/shorts/` to Watch:** Hides all Shorts UI and converts `/shorts/<id>` links into the normal video player.
  - **Tube & Player Cleaners:** Hides promo banners, merch shelves, endscreen cards, watermarks, and paid-promo overlays.
  - **SponsorBlock, DeArrow & Return YouTube Dislike:** Auto-skips creator sponsor segments (with **Undo** toast), cleans clickbait titles/thumbnails, and restores dislike counts via `returnyoutubedislikeapi.com`.
- **Facebook:**
  - **Facebook Ad Blocker:** Detects and hides Sponsored feed posts (via `/ads/about` disclosure signals, `/t45.1600-4/` ad creative CDN URLs, `[data-ad-rendering-role="cta-"]` external CTA links, and multi-locale "Sponsored" / "Ad" / "প্রায়োজিত" header labels), Right-Rail `<section>` Sponsored cards, and Reels ads without touching organic News Feed posts.
  - **Hide Suggested & Reels Cards:** Optional toggle to clean "Suggested for you" and Reels feed cards.
- **Web & Privacy:**
  - **Web & Search Ad Blocker:** Native MV3 `declarativeNetRequest` (787 cross-browser rules covering ad networks, Amazon S3 ad buckets, telemetry/RUM/OEM trackers, CMP cookie nags, and crypto miners) plus cosmetic cleanup for Google Search, Bing, DuckDuckGo, Yahoo Search, NYTimes, The Athletic, Variety, Prothom Alo, and empty `"Advertisement"` / `data-lang="বিজ্ঞাপন"` ad wrappers.
  - **Block Media Autoplay:** Off by default so videos play normally everywhere; toggle ON anytime to block unwanted media autoplay until you click or press Space/`k`.
  - **Paywall & Nag Cleaner:** Removes common soft-paywall overlays and scroll locks.
  - **Bypass Paywalls Clean:** Site-specific article/paywall bypass module (`bpc-paywall.js`) with its own ON/OFF toggle.
  - **Tracking URL Cleaner & GPC:** Strips `utm_*`, `fbclid`, `gclid`, YouTube `si`/`pp`, Spotify `si`, and sends `Sec-GPC: 1`.
- **Live Counters & Advanced Settings:** Footer displays live `YT`, `Web`, `FB`, and `Shorts` blocked counts; **Advanced** opens the full settings page to hide YouTube Comments / Related sidebar / Home feed, hide Facebook Reels links, pick SponsorBlock categories, edit paused domains, manage Element Zapper rules, and Export/Import JSON settings.

---

## Folder Overview

```text
DueBlocker/
├── chromium/                       # Ready-to-load extension for Chrome, Brave, Edge, Vivaldi, Opera
├── firefox/                        # Ready-to-load extension for Firefox, Zen, Floorp, LibreWolf, Waterfox
├── safari/                         # Safari WebExtension build ready for Xcode converter
├── packages/
│   ├── dueblocker-signed.xpi       # Official Mozilla-signed Firefox add-on (v1.0.0, 1-click install)
│   ├── dueblocker.xpi              # Latest Firefox / AMO upload build generated by build.py (v1.3.0)
│   ├── dueblocker-chromium.zip     # Latest Chromium zip (v1.3.0)
│   └── dueblocker-safari.zip       # Latest Safari zip (v1.3.0)
├── src/                            # Shared source files
│   ├── manifest.base.json
│   ├── background.js
│   ├── rules/adblock_rules.json    # Universal MV3 DNR ad & tracker ruleset
│   ├── shared/config.js
│   ├── scripts/
│   │   ├── youtube-adblock-main.js
│   │   ├── youtube-suite.js
│   │   ├── facebook-suite.js
│   │   ├── bpc-paywall.js
│   │   ├── no-autoplay-gate.js
│   │   ├── no-autoplay-controller.js
│   │   ├── site-cleaner.js
│   │   └── gpc.js
│   ├── popup/
│   ├── options/
│   └── icons/
├── build.py                        # Rebuilds chromium/, firefox/, safari/, and packages/ from src/
├── CHANGELOG.md                    # Full release history (v1.0.0 – v1.3.0)
├── SAFARI_SETUP.md                 # macOS / iOS Xcode conversion & Safari install guide
├── PRIVACY.md
└── README.md
```

---

## For Developers (Modifying & Rebuilding)

Edit files inside **`src/`** (not inside `chromium/`, `firefox/`, or `safari/` directly), then rebuild all browser folders and packages using Python 3:

```bash
python3 build.py
```

---

## Changelog

See **[CHANGELOG.md](./CHANGELOG.md)** for full release notes.

- **`v1.3.0` (Latest):** Added **Universal Web & Search Ad Blocker** (787 cross-browser MV3 DNR network rules covering ads, S3 buckets, CMPs, video ads, telemetry, attribution & miners + Google/Bing/DDG/Yahoo Search sponsored removal + NYTimes/The Athletic/Variety/Prothom Alo/Facebook ad-creative & fast feed fixes + per-site Pause DNR allow rules).
- **`v1.2.1`:** Fixed Facebook Sponsored/`Ad` feed card detection (even without `[role="article"]`), Right-Rail `<section>` Sponsored blocking, and Reels ads without breaking organic feed loading.
- **`v1.2.0`:** Added **Return YouTube Dislike** (`youtubeRyd`) and **Bypass Paywalls Clean** (`bpc-paywall.js`) toggles; kept News Feed pagination intact.
- **`v1.1.0` – `v1.1.1`:** Added **Facebook Ad Blocker**, visual bounding-box "Sponsored" reconstruction, **Safari** WebExtension build, and set **Autoplay ON** by default.
- **`v1.0.0`:** Initial Mozilla-signed Firefox release (`packages/dueblocker-signed.xpi`).

---

## Privacy & Credits

- **Privacy:** Zero telemetry or tracking. All settings stay locally in browser storage; optional SponsorBlock/DeArrow queries use 4-character SHA-256 hash prefixes (`k`-anonymity), and Return YouTube Dislike queries only the current video ID when enabled. See [PRIVACY.md](./PRIVACY.md).
- **Credits:**
  - `no-autoplay-gate.js` adapted from **wBlock** (`wBlock Scripts`).
  - `bpc-paywall.js` adapted from **Bypass Paywalls Clean**.
  - Dislike counts powered by [Return YouTube Dislike](https://returnyoutubedislikeapi.com/).
  - Sponsor & branding data powered by [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/).
