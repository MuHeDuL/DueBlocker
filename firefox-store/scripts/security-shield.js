(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const intel = globalThis.WBlockThreatIntel;
  const learner = globalThis.WBlockLearningEngine;
  if (!cfg || !intel || window.top !== window) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, STORAGE_KEY, getSettings, mergeSettings, isHostInList } = cfg;
  const { normalizeHost, isSafeBrandHost, inspectUrlThreat, inspectDownloadThreat, setDynamicIntelligence, isPopunderAdUrl } = intel;
  const host = normalizeHost(location.hostname);

  const syncDynamicIntel = (learningData, currentCfg) => {
    if (!learningData || typeof setDynamicIntelligence !== 'function') return;
    const feats = currentCfg && currentCfg.features ? currentCfg.features : {};
    const masterOn = !currentCfg || currentCfg.enabled !== false;
    const useAdaptive = masterOn && feats.adaptiveLearning !== false;
    const useFeeds = masterOn && feats.threatFeedSync !== false;
    setDynamicIntelligence({
      malware: useFeeds && learningData.syncedFeeds ? learningData.syncedFeeds.malware : [],
      scam: useFeeds && learningData.syncedFeeds ? learningData.syncedFeeds.scam : [],
      learnedThreats: useAdaptive ? (learningData.learnedThreats || {}) : {}
    });
  };

  let blockTriggered = false;
  let unmasked = false;

  const revealDocument = () => {
    if (unmasked) return;
    unmasked = true;
    try {
      if (document.documentElement && document.documentElement.dataset.wblockShieldHide === '1') {
        document.documentElement.style.removeProperty('visibility');
        delete document.documentElement.dataset.wblockShieldHide;
      }
    } catch (_) {}
  };

  const triggerBlock = async (threat) => {
    if (blockTriggered || !threat) return;
    blockTriggered = true;
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen().catch(() => {});
      }
    } catch (_) {}
    try { window.stop(); } catch (_) {}
    const res = await api.runtime.sendMessage({
      action: 'wblock:security:blockTab',
      url: location.href,
      category: threat.category,
      source: threat.source,
      reason: threat.reason
    }).catch(() => ({ blocked: false }));
    if (!res || !res.blocked) {
      blockTriggered = false;
      revealDocument();
    }
  };

  // Synchronous pre-paint URL guard before remote scripts execute
  const initialThreat = inspectUrlThreat(location.href);
  if (initialThreat && document.documentElement) {
    document.documentElement.dataset.wblockShieldHide = '1';
    document.documentElement.style.setProperty('visibility', 'hidden', 'important');
  }

  // Runtime heuristic patterns (zero cloud requests)
  const TECH_SCAM_RE = /(?:windows\s+defender|microsoft\s+security|apple\s+security|mcafee\s+total|norton\s+security).*(?:infected|blocked|suspended|error\s+code:\s*0x|call\s+(?:toll.?free|support|helpline)|do\s+not\s+(?:shut\s+down|restart|close))|(?:your\s+(?:computer|pc|mac|device)\s+(?:has\s+been|is)\s+(?:infected|locked|blocked)).*(?:call|helpline|support|0x[0-9a-f]{4,})/i;
  const CLICKFIX_INSTR_RE = /(?:press|hold)\s+(?:the\s+)?(?:windows|win)\s*(?:key)?\s*\+\s*r|ctrl\s*\+\s*v\b.*(?:enter|ok)|paste.*run\s+dialog/i;
  const CLICKFIX_CMD_RE = /(?:powershell(?:\.exe)?\s+.*(?:-w\s+hidden|-enc|-encodedcommand|iex\b|iwr\b|invoke-webrequest)|mshta(?:\.exe)?\s+https?:|cmd(?:\.exe)?\s+\/c\s+.*https?:|certutil(?:\.exe)?\s+-urlcache|curl\s+https?:.*\|\s*(?:sh|bash))/i;
  const FAKE_UPDATE_RE = /(?:your\s+(?:chrome|firefox|edge|safari|browser)\s+(?:version\s+)?is\s+(?:critically\s+outdated|out\s+of\s+date)|urgent\s+browser\s+update|critical\s+browser\s+update\s+required)/i;
  const MINER_SCRIPT_RE = /(?:coinhive\.min\.js|authedmine\.min\.js|crypto-loot\.min\.js|cryptonight\.wasm|webminepool\.com\/lib)/i;
  const MINER_INLINE_RE = /(?:CoinHive\.Anonymous|Client\.Anonymous\s*\(\s*['"][0-9a-f]{20,}['"])/i;

  const BRAND_PAGE_SPOOF_RULES = [
    { re: /\bpaypal\b.*\b(?:login|sign\s*in|verify|limited|suspended)\b/i, allow: 'paypal.com' },
    { re: /\bmicrosoft\s*(?:365|account|login)?\b.*\b(?:sign\s*in|verify|suspended)\b/i, allow: 'microsoft.com' },
    { re: /\bapple\s*id\b.*\b(?:locked|verify|sign\s*in|suspended)\b/i, allow: 'apple.com' },
    { re: /\bbkash\b.*\b(?:pin|otp|verify|bonus|reward)\b/i, allow: 'bkash.com' },
    { re: /\bnagad\b.*\b(?:pin|otp|verify|bonus|reward)\b/i, allow: 'nagad.com.bd' },
    { re: /\bmetamask\b.*\b(?:seed|secret\s+recovery\s+phrase|restore\s+wallet)\b/i, allow: 'metamask.io' }
  ];

  const evaluateDomHeuristics = (settings) => {
    if (blockTriggered || !document.body) return null;
    if (cfg.isCloudflareChallenge() || isSafeBrandHost(host)) return null;

    const malEnabled = Boolean(settings.features.malwareProtection) && !isHostInList(host, settings.malwareAllowedSites);
    const scamEnabled = Boolean(settings.features.scamProtection) && !isHostInList(host, settings.scamAllowedSites);
    if (!malEnabled && !scamEnabled) return null;

    // 1. Cryptojacking script check
    if (malEnabled) {
      for (const s of document.querySelectorAll('script[src]')) {
        const src = s.getAttribute('src') || '';
        if (MINER_SCRIPT_RE.test(src)) {
          return {
            category: 'malware',
            source: 'Real-Time Heuristic Shield',
            reason: `Detected unauthorized cryptojacking miner script (${src.slice(0, 80)}).`
          };
        }
      }
      for (const s of document.querySelectorAll('script:not([src])')) {
        const code = (s.textContent || '').slice(0, 4000);
        if (code && MINER_INLINE_RE.test(code)) {
          return {
            category: 'malware',
            source: 'Real-Time Heuristic Shield',
            reason: 'Detected inline CoinHive / CryptoNight browser cryptojacking code.'
          };
        }
        if (code && /(?:eval|Function)\s*\(\s*atob\s*\(/i.test(code) && /(?:powershell|mshta|location\.replace|window\.open\s*\()/i.test(code)) {
          return {
            category: 'malware',
            source: 'Payload & Script Shield',
            reason: 'Detected obfuscated Base64 script dropper / redirect payload.'
          };
        }
      }
    }

    // textContent reads DOM text without forcing expensive full-page layout recalculation (innerText reflow)
    const bodyText = (document.body.textContent || '').slice(0, 12000);

    // 2. ClickFix / Fake CAPTCHA clipboard command malware trap
    if (malEnabled && CLICKFIX_INSTR_RE.test(bodyText) && CLICKFIX_CMD_RE.test(bodyText)) {
      const hasEditorialArticle = Boolean(document.querySelector('article pre, article code')) &&
        document.querySelectorAll('article p').length >= 6;
      if (!hasEditorialArticle) {
        return {
          category: 'malware',
          source: 'Real-Time Heuristic Shield',
          reason: 'ClickFix / Fake CAPTCHA command execution malware trap detected.'
        };
      }
    }

    // 3. Fake browser update bait linking to binary installer
    if (malEnabled && FAKE_UPDATE_RE.test(bodyText)) {
      const hasExeLink = Boolean(
        document.querySelector('a[href$=".exe" i], a[href$=".msi" i], a[href$=".bat" i], a[href$=".ps1" i], a[href$=".hta" i], a[href$=".dmg" i], a[href$=".apk" i]')
      );
      if (hasExeLink) {
        return {
          category: 'malware',
          source: 'Real-Time Heuristic Shield',
          reason: 'Fake browser update page distributing suspicious executable files.'
        };
      }
    }

    // 4. Tech support scam / Fake virus lock screen
    if (scamEnabled && TECH_SCAM_RE.test(bodyText)) {
      const isFullscreen = Boolean(document.fullscreenElement);
      const paragraphCount = document.querySelectorAll('article p').length;
      const hasPhone = /(?:\+?\d[\d\s()-]{7,}\d|toll[- ]free)/i.test(bodyText);
      const hasFixedOverlay = Array.from(document.body.children).some((el) => {
        try {
          const st = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return (st.position === 'fixed' || st.position === 'absolute') &&
            r.width >= window.innerWidth * 0.6 && r.height >= window.innerHeight * 0.6;
        } catch (_) {
          return false;
        }
      });
      if (isFullscreen || hasFixedOverlay || (paragraphCount < 5 && hasPhone)) {
        return {
          category: 'scam',
          source: 'Real-Time Heuristic Shield',
          reason: 'Fake tech support / virus scareware scam trap detected.'
        };
      }
    }

    // 5. Credential phishing form impersonation
    if (scamEnabled && document.querySelector('input[type="password"]')) {
      if (location.protocol === 'http:' && /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
        return {
          category: 'scam',
          source: 'Real-Time Heuristic Shield',
          reason: 'Insecure HTTP password form served directly from a raw IP address.'
        };
      }
      const headerSample = `${document.title || ''} ${(document.querySelector('h1, h2')?.textContent || '')}`.trim();
      for (const rule of BRAND_PAGE_SPOOF_RULES) {
        if (rule.re.test(headerSample) && host !== rule.allow && !host.endsWith('.' + rule.allow)) {
          return {
            category: 'scam',
            source: 'Real-Time Heuristic Shield',
            reason: `Phishing login form impersonating ${rule.allow} on an unverified domain (${host}).`
          };
        }
      }
    }

    // 6. Hidden meta-refresh drive-by malware / executable redirect
    if (malEnabled) {
      for (const meta of document.querySelectorAll('meta[http-equiv="refresh" i][content]')) {
        const content = meta.getAttribute('content') || '';
        const urlMatch = /url\s*=\s*['"]?([^'";\s]+)/i.exec(content);
        if (!urlMatch || !urlMatch[1]) continue;
        try {
          const target = new URL(urlMatch[1], location.href).href;
          const hit = inspectUrlThreat(target);
          if (hit && hit.category === 'malware') {
            return {
              category: 'malware',
              source: 'Real-Time Heuristic Shield',
              reason: `Blocked automatic meta-refresh redirect to dangerous target (${hit.reason}).`
            };
          }
        } catch (_) {}
      }
    }

    // 7. Invisible / dark full-viewport clickjacking / popunder click-trap overlay
    const overlayCandidates = new Set([
      ...document.querySelectorAll('a[href], div[onclick], div[style*="opacity"], div[style*="z-index"]'),
      ...(document.body ? document.body.children : [])
    ]);
    for (const el of overlayCandidates) {
      try {
        if (!el || el.nodeType !== 1) continue;
        if (el.closest('#movie_player, .video-js, .plyr, .jwplayer, .stream-player, main, article')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < window.innerWidth * 0.65 || r.height < window.innerHeight * 0.65) continue;
        const st = getComputedStyle(el);
        const op = parseFloat(st.opacity || '1');
        const zIdx = parseInt(st.zIndex || '0', 10) || 0;
        const isOverlayPos = st.position === 'fixed' || st.position === 'absolute';
        const isInvisible = op <= 0.08 || st.color === 'transparent';
        const isEmptyTrap = isOverlayPos && zIdx >= 50 && (el.innerText || '').trim().length <= 20 && !el.querySelector('video, audio, input, form, dialog, [role="dialog"], img');
        if (isOverlayPos && (isInvisible || isEmptyTrap)) {
          const href = el.getAttribute('href');
          if (href) {
            const abs = new URL(href, location.href).href;
            const hit = inspectUrlThreat(abs);
            if (hit) {
              el.remove();
              return hit;
            }
          }
          if (settings.features.popunderShield !== false) {
            el.remove();
            api.runtime.sendMessage({ action: 'wblock:stat', key: 'popundersBlocked', delta: 1 }).catch(() => {});
          }
        }
      } catch (_) {}
    }

    return null;
  };

  // Capture-phase click guard for dangerous downloads & malicious outbound links (EICAR, AMTSO, .ps1/.bat/.exe baits)
  const TRUSTED_PAYMENTS = ['stripe.com', 'paypal.com', 'sslcommerz.com', 'bkash.com', 'nagad.com.bd', 'shopify.com', 'adyen.com', 'checkout.com', 'razorpay.com', 'braintreegateway.com'];

  const attachClickGuard = (settings) => {
    document.addEventListener('click', (e) => {
      if (blockTriggered) return;
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href], area[href]') : null;
      if (!anchor) return;
      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) return;
      let absUrl = '';
      try {
        absUrl = new URL(rawHref, location.href).href;
      } catch (_) {
        return;
      }
      const dlAttr = anchor.getAttribute('download') || '';
      const hit = inspectUrlThreat(absUrl) || (typeof inspectDownloadThreat === 'function' ? inspectDownloadThreat(absUrl, location.href, dlAttr) : null);
      if (!hit) {
        if (settings.features.popunderShield !== false && typeof isPopunderAdUrl === 'function' && isPopunderAdUrl(absUrl, host)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          api.runtime.sendMessage({ action: 'wblock:stat', key: 'popundersBlocked', delta: 1 }).catch(() => {});
        }
        return;
      }
      const targetHost = normalizeHost(absUrl) || host;
      const catEnabled = hit.category === 'scam'
        ? Boolean(settings.features.scamProtection) && !isHostInList(targetHost, settings.scamAllowedSites)
        : Boolean(settings.features.malwareProtection) && !isHostInList(targetHost, settings.malwareAllowedSites);
      if (!catEnabled) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      api.runtime.sendMessage({
        action: 'wblock:security:isSessionAllowed',
        host: targetHost,
        category: hit.category
      }).then((sess) => {
        if (sess && sess.allowed) {
          location.assign(absUrl);
        } else {
          api.runtime.sendMessage({
            action: 'wblock:security:blockTab',
            url: absUrl,
            category: hit.category,
            source: hit.source,
            reason: hit.reason
          }).catch(() => {});
        }
      }).catch(() => {});
    }, true);

    // Formjacking / payment-skimmer & plaintext password form guard
    document.addEventListener('submit', (e) => {
      if (blockTriggered || !settings.features.scamProtection) return;
      if (isHostInList(host, settings.scamAllowedSites) || isSafeBrandHost(host)) return;
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const hasSensitive = Boolean(form.querySelector('input[type="password"], input[autocomplete*="cc-"], input[name*="card" i]'));
      if (!hasSensitive) return;

      let actionUrl = '';
      try {
        actionUrl = new URL(form.getAttribute('action') || location.href, location.href).href;
      } catch (_) {
        return;
      }
      const actionHost = normalizeHost(actionUrl);
      const isPrivateLan = /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(actionHost);
      if (!isPrivateLan && /^http:\/\//i.test(actionUrl)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        triggerBlock({
          category: 'scam',
          source: 'Form Security Shield',
          reason: `Blocked unencrypted HTTP submission of password/card fields to ${actionHost}.`
        });
        return;
      }

      if (actionHost && actionHost !== host && !actionHost.endsWith('.' + host) && !host.endsWith('.' + actionHost)) {
        const isKnownPayment = TRUSTED_PAYMENTS.some((d) => actionHost === d || actionHost.endsWith('.' + d));
        if (!isKnownPayment) {
          e.preventDefault();
          e.stopImmediatePropagation();
          triggerBlock({
            category: 'scam',
            source: 'Formjacking / Skimmer Shield',
            reason: `Blocked suspicious cross-origin form submission of sensitive data from ${host} to ${actionHost}.`
          });
        }
      }
    }, true);
  };

  (async () => {
    let [settings, learningData] = await Promise.all([
      getSettings(),
      learner ? learner.getLearning() : Promise.resolve(null)
    ]);
    syncDynamicIntel(learningData, settings);

    const FP_SKIP_HOSTS = ['web.telegram.org', 'figma.com', 'canva.com', 'docs.google.com'];
    const syncPopunderFlag = (cfgObj) => {
      try {
        if (document.documentElement) {
          const siteActive = Boolean(cfgObj && cfgObj.enabled && !isHostInList(host, cfgObj.disabledSites));
          const popOn = Boolean(siteActive && cfgObj.features && cfgObj.features.popunderShield !== false);
          const fpOn = Boolean(siteActive && cfgObj.features && cfgObj.features.antiFingerprint !== false && !isHostInList(host, FP_SKIP_HOSTS));
          document.documentElement.dataset.wblockPopunderShield = popOn ? '1' : '0';
          document.documentElement.dataset.wblockFp = fpOn ? '1' : '0';
        }
      } catch (_) {}
    };
    syncPopunderFlag(settings);

    if (api.storage && api.storage.onChanged) {
      api.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue) {
          settings = mergeSettings(changes[STORAGE_KEY].newValue);
          syncDynamicIntel(learningData, settings);
          syncPopunderFlag(settings);
        }
        if (learner && changes[learner.LEARNING_KEY]) {
          learningData = learner.mergeLearning(changes[learner.LEARNING_KEY].newValue);
          syncDynamicIntel(learningData, settings);
        }
      });
    }

    if (!settings.enabled || isHostInList(host, settings.disabledSites)) {
      revealDocument();
      return;
    }

    const activeThreat = initialThreat || inspectUrlThreat(location.href);
    if (activeThreat) {
      const catEnabled = activeThreat.category === 'malware'
        ? Boolean(settings.features.malwareProtection) && !isHostInList(host, settings.malwareAllowedSites)
        : Boolean(settings.features.scamProtection) && !isHostInList(host, settings.scamAllowedSites);

      if (catEnabled) {
        if (document.documentElement && !document.documentElement.dataset.wblockShieldHide) {
          document.documentElement.dataset.wblockShieldHide = '1';
          document.documentElement.style.setProperty('visibility', 'hidden', 'important');
        }
        const sessionStatus = await api.runtime.sendMessage({
          action: 'wblock:security:isSessionAllowed',
          host,
          category: activeThreat.category
        }).catch(() => ({ allowed: false }));

        if (!sessionStatus || !sessionStatus.allowed) {
          await triggerBlock(activeThreat);
          return;
        }
      }
    }
    revealDocument();

    let cleanVisitRecorded = false;
    const scheduleCleanVisitLearning = () => {
      if (cleanVisitRecorded || !settings.features.adaptiveLearning || !host) return;
      setTimeout(() => {
        if (cleanVisitRecorded || blockTriggered || !settings.features.adaptiveLearning) return;
        cleanVisitRecorded = true;
        api.runtime.sendMessage({
          action: 'wblock:learn:signal',
          host,
          trustDelta: 1,
          countVisit: true,
          signal: 'clean-visit'
        }).catch(() => {});
      }, 3000);
    };

    if (!settings.features.malwareProtection && !settings.features.scamProtection) {
      scheduleCleanVisitLearning();
      return;
    }

    document.addEventListener('wblock-security-threat', (ev) => {
      const detail = ev && ev.detail ? ev.detail : null;
      if (!detail || blockTriggered) return;
      const cat = detail.category === 'scam' ? 'scam' : 'malware';
      const enabled = cat === 'scam'
        ? Boolean(settings.features.scamProtection) && !isHostInList(host, settings.scamAllowedSites)
        : Boolean(settings.features.malwareProtection) && !isHostInList(host, settings.malwareAllowedSites);
      if (enabled) triggerBlock(detail);
    });

    attachClickGuard(settings);

    const runHeuristicPass = async () => {
      if (blockTriggered) return;
      const hit = evaluateDomHeuristics(settings);
      if (!hit) return;
      const sessionStatus = await api.runtime.sendMessage({
        action: 'wblock:security:isSessionAllowed',
        host,
        category: hit.category
      }).catch(() => ({ allowed: false }));
      if (!sessionStatus || !sessionStatus.allowed) {
        await triggerBlock(hit);
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        runHeuristicPass();
        scheduleCleanVisitLearning();
      }, { once: true });
    } else {
      runHeuristicPass();
      scheduleCleanVisitLearning();
    }

    let timer = null;
    if (!isSafeBrandHost(host)) {
      const obs = new MutationObserver(() => {
        if (blockTriggered || timer !== null) return;
        timer = setTimeout(() => {
          timer = null;
          runHeuristicPass();
        }, 450);
      });
      if (document.documentElement) {
        obs.observe(document.documentElement, { childList: true, subtree: true });
      }
    }
  })();
})();
