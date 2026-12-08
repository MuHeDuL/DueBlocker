# Changelog

All notable changes to **DueBlocker** are documented in this file.

## [2.5.2] — 2026-12-08

### Fixed
- **Firefox & Dashboard Freeze on Strict Focus Mode & Full Filter Imports (`src/background.js`, `src/shared/filter-engine.js`, `src/options/options.js`, `src/scripts/site-cleaner.js`):**
  - Decoupled `syncCustomFilterDnrRules()` from `syncBrowserRules()` so toggling **Strict Focus Mode**, **Recommended**, `noAutoplay`, or layout switches no longer re-reads/recompiles 20+ MB of uBO lists or resets thousands of DNR rules (`buildCustomDnrSig` + `buildFilterStoreSig` skip identical re-syncs cleanly).
  - Added chunked `parseFilterTextAsync()` / `compileAllEnabledFiltersAsync()` yielding every `3,500` lines (`setTimeout(..., 0)`), early cap-short-circuiting inside `processLine()`, cosmetic cache deduping, and direct `COSMETIC_CACHE_KEY` updates in tabs — preventing main-thread freezes when pulling all uBO filter lists.

### Improved
- **Binary-Split Custom DNR Sync (`src/background.js`):** Replaced single-rule fallback loops with `BATCH = 500` binary bisection (`applyChunk`), `quotaReached` early stop after `10` single failures, and `setTimeout(r, 0)` loop yielding so syncing large uBO filter lists stays fast and responsive.
- **Stricter uBO → DNR Filter Validation & Performance (`src/shared/filter-engine.js`):**
  - Enforced strict option allowlisting (rejects `$hls=`, `$jsonprune=`, `$replace=`, `$redirect=`, `$csp=`, `$badfilter`), `body.length <= 512`, `literal.length >= 3`, and malformed `domain=` guards so invalid rules never become unintended wildcard DNR blocks.
  - Added `capsReached()` early parsing exit and expanded `YT_STALL_RISK_RE` (`youtu.be`, `googlevideo.com`, `ytimg.com`, `ggpht.com`, `gstatic.com`).
- **Autoplay Gate User-Activation Fix (`src/scripts/no-autoplay-gate.js`):** Permitted immediate media playback when `navigator.userActivation.isActive` is true so manual user clicks are never blocked.
- **Scoped Social Ad Guard & YouTube Enforcement Dismissal (`src/scripts/social-guard.js`, `src/scripts/youtube-suite.js`, `src/manifest.base.json`):** Added domain-scoped Sponsored/Promoted post blocking on X (`x.com`/`twitter.com`), Reddit (`reddit.com`), and Instagram (`instagram.com`) plus active removal & playback resume for YouTube anti-adblock enforcement dialogs (`ytd-enforcement-message-view-model`).
- **Expanded Default Annoyance Filters (`src/shared/ubo-catalog.js`):** Enabled `uBlock filters – Cookie Notices` and added `AdGuard – Mobile App Banners`, `AdGuard – Other Annoyances`, `AdGuard – Widgets`, `EasyList – Notifications`, and `EasyList – Newsletters` as default-on catalog lists.

## [2.5.1] — 2026-12-07

### Added
- **Firefox AMO Public Store Edition (`v2.5.1.100`, `firefox-store/` + `packages/dueblocker-firefox-store.xpi`):**
  - Added a dedicated, separately versioned AMO Store build target in `build.py` (`version: "2.5.1.100"`, Gecko ID `dueblocker-store@muhedul.dev`, `homepage_url: "https://github.com/MuHeDuL/DueBlocker"`) supporting both Firefox Desktop (`140.0+`) and Firefox for Android (`142.0+`).
  - Introduced `isStoreEdition` runtime gating across `src/shared/config.js`, `src/background.js`, `src/scripts/site-cleaner.js`, `src/popup/popup.js`, and `src/options/options.js` so AMO Store builds omit Bypass Paywalls Clean (`bpc/`), `bpc-paywall.js`, `userScripts` permission, and `userscript-engine.js`, while preserving all Security Shield, DNR rules, uBO Custom Filters, Live Network Logger, Search Guard checkmarks, Hover Unshortener, Cookie Reject, YouTube/Facebook/Spotify Suites, and Telegram Web Pro features.
  - Full GitHub Edition builds (`firefox/`, `chromium/`, `safari/`, `v2.5.1`) remain completely unchanged.

### Fixed
- **Search Guard SPA Homepage Matching & Caution Verdicts (`src/manifest.base.json`, `src/scripts/search-guard.js`, `src/background.js`):**
  - Expanded Google & Bing `content_scripts` match patterns from `/search*` to `/*` so `search-guard.js` works seamlessly when searching directly from Google/Bing homepages via SPA navigation without requiring a reload.
  - Added Bing base64url `=` padding fix, Brave Search `.heading-serpresult` / `.snippet > a` matching, Google Ads (`#tads`, `#bottomads`) coverage, and full-URL evaluation for Caution (`popunder` / high-risk TLD) and Danger verdicts.

## [2.5.0] — 2026-12-06

### Added
- **Telegram Web Pro Upgrades (`src/scripts/telegram-saver-main.js`, `src/scripts/telegram-suite.js`):**
  - **Bulk Media Selection & `.zip` Export (`tgBulkZip`):** Built-in zero-dependency CRC32 Store ZIP builder + floating **Select / Export ZIP** bar to multi-select chat photos, videos, and files (or batch the visible chat view up to 20 messages / 450 MB) into a single downloadable `.zip` bundle.
  - **Restricted Document / PDF / APK Capture:** Passive fetch URL tracking + automated document blob/stream resolution with `.document-name` filename preservation.
  - **Spoiler Auto-Reveal (`tgSpoilerReveal`):** Optional automatic spoiler unblur plus on-demand **Reveal Spoilers** button.
- **Malwarebytes-Style Search Engine Safety Checkmarks (`src/scripts/search-guard.js`, `src/background.js`):**
  - Adds inline green `✓`, amber `⚠ Caution`, and red `✕ Blocked` shields before search results on Google, Bing, DuckDuckGo, Brave Search, Yahoo, Startpage, and Ecosia using batched `wblock:security:checkHosts` verification.
- **Live Network & Shield Logger (`src/background.js`, `src/options/`, `src/popup/`):**
  - Ring-buffered request/intercept logger (`Network Logger` tab & `Logger` popup shortcut) with status filtering and **1-click Block / Allow** buttons that write instant DNR rules into My Custom Filters.
- **Privacy Suite (`src/scripts/security-shield-main.js`, `src/scripts/site-cleaner.js`, `src/background.js`):**
  - **Anti-Fingerprinting Shield (`antiFingerprint`):** Session-seeded Canvas/Audio noise, WebGL vendor normalization, and normalized `hardwareConcurrency`/`deviceMemory` (excluding canvas-heavy editor/chat hosts).
  - **Hover Link Unshortener & Safety Preview (`hoverLinkPreview`):** SSRF-safe multi-hop redirect expansion + risk scoring on shortened URLs (`bit.ly`, `tinyurl.com`, `t.co`, etc.) with floating tooltip.
  - **Auto-Reject Cookie Banners (`autoCookieReject`) & Tab-Close Cookie Cleaner (`tabCloseCookieClean`):** Automatically clicks "Reject All" on OneTrust/Cookiebot/Didomi/CMP banners and optionally cleans untrusted site cookies when all tabs for that domain close.

## [2.4.8] — 2026-12-06

### Fixed
- **Mixed JPG + Video Album Batch Download in Telegram Web (`src/scripts/telegram-saver-main.js`, `src/scripts/telegram-suite.js`):**
  - Strictly blocked video slots (`video`, `.video-time`, `.video-duration`, `.media-video-duration`, `.video-play`, `.icon-play`, `.media-play-button`) from ever falling back to their `.jpg` cover thumbnail.
  - Added `autoOpenAndCaptureVideoSlot()` so mixed JPG + Video album slots automatically trigger Telegram's stream viewer when a video slot is unbuffered, capture its real `/k/stream/` or `video` URL, download the full MP4 alongside every JPG photo in 1 click, and close the transient viewer cleanly.

## [2.4.7] — 2026-12-06

### Fixed
- **Telegram Web Single-Click Open, Full Video Range Fetch & 1-Click Album Batch Save (`src/scripts/telegram-saver-main.js`, `src/scripts/telegram-suite.js`):**
  - Restored single-click media viewer opening by removing `selectstart` / `dragstart` event interception and `Element.prototype.setAttribute` override, restricting `user-select: text !important` exclusively to text elements (leaving `<img>`, `<video>`, `.media-container`, `.album-item` untouched), and keeping unhovered `.db-tg-msg-actions` `pointer-events: none`.
  - Fixed truncated partial/"demo" video downloads caused by `206 Partial Content` responses returning chunks smaller than `512 KB` breaking early when `Content-Range` total length wasn't pre-parsed.
  - Added 1-click **Batch / Album Save (`⬇ All (N)`)** and multi-file **Share** support (`getAlbumSlots`) for grouped photo & video messages on both Telegram Web K and Web A with `260ms` inter-download pacing.

