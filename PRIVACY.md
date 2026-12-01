# Privacy Policy — DueBlocker

**DueBlocker** does not collect, sell, log, or transmit personal browsing history, user accounts, or analytics.

## Local Storage
All settings, paused sites, No-Autoplay allowlists, Element Zapper CSS selectors, and local block counters are stored exclusively on your device via `browser.storage.local` / `chrome.storage.local`.

## Network Requests
When enabled by the user, DueBlocker makes optional requests only to:
- **SponsorBlock API (`https://sponsor.ajay.app/api/skipSegments/{prefix}`):** Uses a 4-character SHA-256 hash prefix of the YouTube video ID (`k`-anonymity) so the exact video ID is never sent to the server.
- **DeArrow API (`https://sponsor.ajay.app/api/branding/{prefix}` and `https://dearrow-thumb.ajay.app/`):** Uses the same 4-character SHA-256 hash prefix for title/thumbnail lookups.
- **Return YouTube Dislike API (`https://returnyoutubedislikeapi.com/votes?videoId=...`):** Fetches aggregate like/dislike vote counts for the current YouTube video when **Return YouTube Dislike** is enabled.

SponsorBlock, DeArrow, Return YouTube Dislike, and Bypass Paywalls Clean can each be toggled off at any time from the DueBlocker popup.
