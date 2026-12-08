(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg || !/^https?:$/i.test(location.protocol)) return;

  const { api, STORAGE_KEY, getSettings, mergeSettings, normalizeHost, isHostInList } = cfg;
  const host = normalizeHost(location.hostname);

  const isX = host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com');
  const isReddit = host === 'reddit.com' || host.endsWith('.reddit.com');
  const isInstagram = host === 'instagram.com' || host.endsWith('.instagram.com');
  if (!isX && !isReddit && !isInstagram) return;

  const STYLE_ID = 'dueblocker-social-guard-style';
  const HIDDEN_ATTR = 'data-db-social-hidden';
  let currentSettings = null;
  let scanTimer = null;

  const isActive = () => {
    if (!currentSettings || !currentSettings.enabled) return false;
    if (isHostInList(host, currentSettings.disabledSites)) return false;
    return currentSettings.features.webAdBlocker !== false;
  };

  const ensureStyle = () => {
    const active = isActive();
    let el = document.getElementById(STYLE_ID);
    if (!active) {
      if (el) el.remove();
      return;
    }
    const baseRule = `[${HIDDEN_ATTR}="1"] { display: none !important; }\n`;
    const redditRule = isReddit
      ? 'shreddit-ad-post, shreddit-comments-page-ad, [data-testid="post-container"] .promotedlink, .promoted { display: none !important; }\n'
      : '';
    const cssText = baseRule + redditRule;
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== cssText) el.textContent = cssText;
  };

  const clearHidden = () => {
    for (const el of document.querySelectorAll(`[${HIDDEN_ATTR}="1"]`)) {
      el.removeAttribute(HIDDEN_ATTR);
    }
  };

  const hideMarked = (el) => {
    if (!el || el.getAttribute(HIDDEN_ATTR) === '1') return;
    el.setAttribute(HIDDEN_ATTR, '1');
    api.runtime.sendMessage({ action: 'wblock:stat', key: 'webAdsBlocked', delta: 1 }).catch(() => {});
  };

  const cleanSocialFeed = () => {
    ensureStyle();
    if (!isActive()) {
      clearHidden();
      return;
    }
    if (isX) {
      for (const article of document.querySelectorAll('article[data-testid="tweet"]')) {
        const cell = article.closest('[data-testid="cellInnerDiv"]') || article;
        if (cell.getAttribute(HIDDEN_ATTR) === '1') continue;
        for (const s of article.querySelectorAll('span')) {
          if (s.textContent === 'Ad' || s.textContent === 'Promoted') {
            hideMarked(cell);
            break;
          }
        }
      }
    } else if (isInstagram) {
      for (const article of document.querySelectorAll('article')) {
        if (article.getAttribute(HIDDEN_ATTR) === '1') continue;
        for (const s of article.querySelectorAll('span')) {
          if (s.textContent === 'Sponsored') {
            hideMarked(article);
            break;
          }
        }
      }
    }
  };

  const scheduleClean = () => {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      cleanSocialFeed();
    }, 120);
  };

  const start = async () => {
    currentSettings = await getSettings();
    cleanSocialFeed();

    if ((isX || isInstagram) && document.documentElement) {
      const observer = new MutationObserver(scheduleClean);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        currentSettings = mergeSettings(changes[STORAGE_KEY].newValue);
        cleanSocialFeed();
      }
    });
  }

  start();
})();