## [2.4.6] — 2026-12-06

### Fixed
- **Telegram Web Cross-World Bridge & Download Trigger Fix (`src/scripts/telegram-saver-main.js`, `src/scripts/telegram-suite.js`):**
  - Serialized `CustomEvent` payloads with `JSON.stringify` / `JSON.parse` across Firefox's isolated-to-MAIN Xray compartment boundary so clicking **⬇ Save** or **↗ Share** no longer stalls indefinitely at `"Preparing download…"`.
  - Preserved native `HTMLAnchorElement.prototype.click` when saving generated `blob:` downloads, extended `revokeObjectURL` delay to `30s` for slow/large saves, added video-thumbnail guard so unbuffered video bubbles prompt cleanly instead of saving poster images, and added canvas PNG conversion for desktop image clipboard share fallback.

## [2.4.5] — 2026-12-06

### Added
- **Telegram Web Media, Video, File & Message Downloader + Share (`src/scripts/telegram-saver-main.js`, `src/scripts/telegram-suite.js`, `src/manifest.base.json`, `src/shared/config.js`, `src/options/`, `src/popup/`):**
  - Supports both **Telegram Web K** (`/k/`) and **Telegram Web A** (`/a/`) on `web.telegram.org`, including private groups and saving-restricted (`noforwards`) chats.
  - Injects **⬇ Save** & **↗ Share** controls onto Media Viewer toolbars and message/file/media bubbles, supporting `<video>` (Range-fetched `/k/stream/`, `/a/progressive/`, `blob:`, and bounded MSE `SourceBuffer` capture), photos/canvas, `<audio>`/voice notes, document blobs, and message text.
  - Adds **Unlock Restricted Copy, Selection & Right-Click** (`tgUnlockCopy`) to restore `user-select: text`, context menus, drag/copy, and native media controls without `controlsList="nodownload"`.
  - Adds **`Telegram Web`** tab in Control Center, toggles in Popup, and `Telegram Saved` counter in `statsGrid`.

## [2.4.4] — 2026-12-06

### Fixed
- **Filter Lists & uBO RAM Explosion / Firefox Hang Fix (`src/shared/filter-engine.js`, `src/shared/ubo-catalog.js`, `src/background.js`, `src/scripts/site-cleaner.js`, `src/options/options.js`, `src/options/options.css`):**
  - Replaced `chunks.join('\n').split(/\r?\n/)` inside `parseFilterText()` / `compileAllEnabledFilters()` with zero-copy line streaming (`indexOf('\n')`), eliminating massive temporary string array allocations when importing or syncing large filter lists.
  - Added `{ statsOnly: true }` mode for list import parsing (count rules without retaining huge `Set`/rule object graphs) and enforced compilation caps (`CUSTOM_DNR_MAX_RULES` network / `4,000` global cosmetic / `18,000` domain cosmetic) so multi-megabyte lists no longer allocate hundreds of megabytes of dead MV3 rule objects.
  - Switched `HaGeZi` default in `src/shared/ubo-catalog.js` from heavy `multi.txt` (~500k domains) to `light.txt` (keeping `multi.txt` as an optional non-default entry), collapsed non-core catalog categories by default (`open: false`), and lowered batch fetch concurrency to `2` with inter-batch yields.
  - Guarded `site-cleaner.js` fallback so content tabs skip compiling multi-megabyte stores (`> 600 KB`) directly and listen for precompiled `COSMETIC_CACHE_KEY` updates instead.
  - Coalesced `background.js` `storage.onChanged` filter sync triggers (`350ms` debounce) and suppressed self-triggered `storage.onChanged` full reloads/re-renders inside `options.js`.
  - Removed `contain: layout style`, heavy body `radial-gradient` layers, and flex `word-break: break-all` thrash from `options.css` so scrolling through uBlock Catalog and Installed Filter Lists stays light and smooth.

## [2.4.3] — 2026-12-06

### Fixed
- **Control Center Speed & Click Responsiveness (`src/options/options.js`, `src/options/options.css`):**
  - Removed synchronous `compileAllEnabledFilters()` re-parsing from `renderFilters()` (now sums pre-parsed `list.stats` + cached custom `myFilters` in `< 1ms` instead of re-parsing megabytes of filter lists on every click or keystroke).
  - Replaced unconditional re-rendering of `renderZapper()`, `renderLearning()`, `renderFilters()`, and `renderBpcSitesGrid()` inside `applyViewFilter()` with lazy visibility + dirty-state rendering (`renderIfVisible`) so switching tabs or toggling checkboxes never rebuilds hidden DOM trees.
  - Added `120–160ms` debouncing across live search and filter inputs (`#settingsSearch`, `#uboCatalogSearch`, `#myFiltersTextarea`, `#bpcSiteSearch`).
  - Removed sticky `backdrop-filter: blur(14px)` from `.sidebar` and `.topbar` and added CSS `contain: layout style` on `.panel-group` to eliminate compositor blur readback lag in Firefox and Chromium.

## [2.4.2] — 2026-12-06

### Improved
- **Organized Control Center Dashboard (`src/options/options.html`, `src/options/options.css`, `src/options/options.js`):**
  - Grouped sidebar sections into clear categories (**General**, **Protection**, **Platforms**, **Customization**, **System**) for instant scanning.
  - Set **Overview & Hub** as the clean default landing tab (remembers the last visited tab in `localStorage`) instead of opening on an ungrouped multi-screen scroll wall, while keeping **All Settings** one click away.
  - Added a clickable **Quick Jump & Shield Status** hub inside Overview showing live status pills for Security Shield, YouTube Suite, Social & Spotify, Filter Lists, Userscripts, and Paywall/Sites.
  - Added a **No matching settings found** empty state with a **Clear Search** action, included userscript titles in global search, and auto-cleared search when switching sidebar tabs.

## [2.4.1] — 2026-12-06

### Fixed
- **YouTube & Per-Tab Loading Speed Optimization (`src/manifest.base.json`, `src/rules/adblock_rules.json`, `src/shared/filter-engine.js`, `src/background.js`, `src/scripts/site-cleaner.js`, `src/scripts/security-shield.js`):**
  - Removed `shared/threat-feeds.js` (`450 KB` / `22,000` strings) from `<all_urls>` content scripts in `manifest.base.json` so background `tabs.onCreated`/`onUpdated`, Download Guard, and DNR enforce all `22,000 + 200,000` threat rules with zero per-tab startup parsing delay or RAM bloat.
  - Added `saveCosmeticCache` / `getCosmeticCache` (`dueblockerCosmeticCacheV1`) so custom/uBO filter lists are compiled once in `background.js` instead of re-parsing tens of thousands of filter lines on every tab and iframe load.
  - Added `excludedInitiatorDomains` (`youtube.com`, `youtu.be`, `youtube-nocookie.com`) to the `11` Google/DoubleClick/2MDN/GoogleAPIs rules in `src/rules/adblock_rules.json` (`791–8000`) and automatically in `buildDnrRulesFromCompiled()` for custom/uBO rules matching Google/YouTube ad/metrics domains so YouTube never hits anti-adblock DNR stalls.
  - Disabled `security-shield.js` 450ms DOM heuristic `MutationObserver` on `isSafeBrandHost` sites (e.g., `youtube.com`, `facebook.com`) and replaced `document.body.innerText` with `document.body.textContent` to prevent forced layout reflows.

## [2.4.0] — 2026-12-05

### Added
- **uBlock Origin Categorized Filter Catalog (`src/shared/ubo-catalog.js`, `src/options/`):**
  - Added expandable, searchable catalog of official uBlock Origin, EasyList, AdGuard, Cookie Notices, Social Widgets, Annoyances, HaGeZi, and Regional filter lists with one-click **Enable uBO Defaults**, per-list active status badges, and **`+ Import All uBlock Lists`** preset.
- **Userscripts Manager & `GM_*` API Engine (`src/shared/userscript-engine.js`, `src/background.js`, `src/scripts/site-cleaner.js`, `src/options/`, `src/popup/`):**
  - Added a dedicated **Userscripts** tab in Control Center and `Userscripts Engine` toggle in Popup powered by optional MV3 `userScripts` permission (`build.py` updated for Firefox & Safari too).
  - Supports `.user.js` drag-and-drop import, direct URL & auto-resolved GreasyFork/SleazyFork script installation, `+ Anti-AdBlocker Off` quick install, full `==UserScript==` code editor, backup/restore integration, and SSRF-hardened `GM_xmlhttpRequest` (`isPrivateOrLocalHost` block + `8 MB` cap + `credentials: 'omit'`).

