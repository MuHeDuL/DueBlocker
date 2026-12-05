(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const api = typeof browser !== 'undefined' ? browser : chrome;
  if (!cfg) return;

  const STYLE_ID = 'dueblocker-spotify-clean-ui';
  const CLEAN_UI_CSS = `
    [data-testid="upgrade-button"],
    [data-testid="explore-premium-button"],
    header a[href*="/premium"],
    nav a[href*="/premium"],
    button[aria-label*="Upgrade to Premium" i],
    [data-testid="billboard-ad"],
    [data-testid="ad-slot-container"],
    [data-testid="hpto-ad-container"],
    [data-testid="ad-companion-card"],
    [data-testid="ad-info"],
    [data-testid="sponsored-card"],
    [data-testid="premium-upsell-banner"],
    .main-topBar-UpgradeButton {
      display: none !important;
    }
  `;

  let settings = null;
  const host = cfg.normalizeHost(location.hostname);
  let lastCountedAt = 0;

  const isFeatureActive = (name) => {
    if (!settings || !settings.enabled) return false;
    if (cfg.isSiteDisabled(settings, host)) return false;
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

  window.addEventListener('dueblocker:spotify-ad-blocked', () => {
    if (!isFeatureActive('spotifyAdBlocker')) return;
    const now = Date.now();
    if (now - lastCountedAt > 2000) {
      lastCountedAt = now;
      cfg.incrementStat('spotifyAdsBlocked', 1).catch(() => {});
    }
  });

  const init = async () => {
    settings = await cfg.getSettings();
    syncMainFlag();
    syncCleanUiStyle();
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[cfg.STORAGE_KEY] && changes[cfg.STORAGE_KEY].newValue) {
        settings = cfg.mergeSettings(changes[cfg.STORAGE_KEY].newValue);
        syncMainFlag();
        syncCleanUiStyle();
      }
    });
  }

  init().catch(() => {});
})();
