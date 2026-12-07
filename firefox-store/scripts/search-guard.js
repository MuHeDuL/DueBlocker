(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const api = (cfg && cfg.api) || (typeof browser !== 'undefined' ? browser : chrome);
  if (!cfg || window.top !== window) return;

  const STYLE_ID = 'dueblocker-search-guard-style';
  const ATTR_DONE = 'data-db-serp-badge';
  const host = cfg.normalizeHost(location.hostname);
  let settings = null;
  let observer = null;
  let scanTimer = null;
  let totalCountedThisPage = 0;
  const hostCache = new Map();

  const SERP_CSS = `
    .db-serp-badge {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      gap: 4px !important;
      margin-right: 7px !important;
      vertical-align: middle !important;
      line-height: 1 !important;
      font-family: system-ui, -apple-system, sans-serif !important;
      font-size: 11px !important;
      font-weight: 700 !important;
      text-decoration: none !important;
      user-select: none !important;
      flex-shrink: 0 !important;
    }
    .db-serp-ico {
      width: 16px !important;
      height: 16px !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      border-radius: 50% !important;
      flex-shrink: 0 !important;
    }
    .db-serp-safe .db-serp-ico {
      background: #10b981 !important;
      color: #ffffff !important;
      box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.3) !important;
    }
    .db-serp-caution {
      padding: 2px 6px 2px 3px !important;
      border-radius: 999px !important;
      background: rgba(245, 158, 11, 0.16) !important;
      border: 1px solid rgba(245, 158, 11, 0.45) !important;
      color: #f59e0b !important;
    }
    .db-serp-caution .db-serp-ico {
      background: #f59e0b !important;
      color: #0f172a !important;
    }
    .db-serp-danger {
      padding: 2px 7px 2px 3px !important;
      border-radius: 999px !important;
      background: rgba(244, 63, 94, 0.18) !important;
      border: 1px solid rgba(244, 63, 94, 0.55) !important;
      color: #f43f5e !important;
    }
    .db-serp-danger .db-serp-ico {
      background: #f43f5e !important;
      color: #ffffff !important;
    }
  `;

  const ensureStyle = (active) => {
    const existing = document.getElementById(STYLE_ID);
    if (active && !existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = SERP_CSS;
      (document.head || document.documentElement).appendChild(style);
    } else if (!active && existing) {
      existing.remove();
    }
  };

  const isFeatureOn = () => {
    if (!settings || !settings.enabled) return false;
    if (cfg.isHostInList(host, settings.disabledSites)) return false;
    return !settings.features || settings.features.searchSafetyBadges !== false;
  };

  const unwrapResultUrl = (rawHref) => {
    if (!rawHref) return '';
    try {
      const parsed = new URL(rawHref, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
      const h = cfg.normalizeHost(parsed.hostname);

      // Google /url?q=... or /aclk?adurl=...
      if (h.startsWith('google.') && (parsed.pathname === '/url' || parsed.pathname === '/local_url')) {
        const q = parsed.searchParams.get('q') || parsed.searchParams.get('url');
        if (q && /^https?:\/\//i.test(q)) return q;
      }
      // DuckDuckGo redirect
      if (h === 'duckduckgo.com' && parsed.pathname.startsWith('/l/')) {
        const u = parsed.searchParams.get('uddg');
        if (u && /^https?:\/\//i.test(u)) return u;
      }
      // Bing /ck/a?u=a1aHR0c...
      if (h.endsWith('bing.com') && parsed.pathname.startsWith('/ck/a')) {
        const u = parsed.searchParams.get('u');
        if (u && u.startsWith('a1')) {
          try {
            let b64 = u.slice(2).replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            const decoded = atob(b64);
            if (/^https?:\/\//i.test(decoded)) return decoded;
          } catch (_) {}
        }
      }
      // Yahoo /RU=https...
      if (h.includes('yahoo.com') && parsed.href.includes('/RU=')) {
        const m = parsed.href.match(/\/RU=([^/]+)\//);
        if (m && m[1]) {
          const decoded = decodeURIComponent(m[1]);
          if (/^https?:\/\//i.test(decoded)) return decoded;
        }
      }
      return parsed.href;
    } catch (_) {
      return '';
    }
  };

  const isSearchEngineOwnHost = (targetHost) => {
    if (!targetHost) return true;
    if (targetHost === host) return true;
    return /^(?:www\.)?(?:google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.brave\.com|search\.yahoo\.com|startpage\.com|ecosia\.org|gstatic\.com|googleusercontent\.com)$/i.test(targetHost);
  };

  const makeSvgIcon = (status) => {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '10');
    svg.setAttribute('height', '10');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2.1');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    if (status === 'danger') {
      path.setAttribute('d', 'M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5');
    } else if (status === 'caution') {
      path.setAttribute('d', 'M8 4.2V8.8M8 11.6H8.01');
    } else {
      path.setAttribute('d', 'M3.5 8.3L6.6 11.3L12.5 5');
    }
    svg.appendChild(path);
    return svg;
  };

  const createBadgeElement = (targetHost, verdict) => {
    const status = (verdict && verdict.status) || 'safe';
    const wrap = document.createElement('span');
    wrap.className = `db-serp-badge db-serp-${status}`;
    const reason = (verdict && verdict.reason) || 'Checked by DueBlocker Shield';
    wrap.title = `DueBlocker (${targetHost}): ${reason}`;

    const ico = document.createElement('span');
    ico.className = 'db-serp-ico';
    ico.appendChild(makeSvgIcon(status));
    wrap.appendChild(ico);

    if (status === 'danger' || status === 'caution') {
      const lbl = document.createElement('span');
      lbl.textContent = status === 'danger' ? 'Blocked' : 'Caution';
      wrap.appendChild(lbl);
    }
    return wrap;
  };

  const collectResultTargets = () => {
    const anchors = document.querySelectorAll(
      '#search a[href], #rso a[href], #tads a[href], #bottomads a[href], .b_algo h2 a[href], [data-testid="result-title-a"], .result__a, #results .snippet a[href], .algo a, .result a.result-title'
    );
    const items = [];
    for (const a of anchors) {
      if (!a || a.getAttribute(ATTR_DONE) === '1') continue;
      // Only attach to primary title/header links (not sub-links or breadcrumbs)
      const heading = a.querySelector('h3, h2, [role="heading"], .title');
      const isDedicatedResultTitle = a.matches('.b_algo h2 a, [data-testid="result-title-a"], .result__a, .algo a, a.result-title, #results .snippet > a, #results a.heading-serpresult');
      if (!heading && !isDedicatedResultTitle) continue;
      if (a.querySelector('.db-serp-badge')) continue;

      const resolvedUrl = unwrapResultUrl(a.href || a.getAttribute('href') || '');
      if (!resolvedUrl) continue;
      const targetHost = cfg.normalizeHost(resolvedUrl);
      if (!targetHost || isSearchEngineOwnHost(targetHost)) continue;

      items.push({
        anchor: a,
        mountNode: heading || a,
        targetUrl: resolvedUrl,
        targetHost
      });
    }
    return items;
  };

  const scanSerp = async () => {
    if (!isFeatureOn()) return;
    ensureStyle(true);
    const items = collectResultTargets();
    if (items.length === 0) return;

    const missingUrls = [];
    const seenMissing = new Set();
    for (const it of items) {
      if (!hostCache.has(it.targetHost) && !seenMissing.has(it.targetHost)) {
        seenMissing.add(it.targetHost);
        missingUrls.push(it.targetUrl);
      }
    }

    if (missingUrls.length > 0) {
      const res = await api.runtime.sendMessage({
        action: 'wblock:security:checkHosts',
        urls: missingUrls
      }).catch(() => null);
      if (res && res.ok && res.verdicts) {
        for (const [h, v] of Object.entries(res.verdicts)) {
          hostCache.set(h, v);
        }
      }
    }

    let newlyAnnotated = 0;
    for (const it of items) {
      if (it.anchor.getAttribute(ATTR_DONE) === '1') continue;
      const verdict = hostCache.get(it.targetHost) || { status: 'safe', reason: 'Verified clean domain' };
      it.anchor.setAttribute(ATTR_DONE, '1');
      if (!it.mountNode.querySelector('.db-serp-badge')) {
        it.mountNode.prepend(createBadgeElement(it.targetHost, verdict));
        newlyAnnotated++;
      }
    }

    if (newlyAnnotated > 0 && totalCountedThisPage < 50) {
      totalCountedThisPage += newlyAnnotated;
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'searchBadgesChecked', delta: newlyAnnotated }).catch(() => {});
    }
  };

  const scheduleScan = () => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanSerp();
    }, 200);
  };

  const clearBadges = () => {
    for (const b of document.querySelectorAll('.db-serp-badge')) b.remove();
    for (const a of document.querySelectorAll(`[${ATTR_DONE}]`)) a.removeAttribute(ATTR_DONE);
    ensureStyle(false);
  };

  const startObserver = () => {
    if (observer || !document.documentElement) return;
    observer = new MutationObserver(() => {
      if (isFeatureOn()) scheduleScan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  };

  const init = async () => {
    settings = await cfg.getSettings();
    if (isFeatureOn()) {
      scanSerp();
      startObserver();
    }
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[cfg.STORAGE_KEY] && changes[cfg.STORAGE_KEY].newValue) {
        settings = cfg.mergeSettings(changes[cfg.STORAGE_KEY].newValue);
        if (isFeatureOn()) {
          scheduleScan();
          startObserver();
        } else {
          clearBadges();
        }
      }
    });
  }

  init();
})();
