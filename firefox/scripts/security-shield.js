(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const intel = globalThis.WBlockThreatIntel;
  if (!cfg || !intel || window.top !== window) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, getSettings, isHostInList } = cfg;
  const { normalizeHost, isSafeBrandHost, inspectUrlThreat } = intel;
  const host = normalizeHost(location.hostname);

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
      }
    }

    const bodyText = (document.body.innerText || '').slice(0, 12000);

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

    return null;
  };

  (async () => {
    const settings = await getSettings();
    if (!settings.enabled || isHostInList(host, settings.disabledSites)) {
      revealDocument();
      return;
    }

    if (initialThreat) {
      const catEnabled = initialThreat.category === 'malware'
        ? Boolean(settings.features.malwareProtection) && !isHostInList(host, settings.malwareAllowedSites)
        : Boolean(settings.features.scamProtection) && !isHostInList(host, settings.scamAllowedSites);

      if (catEnabled) {
        const sessionStatus = await api.runtime.sendMessage({
          action: 'wblock:security:isSessionAllowed',
          host,
          category: initialThreat.category
        }).catch(() => ({ allowed: false }));

        if (!sessionStatus || !sessionStatus.allowed) {
          await triggerBlock(initialThreat);
          return;
        }
      }
    }
    revealDocument();

    if (!settings.features.malwareProtection && !settings.features.scamProtection) return;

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
      document.addEventListener('DOMContentLoaded', runHeuristicPass, { once: true });
    } else {
      runHeuristicPass();
    }

    let timer = null;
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
  })();
})();