## [2.3.7] — 2026-12-05

### Fixed
- **Same-Origin Link Anti-Hijack Shield for `cracktv.me` (`src/scripts/security-shield-main.js`):**
  - Prevented client-side JS click interceptors on `cracktv.me` from hijacking clean same-origin schedule links (such as `/motorsports/sky-sports-f1-sky-f1-online`) and redirecting users to `/home` by stopping event propagation on `pointerdown`, `mousedown`, `mouseup`, `touchstart`, and `click` in `window` capture phase at `document_start` while preserving native `<a href>` navigation.

## [2.3.6] — 2026-12-05

### Fixed
- **Encoded Rotating Popunder Token Detection & Native Click-Trap Guard (`src/shared/threat-intel.js`, `src/scripts/security-shield-main.js`, `src/scripts/site-cleaner.js`, `src/background.js`):**
  - Added `openorder.pro` (`DNR 5037`, `POPUNDER_AD_HOSTS`, `POPUNDER_OPEN_RE`) and a general obfuscated ad-token path matcher (`/^\/(?:[A-Za-z0-9]{1,4}\/)?(?=[^/]*_[^/]*_)(?=[^/]*[-.][^/]*[-.])[A-Za-z0-9_.-]{45,}/`) catching encoded rotating popunder URLs like `openorder.pro/bV3WV_0...` and `gripping-table.com/aJW-...` across any domain.
  - Added capture-phase `<a target="_blank">` click-trap interception at `document_start` in `security-shield-main.js` and `site-cleaner.js` before page scripts or native browser navigation can open ad tabs, feeding every blocked URL directly into Self-Learning + Alert Toast.

## [2.3.5] — 2026-12-05

### Added
- **Self-Learning Auto-Block & On-Page Alert Toast for Redirects (`src/background.js`, `src/scripts/site-cleaner.js`, `src/scripts/security-shield.js`):**
  - Added `recordBlockedRedirect()` in `src/background.js` wired to both `wblock:popunder:blocked` (all frames via `site-cleaner.js`) and `evaluateAndMaybeBlockTab()` (`tabs.onCreated` / `tabs.onUpdated`).
  - Logs blocked redirect/popunder target domains into the **Self-Learning Engine** (`riskDelta: 80` for known ad/popunder patterns for instant DNR promotion, `40` for unknown third-party redirects promoting to dynamic DNR `7001`–`7060` on the 2nd attempt, excluding `SAFE_BRAND_DOMAINS` and first-party hosts).
  - Displays a crisp dismissible on-page alert toast (`#dueblocker-redirect-toast`) showing the blocked redirect domain and Self-Learning status (`Redirect Blocked & Auto-Learned` / `Logged to Learning`), plus increments `webAdsBlocked` and `popundersBlocked` in `cleanClickLocksAndStreamAds()`.

## [2.3.4] — 2026-12-05

### Fixed
- **Click-Lock, Black Overlay & Synthetic Popunder Shield (`src/scripts/security-shield-main.js`, `src/scripts/security-shield.js`, `src/scripts/site-cleaner.js`, `src/shared/threat-intel.js`):**
  - Blocked empty/`about:blank` `window.open()` popunders and hooked `HTMLAnchorElement.prototype.click` to stop detached or third-party `<a target="_blank">.click()` redirects during user gestures.
  - Added all-frame `cleanClickLocksAndStreamAds()` + `blockAdTrapClicks()` in `src/scripts/site-cleaner.js` to unlock `pointer-events: none`, remove full-screen dark/transparent click-trap overlays in both top pages and embed iframes, strip `.na-banner-slot` / `.stream-native-banner` / `aside.stream-help-info` / `[data-openuri]` / `iframe[src*="gripping-table.com"]` / `div[class^="▶"]`, and suppress `[data-openuri]` / `imgcdnngx.com` clicks in capture phase.
  - Added `cracktv.me` rotating ad/redirect domains and path patterns (`^/\d/[a-f0-9]{16,}`, `^/b/3BV\.`) to `POPUNDER_AD_HOSTS` / `POPUNDER_URL_RE` in `src/shared/threat-intel.js` so background tab guard auto-closes any slipped popunder tab.

## [2.3.3] — 2026-12-05

### Fixed
- **All-Frame Popunder Shield & `cracktv.me` Rotating Ad Block (`src/manifest.base.json`, `src/scripts/security-shield-main.js`, `src/background.js`, `src/scripts/site-cleaner.js`):**
  - Enabled `scripts/security-shield-main.js` across **all frames (`all_frames: true`)** so embedded video player iframes (`fallafar.me`, `lonpapil.eu`, `dervlin.me`) cannot open popunder/redirect tabs via `window.open()`.
  - Broadened hijacked gesture detection in `security-shield-main.js` (`now - Math.max(lastBgClickAt, lastTrustedAnchorAt) < 1200`) and added `budgetezy.org`, `gripping-table.com`, `imgcdnngx.com`, `rapidadexchange.com`, `phojpirkmivux.space`, `vmtkqtpjuitbv.space`, `czernik.org`, `nresystems.com`, and `storageimagedisplay.com` to `POPUNDER_OPEN_RE`.
  - Added dynamic DNR rule `5036` (`||gripping-table.com^`) and cosmetic selectors for `[data-openuri]`, `iframe[src*="gripping-table.com"]`, and `div[class^="▶"]`.

## [2.3.2] — 2026-12-05

### Fixed
- **Element Zapper Reliability (`src/scripts/site-cleaner.js`):**
  - Temporarily sets `iframe { pointer-events: none !important; }` while Zapper is active so cross-origin ad/embed iframes can be hovered and zapped cleanly.
  - Intercepts `pointerdown`, `mousedown`, `mouseup`, `touchstart`, and `click` on `window` in capture phase while Zapper is active so popunder/click-trap handlers (`openPop` / `[data-openuri]`) cannot fire when zapping.
  - Supports arbitrary non-empty `id` attributes via `CSS.escape`, validates selectors before saving, and hides zapped elements immediately (`0ms`).
- **`cracktv.me` Ad & Popunder Blocking (`src/background.js`, `src/scripts/site-cleaner.js`):**
  - Added dynamic DNR rules `5028`–`5035` (`phojpirkmivux.space`, `rapidadexchange.com`, `vmtkqtpjuitbv.space`, `czernik.org`, `nresystems.com`, `storageimagedisplay.com`, `budgetezy.org`, `imgcdnngx.com`) and cosmetic selectors for `.stream-native-banner`, `.na-banner-slot`, `[data-openuri*="budgetezy.org"]`, and `a[href*="imgcdnngx.com"]`.

## [2.3.1] — 2026-12-05

### Fixed
- **Spotify Web Audio Ad Leak & `0:30` MSE Stall Fix (`src/scripts/spotify-adblock-main.js`):**
  - Hooked `HTMLMediaElement.prototype.play`, `window.Audio`, and media lifecycle events (`play`, `playing`, `loadedmetadata`, `durationchange`, `timeupdate`) in `MAIN` world to catch detached `new Audio()` instances not attached to the DOM with `0ms` delay.
  - Added `XMLHttpRequest` interception alongside `window.fetch` for Spotify ad-logic/tracker endpoints, missing-track-link detection in `[data-testid="now-playing-widget"]`, `volume = 0` + `muted = true` + `playbackRate = 16`, and single-seek guard (`seekedAds`) to prevent `0:30 / 0:30` MSE stalls while restoring user's exact `muted`, `volume`, and `playbackRate` when music resumes.
- **Spotify Clean UI, Modal Auto-Dismiss & Script Reliability (`src/scripts/spotify-suite.js`):**
  - Fixed `cfg.isHostInList` and `api.runtime.sendMessage({ action: 'wblock:stat', key: 'spotifyAdsBlocked', delta: 1 })` calls so `init()` runs cleanly without silent errors.
  - Added synchronous `0ms` CSS injection at `document_start`, React-proof `[data-dueblocker-hidden="1"]` hiding for `Explore Premium` / `Upgrade to Premium` buttons, auto-dismissal of Premium offer modals (`"Get 2 months of Premium"` / `"Welcome back offer"`), and hiding of `"Your music will continue after the break"` / `"Advertisement · X of Y"` right-sidebar ad panels.

## [2.3.0] — 2026-12-05

### Added
- **Spotify Web Player Section (`open.spotify.com`):**
  - Added dedicated **Spotify Web** section in Control Center (`src/options/options.html`) and Popup (`src/popup/popup.html`) with **`spotifyAdBlocker`** and **`spotifyCleanUi`** toggles plus **`Spotify Ads`** KPI card in Overview & Stats.
  - Added dynamic DNR rules (`5022`–`5027` in `src/background.js`) blocking `spclient.wg.spotify.com/ad-logic/`, `/ads/`, `/sponsored-playlists/`, `ads-fa.spotify.com`, `adeventtracker.spotify.com`, and `gabo-receiver-service.spotify.com`.
  - Added `src/scripts/spotify-adblock-main.js` (MAIN-world `fetch` ad-endpoint neutralizer) and `src/scripts/spotify-suite.js` (auto-mute/skip for slipped ad breaks with mute-state restoration + CSS hiding of "Upgrade to Premium" buttons, billboard ads, and sponsored cards).

