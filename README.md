# DueBlocker

**Official Repository:** [https://github.com/MuHeDuL/DueBlocker](https://github.com/MuHeDuL/DueBlocker)

A fast, lightweight, zero-dependency **Manifest V3** browser extension (**`v2.5.0`**) for **Chromium**, **Firefox / Gecko**, and **Safari** — uniting **30,000 Built-In Offline DNR Rules** (**8,000 Ad/Tracker + 11,000 Malware + 11,000 Phishing/Scam**), **Malwarebytes-style Search Engine Safety Checkmarks (Google, Bing, DuckDuckGo, Brave, Yahoo)**, **Hover Link Unshortener & Safety Preview**, **Live Network Logger with 1-Click Block/Allow**, **Anti-Fingerprinting Shield (Canvas/WebGL/Audio)**, **Auto-Reject Cookie Banners & Tab-Close Cookie Cleaner**, **uBlock Origin Categorized Filter Catalog**, **Sandboxed `.user.js` Userscripts Manager & `GM_*` Engine**, **Popunder, Click-Lock & Ad-Redirect Shield**, **100% On-Device Zero-Day Domain AI / Levenshtein Typo Scorer + up to 200,000 Background-Only Threat Feed Sync**, **Real-Time Download Guard, ClickFix Clipboard Guard, Formjacking Shield & Full-Screen Warning Pages**, **Self-Learning Adaptive Engine**, **Full Bypass Paywalls Clean v4.4.9.2**, **Custom uBO/ABP/Hosts Filter Engine**, YouTube ad & Shorts removal, **Return YouTube Dislike**, **SponsorBlock**, **DeArrow**, **Facebook Sponsored/Reels/Right-Rail ad blocking**, **Spotify Web Player Ad-Free Shield**, **Telegram Web Pro Downloader (Bulk ZIP Export, Restricted Document/PDF/APK Capture, Mixed Albums, Spoiler Auto-Reveal, Share & Copy Unlock)**, **Universal A–Z Login & Blur Unlocker**, No-Autoplay media gating, tracking URL stripping, Global Privacy Control (`Sec-GPC: 1`), and Element Zapper.

---

## Which Folder Should I Use?

Pick the folder or package that matches your browser:

| Browser | Folder (Unpacked) | Package File | Notes |
| --- | --- | --- | --- |
| **Google Chrome** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | `v2.0.0` — Load `chromium/` via Developer Mode |
| **Brave** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | `v2.0.0` — Disable Brave Shields on YouTube to avoid double-blocking |
| **Microsoft Edge** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | `v2.0.0` — Load `chromium/` via Developer Mode |
| **Vivaldi / Opera / Arc** | [`chromium/`](./chromium) | [`packages/dueblocker-chromium.zip`](./packages/dueblocker-chromium.zip) | `v2.0.0` — Load `chromium/` via Developer Mode |
| **Firefox / Zen / Floorp / LibreWolf** | [`firefox/`](./firefox) (`v2.0.0`) | [`packages/dueblocker-signed.xpi`](./packages/dueblocker-signed.xpi) (`v2.0.0` Mozilla-signed) | 1-click permanent install via `dueblocker-signed.xpi` (`v2.0.0`), or load `firefox/manifest.json` in `about:debugging` |
| **Safari (macOS / iOS)** | [`safari/`](./safari) | [`packages/dueblocker-safari.zip`](./packages/dueblocker-safari.zip) | `v2.0.0` — Convert with Xcode on macOS — see [SAFARI_SETUP.md](./SAFARI_SETUP.md) |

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
- **Signed `v2.0.0` (Recommended — 1-click permanent install on Standard Firefox, Zen, Floorp, LibreWolf & Waterfox):**
  1. Open `about:addons` → click the Gear icon (⚙) → **Install Add-on From File...**
  2. Select **`packages/dueblocker-signed.xpi`** (Mozilla-signed `v2.0.0` — no `about:config` changes needed!).
  3. Make sure **"Access your data for all websites"** is enabled under `about:addons` → **DueBlocker** → **Permissions**.
- **Developer Unpacked `v2.0.0` (Temporary Add-on):**
  1. Open `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on...** and select **`firefox/manifest.json`**.

---

### Step 2C: Build & Run on Safari (macOS / iOS)
Follow the step-by-step Xcode conversion guide in **[SAFARI_SETUP.md](./SAFARI_SETUP.md)** using the pre-configured [`safari/`](./safari) folder.

---

## How to Use

Click the **DueBlocker** icon in your browser toolbar at any time to control everything:

- **Master Switch (top-right):** Instantly pause or resume the entire extension (including static and dynamic DNR rulesets).
- **Pause Site:** Disable all features and inject high-priority `allow` DNR overrides on the current website only.
- **Allow Play:** Allow media autoplay on the current website when *Block Media Autoplay* is enabled.
- **Zap Element:** Click this button (or right-click anywhere on a page → **Zap Element (DueBlocker)**), hover over any annoying banner/box/sidebar, press `↑` to expand to its parent container, and click to permanently hide it on that site.
- **Security Shield (`Malware & Download Protection` + `Scam & Phishing Protection`):**
  - **30,000 Total Offline DNR Rules (Zero Cloud Lookups):** Combines `11,000` active **Abuse.ch URLhaus + HaGeZi TIF Mini** malware rules (`malware_rules.json`), `11,000` active **Phishing Army + HaGeZi TIF Mini** scam rules (`scam_rules.json`), `8,000` **curated + Peter Lowe + HaGeZi Light** ad/tracker rules (`adblock_rules.json`), synchronous pre-DNS tab interception (`22,000` offline threat domains in `threat-feeds.js` + `threat-intel.js`), and real-time runtime heuristics (`security-shield.js`, `security-shield-main.js`).
  - **Zero-Compromise Download Guard (`downloads` API + click guard):** Cancels, erases, and warns BEFORE malicious files touch disk — blocking URLhaus/scam files, double-extension spoofs (`*.pdf.exe`, `*.jpg.scr`), dangerous OS scripts (`.hta`, `.vbs`, `.ps1`, `.bat`, `.cmd`, `.scr`, `.lnk`), `.iso`/`.img` MotW-bypass images, `blob:`/`data:` droppers, and unverified executables/installers from untrusted domains.
  - **Clipboard & Formjacking Defense:** Blocks silent ClickFix `navigator.clipboard.writeText()` OS-command hijacks and cross-origin payment/password form skimmers before data submits.
  - **Malwarebytes-Style Warning Page (`warning/blocked.html`):** Full-screen threat warning with blocked filename/URL, reason, **Go Back to Safety**, **Allow once (this session)**, and **Do not block this site again** (saved to Malware/Scam Allowlists), plus 1-click offline **Test Malware Warning** & **Test Scam Warning** buttons in Advanced Settings.
- **YouTube Suite:**
  - **YouTube Ad Blocker:** Prunes player & feed ad data (`MAIN` world) before playback without triggering DNR `"Experiencing interruptions?"` delays, and removes blank ad slots on the Home feed.
  - **Shorts Blocker + Redirect `/shorts/` to Watch:** Hides all Shorts UI and converts `/shorts/<id>` links into the normal video player.
  - **Tube & Player Cleaners:** Hides promo banners, merch shelves, endscreen cards, watermarks, and paid-promo overlays.
  - **SponsorBlock, DeArrow & Return YouTube Dislike:** Auto-skips creator sponsor segments (with **Undo** toast), cleans clickbait titles/thumbnails, and restores dislike counts via `returnyoutubedislikeapi.com`.
- **Facebook:**
  - **Facebook Ad Blocker:** Detects and hides Sponsored feed posts (via `/ads/about` disclosure signals, `/t45.1600-4/` ad creative CDN URLs, `[data-ad-rendering-role="cta-"]` external CTA links, and multi-locale "Sponsored" / "Ad" / "প্রায়োজিত" header labels), Right-Rail `<section>` Sponsored cards, and Reels ads without touching organic News Feed posts.
  - **Hide Suggested & Reels Cards:** Optional toggle to clean "Suggested for you" and Reels feed cards.
- **Paywall Bypass:**
  - **Bypass Paywalls Clean (`bpcPaywallBypass`):** Multi-layer network + DOM paywall bypass (`src/background.js` DNR rules `5001`–`5016` + `src/scripts/bpc-paywall.js`), including NYTimes & The Athletic (`__NEXT_DATA__` / `ld+json` extraction rendered in clean `740px` typography with Birdkit `914,763px` SVG chart cleanup, plus `nytc---` & `TheAthletic` registration-wall removal), **News Corp Australia** (`theaustralian.com.au`, `heraldsun.com.au`, `dailytelegraph.com.au`, `couriermail.com.au`, etc. AMP/overlay/archive recovery), Prothom Alo ePaper (`epaper.prothomalo.com` `#paywallAnchor` / `#premiumPopup` gate removal), Piano/Tinypass/Zephr/Poool DNR blocks, AMP unhide, and Archive/Wayback fallback.
  - **Universal A–Z Login & Blur Unlocker (`universalLoginWallBypass`):** Runs across articles/docs/Q&A sites (automatically skipping login, OAuth, checkout, and banking pages/hosts) to dismiss English & Bengali login/subscription overlays (`getadmiral`, Tinypass, Zephr, Pelcro, Wallkit, LeakyPaywall, Evolok, `#subscription-barrier`, `[class*="subscription-wall"]`, `#regwall`), clear blur/truncation/scroll locks, and recover full text.
  - **Adblock Nag & Scroll-Lock Cleaner (`paywallCleaner`):** Removes FundingChoices (`fc-ab-*`), Admiral anti-adblock modals (`"Please consider allowing ads"` / `getadmiral.com` / `%67e%74%61%64%6d%69%72%61%6c`), subscription/regwall banners, and scroll-lock `overflow: hidden` traps without triggering DOM re-insertion loops.
- **Web & Privacy:**
  - **Web & Search Ad Blocker:** Native MV3 `declarativeNetRequest` (**8,000 cross-browser rules** covering Peter Lowe + HaGeZi Light + ad networks, Amazon S3 ad buckets, telemetry/RUM/OEM trackers, CMP cookie nags, crypto miners, `html-load.cc`, `fouanalytics.com`, and `ncaudienceexchange.com`) + local noop script redirects (`src/noop/empty.js` rules `5017`–`5021` for `html-load.cc`, `rfpx1.com`, and `ads.blogherads.com` so ad-recovery loaders exit cleanly without retry loops or console errors) + instant CSS/DOM zero-gap cleanup for Google Search, Bing, DuckDuckGo, Yahoo Search, NYTimes, The Athletic, **Variety / PMC Larva** (`.lrv-u-min-height-800`, `[data-is-adhesion-ad]`, `[data-device][data-width]`, `.adw-*`/`.adh-*`, `[id^="var-dsk-"]`), **News Corp / modern sticky ad slots** (`[class*="ads-container"]`, `[data-ad-size]`, `[data-ad-tar]`, `[id^="ad-hybrid-"]`, `[id^="ad-halfpage-"]`, `.ad-block`, `.ad-hybrid`), Prothom Alo, and empty `"Advertisement"` / `data-lang="বিজ্ঞাপন"` ad wrappers.
  - **Block Media Autoplay:** Off by default so videos play normally everywhere; toggle ON anytime to block unwanted media autoplay until you click or press Space/`k`.
  - **Tracking URL Cleaner & GPC:** Strips `utm_*`, `fbclid`, `gclid`, YouTube `si`/`pp`, Spotify `si`, and sends `Sec-GPC: 1`.
- **Live Counters & Modern Control Center (`Advanced`):** Footer displays dynamic version label and live `Shield`, `YT`, `Web`, and `FB` blocked counts; **Advanced** opens the redesigned sidebar Control Center with live search (`/`), 10 KPI stat cards, **Security Shield** test console & allowlists, **Quick Profiles**, all feature toggles with auto-save, color-coded SponsorBlock category pills, interactive domain chip managers, searchable Element Zapper rules, and JSON backup/restore/factory reset.

---

## Folder Overview

```text
DueBlocker/
├── chromium/                       # Ready-to-load extension for Chrome, Brave, Edge, Vivaldi, Opera
├── firefox/                        # Ready-to-load extension for Firefox, Zen, Floorp, LibreWolf, Waterfox
├── safari/                         # Safari WebExtension build ready for Xcode converter
├── packages/
│   ├── dueblocker-signed.xpi       # Official Mozilla-signed Firefox add-on (v2.0.0, 1-click install)
│   ├── dueblocker.xpi              # Latest Firefox XPI generated by build.py (v2.0.0)
│   ├── dueblocker-chromium.zip     # Latest Chromium zip (v2.0.0)
│   └── dueblocker-safari.zip       # Latest Safari zip (v2.0.0)
├── src/                            # Shared source files
│   ├── manifest.base.json
│   ├── background.js
│   ├── bpc/                        # Integrated Bypass Paywalls Clean v4.4.9.2 engine
│   ├── noop/
│   │   └── empty.js                # Local stub for anti-adblock/retry script redirects
│   ├── rules/
│   │   ├── adblock_rules.json      # Universal 8,000-rule MV3 DNR ad & tracker ruleset
│   │   ├── malware_rules.json      # 11,000-rule URLhaus + HaGeZi TIF malware DNR ruleset
│   │   └── scam_rules.json         # 11,000-rule Phishing Army + HaGeZi TIF scam DNR ruleset
│   ├── shared/
│   │   ├── config.js
│   │   ├── filter-engine.js        # uBO / ABP / Hosts filter parser & DNR rule compiler
│   │   ├── learning-engine.js      # Local adaptive reputation, auto-threat & ad-rule learner
│   │   ├── threat-feeds.js         # Compact offline URLhaus + Phishing Army snapshot
│   │   └── threat-intel.js         # Offline threat DB, download & URL heuristic analyzer
│   ├── warning/
│   │   ├── blocked.html            # Full-screen Malwarebytes-style Warning UI
│   │   ├── blocked.css
│   │   └── blocked.js
│   ├── scripts/
│   │   ├── security-shield-main.js # MAIN-world ClickFix clipboard hijack shield
│   │   ├── security-shield.js      # Pre-paint URL, formjacking & download click guard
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
├── CHANGELOG.md                    # Full release history (v1.0.0 – v2.0.0)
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

- **`v2.4.1` (Latest):** Eliminated YouTube loading & UI lag by removing the `450 KB` `threat-feeds.js` array from per-tab `<all_urls>` content scripts (`background.js` still enforces all `22k + 200k` threat lists with zero per-tab bloat), pre-compiling & caching custom/uBO cosmetic selectors once (`dueblockerCosmeticCacheV1`) instead of re-parsing 70k+ rules per tab, excluding `youtube.com`/`youtu.be`/`youtube-nocookie.com` on all `11` Google/DoubleClick/2MDN rules in `adblock_rules.json` (`791–8000`) & custom filters, and skipping `security-shield.js` DOM observers/reflows on trusted hosts.
- **`v2.4.0`:** Merged **uBlock Origin Categorized Filter Catalog** (`src/shared/ubo-catalog.js` with searchable groups, one-click **Enable uBO Defaults**, & **`+ Import All uBlock Lists`**) and a full **Userscripts Manager & `GM_*` Engine** (`src/shared/userscript-engine.js`, MV3 `userScripts` optional permission, drag-drop/GreasyFork `.user.js` import, in-app code editor, SSRF-hardened `fetchGmXhr`, & Backup/Restore sync) directly into DueBlocker — while preserving all 30k offline DNR rules, Security Shield, Popunder/Click-Lock Shield, Self-Learning, Facebook, Spotify, and Chrome + Firefox + Safari support.
- **`v2.3.7`:** Fixed `cracktv.me` client-side JS click hijacking (where clicking schedule links like `/motorsports/sky-sports-f1-sky-f1-online` was intercepted and sent to `/home`) by shielding clean same-origin `<a href>` navigation events in `window` capture phase at `document_start` (`security-shield-main.js`).
- **`v2.3.6`:** Blocked `openorder.pro` (`5037`) and **ALL rotating mixed-case/encoded popunder token URLs** (`/^\/(?:[A-Za-z0-9]{1,4}\/)?(?=[^/]*_[^/]*_)(?=[^/]*[-.][^/]*[-.])[A-Za-z0-9_.-]{45,}/`, e.g. `openorder.pro/bV3WV_0...`, `gripping-table.com/aJW-...`) across `window.open()`, `HTMLAnchorElement.prototype.click`, native `<a target="_blank">` click-traps, and background tab auto-closer, triggering instant Self-Learning promotion + Alert Toast.
- **`v2.3.5`:** Connected **every blocked redirect/popunder URL (top frame, embed iframes & background tabs)** directly into the **Self-Learning Engine** (`recordBlockedRedirect`, `riskDelta: 80` for known popunder domains / `40` for unknown third-party redirects promoting on repeat) and added a real-time floating **Redirect Alert Toast (`#dueblocker-redirect-toast`)** on the page + wired sidebar/click-trap stats cleanly.
- **`v2.3.4`:** Hardened **Click-Lock, Black Popup & Popunder Redirect Shield** across all frames — blocks blank/`about:blank` `window.open()` & synthetic `<a target="_blank">.click()` popunders (`security-shield-main.js`), unlocks `pointer-events: none` click-locks and removes dark/transparent full-screen overlay traps in both top frame and embed iframes (`site-cleaner.js`, `security-shield.js`), intercepts `[data-openuri]`/`imgcdnngx.com` click traps in capture phase, and adds `cracktv.me` rotating ad hosts to `POPUNDER_AD_HOSTS` (`threat-intel.js`).
- **`v2.3.3`:** Enabled `security-shield-main.js` across **all iframes (`all_frames: true`)** so embedded video players (`fallafar.me`, `lonpapil.eu`, `dervlin.me`) cannot bypass `window.open()` popunder blocking, broadened hijacked link/gesture popunder detection, and blocked rotating `cracktv.me` ad network `gripping-table.com` (`5036`), `[data-openuri]` CTA popunders, and `▶` ad wrappers.
- **`v2.3.2`:** Fixed **Element Zapper** on `iframe`-heavy & click-trap sites (disables `iframe` pointer-events while zapping, intercepts `pointerdown`/`mousedown`/`mouseup`/`touchstart`/`click` on `window` capture, supports numeric/arbitrary `id` selectors, and applies instant hide) + added `cracktv.me` native ad/popunder DNR rules (`5028`–`5035`) and cosmetic selectors (`.stream-native-banner`, `.na-banner-slot`, `budgetezy.org`, `imgcdnngx.com`).
- **`v2.3.1`:** Fixed Spotify Web audio ad leaks & MSE `0:30` stalls via `MAIN`-world `HTMLMediaElement.prototype.play` / `window.Audio` / `XMLHttpRequest` hooks + `volume = 0` + single-seek guard (`spotify-adblock-main.js`), fixed `isHostInList` & `wblock:stat` in `spotify-suite.js`, added `0ms` synchronous clean-UI CSS injection, React-proof `Explore Premium` hiding, and auto-dismissal/hiding of Premium offer modals & `"Your music will continue after the break"` right-sidebar ad panels.
- **`v2.3.0`:** Added a dedicated **Spotify Web Player (`open.spotify.com`)** section in Popup & Control Center (`spotifyAdBlocker` + `spotifyCleanUi`), dynamic DNR ad-endpoint rules (`5022`–`5027`), MAIN-world `fetch` ad-break neutralizer (`spotify-adblock-main.js`), ad auto-mute/skip & Premium upsell banner cleaner (`spotify-suite.js`), and `Spotify Ads` KPI stat card.
- **`v2.2.0`:** Pre-populated **30,000 Built-In Offline DNR Rules** (**8,000 Ad/Tracker** from curated + Peter Lowe + HaGeZi Light, **11,000 Malware** from URLhaus + HaGeZi TIF Mini, **11,000 Scam/Phishing** from Phishing Army + HaGeZi TIF Mini) + **22,000 Offline Pre-Paint Threat Domains** (`threat-feeds.js`) + raised background-only threat cache (`dueblockerBgFeedsV1`) to **200,000 domains** (`100k` malware + `100k` scam) and fixed `hageziTifMini` live sync URL (`adblock/tif.mini.txt`) — zero manual filter setup required and `0 MB` per-tab RAM bloat.
- **`v2.1.0`:** Added **Popunder & Ad-Redirect Shield** (`window.open` guard, click-trap overlay remover, background popunder tab closer preserving OAuth/checkouts), **On-Device Zero-Day Domain AI & Levenshtein Typo Scorer** (`bkaash`/`mircosoft`/DGA entropy), **Background-Only 100k Threat Feed Cache** (`dueblockerBgFeedsV1` syncing **HaGeZi TIF Mini + URLhaus + Phishing Army** with zero per-tab RAM bloat), `data:text/html` & obfuscated `atob` payload guard, and AMO linter cleanups (`strict_min_version: 140.0`, `gecko_android: 142.0`).
- **`v2.0.0`:** Unified power release — merged **full Bypass Paywalls Clean v4.4.9.2** (`bpc/` + searchable BPC dashboard, cookie resetter & custom JSON rules), **Custom Filter Lists & My Filters engine** (`shared/filter-engine.js`, up to 4,500 dynamic DNR + cosmetic rules, drag-drop & SSRF-safe HTTPS import), SponsorBlock **`preview`/`filler`/`hook`** categories, and **`deArrowThumbnails`** toggle — while preserving 100% of `v1.6.0`'s Malware/Scam Shield, Download Guard, Self-Learning Engine, and Cross-Browser (Chromium + Firefox + Safari) support.
- **`v1.6.0`:** Added **Self-Learning Adaptive Ad & Malware Engine** + **Community Threat Report Auto-Sync** — tracks site reputation (`trusted` / `caution` / `blocked`) strictly on-device (`dueblockerLearningV1`), auto-promotes repeat risky domains into Warning Page + dynamic DNR rules (`7001`–`7060`), learns safe per-site ad-wrapper selectors, optionally syncs public Abuse.ch URLhaus & Phishing Army domain lists every 24h via anonymous `GET`, and adds an **Adaptive Learning** panel in Control Center.
- **`v1.5.2`:** Upgraded to zero-compromise A-to-Z security — bundled **1,930 URLhaus malware** + **6,000 Phishing Army scam** offline DNR rules, added **Real-Time Browser Download Guard** (`downloads` API cancelling/erasing double-extension, OS-script, `.iso`/`.img`, `blob:` droppers & untrusted executables before saving), **MAIN-world ClickFix Clipboard Hijack Shield**, and **Formjacking / Payment Skimmer Shield**.
- **`v1.5.1`:** Upgraded Security Shield speed & coverage — synchronous `cachedSettings` + `tabs.onCreated` / `tabs.onUpdated` pre-DNS interception, capture-phase outbound/download click guard, `<meta refresh>` & clickjacking guards, and standard EICAR / AMTSO / Safe Browsing test support.
- **`v1.5.0`:** Added **Malwarebytes-style Security Shield** with separate **Malware Protection** & **Scam & Phishing Protection** toggles, 100% offline DNR rulesets + real-time heuristic detection, full-screen Warning Page (`Go Back to Safety`, session allow & permanent allowlist), plus safe 1-click test buttons in Control Center.
- **`v1.4.13`:** Security hardening — locked background `fetchBpcUrl` strictly to `HTTPS` + `GET` + `credentials: 'omit'` + allowlisted Archive/Wayback hosts with sender verification, and hardened inline HTML sanitization (`IFRAME`, `EMBED`, `STYLE`, `FORM`, `formaction`, `srcset`, `poster` stripped).
- **`v1.4.12`:** Upgraded Advanced Settings into a modern sidebar Control Center with live search (`/`), 8 KPI stat cards (including `Web & Search Ads`), Quick Profiles (**Recommended**, **Strict Focus Mode**, **Minimal Ads-Only**), all feature switches with auto-save, color-coded SponsorBlock pills, domain chip managers, searchable Zapper rules, and factory reset.
- **`v1.4.11`:** Eliminated false `Read full article` archive banners on directory/non-paywalled websites (e.g., `allnewspaperbd.net`) by removing generic `[id*="paywall"]` matches, skipping hidden/0×0 elements, and restricting `tryArchiveOrWayback()` exclusively to verified hard-paywall publisher handlers.
- **`v1.4.10`:** Fixed false `DueBlocker BPC > Read full article` archive banners on homepages and storefronts (e.g., `keyngadget.com`) by adding `isLikelyPaywalledArticlePage()`, WooCommerce/Shopify storefront skips, password/login form exclusions in `safeEl()`, and tighter paywall-only phrases.
- **`v1.4.9`:** Hardened e-commerce, Shopify `/checkouts/...`, `/cart`, `/basket`, payment gateway (`sslcommerz.com`, `aamarpay.com`, `razorpay.com`, `payoneer.com`, `wise.com`), and `form`/`input` guards so shopping, logins, and checkouts are never touched.
- **`v1.4.8`:** Fixed anti-adblock cleaner being skipped on editorial `/checkout/...` news routes (like `www.news.com.au/checkout/...`); separated `ADBLOCK_NAG_CSS` & Admiral/FundingChoices runtime cleanup from `isAuthPath()` so anti-adblock modals are always blocked while preserving real checkout/login pages.
- **`v1.4.7`:** Fixed randomized percent-encoded Admiral anti-adblock overlays on `news.com.au` and `theaustralian.com.au` (`g%65%74admiral.com`, `getadmir%61%6c.com`) using `safeDecodeUrl()` (`decodeURIComponent`), structural `/pb/?utm_source=` & `[data-wblock-nag-hidden="1"]` CSS rules, child fixed-position detection, and expanded `ADBLOCK_NAG_TEXT_RE`.
- **`v1.4.6`:** Added universal sticky header/billboard/halfpage ad-slot collapse (`[class*="ads-container"]`, `[data-ad-size]`, `[data-ad-tar]`, `[id^="ad-hybrid-"]`, `[id^="ad-halfpage-"]`, `.ad-block`, `.ad-hybrid`, `.ad-halfpage`), `||ncaudienceexchange.com^` DNR rule `790`, **News Corp Australia** (`theaustralian.com.au`, etc.) paywall/AMP/Archive handling, and expanded universal subscription/regwall popup cleanup.
- **`v1.4.5`:** Fixed Variety article-page regression where greedy `:has(...)` container selectors in `PMC_VARIETY_AD_CSS` could match outer article shells holding inline ads; restricted ad-wrapper collapse to direct-child selectors with strict `:not(:has(main, article, ...))` content guards.
- **`v1.4.4`:** Fixed Variety / PMC (`variety.com`, `deadline.com`, `hollywoodreporter.com`, `rollingstone.com`, `billboard.com`, etc.) ad-slot page jumps & reserved blank ad spaces (`PMC_VARIETY_AD_CSS` + `16ms` fast `MutationObserver`), and added `||ads.blogherads.com^` `/noop/empty.js` redirect (`5021`) to silence blogherads retry loops.
- **`v1.4.1` – `v1.4.3`:** Added `src/noop/empty.js` + DNR rules `788`–`789` and dynamic redirects `5017`–`5020` (`html-load.cc`, `rfpx1.com`, `fouanalytics.com`) to eliminate Variety anti-adblock console error loops, plus pure-CSS `:has()` and non-removing `hideNagOverlay()` Admiral modal blocking.
- **`v1.4.0`:** Added dedicated **Paywall Bypass** popup section, `universalLoginWallBypass` A–Z English/Bengali login & blur unlocker, **Prothom Alo ePaper** bypass, and Piano/Tinypass/Zephr/Poool DNR blocking (`5013`–`5016`).
- **`v1.3.1` – `v1.3.8`:** Full GitLab BPC network DNR rules (`5001`–`5012`), NYTimes/The Athletic reader-mode `__NEXT_DATA__` recovery styling + 914,763px Birdkit SVG chart removal, login/regiwall modal stripping, and dynamic popup version sync.
- **`v1.3.0`:** Added **Universal Web & Search Ad Blocker** (787 cross-browser MV3 DNR network rules + search engine & site cosmetic cleaners + per-site Pause DNR allow rules).
- **`v1.2.0` – `v1.2.1`:** Added **Return YouTube Dislike**, **Bypass Paywalls Clean**, and hardened Facebook Sponsored feed/Right-Rail/Reels detection.
- **`v1.0.0` – `v1.1.1`:** Initial Mozilla-signed release, **Facebook Ad Blocker**, **Safari** build, and **Autoplay ON** default.

---

## Privacy & Credits

- **Privacy:** Zero telemetry or tracking. All settings stay locally in browser storage; optional SponsorBlock/DeArrow queries use 4-character SHA-256 hash prefixes (`k`-anonymity), and Return YouTube Dislike queries only the current video ID when enabled. See [PRIVACY.md](./PRIVACY.md).
- **Credits:**
  - `no-autoplay-gate.js` adapted from **wBlock** (`wBlock Scripts`).
  - `bpc-paywall.js` and paywall DNR patterns adapted from **Bypass Paywalls Clean** (`magnolia1234` / BPC).
  - Dislike counts powered by [Return YouTube Dislike](https://returnyoutubedislikeapi.com/).
  - Sponsor & branding data powered by [SponsorBlock](https://sponsor.ajay.app/) and [DeArrow](https://dearrow.ajay.app/).
