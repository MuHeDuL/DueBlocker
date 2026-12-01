(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg) return;

  const { api, STORAGE_KEY, getSettings, mergeSettings, normalizeHost, isHostInList } = cfg;
  const host = normalizeHost(location.hostname);

  let settings = null;
  let scanTimer = null;

  const isSuiteActive = () => Boolean(
    settings && settings.enabled && !isHostInList(host, settings.disabledSites)
  );

  const SPONSORED_RE = /^(?:sponsored|প্রায়োজিত|প্রায়োজিত|publicidad|sponsorisé|anzeige|sponsorizzato|patrocinado|gesponsord|реклама)(?:\s*[·•].*)?$/i;
  const SUGGESTED_HEADER_RE = /^(?:suggested for you|reels and short videos|people you may know|আপনার জন্য সাজেস্ট করা|রিলস এবং শর্ট ভিডিও|আপনি হয়তো চিনতে পারেন)$/i;

  const countTopLevelArticles = (el) => {
    let count = 0;
    for (const art of el.querySelectorAll('[role="article"]')) {
      if (!art.parentElement || !art.parentElement.closest('[role="article"]')) {
        count += 1;
        if (count > 1) return count;
      }
    }
    return count;
  };

  const hideNode = (el, kind) => {
    if (!el || el.dataset.dueblockerHidden === kind) return false;
    // Safety guard: never hide a container wrapping multiple posts or the whole feed
    if (el.getAttribute('role') === 'feed' || el.getAttribute('role') === 'main') return false;
    if (kind === 'feed-ad' && countTopLevelArticles(el) > 1) return false;

    el.dataset.dueblockerHidden = kind;
    el.style.setProperty('display', 'none', 'important');
    return true;
  };

  const restoreHidden = () => {
    for (const el of document.querySelectorAll('[data-dueblocker-hidden]')) {
      el.style.removeProperty('display');
      delete el.dataset.dueblockerHidden;
    }
    for (const el of document.querySelectorAll('[data-dueblocker-fb-sig]')) {
      delete el.dataset.dueblockerFbSig;
      delete el.dataset.dueblockerFbPasses;
    }
  };

  const applyFacebookCSS = () => {
    const styleId = 'dueblocker-fb-style';
    let el = document.getElementById(styleId);
    if (!isSuiteActive()) {
      if (el) el.remove();
      return;
    }

    const parts = [];
    if (settings.features.fbAdBlocker) {
      parts.push(`
        a[href*="/ads/about"],
        a[href*="ads/library"],
        [aria-label="Sponsored"],
        [aria-label="প্রায়োজিত"],
        [aria-label="প্রায়োজিত"] {
          visibility: hidden !important;
        }
      `);
    }
    if (settings.features.fbHideReels) {
      parts.push(`
        a[href^="/reel/"],
        a[href*="/reels/"],
        [aria-label="Reels"] {
          display: none !important;
        }
      `);
    }

    const css = parts.join('\n');
    if (!css) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = styleId;
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== css) {
      el.textContent = css;
    }
  };

  const isStyleHidden = (el) => {
    if (!el || el.nodeType !== 1) return false;
    let cs;
    try {
      cs = getComputedStyle(el);
    } catch (_) {
      return false;
    }
    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    if (parseFloat(cs.opacity) === 0 || parseFloat(cs.fontSize) === 0) return true;
    if (cs.color === 'rgba(0, 0, 0, 0)' || cs.color === 'transparent') return true;
    return false;
  };

  const readPseudoText = (el, pseudo) => {
    try {
      const content = getComputedStyle(el, pseudo).content;
      if (!content || content === 'none' || content === 'normal') return '';
      if ((content.startsWith('"') && content.endsWith('"')) || (content.startsWith("'") && content.endsWith("'"))) {
        return content.slice(1, -1);
      }
    } catch (_) {}
    return '';
  };

  const readVisualLabel = (container) => {
    if (!container) return '';

    const labelledBy = container.getAttribute('aria-labelledby');
    if (labelledBy) {
      const refEl = document.getElementById(labelledBy.split(/\s+/)[0]);
      if (refEl && refEl.textContent) {
        const refTxt = refEl.textContent.trim();
        if (SPONSORED_RE.test(refTxt)) return refTxt;
      }
    }

    const svgUse = container.querySelector('use');
    if (svgUse) {
      const ref = svgUse.getAttribute('xlink:href') || svgUse.getAttribute('href') || '';
      if (ref.startsWith('#')) {
        const target = document.getElementById(ref.slice(1));
        if (target && target.textContent) return target.textContent.trim();
      }
    }

    let cRect;
    try {
      cRect = container.getBoundingClientRect();
    } catch (_) {
      return '';
    }
    if (!cRect || cRect.width < 4 || cRect.height < 4) return '';

    const chunks = [];
    const walk = (node) => {
      if (node.nodeType === 3) {
        const raw = node.nodeValue || '';
        if (!raw.trim()) return;
        try {
          const range = document.createRange();
          range.selectNodeContents(node);
          const rect = range.getBoundingClientRect();
          if (
            rect.width >= 0.5 &&
            rect.height >= 4 &&
            rect.right >= cRect.left - 8 &&
            rect.left <= cRect.right + 8 &&
            rect.bottom >= cRect.top - 8 &&
            rect.top <= cRect.bottom + 8
          ) {
            chunks.push({ x: rect.left, y: Math.round(rect.top / 6), idx: chunks.length, text: raw });
          }
        } catch (_) {}
        return;
      }

      if (node.nodeType !== 1) return;
      if (isStyleHidden(node)) return;

      const beforeTxt = readPseudoText(node, '::before');
      if (beforeTxt) {
        try {
          const r = node.getBoundingClientRect();
          if (r.width >= 1 && r.height >= 4) {
            chunks.push({ x: r.left - 0.1, y: Math.round(r.top / 6), idx: chunks.length, text: beforeTxt });
          }
        } catch (_) {}
      }

      for (let i = 0; i < node.childNodes.length; i++) {
        walk(node.childNodes[i]);
      }

      const afterTxt = readPseudoText(node, '::after');
      if (afterTxt) {
        try {
          const r = node.getBoundingClientRect();
          if (r.width >= 1 && r.height >= 4) {
            chunks.push({ x: r.right + 0.1, y: Math.round(r.top / 6), idx: chunks.length, text: afterTxt });
          }
        } catch (_) {}
      }
    };

    walk(container);
    if (chunks.length === 0) return '';
    chunks.sort((a, b) => a.y - b.y || a.x - b.x || a.idx - b.idx);
    return chunks.map((c) => c.text).join('').replace(/\s+/g, ' ').trim();
  };

  const isSponsoredFeedUnit = (unit) => {
    if (!unit) return false;

    // 1. Unambiguous ad disclosure links / aria labels (NOT data-ad-preview!)
    if (unit.querySelector(
      'a[href*="/ads/about"], a[href*="ads/library"], [aria-label="Sponsored"], [aria-label="প্রায়োজিত"], [aria-label="প্রায়োজিত"]'
    )) {
      return true;
    }

    // 2. Visual bounding-box reconstruction on header subtitle elements
    const unitRect = unit.getBoundingClientRect();
    const candidates = unit.querySelectorAll('a[role="link"], a[attributionsrc], span[id], span[aria-labelledby]');
    let checked = 0;
    for (const el of candidates) {
      if (checked >= 20) break;
      try {
        const r = el.getBoundingClientRect();
        if (unitRect.height > 0 && r.top - unitRect.top > 180) continue;
      } catch (_) {}

      const rawLen = (el.textContent || '').length;
      if (rawLen > 160) continue;
      checked += 1;

      const aria = (el.getAttribute('aria-label') || '').trim();
      if (SPONSORED_RE.test(aria)) return true;

      const visual = readVisualLabel(el);
      if (visual && visual.length <= 40 && SPONSORED_RE.test(visual)) {
        return true;
      }
    }

    return false;
  };

  const isSuggestedFeedUnit = (unit) => {
    if (!unit) return false;
    const headers = unit.querySelectorAll('span, h3, h4');
    let checked = 0;
    for (const el of headers) {
      if (checked >= 10) break;
      const text = (el.textContent || '').trim();
      if (!text || text.length > 50) continue;
      checked += 1;
      if (SUGGESTED_HEADER_RE.test(text)) return true;
    }
    return false;
  };

  const collectFeedUnits = () => {
    const set = new Set();
    for (const article of document.querySelectorAll('[role="article"]')) {
      if (article.parentElement && article.parentElement.closest('[role="article"]')) continue;
      const wrapper = article.closest('div[data-pagelet^="FeedUnit"], div[aria-posinset]');
      if (wrapper && countTopLevelArticles(wrapper) === 1) {
        set.add(wrapper);
      } else {
        set.add(article);
      }
    }
    for (const el of document.querySelectorAll('div[data-pagelet^="FeedUnit"], div[aria-posinset]')) {
      if (countTopLevelArticles(el) <= 1) {
        set.add(el);
      }
    }
    return Array.from(set);
  };

  const scanRightRail = () => {
    if (!settings.features.fbAdBlocker) return 0;
    const rail = document.querySelector('[role="complementary"]');
    if (!rail) return 0;

    let hiddenCount = 0;
    const headings = rail.querySelectorAll('h3, span');
    for (const h of headings) {
      if (h.closest('[data-dueblocker-hidden]')) continue;
      const txt = (h.textContent || '').trim();
      if (!SPONSORED_RE.test(txt)) continue;
      let box = h.parentElement;
      for (let i = 0; i < 5 && box && box !== rail; i++) {
        const adLink = box.querySelector('a[href*="l.facebook.com"], a[href*="/ads/"], a[target="_blank"]');
        if (adLink && box.querySelector('img')) {
          if (hideNode(box, 'rail-ad')) hiddenCount += 1;
          break;
        }
        box = box.parentElement;
      }
    }
    return hiddenCount;
  };

  const scanFacebookFeed = () => {
    if (!isSuiteActive()) return;
    if (!settings.features.fbAdBlocker && !settings.features.fbHideSuggested) return;

    let adsHiddenNow = 0;
    const units = collectFeedUnits();

    for (const unit of units) {
      if (!unit || unit.dataset.dueblockerHidden) continue;

      const sig = `${unit.children.length}:${(unit.textContent || '').length}`;
      const passes = Number(unit.dataset.dueblockerFbPasses || '0');
      if (unit.dataset.dueblockerFbSig === sig && passes >= 6) continue;
      unit.dataset.dueblockerFbSig = sig;
      unit.dataset.dueblockerFbPasses = String(passes + 1);

      if (settings.features.fbAdBlocker && isSponsoredFeedUnit(unit)) {
        if (hideNode(unit, 'feed-ad')) adsHiddenNow += 1;
        continue;
      }

      if (settings.features.fbHideSuggested && isSuggestedFeedUnit(unit)) {
        hideNode(unit, 'suggested');
      }
    }

    adsHiddenNow += scanRightRail();

    if (adsHiddenNow > 0) {
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'fbAdsBlocked', delta: adsHiddenNow }).catch(() => {});
    }
  };

  const scheduleScan = () => {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFacebookFeed();
    }, 350);
  };

  const observer = new MutationObserver(() => {
    scheduleScan();
  });

  const init = async () => {
    settings = await getSettings();
    applyFacebookCSS();

    const startDom = () => {
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
      window.addEventListener('scroll', scheduleScan, { passive: true });
      scanFacebookFeed();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startDom, { once: true });
    } else {
      startDom();
    }
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        settings = mergeSettings(changes[STORAGE_KEY].newValue);
        applyFacebookCSS();
        restoreHidden();
        scanFacebookFeed();
      }
    });
  }

  init();
})();