## [2.2.0] — 2026-12-05

### Added
- **30,000 Built-In Offline DNR Rules (Zero Manual Setup Required):**
  - Expanded `src/rules/adblock_rules.json` from `790` to **`8,000` rules** (preserving all `790` curated/noop/header rules + adding deduplicated **Peter Lowe** & **HaGeZi Light** domains, excluding `SAFE_BRAND_DOMAINS`).
  - Expanded `src/rules/malware_rules.json` from `1,930` to **`11,000` rules** (**Abuse.ch URLhaus** + **HaGeZi TIF Mini**).
  - Expanded `src/rules/scam_rules.json` from `6,000` to **`11,000` rules** (**Phishing Army** + **HaGeZi TIF Mini**).
- **22,000 Offline Pre-Paint Threat Domains (`src/shared/threat-feeds.js`):**
  - Bundled `11,000` malware + `11,000` scam domains directly into `WBlockThreatFeeds` for instant synchronous `tabs.onCreated`/`tabs.onUpdated` pre-DNS blocking.
- **200,000 Background-Only Threat Cache (`src/background.js`):**
  - Raised `BG_FEED_MAX_PER_CAT` from `50,000` to **`100,000`** (`100,000` malware + `100,000` scam = `200,000` total background-only threat domains in `dueblockerBgFeedsV1`, `0 MB` per-tab RAM).
  - Fixed `FEED_URLS.hageziTifMini` path to `adblock/tif.mini.txt` so 24-hour background sync fetches HaGeZi TIF Mini cleanly.

## [2.1.0] — 2026-12-05

### Added
- **Popunder & Ad-Redirect Shield (`popunderShield` in `src/scripts/security-shield-main.js`, `src/scripts/security-shield.js`, `src/shared/threat-intel.js`, `src/background.js`):**
  - Blocks unrequested third-party `window.open()` popunders, removes full-viewport invisible click-trap overlays (`zIndex >= 50` / transparent click traps, skipping video players), intercepts popunder/redirect ad links on click, and auto-closes popunder tabs via `tabs.onCreated` / `tabs.onUpdated` — while preserving legitimate OAuth logins (`Google`, `Apple`, `Microsoft`) and payment checkouts (`Stripe`, `PayPal`, `bKash`, `Nagad`, `SSLCommerz`, `Shopify`).
- **100% On-Device Zero-Day Super Malware Upgrade (`Zero Per-Tab Bloat`):**
  - **Zero-Day Domain AI & Levenshtein Typo Scorer (`src/shared/threat-intel.js`):** Detects brand lookalike typosquats within edit-distance 1–2 (`bkaash`, `nagaad`, `mircosoft`, `paypai`, etc.), DGA high-entropy randomized domains (`entropy >= 3.65`), and deceptive brand subdomains offline before appearing on blocklists.
  - **Background-Only 100k Threat Feed Cache (`dueblockerBgFeedsV1` in `src/background.js`):** Syncs up to `50,000` malware domains (**URLhaus** + **HaGeZi TIF Mini**) and `50,000` scam domains (**Phishing Army**) into a background-only `Set` (`0 MB` extra per-tab RAM).
  - **Payload & Script Dropper Guard:** Blocks `data:text/html` phishing/payload URLs and obfuscated `eval(atob(...))` / `Function(atob(...))` dropper scripts.
- **AMO Linter Warning Cleanup & Repo Hygiene (`build.py`, `.gitignore`):**
  - Updated Firefox `browser_specific_settings` to `strict_min_version: "140.0"` and added `gecko_android.strict_min_version: "142.0"` to eliminate `data_collection_permissions` version-mismatch AMO linter warnings; added `chromium/_metadata/` to `.gitignore`.

## [2.0.0] — 2026-12-02

### Added
- **Full Bypass Paywalls Clean v4.4.9.2 Engine (`src/bpc/`, `src/background.js`, `src/options/`, `build.py`):**
  - Integrated the full BPC v4.4.9.2 engine (`sites.js`, 8 regional `cs_local/` content scripts, `contentScript*.js`, `purify.min.js`, `clearCookies.js`, `sites_custom.json`, `sites_updated.json`) alongside DueBlocker's Universal A–Z Login & Blur Unlocker (`src/scripts/bpc-paywall.js`) and safe e-commerce/auth exclusions.
  - Added full **BPC Control Dashboard** inside Control Center (**Paywall & Popups**): Supported/Active site counts, searchable per-site checkboxes, **Clear Cookies** by domain, **Excluded Domains**, **Custom BPC Sites (JSON)** editor/importer, and manual **Update Sites Rules** / **Reset BPC Defaults** buttons.
  - Configured cross-browser cleanly in `build.py`: Firefox builds receive `webRequest` + `webRequestBlocking` + `cookies`, while Chromium/Safari use MV3 `declarativeNetRequest.updateSessionRules` + `cookies` (fixed `ext_chromium` detection, `bpc/` paths, disabled automatic `gitflic.ru` startup pings, and enforced sender verification on `dueblocker:bpc:*` messages).
- **Custom Filter Lists & My Custom Filters (`src/shared/filter-engine.js`, `src/background.js`, `src/scripts/site-cleaner.js`, `src/options/`, `src/popup/`):**
  - Added full uBlock Origin / Adblock Plus (`||domain^`, `@@||allow^`, `$third-party`, `$script`, `##cosmetic`, `#@#cosmetic`) & Hosts (`0.0.0.0`) filter compiler compiling up to `4,500` dynamic MV3 DNR rules (`10000`–`14499`) and document-start cosmetic CSS injection.
  - Added **Filter Lists & Import** tab in Control Center with drag-and-drop file import, HTTPS-only SSRF-guarded URL list import + quick presets (Peter Lowe, HaGeZi Light, EasyList, EasyPrivacy), live rule counter, **My Custom Filters** editor, and `customFiltersEnabled` switch in Popup & Settings.
- **YouTube Suite Enhancements (`src/shared/config.js`, `src/scripts/youtube-suite.js`, `src/popup/`, `src/options/`):**
  - Added SponsorBlock **`preview`** (Preview / Recap), **`filler`** (Filler Tangent), and **`hook`** (Hook / Greetings) categories to default skips and Control Center pills.
  - Added dedicated **`deArrowThumbnails`** toggle (`DeArrow Clean Thumbnails`) alongside DeArrow title replacement.
- **Unified Backup & Restore (`src/options/options.js`):**
  - Export/Restore now packages `settings`, `customFilters`, and `bpc` custom/excluded rules in a single JSON snapshot while remaining backwards-compatible with v1.x settings backups.

## [1.6.0] — 2026-12-02

### Added
- **Self-Learning Adaptive Ad & Malware Engine + Community Threat Report Auto-Sync (`src/shared/learning-engine.js`, `src/shared/threat-intel.js`, `src/scripts/security-shield.js`, `src/scripts/site-cleaner.js`, `src/background.js`, `src/options/`, `src/popup/`):**
  - **Local Adaptive Learning & Reputation Engine (`dueblockerLearningV1`):** Builds on-device site reputation history (`trusted` / `neutral` / `caution` / `blocked`) as you browse new websites without uploading any URLs. Clean visits build trust (`trustScore`), while blocked malware/scam triggers (`+55` risk) and heavy intrusive ad density (`+10` risk) log threat signals.
  - **Auto-Generated Threat & Ad Rules:** Domains hitting `riskScore >= 75` (or repeated threat blocks) are automatically promoted into `learnedThreats` and enforced via pre-paint Warning Page checks + dynamic DNR subresource block rules (`7001`–`7060`). Newly observed ad-wrapper selectors are automatically learned per host (up to 12 safe selectors/site, protected with `:not(:has(main, article, header, nav, footer, h1, h2, h3, p, form, input))`) and injected early on repeat visits.
  - **Optional Community Threat Report Sync (`threatFeedSync`):** Lazily refreshes local threat intelligence every 24h (or via **Sync Threat Reports Now**) from public **Abuse.ch URLhaus** and **Phishing Army** domain lists using anonymous `GET` (`credentials: 'omit'`).
  - **Control Center "Adaptive Learning" Tab & Popup Toggles:** Added `Adaptive Learning Engine` & `Threat Report Auto-Sync` toggles, live **Learned Rules** KPI card, sync status bar, auto-promoted threat & ad-selector viewer, and searchable per-site reputation history with one-click **Forget** / **Clear Learning Memory** actions.

## [1.5.2] — 2026-12-02

