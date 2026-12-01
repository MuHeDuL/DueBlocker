# Building & Running DueBlocker on Safari (macOS / iOS)

Safari requires WebExtensions to be wrapped in an Xcode project using Apple's `safari-web-extension-converter` tool on macOS. The [`safari/`](./safari) folder is pre-configured with Safari's non-persistent background event-page manifest (`"persistent": false`) and iOS-safe API guards.

## Prerequisites
- A Mac with **macOS** and **Xcode** installed (Xcode Command Line Tools).

## 1. Convert `safari/` into an Xcode Project
Clone this repository on your Mac and run:

```bash
git clone https://github.com/MuHeDuL/custom_blocker.git
cd custom_blocker
xcrun safari-web-extension-converter ./safari \
  --project-location ./safari-xcode \
  --app-name "DueBlocker" \
  --bundle-identifier "dev.muhedul.dueblocker" \
  --swift \
  --force
```
*(Add `--macos-only` if you only want a macOS app, or omit it to build for both macOS and iOS/iPadOS.)*

## 2. Build & Run in Xcode
1. Open `./safari-xcode/DueBlocker/DueBlocker.xcodeproj` in **Xcode**.
2. Under **Signing & Capabilities**, select your Apple Developer team (a free personal Apple ID works for local testing on your own Mac/iPhone).
3. Press **Cmd + R** (Run) to build and launch the wrapper app.
4. Open **Safari → Settings → Extensions** (or iOS **Settings → Apps → Safari → Extensions**):
   - Enable **DueBlocker**.
   - Grant **Always Allow on Every Website** so content scripts (`youtube-suite.js`, `facebook-suite.js`, `site-cleaner.js`) and `MAIN`-world pruning work smoothly.

*(For unsigned local testing in macOS Safari without signing, enable **Safari → Settings → Advanced → Show features for web developers**, then **Develop → Allow Unsigned Extensions**.)*
