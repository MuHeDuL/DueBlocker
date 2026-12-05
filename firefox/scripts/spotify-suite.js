(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const api = typeof browser !== 'undefined' ? browser : chrome;
  if (!cfg) return;

  const STYLE_ID = 'dueblocker-spotify-clean-ui';
  const CLEAN_UI_CSS = `
    [data-testid="upgrade-button"],
    header a[href*="/premium"],
    nav a[href*="/premium"],
    button[aria-label*="Upgrade to Premium" i],
    [data-testid="billboard-ad"],
    [data-testid="ad-slot-container"],
    [data-testid="hpto-ad-container"],
    [data-testid="sponsored-card"],
    [data-testid="premium-upsell-banner"],
    .main-topBar-UpgradeButton {
      display: none !important;
    }
  `;

  let settings = null;
  let host = cfg.normalizeHost(location.hostname);
  let adActive = false;
  let lastCountedAt = 0;
  let mutedByShield = false;
  const savedMuteState = new WeakMap();
  let observer = null;
  let checkTimer = null;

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

  const isCurrentlyAd = () => {
    const title = String(document.title || '');
    if (/^(?:Spotify\s*[–-]\s*)?Advertisement\b/i.test(title)) return true;
    if (document.querySelector('[data-testid="context-item-info-ad"], [data-testid="ad-slot-container"]')) {
      return true;
    }
    const nowPlaying = document.querySelector('[data-testid="now-playing-widget"]');
    if (nowPlaying && /\bAdvertisement\b/i.test(nowPlaying.textContent || '')) {
      return true;
    }
    return false;
  };

  const handleAdState = () => {
    if (!isFeatureActive('spotifyAdBlocker')) {
      if (mutedByShield) {
        for (const el of document.querySelectorAll('audio, video')) {
          if (savedMuteState.has(el)) {
            el.muted = savedMuteState.get(el);
            savedMuteState.delete(el);
          }
        }
        mutedByShield = false;
      }
      adActive = false;
      return;
    }

    const nowAd = isCurrentlyAd();
    const mediaEls = document.querySelectorAll('audio, video');
    if (nowAd) {
      for (const el of mediaEls) {
        if (!savedMuteState.has(el)) savedMuteState.set(el, !!el.muted);
        el.muted = true;
        if (Number.isFinite(el.duration) && el.duration > 1 && el.currentTime < el.duration - 0.2) {
          try { el.currentTime = el.duration - 0.1; } catch (_) {}
        }
      }
      mutedByShield = true;
      if (!adActive) {
        adActive = true;
        const now = Date.now();
        if (now - lastCountedAt > 3000) {
          lastCountedAt = now;
          cfg.incrementStat('spotifyAdsBlocked', 1).catch(() => {});
        }
      }
    } else if (adActive || mutedByShield) {
      adActive = false;
      mutedByShield = false;
      for (const el of mediaEls) {
        if (savedMuteState.has(el)) {
          el.muted = savedMuteState.get(el);
          savedMuteState.delete(el);
        }
      }
    }
  };

  const scheduleCheck = () => {
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      handleAdState();
    }, 150);
  };

  window.addEventListener('dueblocker:spotify-ad-blocked', () => {
    if (!isFeatureActive('spotifyAdBlocker')) return;
    const now = Date.now();
    if (now - lastCountedAt > 1500) {
      lastCountedAt = now;
      cfg.incrementStat('spotifyAdsBlocked', 1).catch(() => {});
    }
  });

  const init = async () => {
    settings = await cfg.getSettings();
    syncMainFlag();
    syncCleanUiStyle();
    handleAdState();

    if (!observer && document.documentElement) {
      observer = new MutationObserver(scheduleCheck);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[cfg.STORAGE_KEY] && changes[cfg.STORAGE_KEY].newValue) {
        settings = cfg.mergeSettings(changes[cfg.STORAGE_KEY].newValue);
        syncMainFlag();
        syncCleanUiStyle();
        handleAdState();
      }
    });
  }

  init().catch(() => {});
})();