### Added
- **Zero-Compromise Download, Clipboard & Formjacking Shield + 7,930 Offline Threat Rules:**
  - **Real-Time Browser Download Guard (`downloads` API in `src/background.js`, `src/shared/threat-intel.js`, `src/warning/blocked.js`):** Cancels, removes, and erases flagged downloads **before** execution — stopping double-extension masquerades (`*.pdf.exe`, `*.jpg.scr`), high-risk OS script payloads (`.hta`, `.vbs`, `.ps1`, `.bat`, `.cmd`, `.scr`, `.pif`, `.lnk`, `.reg`), MotW-bypass disk images (`.iso`, `.img`, `.vhd`), `blob:`/`data:` executable droppers, and unverified executables/installers from untrusted domains with a full-screen Warning Page displaying the blocked filename.
  - **7,930 Live Offline Threat Intelligence Rules (`src/rules/malware_rules.json`, `src/rules/scam_rules.json`, `src/shared/threat-feeds.js`):** Bundled `1,930` active **Abuse.ch URLhaus** + curated malware domains and `6,000` active **Phishing Army** + curated phishing/scam domains (`O(1)` `Set` lookup + MV3 DNR subresource blocks) 100% locally offline.
  - **MAIN-World Clipboard Hijack Shield (`src/scripts/security-shield-main.js`):** Blocks silent ClickFix `navigator.clipboard.writeText()` and `copy` hijacks attempting to inject `powershell`, `mshta`, `cmd /c`, `certutil`, or `curl | sh` commands and immediately raises the Malware Warning Page.
  - **Formjacking / Payment Skimmer & Insecure Password Guard (`src/scripts/security-shield.js`):** Blocks forms with password or credit-card fields submitting cross-origin to unverified third-party domains or unencrypted `http://` public hosts.

## [1.5.1] — 2026-12-02

### Improved
- **Faster Malware & Scam Interception + Expanded Coverage (`src/background.js`, `src/shared/threat-intel.js`, `src/scripts/security-shield.js`, `src/rules/`):**
  - Added synchronous in-memory `cachedSettings` + `tabs.onCreated` (`pendingUrl` / `url`) + `tabs.onUpdated` fast path so threat URLs are redirected before DNS lookup or remote page paint.
  - Added capture-phase outbound/download click interception (`attachClickGuard`), hidden `<meta http-equiv="refresh">` drive-by redirect blocking, and invisible clickjacking overlay removal in `security-shield.js`.
  - Added standard AV & Browser Guard test coverage (`iptest.malwarebytes.com`, `eicar.org` / `eicar.com*`, AMTSO malware/drive-by/PUA/phishing feature checks, `testsafebrowsing.appspot.com/s/*`), expanded offline DNR rulesets (`malware_rules.json` 40 rules, `scam_rules.json` 28 rules), high-risk script download blocking (`.hta`, `.vbs`, `.ps1`, `.bat`, `.cmd`, `.scr`), and DNS-free `wblock:security:testWarning` handler for Control Center test buttons.

## [1.5.0] — 2026-12-02

### Added
- **Malwarebytes-Style Security Shield (`Malware Protection` + `Scam & Phishing Protection`) & Warning System:**
  - **100% Offline Threat Intelligence & DNR Rulesets (`src/shared/threat-intel.js`, `src/rules/malware_rules.json`, `src/rules/scam_rules.json`):** Added bundled MV3 DNR subresource blocking (`dueblocker_malware` 24 rules, `dueblocker_scam` 20 rules) and zero-lookup offline threat inspection covering cryptojacking miners, fake browser updates, PUP/dropper hosts, IP loggers, crypto giveaways, and brand-impersonation domains.
  - **Real-Time Heuristic Engine (`src/scripts/security-shield.js`):** Detects brand-new zero-day threats locally at runtime: fake tech-support/virus lock screens (with automatic fullscreen exit), ClickFix / fake CAPTCHA clipboard shell-command traps, fake browser update `.exe`/`.ps1` baits, inline cryptojacker scripts, raw public-IP HTTP password forms, punycode `xn--` homographs, and typosquatted login impersonation pages.
  - **Full-Screen Warning Page (`src/warning/blocked.html`, `blocked.css`, `blocked.js`):** Malwarebytes-style Malware (crimson) and Scam/Phishing (amber) shield interstitial displaying blocked website, category, detection source, reason, **`Go Back to Safety`** safe navigation, **`Allow once (this session)`**, and **`Do not block this site again`** permanent allowlist.
  - **Popup, Control Center & Background Integration (`src/background.js`, `src/popup/popup.html`, `src/options/options.html`):** Added `Malware Protection` and `Scam & Phishing Protection` ON/OFF toggles, live `Malware Blocked` & `Scams Blocked` KPI cards, **Security Shield** panel with interactive allowlists and 1-click offline **Test Malware Warning** / **Test Scam Warning** buttons, plus DNR session/permanent allowlist overrides (`6001`–`6002`).

## [1.4.13] — 2026-12-02

### Security
- **Background Fetch Allowlist & Sender Check (`src/background.js`):**
  - Added strict `sender.id === api.runtime.id` validation to `handleMessage`.
  - Restricted `fetchBpcUrl` to `HTTPS`-only, `GET`-only, `credentials: 'omit'`, blocked private/localhost/loopback IP ranges, and allowlisted only known Archive/Wayback hosts (`archive.today`, `archive.ph`, `archive.is`, `archive.md`, `archive.li`, `archive.vn`, `web.archive.org`, `archive.org`).
- **Hardened Inline HTML Sanitizer (`src/scripts/bpc-paywall.js`):**
  - Added `IFRAME`, `EMBED`, `FRAME`, `FRAMESET`, `STYLE`, `TEMPLATE`, and `FORM` to `DANGEROUS_TAGS` and checked `action`, `formaction`, `poster`, `background`, and `srcset` attributes alongside `href`/`src`/`xlink:href` against `javascript:` / `vbscript:` / `data:text/html` payloads.

## [1.4.12] — 2026-12-02

### Changed
- **Redesigned Advanced Settings Control Center (`src/options/options.html`, `src/options/options.css`, `src/options/options.js`):**
  - Built a modern sidebar-driven **Control Center** with dark glass styling, dynamic version badge, sidebar Master Protection toggle, tabbed section filtering (`All Settings`, `Overview & Stats`, `YouTube Suite`, `Facebook & Social`, `Web, Ads & Privacy`, `Paywall & Popups`, `Site Rules & Zapper`, `Backup & Reset`), and instant live search (`/` shortcut).
  - Exposed **all** core extension toggles directly in Advanced Settings with auto-saving switches plus **Quick Profiles** (**Recommended**, **Strict Focus Mode**, **Minimal Ads-Only**).
  - Added color-coded **SponsorBlock** category pills (with **All** / **Default** buttons), 8 live KPI **Statistics** cards (including the previously missing **`Web & Search Ads`** counter), interactive removable domain chips + bulk textarea edit for **Paused Sites** and **No-Autoplay Allowlist**, searchable **Element Zapper Rules** (`Clear All Rules`), live `storage.onChanged` sync with the popup, and **Factory Reset**.

## [1.4.11] — 2026-12-02

### Fixed
- **Zero False Archive Banners on Directory/General Sites (`src/scripts/bpc-paywall.js`):**
  - Removed generic `[id*="paywall" i]` / `[data-testid="paywall"]` matches and skipped hidden/0×0 elements in `UNIVERSAL_VENDOR_WALL_SEL` so harmless sections on non-paywalled websites (like `allnewspaperbd.net`) are never removed.
  - Restricted `tryArchiveOrWayback()` strictly to explicit hard-paywall publisher handlers (`nytimes.com`, `theathletic.com`, `au_newscorp_domains`, etc.), while `runUniversalPaywallEngine()` only performs silent inline JSON recovery — completely eliminating unwanted `DueBlocker BPC > Read full article: archive.today | Wayback Machine` banners on ordinary websites.

## [1.4.10] — 2026-12-02

### Fixed
- **Prevented False `Read full article` Archive Banners on Homepages & Stores (`src/scripts/bpc-paywall.js`):**
  - Added `isLikelyPaywalledArticlePage()` so universal JSON/Archive/Wayback article recovery only triggers on actual article pages (skipping homepages `/`, category/tag/shop/product pages, WooCommerce, and Shopify storefronts like `keyngadget.com`).
  - Tightened `UNIVERSAL_VENDOR_WALL_SEL`, `UNIVERSAL_PAYWALL_TEXT_RE` (removed generic `"Already have an account?"` / `"creating a free account"` / `[class*="subscribe-modal"]`), and `safeEl()` (never removes modals containing `input[type="password"]`, login forms, or cart forms).

## [1.4.9] — 2026-12-02

