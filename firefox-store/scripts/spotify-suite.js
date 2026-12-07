(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const api = typeof browser !== 'undefined' ? browser : chrome;
  if (!cfg) return;

  const STYLE_ID = 'dueblocker-spotify-clean-ui';
  const CLEAN_UI_CSS = `
    [data-dueblocker-hidden="1"],
    [data-testid="upgrade-button"],
    [data-testid="explore-premium-button"],
    header a[href*="/premium"],
    nav a[href*="/premium"],
    a[href*="spotify.com/premium"],
    button[aria-label*="Upgrade to Premium" i],
    button[aria-label*="Explore Premium" i],
    a[aria-label*="Explore Premium" i],
    button[title*="Upgrade to Premium" i],
    button[title*="Explore Premium" i],
    [data-testid="billboard-ad"],
    [data-testid="ad-slot-container"],
    [data-testid="hpto-ad-container"],
    [data-testid="ad-companion-card"],
    [data-testid="ad-info"],
    [data-testid="sponsored-card"],
    [data-testid="premium-upsell-banner"],
    [data-testid="upsell-modal"],
    [data-testid="in-app-message"],
    .main-topBar-UpgradeButton {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }
  `;

  const UPSELL_MODAL_TEXT_RE = /(?:get\s+\d+\s+months?\s+of\s+premium|upgrade\s+to\s+premium|welcome\s+back\s+offer|miss\s+offline\s+listening|listen\s+anywhere\s+with\s+premium|try\s+premium\s+free|enjoy\s+ad-free\s+music|individual\s+plan\.\s*.*terms\s+and\s+conditions\s+apply)/i;
  const AD_PANEL_TEXT_RE = /(?:your\s+music\s+will\s+continue\s+after\s+the\s+break|advertisement\s*[·•]\s*\d+\s+of\s+\d+)/i;
  const UPSELL_BTN_TEXT_RE = /\b(?:explore\s+premium|upgrade\s+to\s+premium|get\s+premium)\b/i;
  const DISMISS_BTN_RE = /^(?:dismiss|not now|no thanks|maybe later|close)$/i;

  let settings = null;
  const host = cfg.normalizeHost(location.hostname);
  let lastCountedAt = 0;
  let modalTimer = null;
  let observer = null;

  const isFeatureActive = (name) => {
    if (!settings || !settings.enabled) return false;
    if (cfg.isHostInList(host, settings.disabledSites)) return false;
    return !!(settings.features && settings.features[name]);
  };

  const syncCleanUiStyle = () => {
    const active = isFeatureActive('spotifyCleanUi');
    const existing = document.getElementById(STYLE_ID);
    if (active && !existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CLEAN_UI_CSS;
      (document.head || document.documentElement).appendChild(style);
    } else if (!active && existing) {
      existing.remove();
    }
  };

  const syncMainFlag = () => {
    const root = document.documentElement;
    if (!root) return;
    root.setAttribute('data-dueblocker-spotify-adblock', isFeatureActive('spotifyAdBlocker') ? '1' : '0');
  };

  const dismissPremiumModals = () => {
    if (!isFeatureActive('spotifyCleanUi')) return;
    syncCleanUiStyle();
    for (const el of document.querySelectorAll('button, a, [role="button"]')) {
      const txt = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      const aria = (el.getAttribute('aria-label') || el.getAttribute('title') || '').trim();
      const href = (el.getAttribute('href') || '').trim();
      if (
        (txt.length <= 50 && UPSELL_BTN_TEXT_RE.test(txt)) ||
        (aria.length <= 60 && UPSELL_BTN_TEXT_RE.test(aria)) ||
        /\/premium\b/i.test(href)
      ) {
        el.setAttribute('data-dueblocker-hidden', '1');
        el.style.setProperty('display', 'none', 'important');
      }
    }
    for (const panel of document.querySelectorAll('aside, [aria-label*="Now playing" i]')) {
      const ptxt = (panel.textContent || '').trim();
      if (ptxt && AD_PANEL_TEXT_RE.test(ptxt)) {
        panel.setAttribute('data-dueblocker-hidden', '1');
        panel.style.setProperty('display', 'none', 'important');
      }
    }
    const dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"], [data-testid="modal-container"], .ReactModal__Overlay');
    for (const dialog of dialogs) {
      const text = (dialog.textContent || '').trim();
      if (!text || !UPSELL_MODAL_TEXT_RE.test(text)) continue;

      // Hide immediately to avoid visual flash
      dialog.setAttribute('data-dueblocker-hidden', '1');
      dialog.style.setProperty('display', 'none', 'important');
      const overlay = dialog.closest('.ReactModal__Overlay, [data-testid="modal-container"]');
      if (overlay && overlay !== dialog) {
        overlay.setAttribute('data-dueblocker-hidden', '1');
        overlay.style.setProperty('display', 'none', 'important');
      }

      // Click Spotify's own Dismiss / Not now button so Spotify clears its modal state cleanly
      const buttons = dialog.querySelectorAll('button, [role="button"]');
      for (const btn of buttons) {
        const label = (btn.textContent || btn.getAttribute('aria-label') || '').trim();
        if (DISMISS_BTN_RE.test(label)) {
          try { btn.click(); } catch (_) {}
          break;
        }
      }
    }
  };

  const scheduleModalCheck = () => {
    if (modalTimer) return;
    modalTimer = setTimeout(() => {
      modalTimer = null;
      dismissPremiumModals();
    }, 80);
  };

  window.addEventListener('dueblocker:spotify-ad-blocked', () => {
    if (!isFeatureActive('spotifyAdBlocker')) return;
    const now = Date.now();
    if (now - lastCountedAt > 2000) {
      lastCountedAt = now;
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'spotifyAdsBlocked', delta: 1 }).catch(() => {});
    }
  });

  const init = async () => {
    settings = await cfg.getSettings();
    syncMainFlag();
    syncCleanUiStyle();
    dismissPremiumModals();

    if (!observer && document.documentElement) {
      observer = new MutationObserver(scheduleModalCheck);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    setInterval(dismissPremiumModals, 1000);
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[cfg.STORAGE_KEY] && changes[cfg.STORAGE_KEY].newValue) {
        settings = cfg.mergeSettings(changes[cfg.STORAGE_KEY].newValue);
        syncMainFlag();
        syncCleanUiStyle();
        dismissPremiumModals();
      }
    });
  }

  // Inject clean-UI CSS immediately at document_start; init() removes it if disabled
  if (document.documentElement && !document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CLEAN_UI_CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  init().catch(() => {});
})();
