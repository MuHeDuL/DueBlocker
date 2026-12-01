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

  const SPONSORED_EXACT_RE = /^(?:sponsored|প্রায়োজিত|প্রায়োজিত|publicidad|sponsorisé|anzeige|sponsorizzato|patrocinado|gesponsord|реклама)$/i;
  const SUGGESTED_HEADER_RE = /^(?:suggested for you|reels and short videos|people you may know|আপনার জন্য সাজেস্ট করা|রিলস এবং শর্ট ভিডিও|আপনি হয়তো চিনতে পারেন)$/i;

  const hideNode = (el, kind) => {
    if (!el || el.dataset.dueblockerHidden === kind) return false;
    el.dataset.dueblockerHidden = kind;
    el.style.setProperty('display', 'none', 'important');
    return true;
  };

  const restoreHidden = () => {
    for (const el of document.querySelectorAll('[data-dueblocker-hidden]')) {
      el.style.removeProperty('display');
      delete el.dataset.dueblockerHidden;
    }
    for (const el of document.querySelectorAll('[data-dueblocker-fb-scanned]')) {
      delete el.dataset.dueblockerFbScanned;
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
        [data-ad-preview],
        [data-ad-comet-preview],
        a[href*="/ads/about"],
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

  const isElementVisiblyRendered = (el) => {
    if (!el || el.nodeType !== 1) return false;
    let cs;
    try {
      cs = getComputedStyle(el);
    } catch (_) {
      return true;
    }
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (parseFloat(cs.opacity) === 0 || parseFloat(cs.fontSize) === 0) return false;
    if (cs.position === 'absolute' || cs.position === 'fixed') {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1 || rect.top < -500 || rect.left < -500) {
        return false;
      }
    }
    return true;
  };

  // Reconstruct obfuscated flex/order text from a header label element
  const readVisualOrderText = (container) => {
    if (!container) return '';

    // Check SVG <use> text reference if present
    const svgUse = container.querySelector('use');
    if (svgUse) {
      const ref = svgUse.getAttribute('xlink:href') || svgUse.getAttribute('href') || '';
      if (ref.startsWith('#')) {
        const target = document.getElementById(ref.slice(1));
        if (target && target.textContent) return target.textContent.trim();
      }
    }

    const pieces = [];
    const walk = (node, orderPrefix) => {
      if (node.nodeType === 3) {
        const txt = node.nodeValue || '';
        if (txt) pieces.push({ order: orderPrefix, idx: pieces.length, text: txt });
        return;
      }
      if (node.nodeType !== 1) return;
      if (!isElementVisiblyRendered(node)) return;

      let orderVal = 0;
      try {
        const ord = parseInt(getComputedStyle(node).order, 10);
        if (!Number.isNaN(ord)) orderVal = ord;
      } catch (_) {}

      const nextPrefix = orderPrefix * 1000 + orderVal;
      for (let i = 0; i < node.childNodes.length; i++) {
        walk(node.childNodes[i], nextPrefix);
      }
    };

    walk(container, 0);
    if (pieces.length === 0) return '';
    pieces.sort((a, b) => a.order - b.order || a.idx - b.idx);
    return pieces.map((p) => p.text).join('').replace(/\s+/g, ' ').trim();
  };

  const isSponsoredFeedUnit = (unit) => {
    if (!unit) return false;

    // 1. Direct ad metadata & links
    if (unit.querySelector(
      'a[href*="/ads/about"], a[href*="ads/library"], a[href*="ad_id="], [data-ad-preview], [data-ad-comet-preview], [aria-label="Sponsored"], [aria-label="প্রায়োজিত"], [aria-label="প্রায়োজিত"]'
    )) {
      return true;
    }

    // 2. Check top header links/spans (keep scan scoped to first ~14 header candidates)
    const candidates = unit.querySelectorAll('a[role="link"], span[id], h4 + div a, h4 + div span');
    let checked = 0;
    for (const el of candidates) {
      if (checked >= 16) break;
      // Ignore huge post body containers
      if (el.textContent && el.textContent.length > 80) continue;
      checked += 1;

      const aria = (el.getAttribute('aria-label') || '').trim();
      if (SPONSORED_EXACT_RE.test(aria)) return true;

      const visual = readVisualOrderText(el);
      if (visual && visual.length <= 32 && SPONSORED_EXACT_RE.test(visual)) {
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
      if (!text || text.length > 60) continue;
      checked += 1;
      if (SUGGESTED_HEADER_RE.test(text)) return true;
    }
    return false;
  };

  const scanRightRail = () => {
    if (!settings.features.fbAdBlocker) return 0;
    const rail = document.querySelector('[role="complementary"]');
    if (!rail) return 0;

    let hiddenCount = 0;
    const headings = rail.querySelectorAll('h3, span');
    for (const h of headings) {
      const txt = (h.textContent || '').trim();
      if (!SPONSORED_EXACT_RE.test(txt)) continue;
      // Walk up a few levels inside complementary to find the Sponsored block container
      let box = h.parentElement;
      for (let i = 0; i < 6 && box && box !== rail; i++) {
        if (box.querySelector('a[href*="l.facebook.com"], a[href*="/ads/"], img')) {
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
    const units = document.querySelectorAll(
      'div[data-pagelet^="FeedUnit"], div[role="feed"] > div > div, div[role="feed"] > div'
    );

    for (const unit of units) {
      if (!unit || unit.dataset.dueblockerFbScanned) continue;
      // Only scan meaningful feed post cards (skip tiny spacer nodes)
      if (!unit.querySelector('[role="article"], h3, h4, a[href*="/ads/"], [data-ad-preview]')) continue;
      unit.dataset.dueblockerFbScanned = '1';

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