### Security & Safety
- **Hardened E-Commerce, Shopping Cart, Form & Payment Gateway Exclusions (`src/scripts/bpc-paywall.js`, `src/scripts/site-cleaner.js`):**
  - Expanded `BPC_EXCLUDED_HOSTS` and `UNIVERSAL_AUTH_PATH_RE` / `isAuthPath()` to protect Shopify `/checkouts/...`, `/cart`, `/basket`, `/onepagecheckout`, `pay.*` subdomains, `sslcommerz.com`, `aamarpay.com`, `razorpay.com`, `payoneer.com`, and `wise.com` alongside `paypal.com`, `stripe.com`, `bkash.com`, `nagad.com`, `amazon.*`, and strict login/billing paths.
  - Added `form, input` guards to `UNIVERSAL_WEB_AD_CSS` `[data-ad-size]`, `[data-ad-tar]`, and `[class*="ads-container"]` rules so no login, payment, or checkout form container can ever be hidden.

## [1.4.8] — 2026-12-02

### Fixed
- **Anti-Adblock Bypass on `/checkout/...` Editorial Paths (`src/scripts/site-cleaner.js`, `src/scripts/bpc-paywall.js`):**
  - Fixed `isAuthPath()` / `UNIVERSAL_AUTH_PATH_RE` matching `/checkout` on shopping-editorial news sections (such as `www.news.com.au/checkout/...`), which caused `site-cleaner.js` to abort before injecting Admiral CSS or running `runPaywallCleanup()`.
  - Split `ADBLOCK_NAG_CSS` (always runs on non-excluded hosts when `paywallCleaner` is enabled) from `PAYWALL_CSS`, and ensured Admiral (`decodeURIComponent` / `/pb/?utm_source=` / `ADBLOCK_NAG_TEXT_RE`) + FundingChoices cleanup runs even when a site serves an anti-adblock modal on `/checkout` or `/subscribe` paths, while strict payment/auth routes (`/checkout/cart`, `/checkout/payment`, `/login`, `/signin`) remain protected.

## [1.4.7] — 2026-12-02

### Fixed
- **Randomized Percent-Encoded Admiral Modal Bypass (`src/scripts/site-cleaner.js`):**
  - Fixed `news.com.au` and `theaustralian.com.au` Admiral anti-adblock overlays (`g%65%74%61%64%6d%69%72%61%6c.com`, `getadmir%61%6c.com`) escaping fixed substring checks due to per-site random percent-encoding.
  - Added `[data-wblock-nag-hidden="1"]` and Admiral structural/campaign CSS rules (`body > div:has(a[href*="/pb/?utm_source="])`, `body > div:has(a[href*="utm_medium=pb"][href*="utm_campaign=e"])`, `body > div:has(a[href*="6M6VTS3mmHXGbFjM8"])`, `div:has(> div > a[href*="/pb/?utm_source="])`) guarded with `:not(:has(main, article, header, footer))` so Admiral's inline `style="display: initial; visibility: initial;"` can never unhide the modal.
  - Added `safeDecodeUrl()` (`decodeURIComponent`) link scanning, child fixed-position wrapper checks, and expanded `ADBLOCK_NAG_TEXT_RE` phrases (`detected an ad blocker`, `Disabling Your Ad Blocker`, `Allow ads on ...`, `adding us to your adblocker`).

## [1.4.6] — 2026-12-02

### Added
- **Universal News Portal Ad-Slot & Sticky Header Ad Collapse (`src/scripts/site-cleaner.js`, `src/rules/adblock_rules.json`):**
  - Added pure-CSS zero-gap collapse rules (strictly guarded with `:not(:has(main, article, header, nav, footer, ...))`) and DOM cleanup for `[class*="ads-container"]` (e.g. `.header_ads-container.sticky`), `[data-ad-size]`, `[data-ad-tar]`, `[id^="ad-hybrid-"]`, `[id^="ad-halfpage-"]`, `[id^="ad-leaderboard-"]`, `[id^="ad-billboard-"]`, `[id^="ad-mrec-"]`, `.ad-hybrid`, `.ad-block`, `.ad-halfpage`, `.ad-leaderboard`, `.ad-billboard`, `.ad-mrec`, and `div[data-type="billboard|halfpage|leaderboard|mrec"]` affecting `theaustralian.com.au`, `news.com.au`, and modern media sites.
  - Added static DNR rule `790` (`||ncaudienceexchange.com^`) to block News Corp Australia audience/ad-exchange telemetry (total `790` rules).
- **Universal & News Corp Australia Paywall / Subscription Popup Cleanup (`src/scripts/bpc-paywall.js`, `src/scripts/site-cleaner.js`, `src/background.js`):**
  - Added `au_newscorp_domains` handling (`theaustralian.com.au`, `dailytelegraph.com.au`, `heraldsun.com.au`, `couriermail.com.au`, `adelaidenow.com.au`, `ntnews.com.au`, `themercury.com.au`, `geelongadvertiser.com.au`, `goldcoastbulletin.com.au`, `townsvillebulletin.com.au`, `cairnspost.com.au`) with AMP unhide, paywall barrier removal, JSON/Archive recovery fallback, and Googlebot `Referer` / `X-Forwarded-For` headers (also covering `smh.com.au`, `theage.com.au`, `afr.com`).
  - Expanded universal popup removal selectors & text patterns (`#subscription-barrier`, `[class*="subscription-wall" i]`, `[class*="subscribe-wall" i]`, `[class*="subscribe-modal" i]`, `[class*="paywall-prompt" i]`, `#regwall`, `.regwall`, `#newscorp-paywall`, `.cdp-paywall`).

## [1.4.5] — 2026-12-02

### Fixed
- **Variety Article Body Disappearing Regression (`src/scripts/site-cleaner.js`):**
  - Fixed overly broad `:has(...)` ancestor matching in `PMC_VARIETY_AD_CSS` (`div[class*="u-margin-"]`, `[class*="lrv-u-min-height-"]`, `div[data-device][data-width]`) that could match outer page/article containers containing an inline or adhesion ad slot and hide the entire article between header and footer.
  - Restricted wrapper matching to direct-child (`>`) ad containers and added strict `:not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, figure, picture, video))` guards across `PMC_VARIETY_AD_CSS`, `PAYWALL_CSS` Admiral selectors, `[class*="pmc-ad"]`, and `cleanUniversalAdWrappers()` so article content can never be collapsed.

## [1.4.4] — 2026-12-02

### Fixed
- **Variety & PMC Zero-Gap Ad Reservation Collapse (`src/scripts/site-cleaner.js`):**
  - Added `isPmcHost` detection (`variety.com`, `deadline.com`, `hollywoodreporter.com`, `rollingstone.com`, `billboard.com`, `indiewire.com`, `tvline.com`, `sheknows.com`, `bgr.com`, `robbreport.com`, `spy.com`, `sportico.com`, `wwd.com`, `goldderby.com`) and injected `PMC_VARIETY_AD_CSS` inside `applyStyles()` before first paint to collapse reserved Larva/PMC containers (`.lrv-u-min-height-800`, `[class*="lrv-u-min-height-"]:has(...)`, `div[data-device][data-width]:has(...)`, `div[class*="u-margin-"]:has(...)`, `[data-is-adhesion-ad]`, `[data-google-container-id]`, `[id^="pmc-adm-"]`, `[id^="var-dsk-"]`, `[id^="var-mob-"]`, `.adw-728`/`.adw-300`/`.adw-970`/`.adw-1`, `.adh-90`/`.adh-250`/`.adh-600`/`.adh-1`) to `0×0` with `display: none !important`, stopping page layout jumps and blank empty gaps.
  - Lowered `MutationObserver` debounce from `300ms` to `16ms` on `isPmcHost` so dynamically inserted ad slots collapse immediately without visible flicker.
- **BlogHerAds Script Retry Suppression (`src/background.js`):**
  - Added `AD_RECOVERY_BLOGHER_SCRIPT` (`5021`) redirecting `||ads.blogherads.com^` (`script`) to `/noop/empty.js` so failed `blogherads.js` / `header.js` requests resolve silently without retry errors.

### Documentation
- Synced `README.md` and `CHANGELOG.md` across all features (`v1.0.0`–`v1.4.4`), including the 789-rule DNR blocker, `/noop/empty.js` recovery redirects, dedicated **Paywall Bypass** suite, and current browser package statuses.

## [1.4.3] — 2026-12-02

### Fixed
- **Zero-Retry Noop Script Redirects for Anti-Adblock Recovery Loaders (`src/noop/empty.js`, `src/background.js`, `src/manifest.base.json`):**
  - Added `/noop/empty.js` exposed via `web_accessible_resources` and dynamic MV3 `declarativeNetRequest` redirect rules (`AD_RECOVERY_HTMLLOAD_SCRIPT`, `AD_RECOVERY_RFPX_SCRIPT`, priority `20`) so `html-load.cc` and `rfpx1.com` ad-reinsertion scripts resolve cleanly with an empty local stub instead of triggering `onerror` subdomain rotation (`0..8.html-load.cc`), `fetch(...) is null` uncaught errors, and `PMC Atlas MG` polling loops in Console.
  - Added matching high-priority dynamic blocks (`AD_RECOVERY_HTMLLOAD_BLOCK`, `AD_RECOVERY_FOU_BLOCK`) for non-script `html-load.cc` and `fouanalytics.com` probes.

