# Privacy Policy — DueBlocker

**DueBlocker** does not collect, sell, log, or transmit personal browsing history, user accounts, or analytics.

## Local Storage & Offline Security Shield
All settings, paused sites, No-Autoplay / Security allowlists, Element Zapper CSS selectors, adaptive site reputation/learned ad selectors (`dueblockerLearningV1`), and local block counters are stored exclusively on your device via `browser.storage.local` / `chrome.storage.local`. Malware Protection, Scam & Phishing Protection, and Adaptive Learning run 100% locally inside your browser — your visited URLs, browsing history, and reputation scores are never uploaded or shared with any remote server.

## Network Requests
When enabled by the user, DueBlocker makes optional read-only requests only to:
- **Community Threat Report Auto-Sync (Public Static Blocklists):** When **Threat Report Auto-Sync** is enabled, DueBlocker periodically fetches public domain blocklists (`https://malware-filter.gitlab.io/urlhaus-filter/urlhaus-filter-domains-online.txt` and `https://phishing.army/download/phishing_army_blocklist.txt`) using anonymous `GET` (`credentials: 'omit'`) at most once every 24 hours. No visited URLs, telemetry, or device identifiers are sent.
- **SponsorBlock API (`https://sponsor.ajay.app/api/skipSegments/{prefix}`):** Uses a 4-character SHA-256 hash prefix of the YouTube video ID (`k`-anonymity) so the exact video ID is never sent to the server.
- **DeArrow API (`https://sponsor.ajay.app/api/branding/{prefix}` and `https://dearrow-thumb.ajay.app/`):** Uses the same 4-character SHA-256 hash prefix for title/thumbnail lookups.
- **Return YouTube Dislike API (`https://returnyoutubedislikeapi.com/votes?videoId=...`):** Fetches aggregate like/dislike vote counts for the current YouTube video when **Return YouTube Dislike** is enabled.

SponsorBlock, DeArrow, Return YouTube Dislike, Bypass Paywalls Clean, Adaptive Learning, and Threat Report Auto-Sync can each be toggled off or cleared at any time from DueBlocker Settings.
