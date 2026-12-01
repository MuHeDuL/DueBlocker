# DueBlocker

A fast, lightweight, zero-dependency **Manifest V3** browser extension for **Chromium** and **Firefox / Gecko** browsers — combining YouTube Premium-style ad & Shorts removal, SponsorBlock, DeArrow, No-Autoplay media gating, soft-paywall cleanup, tracking URL stripping, and an interactive Element Zapper.

---

## Which Folder Should I Use?

Pick the folder or package that matches your browser:

| Browser | Folder (Unpacked) | Package File | Notes |
| --- | --- | --- | --- |
| **Google Chrome** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Brave** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Disable Brave Shields on YouTube to avoid double-blocking |
| **Microsoft Edge** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Vivaldi / Opera / Arc** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Load `chromium/` via Developer Mode |
| **Zen / Floorp / LibreWolf / Waterfox** | [`firefox/`](./firefox) | [`packages/dueblocker.xpi`](./packages/dueblocker.xpi) | Permanent `.xpi` install with `xpinstall.signatures.required = false` |
| **Firefox Dev / Nightly** | [`firefox/`](./firefox) | [`packages/dueblocker.xpi`](./packages/dueblocker.xpi) | Permanent `.xpi` install with `xpinstall.signatures.required = false` |
| **Firefox Stable (Release)** | [`firefox/`](./firefox) | [`packages/dueblocker.xpi`](./packages/dueblocker.xpi) | Load via `about:debugging` (temporary) or install an AMO-signed `.xpi` |

---

## Quick Start (Clone & Install)

### Step 1: Download or Clone This Repository
```bash
git clone https://github.com/MuHeDuL/custom_blocker.git
cd custom_blocker
```
*(Or click **Code → Download ZIP** on GitHub and extract it.)*

---

### Step 2A: Install on Chrome / Brave / Edge / Vivaldi / Opera
1. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
2. Turn ON **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the **`chromium/`** folder inside `custom_blocker/`.
5. Pin **DueBlocker** to your toolbar and refresh any open tabs.

> **Brave Users:** On YouTube, turn **off** Brave Shields (click the lion icon in the address bar) if you use DueBlocker's YouTube Ad Blocker, so two adblockers don't conflict and trigger YouTube's *"Experiencing interruptions?"* delay.

---

### Step 2B: Install on Zen / Floorp / LibreWolf / Waterfox / Firefox Dev / Nightly
1. Open a new tab and go to `about:config`.
2. Search for `xpinstall.signatures.required` and double-click it to set it to **`false`**.
3. Open `about:addons` → click the **Gear icon** → **Install Add-on From File...**
4. Select **`packages/dueblocker.xpi`** (or drag-and-drop `packages/dueblocker.xpi` directly into the browser window).
5. Click **Add**, then open `about:addons` → **DueBlocker** → **Permissions** and make sure **"Access your data for all websites"** is enabled.

### Step 2C: Install on Standard Firefox Release
- **Temporary testing:** Go to `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on...** → select `firefox/manifest.json` (or `packages/dueblocker.xpi`).
- **Permanent install on standard Firefox:** Upload `packages/dueblocker.xpi` to [addons.mozilla.org](https://addons.mozilla.org/) (AMO) under **Unlisted** (free) to receive a Mozilla-signed `.xpi` that installs permanently for anyone with one click.

---

## How to Use

Click the **DueBlocker** icon in your browser toolbar at any time to control everything:

- **Master Switch (top-right):** Instantly pause or resume the entire extension.
- **Pause Site:** Disable all features on the current website only.
- **Allow Play:** Allow media autoplay on the current website while keeping No-Autoplay active everywhere else.
- **Zap Element:** Click this button (or right-click anywhere on a page → **Zap Element (DueBlocker)**), hover over any annoying banner/box/sidebar, press `↑` to expand to its parent container, and click to permanently hide it on that site.
- **Individual Toggles:**
  - **YouTube Ad Blocker:** Prunes player & feed ad data (`MAIN` world) before playback and prevents blank ad slots on the Home feed.
  - **Shorts Blocker + Redirect `/shorts/` to Watch:** Hides all Shorts UI and converts `/shorts/<id>` links into the normal video player.
  - **Tube Cleaner:** Hides YouTube promo banners, merch/ticket shelves, and clarification panels.
  - **Player Cleaner:** Hides endscreen cards, watermarks, info cards, paid-promo overlays, and ambient glow.
  - **SponsorBlock:** Auto-skips creator sponsor segments, intros, outros, and interaction reminders using SHA-256 prefix lookup, with a one-click **Undo** toast.
  - **DeArrow:** Replaces clickbait YouTube titles and thumbnails (hover any title to see the original).
  - **No-Autoplay Gate:** Stops `<video>` and `<audio>` from autoplaying until you click or press Space/`k`.
  - **Paywall & Nag Cleaner:** Removes common soft-paywall overlays and scroll locks.
  - **Tracking URL Cleaner & GPC:** Strips `utm_*`, `fbclid`, `gclid`, YouTube `si`/`pp`, and sends `Sec-GPC: 1`.
- **Advanced:** Opens the full settings page to hide YouTube Comments / Related sidebar / Home feed, pick SponsorBlock categories, edit paused domains, manage Element Zapper rules, and Export/Import JSON settings.

---

## Folder Overview

```text
custom_blocker/
├── chromium/                       # Ready-to-load extension for Chrome, Brave, Edge, Vivaldi, Opera
├── firefox/                        # Ready-to-load extension for Firefox, Zen, Floorp, LibreWolf, Waterfox
├── packages/
│   ├── dueblocker.xpi              # Packaged Firefox / Gecko add-on (AMO-ready manifest)
│   └── dueblocker-chromium.zip     # Packaged Chromium extension
├── src/                            # Shared source files
│   ├── manifest.base.json
│   ├── background.js
│   ├── shared/config.js
│   ├── scripts/
│   │   ├── youtube-adblock-main.js
│   │   ├── youtube-suite.js
│   │   ├── no-autoplay-gate.js
│   │   ├── no-autoplay-controller.js
│   │   ├── site-cleaner.js
│   │   └── gpc.js
│   ├── popup/
│   ├── options/
│   └── icons/
├── build.py                        # Rebuilds chromium/, firefox/, and packages/ from src/
├── PRIVACY.md
└── README.md
```

---

## For Developers (Modifying & Rebuilding)

Edit files inside **`src/`** (not inside `chromium/` or `firefox/` directly), then rebuild all browser folders and packages using Python 3:

```bash
python3 build.py
```

This regenerates `firefox/`, `chromium/`, `packages/dueblocker.xpi`, and `packages/dueblocker-chromium.zip`.

---

## Privacy & Credits

- **Privacy:** Zero telemetry or tracking. All settings stay locally in browser storage; SponsorBlock/DeArrow queries use 4-character SHA-256 hash prefixes (`k`-anonymity). See [PRIVACY.md](./PRIVACY.md).
- **Credits:**
  - `no-autoplay-gate.js` adapted from **wBlock** (`wBlock Scripts`).
  - Sponsor & branding data powered by [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/).