## [1.4.2] — 2026-12-02

### Added
- **Anti-Adblock Recovery Proxy & Bot-Check Network Block (`src/rules/adblock_rules.json`):**
  - Added rules `788` (`||html-load.cc^`) and `789` (`||fouanalytics.com^`) to block the `html-load.cc` Admiral/anti-adblock re-injection loader (`3.html-load.cc`, `html-load.cc`) and `api.fouanalytics.com` WebSocket probe before they execute on sites like Variety (`variety.com`).

## [1.4.1] — 2026-12-02

### Fixed
- **Admiral & Generic Anti-Adblock `"Please consider allowing ads"` Modal Blocker (`src/scripts/site-cleaner.js`):**
  - Added pure-CSS `:has()` hiding rules in `PAYWALL_CSS` for Admiral containers carrying `getadmiral.com` or percent-encoded `%67e%74%61%64%6d%69%72%61%6c` links.
  - Added `hideNagOverlay()` + `ADBLOCK_NAG_TEXT_RE` inside `runPaywallCleanup()` to hide randomized-class anti-adblock modals (Variety/Admiral `"Please consider allowing ads"`, `"ALLOW ADS"`, `"Continue without supporting"`, `"Disable your ad blocker"`, FundingChoices `[class^="fc-ab-"]`) without triggering DOM re-insertion loops, while clearing scroll-lock `overflow: hidden` and `padding-right` locks.

## [1.4.0] — 2026-12-02

### Added
- **Dedicated Popup `Paywall Bypass` UI Section (`src/popup/popup.html`, `src/shared/config.js`):**
  - Added a dedicated **Paywall Bypass** section in the extension popup grouping **Bypass Paywalls Clean (BPC)** (`bpcPaywallBypass`), the new **Universal A–Z Login & Blur Unlocker** (`universalLoginWallBypass`, ON by default), and **Adblock Nag & Scroll-Lock Cleaner** (`paywallCleaner`).
- **Universal A–Z Paywall & Login-Wall Engine (`src/scripts/bpc-paywall.js`, `src/background.js`, `src/scripts/site-cleaner.js`):**
  - Added **Prothom Alo ePaper (`epaper.prothomalo.com`)** bypass hiding/removing `#paywallAnchor`, `.login-popup-backdrop`, `.paywall1`, `#premiumPopup`, and `.site-overlay` (`paywallpage` gate) so all e-paper pages remain readable without sign-in nag overlays.
  - Added `runUniversalPaywallEngine()` across all non-excluded sites (safely skipping login/auth/checkout/banking URLs and hosts): removes Piano/Tinypass/Zephr/Poool/Pelcro/Wallkit/Qi/LeakyPaywall/Evolok gates, strips English & Bengali login/subscription modal overlays and dimmed backdrops, unlocks blur/truncation/scroll locks, runs AMP unhide, and recovers truncated bodies via `__NEXT_DATA__` / `ld+json` / Archive + Wayback fallback.
  - Added MV3 DNR script rules in `src/background.js` for `buy.tinypass.com`, `experience.tinypass.com`, `assets.zephr.com`, and `cdn.poool.fr`.

## [1.3.8] — 2026-12-02

### Fixed
- **Recovered Article Layout CSS, Heatmap Tables & 914,763px SVG Fix (`src/scripts/bpc-paywall.js`):**
  - Added `addRecoveredReaderStyle()` so articles recovered via `__NEXT_DATA__` / `ld+json` (`[data-wblock-bpc-recovered="1"]`) render inside a clean `740px` centered column with NYT Cheltenham/Imperial typography, styled Athletic playoff heatmap tables (`--ft-heat-bg`), and compact inline story cards instead of full-width unstyled paragraphs.
  - Added `sanitizeRecoveredSubtree()` to strip unmounted Svelte Birdkit Sankey `<svg height="914763">` charts, `#svelte-announcer`, and inline `<style>` fragments from extracted payloads so page height no longer balloons to ~900,000px.
  - Preserved or restored the article `<h1>` headline inside `header.bpc-recovered-header`.

## [1.3.7] — 2026-12-02

### Fixed
- **NYTimes & The Athletic CSS Breakage & Infinite Height Loop (`src/scripts/bpc-paywall.js`):**
  - Removed aggressive `position: static !important` and `height: auto !important` overrides on `#__next`, `#__next > div`, `main`, and `#site-content` inside `unlockOverflow()` that broke Next.js `aspect-ratio` containers and triggered `ResizeObserver` height growth.
  - Replaced raw archive DOM swapping (`replaceChild`) in `extractAndSwapArticle()` with clean prose-only extraction into a scoped `#bpc_reader_body` card, keeping original site CSS, fonts, header, and hero layout intact without unstyled `<svg>`/`<img>` blowout.
  - Scoped attribute mutation monitoring to `aria-hidden` and `inert` only (removed `style` mutation watching) to prevent React/ResizeObserver re-trigger loops.

## [1.3.6] — 2026-12-02

### Fixed
- **NYTimes `"Keep reading The Times"` Curtain & Deep Backdrop Sweep (`src/scripts/bpc-paywall.js`):**
  - Added `"Keep reading The Times"`, `"creating a free account"`, `"free registration"`, `"You have reached your limit of free articles"`, and `"Continue reading your article"` to `NYT_REGI_RE`.
  - Expanded backdrop/bottom-sheet cleanup to deeper portal wrappers (`#__next > div > div > div`, `#site-content > div`, `[class*="gateway" i]`), lowered bottom-sheet threshold (`>= 120px`), added delayed `3000ms` pass, and placed `#bpc_archive` directly above the article `<h1>` when server-truncated so 1-click archive/Wayback links stay visible above the fold.

## [1.3.5] — 2026-12-02

### Fixed
- **NYTimes & The Athletic Deep Overlay / Shadow DOM / Auth Iframe Removal (`src/scripts/bpc-paywall.js`):**
  - Expanded modal/text matching to `h4`, `h5`, `h6`, `div`, `dialog`, open `.shadowRoot` nodes, and auth iframes (`NYT_IFRAME_GATE_SEL` covering `myaccount.nytimes.com`, `auth.nytimes.com`, `accounts.google.com/gsi`, `login`/`regi`/`paywall` frames), plus deep fixed backdrop/bottom-sheet sweeps.
  - Added `attributes` (`style`, `class`, `hidden`, `aria-hidden`, `inert`) watching with re-entry guard (`bpcNytCleaning`) to catch modals revealed after initial load or on scroll.
  - Replaced naive `<p>` tag counting with substantive word-count measurement (`substantiveWords < 220`) and added delayed article-path truncation fallback (`tryRecoverArticleJson` -> `tryArchiveOrWayback`).

## [1.3.4] — 2026-12-02

### Fixed
- **The Athletic / NYTimes Registration Modal & Dimmed Backdrop Removal (`src/scripts/bpc-paywall.js`):**
  - Added `removeNytModalByTextAndBackdrop()` inside `cleanNytAthleticOverlays()` to detect and remove the `"Log in or create a free account / Unlock this article instantly with a free registration"` bottom-sheet dialog, auth iframes (`myaccount.nytimes.com`), and orphaned full-viewport dimmed fixed backdrops while safely preserving `<article>`, `<main>`, `<header>`, and `<nav>`.
  - Cleared `inert`, `aria-hidden`, `pointer-events: none`, and overflow locks across `#__next`, `#app`, `#site-content`, and `main`.
  - Kept the NYTimes/Athletic `MutationObserver` active across scroll-triggered late modals (batched via `requestAnimationFrame`) and updated truncated-body recovery threshold.

## [1.3.3] — 2026-12-02

### Changed
- **Popup Header Version Display (`src/popup/popup.html`, `src/popup/popup.js`):** Replaced the `"Standalone Privacy & YouTube"` subtitle under `DueBlocker` with the dynamic extension version (`v<manifest.version>`).

## [1.3.2] — 2026-12-02

### Fixed
- **NYTimes & The Athletic Archive Fallback Bug & Paywall Unlock (`src/scripts/bpc-paywall.js`, `src/background.js`):**
  - Fixed a sequencing bug where removing `NYT_ATHLETIC_GATE_SEL` overlays prevented `getArchive()` from matching the paywall gate and triggering archive recovery.
  - Added `vi-gateway-container` / `gateway-*` / `regiwall` selectors, CSS `mask-image` / `#app > div` height-truncation unlocks, and `meter-svc.nytimes.com` + `regilite.nytimes.com` DNR block rules.
  - Added guaranteed clickable `#bpc_archive` fallback bar (`archive.today`, `archive.ph`, `Wayback Machine`) plus automatic background Wayback Machine (`archive.org/wayback/available`) snapshot fallback alongside `archive.*` fetch.
  - Added SPA route-change re-check inside `handleNytAthletic()` so navigating between NYTimes / The Athletic articles re-applies cleanup cleanly.

