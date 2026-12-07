(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg) return;

  const { api, STORAGE_KEY, getSettings, mergeSettings, normalizeHost, isHostInList } = cfg;
  const host = normalizeHost(location.hostname);

  let settings = null;
  let scanTimer = null;
  let lastReelSkipAt = 0;

  const isSuiteActive = () => Boolean(
    settings && settings.enabled && !isHostInList(host, settings.disabledSites)
  );

  const cleanZw = (s) => String(s || '').replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ').trim();

  // Matches "Ad", "Ad ·", "Sponsored", "Sponsored ·", Bengali & major locales
  const SPONSORED_RE = /^(?:sponsored|ad|প্রায়োজিত|প্রায়োজিত|publicidad|sponsorisé|anzeige|sponsorizzato|patrocinado|gesponsord|реклама)(?:\s*[·•\u00b7].*)?$/i;
  const SUGGESTED_HEADER_RE = /^(?:suggested for you|reels and short videos|people you may know|আপনার জন্য সাজেস্ট করা|রিলস এবং শর্ট ভিডিও|আপনি হয়তো চিনতে পারেন)$/i;
  const RAIL_OTHER_SECTION_RE = /^(?:friend requests|birthdays|contacts|group chats|your pages|events|বন্ধুত্বের অনুরোধ|জন্মদিন|যোগাযোগ)$/i;

  const countPostsInside = (el) => {
    if (!el) return 0;
    const units = el.querySelectorAll('div[aria-posinset], div[data-pagelet^="FeedUnit"]').length;
    if (units > 1) return units;
    const actions = el.querySelectorAll('[aria-label^="Actions for this post"]').length;
    if (actions > 0) return actions;
    const profiles = el.querySelectorAll('[data-ad-rendering-role="profile_name"]').length;
    if (profiles > 0) return profiles;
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
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.dataset.dueblockerHidden === kind) return false;
    const role = el.getAttribute('role');
    if (role === 'feed' || role === 'main' || role === 'complementary') return false;
    if (kind === 'feed-ad' && countPostsInside(el) > 1) return false;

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
        section:has([aria-label*="sponsored content" i]):not(:has([role="feed"])),
        div[aria-posinset]:has(a[href*="/ads/about"]),
        div[data-pagelet^="FeedUnit"]:has(a[href*="/ads/about"]),
        div[aria-posinset]:has(img[src*="/t45.1600-4/"]),
        div[data-pagelet^="FeedUnit"]:has(img[src*="/t45.1600-4/"]),
        a[href*="/ads/about"],
        a[href*="ads/library"],
        [aria-label="Sponsored"],
        [aria-label="Ad"],
        [aria-label="প্রায়োজিত"],
        [aria-label="প্রায়োজিত"] {
          display: none !important;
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
        const refTxt = cleanZw(refEl.textContent);
        if (SPONSORED_RE.test(refTxt)) return refTxt;
      }
    }

    const svgUse = container.querySelector('use');
    if (svgUse) {
      const ref = svgUse.getAttribute('xlink:href') || svgUse.getAttribute('href') || '';
      if (ref.startsWith('#')) {
        const target = document.getElementById(ref.slice(1));
        if (target && target.textContent) return cleanZw(target.textContent);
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
    return cleanZw(chunks.map((c) => c.text).join(''));
  };

  // Walks up from an ad marker (e.g. a[href*="/ads/about"]) to the exact single feed post card
  const findFeedPostCard = (marker) => {
    const fast = marker.closest('div[aria-posinset], div[data-pagelet^="FeedUnit"]');
    if (fast) return fast;

    let cur = marker;
    let bestCard = null;
    for (let depth = 0; depth < 24 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
      const parent = cur.parentElement;
      if (!parent) break;
      const pRole = parent.getAttribute('role');
      if (pRole === 'feed') return cur;
      if (countPostsInside(parent) > 1) {
        return bestCard || cur;
      }
      if (cur.querySelector('[aria-label^="Actions for this post"], [data-ad-rendering-role="profile_name"], [role="article"]')) {
        bestCard = cur;
      }
      cur = parent;
    }
    return bestCard;
  };

  const HEADER_IGNORE_SELECTOR = [
    'h1', 'h2', 'h3', 'h4', 'strong', 'blockquote',
    '[data-ad-comet-preview="message"]', '[data-ad-preview="message"]',
    '[data-ad-rendering-role="story_message"]', '[data-ad-rendering-role="image"]',
    '[data-ad-rendering-role="meta"]', '[data-ad-rendering-role="cta-"]',
    '[data-ad-rendering-role="like_button"]', '[data-ad-rendering-role="comment_button"]',
    '[data-ad-rendering-role="share_button"]', '[role="toolbar"]'
  ].join(', ');

  const isSponsoredFeedUnit = (unit) => {
    if (!unit) return false;

    if (unit.querySelector(
      'a[href*="/ads/about"], a[href*="ads/library"], img[src*="/t45.1600-4/"], [data-ad-rendering-role="cta-"] a[href*="l.facebook.com/l.php"], [aria-label="Sponsored"], [aria-label="Ad"], [aria-label="প্রায়োজিত"], [aria-label="প্রায়োজিত"]'
    )) {
      return true;
    }

    // Scan only compact header metadata nodes (avoids post body, media & reaction buttons)
    const candidates = unit.querySelectorAll('a, span, div[aria-label], svg[aria-label]');
    let checked = 0;
    for (const el of candidates) {
      if (checked >= 55) break;
      if (el.closest(HEADER_IGNORE_SELECTOR)) continue;

      const aria = cleanZw(el.getAttribute('aria-label') || '');
      if (aria && SPONSORED_RE.test(aria)) return true;

      if (el.tagName === 'svg') {
        const svgText = cleanZw(el.textContent || '');
        if (svgText && svgText.length <= 32 && SPONSORED_RE.test(svgText)) return true;
        continue;
      }

      const rawText = cleanZw(el.textContent || '');
      if (rawText.length > 64) continue;
      checked += 1;

      if (rawText && rawText.length <= 32 && SPONSORED_RE.test(rawText)) {
        return true;
      }

      // Only run Range-based visual reconstruction on genuine obfuscated multi-span words
      if (
        el.children.length >= 4 &&
        el.children.length <= 45 &&
        rawText.length >= 2 &&
        rawText.length <= 40 &&
        !el.querySelector('svg, img, video, h1, h2, h3, h4')
      ) {
        const visual = readVisualLabel(el);
        if (visual && visual.length <= 32 && SPONSORED_RE.test(visual)) {
          return true;
        }
      }
    }

    return false;
  };

  const isSuggestedFeedUnit = (unit) => {
    if (!unit) return false;
    const headers = unit.querySelectorAll('span, h3, h4');
    let checked = 0;
    for (const el of headers) {
      if (checked >= 12) break;
      const text = cleanZw(el.textContent || '');
      if (!text || text.length > 60) continue;
      checked += 1;
      if (SUGGESTED_HEADER_RE.test(text)) return true;
    }
    return false;
  };

  const collectFeedUnits = () => {
    const set = new Set();
    for (const el of document.querySelectorAll('div[aria-posinset], div[data-pagelet^="FeedUnit"]')) {
      if (el.dataset.dueblockerHidden) continue;
      if (countPostsInside(el) <= 1) set.add(el);
    }
    for (const el of document.querySelectorAll('div[role="feed"] > div')) {
      if (el.dataset.dueblockerHidden) continue;
      if (el.querySelector('div[aria-posinset], div[data-pagelet^="FeedUnit"]')) continue;
      if (countPostsInside(el) === 1) set.add(el);
    }
    if (set.size === 0) {
      for (const marker of document.querySelectorAll('[aria-label^="Actions for this post"], [data-ad-rendering-role="profile_name"]')) {
        if (marker.closest('[data-dueblocker-hidden]')) continue;
        const card = findFeedPostCard(marker);
        if (card && countPostsInside(card) <= 1) set.add(card);
      }
    }
    return Array.from(set);
  };

  // Right-Rail Sponsored section blocker: handles <section> blocks containing "Sponsored"
  // headings or aria-label="*sponsored content*" anywhere in the right sidebar.
  const scanRightRail = () => {
    if (!settings.features.fbAdBlocker) return 0;
    let hiddenCount = 0;

    // 1. Direct <section> blocks (Facebook Comet wraps the right-rail Sponsored block in <section>)
    for (const sec of document.querySelectorAll('section')) {
      if (sec.dataset.dueblockerHidden) continue;
      if (sec.querySelector('[role="feed"]')) continue;
      const hasOtherSection = Array.from(sec.querySelectorAll('h2, h3, h4, span')).some((el) => {
        const t = cleanZw(el.textContent || '');
        return t && RAIL_OTHER_SECTION_RE.test(t);
      });
      if (hasOtherSection) continue;

      let isSponsoredSec = Boolean(sec.querySelector('[aria-label*="sponsored content" i], a[href*="/ads/about"]'));
      if (!isSponsoredSec) {
        for (const h of sec.querySelectorAll('h2, h3, h4, span')) {
          const t = cleanZw(h.textContent || '');
          if (t && t.length <= 32 && SPONSORED_RE.test(t)) {
            isSponsoredSec = true;
            break;
          }
        }
      }
      if (isSponsoredSec) {
        if (hideNode(sec, 'rail-ad')) hiddenCount += 1;
      }
    }

    // 2. Fallback for complementary/RightRail containers without <section>
    for (const rail of document.querySelectorAll('[role="complementary"], [data-pagelet="RightRail"]')) {
      for (const h of rail.querySelectorAll('h2, h3, h4, span')) {
        if (h.closest('[data-dueblocker-hidden]')) continue;
        const txt = cleanZw(h.textContent || '');
        if (!txt || txt.length > 32 || !SPONSORED_RE.test(txt)) continue;

        let candidate = h;
        let targetToHide = null;
        while (candidate && candidate !== rail) {
          const parent = candidate.parentElement;
          if (!parent) break;
          const hasOtherSection = Array.from(parent.querySelectorAll('h2, h3, h4, span')).some((el) => {
            if (candidate.contains(el)) return false;
            const t = cleanZw(el.textContent || '');
            return t && RAIL_OTHER_SECTION_RE.test(t);
          });
          if (hasOtherSection || parent === rail) {
            targetToHide = candidate;
            break;
          }
          candidate = parent;
        }
        if (targetToHide && targetToHide !== rail) {
          if (hideNode(targetToHide, 'rail-ad')) hiddenCount += 1;
        }
      }
    }

    return hiddenCount;
  };

  // Facebook Reels Ad detector (both Reels feed shelves & /reel/ viewer)
  const scanReelsAds = () => {
    if (!settings.features.fbAdBlocker) return 0;
    let hiddenCount = 0;

    // 1. In-feed Reels cards containing explicit Sponsored/Ad markers (never generic <svg><use>)
    for (const link of document.querySelectorAll('a[href*="/reel/"]')) {
      const card = link.parentElement;
      if (!card || card.dataset.dueblockerHidden || card.closest('[data-dueblocker-hidden]')) continue;
      if (card.querySelectorAll('a[href*="/reel/"]').length > 2) continue;
      const isAd = Boolean(card.querySelector('a[href*="/ads/about"], img[src*="/t45.1600-4/"], [aria-label*="sponsored content" i]')) ||
        Array.from(card.querySelectorAll('span, [aria-label]')).slice(0, 20).some((el) => {
          const txt = cleanZw(el.textContent || '');
          const aria = cleanZw(el.getAttribute('aria-label') || '');
          return (txt.length > 0 && txt.length <= 32 && SPONSORED_RE.test(txt)) || SPONSORED_RE.test(aria);
        });
      if (isAd && countPostsInside(card) <= 1) {
        if (hideNode(card, 'reel-card-ad')) hiddenCount += 1;
      }
    }

    // 2. Active /reel/ or /reels/ full-screen viewer ad auto-skip
    if (/^\/reels?\b/i.test(location.pathname)) {
      const main = document.querySelector('div[role="main"]') || document.body;
      if (main) {
        let isReelAd = false;
        for (const el of main.querySelectorAll('a[href*="/ads/about"], [aria-label="Sponsored"], [aria-label="Ad"], [aria-label*="sponsored content" i], [aria-label="প্রায়োজিত"]')) {
          const r = el.getBoundingClientRect();
          if (r.top >= -100 && r.top <= window.innerHeight + 100) {
            isReelAd = true;
            break;
          }
        }
        if (!isReelAd) {
          for (const el of main.querySelectorAll('span, a[role="link"]')) {
            const t = cleanZw(el.textContent || '');
            if (t && t.length <= 24 && SPONSORED_RE.test(t) && !isStyleHidden(el)) {
              const r = el.getBoundingClientRect();
              if (r.width >= 4 && r.top >= 0 && r.top <= window.innerHeight) {
                isReelAd = true;
                break;
              }
            }
          }
        }
        if (isReelAd && Date.now() - lastReelSkipAt > 1400) {
          lastReelSkipAt = Date.now();
          hiddenCount += 1;
          for (const v of main.querySelectorAll('video')) {
            try { v.muted = true; } catch (_) {}
          }
          const nextBtn = document.querySelector(
            '[aria-label="Next Card"], [aria-label="Next Reel"], [aria-label="Next video"], [aria-label="Next"][role="button"]'
          );
          if (nextBtn && typeof nextBtn.click === 'function') {
            nextBtn.click();
          } else {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, bubbles: true }));
          }
        }
      }
    }

    return hiddenCount;
  };

  const scanFacebookFeed = () => {
    if (!isSuiteActive()) return;
    if (!settings.features.fbAdBlocker && !settings.features.fbHideSuggested) return;

    let adsHiddenNow = 0;

    // Fast path: catch any feed post containing explicit ad markers (/ads/about, t45.1600-4 ad creatives, CTA l.php)
    if (settings.features.fbAdBlocker) {
      for (const marker of document.querySelectorAll('a[href*="/ads/about"], a[href*="ads/library"], img[src*="/t45.1600-4/"], [data-ad-rendering-role="cta-"] a[href*="l.facebook.com/l.php"]')) {
        if (marker.closest('[data-dueblocker-hidden]')) continue;
        const card = findFeedPostCard(marker);
        if (card && hideNode(card, 'feed-ad')) {
          adsHiddenNow += 1;
        }
      }
    }

    const units = collectFeedUnits();
    for (const unit of units) {
      if (!unit || unit.dataset.dueblockerHidden) continue;

      const passes = Number(unit.dataset.dueblockerFbPasses || '0');
      const hasHeader = Boolean(unit.querySelector('[data-ad-rendering-role="profile_name"], [aria-label^="Actions for this post"], h4'));
      if (hasHeader && passes >= 2) continue;
      const sig = `${unit.children.length}:${hasHeader ? 1 : 0}`;
      if (unit.dataset.dueblockerFbSig === sig && passes >= 3) continue;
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
    adsHiddenNow += scanReelsAds();

    if (adsHiddenNow > 0) {
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'fbAdsBlocked', delta: adsHiddenNow }).catch(() => {});
    }
  };

  const scheduleScan = () => {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFacebookFeed();
    }, 420);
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
        const next = mergeSettings(changes[STORAGE_KEY].newValue);
        const prev = settings;
        settings = next;
        const cfgChanged = !prev ||
          prev.enabled !== next.enabled ||
          JSON.stringify(prev.disabledSites) !== JSON.stringify(next.disabledSites) ||
          JSON.stringify(prev.features) !== JSON.stringify(next.features);
        if (!cfgChanged) return;
        applyFacebookCSS();
        restoreHidden();
        scanFacebookFeed();
      }
    });
  }

  init();
})();
