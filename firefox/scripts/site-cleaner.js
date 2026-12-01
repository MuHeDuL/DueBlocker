(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg || cfg.isCloudflareChallenge()) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, STORAGE_KEY, getSettings, saveSettings, normalizeHost, isHostInList, cleanUrlString } = cfg;
  const host = normalizeHost(location.hostname);
  const isTopFrame = window.top === window;

  let currentSettings = null;
  let paywallCleanedOnPage = false;

  // --- 1. Tracking URL Parameter Cleanup (Client-Side SPA & Redirect Fallback) ---
  const cleanCurrentUrl = () => {
    if (!isTopFrame || !currentSettings) return;
    if (!currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (!currentSettings.features.trackingCleaner) return;
    if (cfg.isCloudflareChallenge()) return;

    const orig = location.href;
    const cleaned = cleanUrlString(orig);
    if (cleaned && cleaned !== orig) {
      try {
        history.replaceState(history.state, '', cleaned);
        api.runtime.sendMessage({ action: 'wblock:stat', key: 'trackersCleaned', delta: 1 }).catch(() => {});
      } catch (_) {}
    }
  };

  // --- 2. Zapper Style Injection & Paywall CSS ---
  const PAYWALL_CSS = `
    .fc-ab-root,
    .fc-dialog-overlay,
    .tp-modal,
    .tp-backdrop,
    #gateway-content,
    .paywall-overlay,
    .metered-paywall,
    .qi-paywall-container,
    [data-testid="paywall-modal"],
    [class*="paywall-overlay"],
    [class*="adblock-modal"],
    [id*="paywall-modal"] {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;

  const ensureStyleEl = (id, cssText) => {
    let el = document.getElementById(id);
    if (!cssText) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== cssText) {
      el.textContent = cssText;
    }
  };

  const SKIP_PAYWALL_HOSTS = ['youtube.com', 'youtu.be', 'google.com', 'github.com', 'gmail.com', 'accounts.google.com'];

  const applyStyles = () => {
    if (!currentSettings) return;
    const active = currentSettings.enabled && !isHostInList(host, currentSettings.disabledSites);

    // Zapper rules
    const zapSelectors = active && Array.isArray(currentSettings.zapperRules[host])
      ? currentSettings.zapperRules[host]
      : [];
    const zapCss = zapSelectors.map((sel) => `${sel} { display: none !important; }`).join('\n');
    ensureStyleEl('wblock-zapper-style', zapCss);

    // Paywall / Nag rules (skip YouTube and standard webmail/auth apps)
    const shouldPaywallClean = isTopFrame && active && currentSettings.features.paywallCleaner && !isHostInList(host, SKIP_PAYWALL_HOSTS);
    ensureStyleEl('wblock-paywall-style', shouldPaywallClean ? PAYWALL_CSS : '');
  };

  // --- 3. Soft-Paywall / Scroll-Lock Runtime Cleaner ---
  const PAYWALL_MODAL_SELECTORS = [
    '.fc-ab-root', '.fc-dialog-overlay', '.tp-modal', '.tp-backdrop',
    '#gateway-content', '.paywall-overlay', '.metered-paywall',
    '.qi-paywall-container', '[data-testid="paywall-modal"]'
  ];

  const runPaywallCleanup = () => {
    if (!isTopFrame || !currentSettings) return;
    if (!currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (!currentSettings.features.paywallCleaner) return;
    if (isHostInList(host, SKIP_PAYWALL_HOSTS)) return;
    if (cfg.isCloudflareChallenge()) return;

    let removedSomething = false;
    for (const sel of PAYWALL_MODAL_SELECTORS) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node && node.parentNode) {
          node.remove();
          removedSomething = true;
        }
      }
    }

    // Unlock scroll ONLY if we actually removed a paywall overlay or detected an explicit paywall lock
    const hasExplicitWall = removedSomething || Boolean(
      document.querySelector('[class*="paywall"][class*="backdrop"], [class*="paywall"][class*="wall"], [id*="paywall"][class*="lock"]')
    );

    if (hasExplicitWall) {
      for (const rootEl of [document.documentElement, document.body]) {
        if (!rootEl) continue;
        const cs = getComputedStyle(rootEl);
        if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
          rootEl.style.setProperty('overflow', 'auto', 'important');
          rootEl.style.setProperty('overflow-y', 'auto', 'important');
          removedSomething = true;
        }
        if (cs.position === 'fixed') {
          rootEl.style.setProperty('position', 'static', 'important');
          removedSomething = true;
        }
      }
    }

    if (removedSomething && !paywallCleanedOnPage) {
      paywallCleanedOnPage = true;
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'paywallsCleaned', delta: 1 }).catch(() => {});
    }
  };

  // --- 4. Interactive Element Zapper ---
  let zapperActive = false;
  let zapperOverlay = null;
  let zapperBanner = null;
  let hoveredElement = null;

  const buildUniqueSelector = (el) => {
    if (!el || el.nodeType !== 1) return '';
    if (el.id && /^[A-Za-z_][\w-]*$/.test(el.id)) {
      return `#${CSS.escape(el.id)}`;
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      let part = cur.tagName.toLowerCase();
      if (cur.id && /^[A-Za-z_][\w-]*$/.test(cur.id)) {
        part = `#${CSS.escape(cur.id)}`;
        parts.unshift(part);
        break;
      }
      const classes = Array.from(cur.classList || [])
        .filter((c) => c && !c.startsWith('wblock-') && /^[A-Za-z_][\w-]*$/.test(c))
        .slice(0, 2);
      if (classes.length > 0) {
        part += '.' + classes.map((c) => CSS.escape(c)).join('.');
      }
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((s) => s.tagName === cur.tagName);
        if (siblings.length > 1) {
          const idx = siblings.indexOf(cur) + 1;
          part += `:nth-of-type(${idx})`;
        }
      }
      parts.unshift(part);
      const candidate = parts.join(' > ');
      try {
        if (document.querySelectorAll(candidate).length === 1) {
          return candidate;
        }
      } catch (_) {}
      cur = cur.parentElement;
      if (parts.length >= 5) break;
    }
    return parts.join(' > ');
  };

  const stopZapper = () => {
    zapperActive = false;
    hoveredElement = null;
    if (zapperOverlay) zapperOverlay.remove();
    if (zapperBanner) zapperBanner.remove();
    zapperOverlay = null;
    zapperBanner = null;
    document.removeEventListener('mousemove', onZapperMove, true);
    document.removeEventListener('click', onZapperClick, true);
    document.removeEventListener('keydown', onZapperKey, true);
  };

  const updateOverlayRect = (el) => {
    if (!zapperOverlay || !el) return;
    const r = el.getBoundingClientRect();
    zapperOverlay.style.top = `${r.top}px`;
    zapperOverlay.style.left = `${r.left}px`;
    zapperOverlay.style.width = `${r.width}px`;
    zapperOverlay.style.height = `${r.height}px`;
    zapperOverlay.style.display = r.width > 0 && r.height > 0 ? 'block' : 'none';
  };

  const onZapperMove = (e) => {
    if (!zapperActive) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || target === zapperOverlay || target === zapperBanner || zapperBanner?.contains(target)) return;
    if (target === document.body || target === document.documentElement) return;
    hoveredElement = target;
    updateOverlayRect(target);
  };

  const onZapperKey = (e) => {
    if (!zapperActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stopZapper();
    } else if ((e.key === 'ArrowUp' || e.key === 'w') && hoveredElement && hoveredElement.parentElement && hoveredElement.parentElement !== document.body) {
      e.preventDefault();
      e.stopPropagation();
      hoveredElement = hoveredElement.parentElement;
      updateOverlayRect(hoveredElement);
    }
  };

  const onZapperClick = async (e) => {
    if (!zapperActive) return;
    if (zapperBanner && zapperBanner.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const target = hoveredElement || e.target;
    stopZapper();
    if (!target || target === document.body || target === document.documentElement) return;

    const selector = buildUniqueSelector(target);
    if (!selector) return;

    const settings = await getSettings();
    const list = Array.isArray(settings.zapperRules[host]) ? settings.zapperRules[host] : [];
    if (!list.includes(selector)) {
      list.push(selector);
      settings.zapperRules[host] = list;
      await saveSettings(settings);
    }
  };

  const startZapper = () => {
    if (!isTopFrame || zapperActive) return;
    zapperActive = true;

    zapperOverlay = document.createElement('div');
    Object.assign(zapperOverlay.style, {
      position: 'fixed',
      zIndex: '2147483646',
      pointerEvents: 'none',
      background: 'rgba(99, 102, 241, 0.24)',
      border: '2px solid #6366f1',
      borderRadius: '4px',
      boxSizing: 'border-box',
      display: 'none'
    });

    zapperBanner = document.createElement('div');
    Object.assign(zapperBanner.style, {
      position: 'fixed',
      top: '14px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      background: '#0f172a',
      color: '#f8fafc',
      padding: '8px 14px',
      borderRadius: '999px',
      border: '1px solid #334155',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      display: 'flex',
      alignItems: 'center',
      gap: '10px'
    });
    zapperBanner.textContent = 'DueBlocker Zapper: Click element to hide · ↑ parent · Esc cancel';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    Object.assign(cancelBtn.style, {
      background: '#334155',
      color: '#f8fafc',
      border: 'none',
      borderRadius: '999px',
      padding: '3px 10px',
      cursor: 'pointer',
      fontSize: '12px'
    });
    cancelBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      stopZapper();
    });
    zapperBanner.appendChild(cancelBtn);

    (document.body || document.documentElement).appendChild(zapperOverlay);
    (document.body || document.documentElement).appendChild(zapperBanner);

    document.addEventListener('mousemove', onZapperMove, true);
    document.addEventListener('click', onZapperClick, true);
    document.addEventListener('keydown', onZapperKey, true);
  };

  // --- Initialization & Listeners ---
  const init = async () => {
    currentSettings = await getSettings();
    cleanCurrentUrl();
    applyStyles();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runPaywallCleanup, { once: true });
    } else {
      runPaywallCleanup();
    }
  };

  init();

  if (isTopFrame && !isHostInList(host, SKIP_PAYWALL_HOSTS)) {
    window.addEventListener('popstate', cleanCurrentUrl);
    window.addEventListener('hashchange', cleanCurrentUrl);

    let observerTimer = null;
    const observer = new MutationObserver(() => {
      if (observerTimer !== null) return;
      observerTimer = setTimeout(() => {
        observerTimer = null;
        runPaywallCleanup();
      }, 350);
    });
    const startObs = () => {
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
    };
    if (document.documentElement) startObs();
    else document.addEventListener('DOMContentLoaded', startObs, { once: true });
  } else if (isTopFrame) {
    window.addEventListener('popstate', cleanCurrentUrl);
    window.addEventListener('hashchange', cleanCurrentUrl);
  }

  api.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'wblock:zapper:activate') {
      startZapper();
    }
  });

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        currentSettings = cfg.mergeSettings(changes[STORAGE_KEY].newValue);
        applyStyles();
        cleanCurrentUrl();
      }
    });
  }
})();