## [1.3.1] — 2026-12-02

### Fixed
- **Paywall & Login-Gate Bypass Upgrade (BPC Chrome Clean Port):**
  - **MV3 Network/DNR Rules (`src/background.js`):** Added cross-browser dynamic `declarativeNetRequest` rules (`BPC_NYT_*`, `BPC_ATHLETIC_NEXT_BLOCK`, `BPC_AMP_*`, `BPC_TINYPASS_BLOCK`, `BPC_PIANO_JS_BLOCK`, `BPC_NEWS_REFERER_HEADERS`) gated by `bpcPaywallBypass` (while respecting `disabledSites` and auth/account subdomains like `myaccount.nytimes.com`, `auth.nytimes.com`, `timesmachine.nytimes.com`) to block meter/paywall scripts (`nytimes.com/meter.js`, `nytimes.com/svc/int/meter`, `mwcm.nyt.com`, `cooking.nytimes.com/api/*/access`, `theathletic.com/_next/static/chunks/pages/article/`, `amp-access-*`, `amp-subscriptions-*`, `cdn.tinypass.com`, `cdn.piano.io/api/`) and set crawler-friendly `Referer` / `X-Forwarded-For` headers on `main_frame` article loads for major news sites.
  - **NYTimes & The Athletic (`src/scripts/bpc-paywall.js`):** Added `handleNytAthletic()`, `tryRecoverArticleJson()`, and `unlockOverflow()` supporting both `nytimes.com` (including `nytimes.com/athletic/...`) and `theathletic.com`, removing gateway/regiwall/login/slideup overlays dynamically via bounded `MutationObserver`, unlocking overflow scroll locks, recovering full article text safely from `script#__NEXT_DATA__` or `script[type="application/ld+json"]` when available, and falling back to background `archive.*` fetch + direct archive links (`#bpc_archive`) when server-side truncated.
  - **Duplicate Banner Guard & Privacy:** Prevented duplicate `#bpc_archive` / `#bpc_fail` banners across retry passes and enforced `credentials: 'omit'` on background BPC fetches.

## [1.3.0] — 2026-12-02

### Added
- **Universal Web & Search Ad Blocker (`webAdBlocker`, ON by default):**
  - **Static MV3 DNR Ruleset (`src/rules/adblock_rules.json`):** Blocks 785+ major web ad networks, Amazon S3 ad/analytics buckets (`adtago`, `advice-ads`, `analytics`, `analyticsengine`, `affiliationjs`), GPT (`googletagservices.com`), header-bidding exchanges, video ad servers (`dai.google.com`, `fwmrm.net`, `connatix`, `jwpsrv`), anti-adblock scripts, crypto miners (`coinimp`, `webminepool`, `minero`, `mineralt`), CMP cookie-nag trackers, mobile attribution/CRM pixels, native ad widgets, analytics/RUM/telemetry endpoints (including PostHog, RudderStack, Snowplow, Roku/LG/Samsung/Vivo/NVIDIA/Spotify/Twitch/Microsoft telemetry), error trackers, social pixels (safely scoped on Meta/Reddit/LinkedIn/Pinterest), and OEM trackers across Chrome, Firefox, and Safari using cross-browser `excludedResourceTypes: ["main_frame"]` rules while cleanly excluding YouTube endpoints handled by `youtube-adblock-main.js` and avoiding essential video/OAuth/support-chat CDNs.
  - **Per-Site Pause Overrides:** `Pause Site` dynamically injects high-priority `allow` DNR rules so paused sites bypass static adblock rules cleanly.
  - **Google Search & Search Engine Ad Cleaner:** Hides Google Search top/bottom/shopping Sponsored results (`#tads`, `#tadsb`, `#bottomads`, `.pla-unit`, `[data-text-ad]`, `/aclk` sponsored units) plus Bing, DuckDuckGo, and Yahoo search ads.
  - **NYTimes, The Athletic, Variety, Prothom Alo & Universal Cosmetic Cleaner:** Collapses `StandardAd`, `dfp-ad-unit`, `adsBox`, `adBox`, `adunitContainer`, `anchor-ad`, `top-ad`, SafeFrame / `google_ads_iframe`, `pmc-a-ad`, `admz`, `adsbygoogle`, `div-gpt-ad`, Prothom Alo `row-widget` promo frames, and `"Advertisement"` / `data-lang="বিজ্ঞাপন"` wrapper gaps up to 6 levels cleanly.
  - **Facebook Ad Creative & Performance Fix:** Updated `facebook-suite.js` with `countPostsInside()` canonical marker counting, ad-only `/t45.1600-4/` creative & `[data-ad-rendering-role="cta-"]` external CTA detection (avoiding false positives on organic timestamps/feeds), and 0-reflow header scanning for fast News Feed loading.
  - **Performance & YouTube Load Fix:** Ignored `stats`-only `storage.onChanged` updates across `background.js`, `youtube-suite.js`, `facebook-suite.js`, and `site-cleaner.js` (preventing 787 DNR rulesets and DOM scanners from recompiling/re-running on every stat increment), added `frameworkUpdates` / `entityBatchUpdate` / `engagementPanels` to `SKIP_SUBTREES` in `youtube-adblock-main.js` (depth cap 14), and removed `offsetParent` reflow checks from RYD.
  - **Popup Control & Stats:** Added **Web & Search Ad Blocker** toggle under *Web & Privacy* and updated footer stats to include `Web` blocked count.
- **Mozilla Signed Package:** Officially signed `v1.3.0` Firefox XPI ready for 1-click installation at `packages/dueblocker-signed.xpi`.

---

## [1.2.1] — 2026-12-02

### Fixed
- **Facebook Feed Ad Blocker:** Updated card detection to catch Sponsored / `Ad` feed posts that omit `[role="article"]` or `FeedUnit` attributes by walking up from `a[href*="/ads/about"]`, `a[href*="ads/library"]`, `[data-ad-rendering-role="profile_name"]`, and `[aria-label^="Actions for this post"]` without false-positively hiding organic posts (ignored `data-ad-comet-preview` on normal posts and avoided mutating Comet Relay JSON streams).
- **Facebook Right-Rail Sponsored Blocker:** Added direct `<section>` targeting (`aria-label*="sponsored content"` and `<h3>Sponsored</h3>`) next to sibling `Friend requests` / `Birthdays` / `Contacts` blocks, eliminating right-rail Sponsored cards cleanly.
- **Facebook Reels Ads:** Expanded header text scan and badge matching for `"Ad"` and sponsored Reels cards.

---

## [1.2.0] — 2026-12-01

### Added
- **Return YouTube Dislike (`youtubeRyd`):** Restores dislike counts on YouTube watch pages via `https://returnyoutubedislikeapi.com/` with an independent ON/OFF toggle.
- **Bypass Paywalls Clean (`bpc-paywall.js`):** Integrated site-specific paywall/article cleanup module with its own independent ON/OFF toggle in the popup.

### Fixed
- Removed aggressive Facebook Relay `JSON.parse` mutation that caused News Feed pagination to stall on infinite loading.

---

## [1.1.1] — 2026-12-01

### Improved
- Upgraded Facebook Sponsored detection with visual bounding-box (`getBoundingClientRect`) label reconstruction for obfuscated "Sponsored" / "প্রায়োজিত" text spans.

---

## [1.1.0] — 2026-12-01

### Added
- **Facebook Ad Blocker Suite (`facebook-suite.js`):** Blocks Facebook Sponsored posts, right-rail ads, and optional Suggested / Reels feed cards with popup toggles.
- **Safari WebExtension Target (`safari/` + `packages/dueblocker-safari.zip`):** Added Safari manifest configuration and `SAFARI_SETUP.md` Xcode conversion guide.

### Changed
- **Autoplay Enabled by Default:** Turned **Block Media Autoplay** (`noAutoplay`) OFF by default (`false` in schema v2 migration) so videos autoplay normally unless the user explicitly enables blocking.

---

## [1.0.0] — 2026-12-01

### Added
- Initial release of **DueBlocker** (Mozilla-signed Firefox release in `packages/dueblocker-signed.xpi`).
- YouTube Ad Blocker (`MAIN` world pruning + DOM cleanup), Shorts Blocker & `/shorts/` redirect, Tube & Player Cleaners, SponsorBlock with Undo toast, DeArrow title/thumbnail cleaner, soft-paywall cleaner, tracking URL stripper, `Sec-GPC: 1` header, and interactive Element Zapper.
