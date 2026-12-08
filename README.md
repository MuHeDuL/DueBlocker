# DueBlocker (`v2.5.2`)

**Official Repository:** [https://github.com/MuHeDuL/DueBlocker](https://github.com/MuHeDuL/DueBlocker)

A fast, lightweight, zero-dependency **Manifest V3** browser extension (**`v2.5.2`**) for **Chromium**, **Firefox / Gecko**, and **Safari** — uniting **30,000 Built-In Offline DNR Rules**, **Malwarebytes-style Search Engine Safety Checkmarks**, **Live Network Logger with 1-Click Block/Allow**, **Anti-Fingerprinting Shield**, **Hover Link Unshortener & Safety Preview**, **Auto Cookie Banner Reject & Tab-Close Cleaner**, **uBlock Origin Categorized Filter Catalog**, **Sandboxed `.user.js` Userscripts Manager & `GM_*` Engine**, **Popunder, Click-Lock & Ad-Redirect Shield**, **Self-Learning Adaptive Engine + 200,000 Background Threat Cache**, **Full Bypass Paywalls Clean v4.4.9.2**, **YouTube / Facebook / X / Reddit / Instagram / Spotify Suites**, **Telegram Web Pro Downloader (Bulk ZIP Export, Restricted Documents/PDF/APK, Mixed Albums, Spoiler Auto-Reveal & Share)**, **Universal Login & Blur Unlocker**, and **Element Zapper**.

---

## Which Folder or Package Should I Use? (`v2.5.2` / `v2.5.2.100`)

Pick the unpacked folder or package that matches your browser:

| Browser | Folder (Unpacked) | Package File | Notes |
| --- | --- | --- | --- |
| **Google Chrome** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Full Edition (`v2.5.2`) — Load `chromium/` via Developer Mode |
| **Brave** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Full Edition (`v2.5.2`) — Turn off Brave Shields on YouTube to avoid double-blocking |
| **Microsoft Edge / Vivaldi / Opera / Arc** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | Full Edition (`v2.5.2`) — Load `chromium/` via Developer Mode |
| **Firefox / Android Firefox (AMO Store Edition)** | [`firefox-store/`](./firefox-store) | [`packages/dueblocker-firefox-store.xpi`](./packages/dueblocker-firefox-store.xpi) | **Store Edition (`v2.5.2.100`, Gecko ID `dueblocker-store@muhedul.dev`)** — Built for `addons.mozilla.org` public listing (Android & Desktop); omits BPC paywall & remote `userScripts` while preserving all Security, Adblock, uBO Filters, Logger, Search Guard, YT/FB/Social/Spotify & Telegram Pro tools |
| **Firefox / Zen / Floorp / LibreWolf / Waterfox (Full Edition)** | [`firefox/`](./firefox) | [`packages/dueblocker-signed.xpi`](./packages/dueblocker-signed.xpi) | Full GitHub Edition (`firefox/` unpacked `v2.5.2`; `packages/dueblocker-signed.xpi` is `v2.5.1` Mozilla-signed permanent install via `about:addons` → ⚙ → *Install Add-on From File...*) |
| **Safari (macOS / iOS)** | [`safari/`](./safari) | [`packages/dueblocker-safari.zip`](./packages/dueblocker-safari.zip) | Full Edition (`v2.5.2`) — Convert with Xcode on macOS; see [SAFARI_SETUP.md](./SAFARI_SETUP.md) |

---

## Quick Start (Clone & Install)

### Step 1: Download or Clone This Repository
```bash
git clone https://github.com/MuHeDuL/DueBlocker.git
cd DueBlocker
```
*(Or click **Code → Download ZIP** on [GitHub](https://github.com/MuHeDuL/DueBlocker) and extract it.)*

---

### Step 2A: Install on Chrome / Brave / Edge / Vivaldi / Opera / Arc
1. Open your browser's extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
2. Turn **ON** **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the **`chromium/`** folder inside `DueBlocker/`.
5. Pin **DueBlocker** to your toolbar and refresh any open tabs.

> **Brave Users:** On YouTube, turn **off** Brave Shields (click the lion icon in the address bar) when using DueBlocker's YouTube Ad Blocker so two adblockers do not conflict.

---

### Step 2B: Install on Firefox Desktop & Android (Mozilla-Signed Full Edition & AMO Store Edition)
- **Mozilla-Signed Full Edition (`v2.5.1`, Permanent Install on Desktop / Zen / Floorp / LibreWolf / Waterfox):**
  1. Download **[`packages/dueblocker-signed.xpi`](./packages/dueblocker-signed.xpi)** (`v2.5.1`, Mozilla-signed, full feature suite including BPC & Userscripts).
  2. Open `about:addons` → Gear icon (⚙) → **Install Add-on From File...** → select **`packages/dueblocker-signed.xpi`**.
  3. Under `about:addons` → **DueBlocker** → **Permissions**, make sure **"Access your data for all websites"** is enabled.
- **AMO Public Store Edition (`v2.5.2.100`, Firefox Desktop & Android):**
  - Built into **`firefox-store/`** ([`packages/dueblocker-firefox-store.xpi`](./packages/dueblocker-firefox-store.xpi), Gecko ID `dueblocker-store@muhedul.dev`) specifically for `addons.mozilla.org` (AMO) public listing so you can search and install DueBlocker directly on **Firefox for Android** and Desktop without custom collections or `xpinstall.signatures.required`.
- **Developer Unpacked Load (for local edits in `src/`):**
  1. Open `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on...** and select **`firefox/manifest.json`**.

---

### Step 2C: Build & Run on Safari (macOS / iOS)
Follow the Xcode conversion guide in **[SAFARI_SETUP.md](./SAFARI_SETUP.md)** using the pre-configured [`safari/`](./safari) folder.

---

## How to Use DueBlocker (Step-by-Step User Guide)

Once installed, almost everything (**30,000 Ad/Malware/Scam DNR rules**, **Search Engine Checkmarks**, **YouTube/Facebook/Spotify Adblock**, **Telegram Web Saver**, **Popunder Shield**, **Auto Cookie Reject**, and **Paywall Bypass**) works automatically out of the box. Below is how to use and customize every tool:

### 1. Daily Controls (Toolbar Popup)
Click the **DueBlocker** icon in your browser toolbar anytime:
- **Master Switch (top-right):** Pause or resume the entire extension globally (including all DNR rules and shields).
- **Pause Site / Resume Site:** Disable DueBlocker only on the website you are currently viewing (adds a high-priority DNR `allow` override).
- **Allow Play / Block Play:** Toggle whether media autoplay is allowed on the current domain when *Block Media Autoplay* is turned ON.
- **Zap Element (or Right-Click → *Zap Element (DueBlocker)*):** Hover over any annoying banner, sticky popup, or sidebar box on any site, press **`↑`** to widen selection to its parent wrapper, and click to hide it permanently on that domain.
- **Quick Toggles:** Enable or disable individual shields directly inside the scrollable list.
- **`Logger` (bottom-right):** Opens the **Live Network & Shield Logger** directly (`options.html#tab=logger`).
- **`Advanced` (bottom-right):** Opens the full **Control Center** dashboard.

### 2. Using the Control Center (`Advanced`)
- **Overview & Hub (Default View):** Shows live blocked statistics across all engines, 1-click **Quick Profiles** (**Recommended**, **Strict Focus Mode**, **Minimal Ads-Only**), and 6 **Quick Jump Cards** with live Active/Paused indicators.
- **Global Search (`/`):** Press `/` anywhere in Control Center to search across every toggle, domain allowlist, Zapper selector, filter list, and userscript.
- **Sidebar Categories:** Switch cleanly between **General**, **Protection**, **Platforms**, **Customization**, and **System** (your last visited tab is remembered automatically).
- **Backup & Reset:** Export everything (toggles, allowlists, SponsorBlock picks, Zapper rules, Custom Filter Lists, Userscripts, and BPC custom sites) to one portable `.json` file or restore/reset to defaults.

### 3. Using Telegram Web Pro Downloader (`web.telegram.org`)
Works on both **Telegram Web K** (`/k/`) and **Telegram Web A** (`/a/`), including saving-restricted private groups & channels:
- **Single Photo, Video, Voice, Audio or Message:** Hover any message bubble (or open fullscreen Media Viewer) and click **`⬇ Save`** to download or **`↗ Share`** / **`Copy`** to share via browser share sheet or clipboard.
- **Mixed JPG + Video Albums (`⬇ All (N)`):** On grouped album messages, click **`⬇ All (N)`** once — DueBlocker saves all photos and automatically opens/captures unbuffered video streams one by one.
- **Restricted PDF / APK / ZIP Documents:** Click **`⬇ Save`** directly on any document card; DueBlocker buffers the file stream automatically and saves it with its real filename and extension.
- **Bulk Media Selection & `.zip` Export:** Use the floating bar in the bottom-left corner of Telegram Web:
  1. Click **`☑ Select`** to reveal checkboxes on chat media & files.
  2. Check the messages you want (or leave none checked to export the latest 20 visible media items).
  3. Click **`📦 Export ZIP (N)`** / **`📦 Export Chat ZIP`** to download everything cleanly inside a single `.zip` file.
- **Reveal Spoilers:** Click **`👁 Reveal Spoilers`** on the bottom-left bar to unblur all spoilers in the current chat view (or turn ON **Auto-Reveal Spoilers** in **Telegram Web** settings).
- **Copy & Right-Click:** Highlight message text normally or right-click inside restricted `.no-forwards` groups to copy text (`tgUnlockCopy`).

### 4. Using Search Guard, Link Unshortener & Network Logger
- **Search Engine Checkmarks:** Simply search normally on **Google**, **Bing**, **DuckDuckGo**, **Brave Search**, **Yahoo**, **Startpage**, or **Ecosia** — DueBlocker automatically places a green **`✓`**, amber **`⚠ Caution`**, or red **`✕ Blocked`** shield before results. Hover any badge to see the exact verification reason.
- **Hover Link Unshortener:** Hold your mouse cursor for ~0.3 seconds over any shortened link (`bit.ly`, `tinyurl.com`, `t.co`, `rb.gy`, etc.) — a floating tooltip appears above the link showing the expanded destination URL and its `✓ SAFE / ⚠ CAUTION / ✕ DANGER` verdict before you click.
- **Live Network Logger (`Network Logger` tab or Popup → `Logger`):**
  1. Browse any website, then open **Network Logger** (click **Refresh Logs** if already open).
  2. Filter by domain/keyword or select **Blocked Only** / **Allowed Only**.
  3. Click **`Block`** (`||domain^`) or **`Allow`** (`@@||domain^`) on any row to create an instant live DNR rule in **My Custom Filters**.
- **Threat Warning Page:** If a dangerous download or malicious/phishing page is intercepted, choose **Go Back to Safety**, **Allow once (this session)**, or **Do not block this site again** (manage saved exceptions anytime in **Security Shield → Security Allowlists**). You can test both screens offline via **Test Malware Warning** / **Test Scam Warning**.

### 5. Using Filter Lists, Userscripts & Paywall Bypass (BPC)
- **uBlock Catalog & Custom Filters (**`Filter Lists & Import`**):**
  1. Expand any category inside **uBlock Origin Filter Catalog** and check lists directly, OR click **Enable uBO Defaults** / **`+ Import All uBlock Lists`**.
  2. Drop `.txt`/`.list`/`.hosts`/`.json` files into the drop zone, paste any `https://` filter URL, or type custom `||domain^`, `@@allow`, or `##selector` rules inside **My Custom Filters** → click **Save & Apply Filters**.
- **Userscripts Manager (**`Userscripts`**):**
  1. Click **Enable Userscripts Engine** once to grant the optional MV3 `userScripts` permission.
  2. Drag & drop a `.user.js` file, paste a GreasyFork/SleazyFork or raw HTTPS script URL, or write one in the built-in editor and click **Save & Sync**.
- **Paywall Bypass & Cookie Cleanup (**`Paywall & Popups`** & **`Web, Ads & Privacy`**):**
  - Open **Paywall & Popups** to search/toggle any of the `400+` supported BPC sites, paste custom JSON site configs, exclude domains, or clear cookies for a specific domain in 1 click.
  - **Auto-Reject Cookie Banners** clicks *"Reject All"* automatically on consent popups; optionally enable **Tab-Close Cookie Cleaner** under *Web, Ads & Privacy* to wipe cookies from untrusted domains after closing all their tabs.

---

## Complete Feature Guide (A to Z)

### 1. Security Shield, Search Guard & Threat Intelligence
- **30,000 Built-In Offline DNR Rules (Zero Cloud Lookups):**
  - `11,000` Malware rules (`malware_rules.json`: Abuse.ch URLhaus + HaGeZi TIF Mini)
  - `11,000` Scam & Phishing rules (`scam_rules.json`: Phishing Army + HaGeZi TIF Mini)
  - `8,000` Ad & Tracker rules (`adblock_rules.json`: curated + Peter Lowe + HaGeZi Light, with safe YouTube initiator exclusions)
- **Search Engine Safety Checkmarks (`searchSafetyBadges`):**
  - Malwarebytes-style inline badges before search results across **Google Search**, **Bing**, **DuckDuckGo**, **Brave Search**, **Yahoo Search**, **Startpage**, and **Ecosia**:
    - **Green `✓`** — Clean / Verified domain
    - **Amber `⚠ Caution`** — Elevated risk, suspicious TLD, or lookalike typo signal
    - **Red `✕ Blocked`** — Threat Intel or Auto-Learned Malware/Scam domain
- **Popunder, Click-Lock & Ad-Redirect Shield (`popunderShield`):**
  - Blocks unrequested `window.open()` popunders, detached/synthetic `<a target="_blank">.click()`, `[data-openuri]` traps, transparent click-jacking overlays (top frame & embed iframes), rotating mixed-case ad-redirect URLs, and background popunder tabs while preserving legitimate auth flows (Google, Apple, Microsoft, OAuth) and checkouts.
  - Shields same-origin navigation links on ad-heavy streaming pages from JS `/home` click-hijacking and triggers a live **Redirect Alert Toast** + auto-learning.
- **Hover Link Unshortener & Safety Preview (`hoverLinkPreview`):**
  - Hovering over shortened URLs (`bit.ly`, `tinyurl.com`, `t.co`, `goo.gl`, `rb.gy`, `is.gd`, `ow.ly`, `cutt.ly`, `amzn.to`, etc.) or redirect query wrappers expands the destination hops safely (SSRF-protected against local/private IPs) and shows a live floating `✓ SAFE` / `⚠ CAUTION` / `✕ DANGER` preview tooltip before you click.
- **Zero-Compromise Download Guard, ClickFix & Formjacking Defense:**
  - Cancels and removes risky files BEFORE they touch disk (blocking double-extension masquerades like `*.pdf.exe`, dangerous scripts `.hta`/`.ps1`/`.vbs`/`.bat`, MotW-bypass disk images `.iso`/`.img`, `blob:`/`data:` droppers, and untrusted executables).
  - Blocks silent ClickFix `navigator.clipboard.writeText()` OS-shell hijacks and unencrypted/cross-origin payment/password form skimmers (`security-shield-main.js`, `security-shield.js`).
  - Full-screen Warning Page (`warning/blocked.html`) with **Go Back to Safety**, **Allow once (this session)**, and **Do not block this site again**, plus offline test triggers in Control Center.
- **Adaptive Local Learning & 200k Background Threat Sync:**
  - Tracks site trust/risk reputation strictly on-device (`dueblockerLearningV1`), auto-promotes repeat threat domains into real-time blocks (`7001`–`7060`), learns safe per-site ad selectors, and optionally syncs up to `200,000` background threat domains (`100k` malware + `100k` scam) via anonymous HTTPS `GET`.

---

### 2. Live Network & Shield Logger + 1-Click Custom Rules
- Accessible from the **Network Logger** sidebar tab in Control Center or via the **`Logger`** shortcut in the Popup footer (`options.html#tab=logger`).
- Displays real-time due-diligence logs of blocked threats, popunder/redirect intercepts, downloads, cookie cleanups, matched DNR rules (where supported by runtime), and page third-party resource domains.
- Filter by domain, source, or traffic status (**All**, **Blocked Only**, **Allowed Only**) and click **Block** (`||domain^`) or **Allow** (`@@||domain^`) on any row to write and sync live rules immediately into **My Custom Filters**.

---

### 3. Anti-Fingerprinting, Cookie Defense & Web Privacy
- **Anti-Fingerprinting Shield (`antiFingerprint`):**
  - Applies per-session lightweight noise to `Canvas` (`toDataURL`, `getImageData`) and `AudioBuffer.getChannelData`, normalizes `WebGL` vendor/renderer strings, and buckets `navigator.hardwareConcurrency` & `navigator.deviceMemory` (`8`), while automatically skipping creative/chat apps (`web.telegram.org`, `figma.com`, `canva.com`, `docs.google.com`).
- **Auto-Reject Cookie Banners (`autoCookieReject`):**
  - Automatically clicks **"Reject All / Decline All / Essential Only"** on OneTrust, Cookiebot, Didomi, Quantcast, CookieFirst, and GDPR consent dialogs without touching normal buttons, tracked under `Cookies Rejected`.
- **Tab-Close Cookie Cleaner (`tabCloseCookieClean`):**
  - Optional toggle (under *Web, Ads & Privacy*) that removes leftover cookies after all tabs for an untrusted domain close, while preserving trusted major portals, auth endpoints, and `Paused Sites`.
- **Tracking URL Cleaner & Global Privacy Control (`trackingCleaner`, `gpc`):**
  - Strips `utm_*`, `fbclid`, `gclid`, `si`, `pp`, and affiliate tracker parameters, and sends `Sec-GPC: 1`.
- **Web & Search Ad Blocker (`webAdBlocker`) + No-Autoplay (`noAutoplay`):**
  - Combines 8,000 offline DNR rules, local noop script stubs (`src/noop/empty.js` for anti-adblock scripts), search/editorial zero-gap CSS cleaners, and optional per-site media autoplay gating (**Allow Play** toggle in popup).

---

### 4. Telegram Web Pro Saver & Share (`web.telegram.org`)
Works on both **Telegram Web K** (`/k/`) and **Telegram Web A** (`/a/`), including saving-restricted private groups & channels:
- **Media Viewer & Message Save / Share (`tgMediaSaver`):**
  - Adds **`⬇ Save`** and **`↗ Share`** (or **`Copy`** for text) buttons to Media Viewer toolbars and message bubbles.
  - Streams full-length videos cleanly via `/k/stream/` & `/a/progressive/` chunked `Range` fetching (`206` loop until true EOF), bounded `MediaSource`/`SourceBuffer` capture, and `blob:` registry resolution.
  - For grouped messages containing mixed **JPG + Video** albums, **`⬇ All (N)`** downloads all photos and automatically opens/captures unbuffered video streams in 1 click.
  - Supports browser Web Share API (`navigator.share({ files })`), desktop clipboard PNG image copy (`ClipboardItem`), and multi-file export.
- **Bulk Media Selection & `.zip` Export (`tgBulkZip`):**
  - Built-in zero-dependency **CRC32 Store ZIP builder** (`buildZipBlob`) + floating **`☑ Select`** / **`📦 Export Chat ZIP`** bar at bottom-left on `web.telegram.org` to bundle selected or visible chat photos, videos, and files into one `telegram_bulk_<timestamp>.zip`.
- **Restricted Document / PDF / APK Capture:**
  - Passive `fetch` URL tracking + automated document blob/stream resolution saves files with their original `.document-name` filename & extension.
- **Spoiler Auto-Reveal & Copy/Right-Click Unlock (`tgSpoilerReveal`, `tgUnlockCopy`):**
  - **`👁 Reveal Spoilers`** button (plus optional automatic unblur toggle) reveals text & media spoilers, while `tgUnlockCopy` restores text selection, context menus, and copy in `.no-forwards` / `.no-selection` chats without breaking single-click photo/video opening.

---

### 5. YouTube, Facebook & Spotify Web Suites
- **YouTube Suite (`youtube.com`, `youtu.be`):**
  - `MAIN`-world ad pruning before playback without DNR anti-adblock stalls, fast cosmetic caching, **Shorts Blocker** + `/shorts/`-to-watch redirect, **Tube & Player Cleaner** (cards, endscreens, promos, optional focus toggles for comments/related/home feed), **SponsorBlock** (8 color-coded segment categories + Undo toast), **DeArrow** (clean titles & thumbnails), and **Return YouTube Dislike**.
- **Facebook & Social (`facebook.com`, `fb.com`):**
  - Blocks Sponsored feed cards, `/t45.1600-4/` ad creatives, Right-Rail Sponsored blocks, Reels ads, and optional Suggested/Reels clutter while keeping normal posts intact.
- **Spotify Web Player (`open.spotify.com`):**
  - Neutralizes audio/video ad-break endpoints via DNR + `MAIN`-world hooks (`spotify-adblock-main.js`), auto-mutes slipped ads (`spotify-suite.js`), and hides Premium upsell banners & modals.

---

### 6. uBlock Origin Filter Catalog, Custom Filters & Userscripts Manager
- **uBlock Origin Categorized Filter Catalog (`src/shared/ubo-catalog.js`):**
  - Searchable, grouped catalog of official uBO, EasyList, AdGuard, Cookie Notices, Social Widgets, Annoyances, Malware/URLhaus, HaGeZi Light/Multi, and Regional lists with 1-click **Enable uBO Defaults** & **`+ Import All uBlock Lists`**.
- **Custom Filter Lists & My Filters (`src/shared/filter-engine.js`):**
  - Zero-copy streaming filter parser supporting `||domain^`, `@@allow`, Hosts (`0.0.0.0`), and `##cosmetic` selectors with precompiled cosmetic caching (`dueblockerCosmeticCacheV1`), drag-and-drop `.txt`/`.hosts`/`.json` upload, and SSRF-safe HTTPS URL imports (up to `4,500` dynamic DNR rules).
- **Userscripts Manager & `GM_*` Engine (`src/shared/userscript-engine.js`):**
  - Powered by optional MV3 `userScripts` permission (Chrome, Firefox, Safari) with `.user.js` drag-drop, GreasyFork/SleazyFork auto-URL resolution, `+ Anti-AdBlocker Off` quick install, built-in metadata editor, and SSRF-hardened `GM_xmlhttpRequest`.

---

### 7. Paywall Bypass (`BPC v4.4.9.2`), Login/Blur Unlocker & Element Zapper
- **Bypass Paywalls Clean (`bpcPaywallBypass`):**
  - Integrated BPC engine (`src/bpc/`, `bpc-paywall.js`, DNR rules `5001`–`5016`) + searchable site toggle grid (`400+` sites), custom site JSON editor, domain exclusions, and 1-click site cookie cleaner.
- **Universal A–Z Login & Blur Unlocker + Nag Cleaner (`universalLoginWallBypass`, `paywallCleaner`):**
  - Removes Admiral, FundingChoices, Tinypass, Piano, Zephr, Poool, Pelcro, and generic blur/scroll-lock traps across editorial pages while protecting login/OAuth/checkout paths.
- **Interactive Element Zapper & Control Center:**
  - Point-and-click Element Zapper (`↑` parent expansion, numeric ID support, per-site persistence), organized grouped sidebar Control Center (`Overview & Hub`, `Security Shield`, `Adaptive Learning`, `Network Logger`, `Paywall & Popups`, `YouTube`, `Facebook`, `Spotify`, `Telegram`, `Web & Privacy`, `Filters`, `Userscripts`, `Sites & Zapper`, `Backup & Reset`), `localStorage` tab persistence, global search (`/`), 15 live KPI stat cards, Quick Profiles, and JSON export/import.

---

## Folder Overview

```text
DueBlocker/
├── chromium/                       # Ready-to-load v2.5.2 Full Chromium build
├── firefox/                        # Ready-to-load v2.5.2 Full Firefox / Gecko build
├── firefox-store/                  # Ready-to-submit v2.5.2.100 Firefox AMO Store build (Android + Desktop)
├── safari/                         # Ready-to-convert v2.5.2 Full Safari Xcode build
├── packages/
│   ├── dueblocker-signed.xpi       # Mozilla-signed Full Firefox XPI (v2.5.1, permanent install)
│   ├── dueblocker-firefox-store.xpi # AMO Store Firefox XPI (v2.5.2.100, Android + Desktop)
│   ├── dueblocker-chromium.zip     # Full Chromium ZIP (v2.5.2)
│   └── dueblocker-safari.zip       # Full Safari ZIP (v2.5.2)
├── src/                            # Shared source files
│   ├── manifest.base.json
│   ├── background.js
│   ├── bpc/                        # Integrated Bypass Paywalls Clean v4.4.9.2 engine
│   ├── noop/
│   │   └── empty.js                # Local stub for anti-adblock/retry script redirects
│   ├── rules/
│   │   ├── adblock_rules.json      # 8,000-rule MV3 DNR ad & tracker ruleset
│   │   ├── malware_rules.json      # 11,000-rule URLhaus + HaGeZi TIF malware ruleset
│   │   └── scam_rules.json         # 11,000-rule Phishing Army + HaGeZi TIF scam ruleset
│   ├── shared/
│   │   ├── config.js               # Default settings, stats, feature flags & host helpers
│   │   ├── filter-engine.js        # Streaming uBO / ABP / Hosts parser & DNR compiler
│   │   ├── learning-engine.js      # Local adaptive reputation & auto-threat/ad learner
│   │   ├── threat-feeds.js         # Offline 22,000-domain URLhaus + Phishing Army snapshot
│   │   ├── threat-intel.js         # Heuristic, typo, download & popunder threat analyzer
│   │   ├── ubo-catalog.js          # Categorized uBlock Origin filter catalog
│   │   └── userscript-engine.js    # .user.js metadata parser & GM_* API bridge
│   ├── warning/
│   │   ├── blocked.html            # Full-screen Threat Warning UI
│   │   ├── blocked.css
│   │   └── blocked.js
│   ├── scripts/
│   │   ├── security-shield-main.js # MAIN-world ClickFix, Popunder, Anti-ClickHijack & Anti-Fingerprint
│   │   ├── security-shield.js      # Pre-paint URL, formjacking, click-trap & download guard
│   │   ├── search-guard.js         # Malwarebytes-style SERP safety checkmarks (Google/Bing/DDG/Brave/Yahoo)
│   │   ├── site-cleaner.js         # Web ad cleaner, Paywall unlocker, Auto Cookie Reject, Hover Unshortener & Zapper
│   │   ├── youtube-adblock-main.js # MAIN-world YouTube ad-data pruner
│   │   ├── youtube-suite.js        # Shorts, SponsorBlock, DeArrow, RYD & enforcement dialog guard
│   │   ├── facebook-suite.js       # Facebook Sponsored/Reels/Right-Rail ad blocker
│   │   ├── social-guard.js         # Scoped X (Twitter), Reddit & Instagram Sponsored/Ad cleaner
│   │   ├── spotify-adblock-main.js # MAIN-world Spotify Web ad-break neutralizer
│   │   ├── spotify-suite.js        # Spotify Web auto-mute & Premium upsell cleaner
│   │   ├── telegram-saver-main.js  # MAIN-world Telegram stream, MSE, doc, ZIP & share engine
│   │   ├── telegram-suite.js       # Telegram Web UI buttons, Bulk ZIP bar, Spoiler & Copy unlock
│   │   ├── bpc-paywall.js          # Bypass Paywalls Clean DOM & AMP handler
│   │   ├── no-autoplay-gate.js     # No-autoplay media gate
│   │   ├── no-autoplay-controller.js
│   │   └── gpc.js                  # Global Privacy Control navigator/header injector
│   ├── popup/
│   ├── options/
│   └── icons/
├── build.py                        # Rebuilds chromium/, firefox/, firefox-store/, safari/, and packages/ from src/
├── CHANGELOG.md                    # Complete release notes (v1.0.0 – v2.5.2)
├── SAFARI_SETUP.md                 # macOS / iOS Xcode conversion & Safari install guide
├── PRIVACY.md
└── README.md
```

---

## For Developers (Modifying & Rebuilding)

Edit files strictly inside **`src/`** (never edit `chromium/`, `firefox/`, or `safari/` directly), then rebuild all browser folders and zip/xpi packages using Python 3:

```bash
python3 build.py
```

---

## Recent Release Highlights

See **[CHANGELOG.md](./CHANGELOG.md)** for full details across all versions (`v1.0.0` – `v2.5.2`).

- **`v2.5.2` (`v2.5.2.100` AMO Store Edition):** Added `BATCH=500` binary-split custom DNR sync (`background.js`), strict `$hls`/`$redirect`/wildcard rejection + `capsReached()` early stop + expanded `YT_STALL_RISK_RE` (`filter-engine.js`), `navigator.userActivation.isActive` autoplay fix (`no-autoplay-gate.js`), domain-scoped `social-guard.js` (X, Reddit, Instagram) + active YouTube anti-adblock dialog dismissal (`youtube-suite.js`), and expanded default annoyance filter lists (`ubo-catalog.js`).
- **`v2.5.1` (`v2.5.1.100` AMO Store Edition):** Added separate **Firefox AMO Store Edition** (`firefox-store/` & `packages/dueblocker-firefox-store.xpi`, Gecko ID `dueblocker-store@muhedul.dev`) for public AMO listing on Desktop & Android (cleanly omits BPC paywall & remote `userScripts`, enforces `<132`-char description, and includes `homepage_url` link to this GitHub repo), alongside Full Edition SPA Search Guard & Telegram fixes.
- **`v2.5.0`:** Added **Telegram Web Pro Upgrades** (CRC32 **Bulk Media Selection & `.zip` Export**, Restricted Document/PDF/APK direct capture, and **Spoiler Auto-Reveal**), **Malwarebytes-style Search Engine Checkmarks** (`search-guard.js` across Google, Bing, DuckDuckGo, Brave Search, Yahoo, Startpage, Ecosia), **Live Network & Shield Logger** with 1-click **Block / Allow** rules, **Anti-Fingerprinting Shield**, **Hover Link Unshortener & Safety Preview**, and **Auto Cookie Reject + Tab-Close Cookie Cleaner**.
- **`v2.4.5` – `v2.4.8`:** Launched **Telegram Web Media, Video, File & Message Downloader + Share** (`web.telegram.org/k/` & `/a/`), resolved Firefox cross-world Xray `CustomEvent` serialization, restored single-click media viewer opening, fixed `206` chunked video truncation, and added 1-click **Album Batch Save (`⬇ All (N)`)** with automatic stream capture for mixed JPG + Video albums.
- **`v2.4.2` – `v2.4.4`:** Reorganized Control Center with grouped sidebar categories, clickable **Overview & Hub** dashboard, search empty state, lazy panel rendering, debounced filters, and fixed Filter Lists / uBO memory spikes using streaming `indexOf('\n')` line parsing + `statsOnly` import mode.
- **`v2.4.1`:** Eliminated YouTube loading & UI lag by removing `threat-feeds.js` from `<all_urls>` content scripts, adding precompiled cosmetic selector caching (`dueblockerCosmeticCacheV1`), excluding YouTube from Google/DoubleClick stall rules, and skipping heavy DOM observers on safe brand hosts.
- **`v2.4.0`:** Merged **uBlock Origin Categorized Filter Catalog** (`src/shared/ubo-catalog.js`) and full **Userscripts Manager & `GM_*` API Engine** (`src/shared/userscript-engine.js`, optional MV3 `userScripts` permission).
- **`v2.3.0` – `v2.3.7`:** Launched **Spotify Web Player Ad-Free Shield**, interactive **Element Zapper** upgrades, **Self-Learning Popunder Redirect Shield + Toast**, and anti-click-hijack protection on `cracktv.me`.
- **`v2.0.0` – `v2.2.0`:** Pre-populated **30,000 Offline DNR Rules**, **200,000 Background Threat Feed Cache**, **Popunder & Ad-Redirect Shield**, **On-Device Zero-Day Domain AI**, full **Bypass Paywalls Clean v4.4.9.2**, and **Custom Filter Lists / My Filters Engine**.

---

## Privacy & Credits

- **Privacy:** Zero telemetry or browsing history tracking. All settings, learned rules, custom filters, and userscripts stay locally on your device; optional SponsorBlock/DeArrow queries use 4-character SHA-256 hash prefixes (`k`-anonymity), and Return YouTube Dislike queries only the active video ID when enabled. See [PRIVACY.md](./PRIVACY.md).
- **Credits:**
  - `no-autoplay-gate.js` adapted from **wBlock** (`wBlock Scripts`).
  - `bpc-paywall.js` and paywall DNR patterns adapted from **Bypass Paywalls Clean** (`magnolia1234` / BPC).
  - Dislike counts powered by [Return YouTube Dislike](https://returnyoutubedislikeapi.com/).
  - Sponsor & branding data powered by [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/).
