(function () {
  'use strict';

  const CLIPBOARD_MALWARE_RE = /(?:powershell(?:\.exe)?\s+.*(?:-w\s+hidden|-enc|-encodedcommand|iex\b|iwr\b|invoke-webrequest|downloadstring)|mshta(?:\.exe)?\s+https?:|cmd(?:\.exe)?\s+\/c\s+.*https?:|certutil(?:\.exe)?\s+-urlcache|curl\s+https?:.*\|\s*(?:sh|bash)|bitsadmin\s+\/transfer|wscript(?:\.exe)?\s+.*https?:)/i;

  const emitThreat = (reason) => {
    try {
      document.dispatchEvent(new CustomEvent('wblock-security-threat', {
        detail: {
          category: 'malware',
          source: 'Clipboard Hijack Shield',
          reason
        }
      }));
    } catch (_) {}
  };

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      const origWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = function (text) {
        if (typeof text === 'string' && CLIPBOARD_MALWARE_RE.test(text)) {
          emitThreat('Blocked silent ClickFix clipboard hijack attempting to copy an OS shell command.');
          return Promise.reject(new DOMException('Blocked suspicious clipboard command', 'NotAllowedError'));
        }
        return origWriteText(text);
      };
    }
  } catch (_) {}

  document.addEventListener('copy', (e) => {
    try {
      const sel = String(window.getSelection ? window.getSelection() : '');
      if (sel && CLIPBOARD_MALWARE_RE.test(sel)) {
        e.preventDefault();
        emitThreat('Blocked webpage attempting to copy a dangerous remote shell command (ClickFix).');
      }
    } catch (_) {}
  }, true);

  // Popunder & unrequested third-party window.open() shield
  const POPUNDER_OPEN_RE = /(?:popads\.net|popcash\.net|propellerads\.com|adsterra\.com|effectivegatecpm\.com|highcpmgate\.com|profitableratecpm\.com|exoclick\.com|juicyads\.com|trafficjunky\.com|clickadu\.com|hilltopads\.net|adcash\.com|monetag\.com|onclickalgo\.com|acscdn\.com|redirectvoluum\.com|ad-maven\.com|admaven\.com|budgetezy\.org|gripping-table\.com|imgcdnngx\.com|openorder\.pro|rapidadexchange\.com|phojpirkmivux\.space|vmtkqtpjuitbv\.space|czernik\.org|nresystems\.com|storageimagedisplay\.com|\/afu\.php|[?&](?:zoneid|clickid|popunder|bannerid)=|\/(?:[A-Za-z0-9]{1,4}\/)?(?=[^/]*_[^/]*_)(?=[^/]*[-.][^/]*[-.])[A-Za-z0-9_.-]{45,})/i;
  const AUTH_PAY_RE = /(?:accounts\.google|appleid\.apple|login\.microsoftonline|login\.live|oauth|auth0|okta|stripe|paypal|bkash|nagad|sslcommerz|aamarpay|razorpay|payoneer|shopify|adyen|checkout\.com)/i;

  let lastTrustedAnchorHref = '';
  let lastTrustedAnchorAt = 0;
  let lastBgClickAt = 0;

  const trackGesture = (e) => {
    try {
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href], area[href]') : null;
      if (anchor && anchor.href) {
        lastTrustedAnchorHref = anchor.href;
        lastTrustedAnchorAt = Date.now();
      } else {
        lastBgClickAt = Date.now();
      }
    } catch (_) {}
  };
  document.addEventListener('pointerdown', trackGesture, true);
  document.addEventListener('mousedown', trackGesture, true);
  document.addEventListener('mouseup', trackGesture, true);
  document.addEventListener('touchstart', trackGesture, true);
  document.addEventListener('click', trackGesture, true);

  // Stop native <a target="_blank"> click-traps pointing to popunder/encoded ad URLs before navigation,
  // and shield clean same-origin route links on ad-heavy streaming hosts from /home JS hijacking.
  const shieldCrackTvAnchor = (e) => {
    try {
      if (!isPopunderShieldOn()) return;
      const curHost = (location.hostname || '').toLowerCase().replace(/^www\./, '');
      if (curHost !== 'cracktv.me' && !curHost.endsWith('.cracktv.me')) return;
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
      if (!anchor) return;
      const rawHref = (anchor.getAttribute('href') || '').trim();
      if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) return;
      if (anchor.hasAttribute('data-openuri') || anchor.hasAttribute('data-bs-toggle')) return;
      if (anchor.closest('.na-banner-slot, .stream-native-banner')) return;
      const abs = new URL(rawHref, location.href);
      if (abs.origin !== location.origin) return;
      lastTrustedAnchorHref = abs.href;
      lastTrustedAnchorAt = Date.now();
      e.stopPropagation();
      e.stopImmediatePropagation();
    } catch (_) {}
  };
  for (const evt of ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'click']) {
    window.addEventListener(evt, shieldCrackTvAnchor, true);
  }

  window.addEventListener('click', (e) => {
    try {
      if (!isPopunderShieldOn()) return;
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
      if (!anchor) return;
      const abs = new URL(anchor.href, location.href);
      const curHost = (location.hostname || '').toLowerCase().replace(/^www\./, '');
      const nextHost = (abs.hostname || '').toLowerCase().replace(/^www\./, '');
      const sameSite = nextHost && curHost && (nextHost === curHost || nextHost.endsWith('.' + curHost) || curHost.endsWith('.' + nextHost));
      if (sameSite || AUTH_PAY_RE.test(nextHost)) return;
      const isBodyBlankTrap = anchor.parentElement === document.body && anchor.target === '_blank' && (anchor.innerText || '').trim().length <= 2;
      if (POPUNDER_OPEN_RE.test(abs.href) || isBodyBlankTrap) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        emitPopunderBlocked(abs.href);
      }
    } catch (_) {}
  }, true);

  const dummyPopupWindow = () => ({ closed: true, focus() {}, blur() {}, close() {}, location: { href: 'about:blank' } });

  const emitPopunderBlocked = (url) => {
    try {
      document.dispatchEvent(new CustomEvent('wblock-popunder-blocked', { detail: { url: url || '' } }));
    } catch (_) {}
  };

  const shouldBlockThirdPartyPopup = (rawUrl, syntheticAnchorClick = false) => {
    if (!isPopunderShieldOn()) return false;
    const strUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    const now = Date.now();
    const recentGesture = (now - Math.max(lastBgClickAt, lastTrustedAnchorAt)) < 1500;
    if (!strUrl || /^about:blank$/i.test(strUrl) || /^javascript:/i.test(strUrl)) {
      return recentGesture || syntheticAnchorClick;
    }
    try {
      const abs = new URL(strUrl, location.href);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return false;
      const curHost = (location.hostname || '').toLowerCase().replace(/^www\./, '');
      const nextHost = (abs.hostname || '').toLowerCase().replace(/^www\./, '');
      const sameSite = nextHost && curHost && (nextHost === curHost || nextHost.endsWith('.' + curHost) || curHost.endsWith('.' + nextHost));
      if (sameSite || AUTH_PAY_RE.test(nextHost)) return false;

      if (POPUNDER_OPEN_RE.test(abs.href)) return true;
      const fromMatchedAnchor = (now - lastTrustedAnchorAt < 800) && lastTrustedAnchorHref === abs.href;
      if (syntheticAnchorClick && !fromMatchedAnchor) return true;
      if (recentGesture && !fromMatchedAnchor) return true;
    } catch (_) {}
    return false;
  };

  try {
    const origOpen = window.open.bind(window);
    window.open = function (rawUrl, target, features) {
      if (shouldBlockThirdPartyPopup(rawUrl, false)) {
        emitPopunderBlocked(rawUrl);
        return dummyPopupWindow();
      }
      return origOpen(rawUrl, target, features);
    };
  } catch (_) {}

  try {
    const origAnchorClick = HTMLAnchorElement.prototype.click;
    if (typeof origAnchorClick === 'function') {
      HTMLAnchorElement.prototype.click = function () {
        try {
          const href = this.getAttribute('href') || this.href || '';
          const detached = !document.documentElement || !document.documentElement.contains(this);
          if ((detached || this.target === '_blank' || POPUNDER_OPEN_RE.test(href)) && shouldBlockThirdPartyPopup(href, true)) {
            emitPopunderBlocked(href);
            return;
          }
        } catch (_) {}
        return origAnchorClick.apply(this, arguments);
      };
    }
  } catch (_) {}

  // --- Anti-Fingerprinting Shield (gated by html[data-wblock-fp="1"]) ---
  const isFpShieldOn = () => {
    const root = document.documentElement;
    return Boolean(root && root.dataset && root.dataset.wblockFp === '1');
  };

  const FP_NOISE = (() => {
    const arr = [1, -1, 1, -1];
    return arr[Math.floor(Math.random() * arr.length)] || 1;
  })();
  const noisedBuffers = new WeakSet();

  try {
    if (typeof HTMLCanvasElement !== 'undefined' && HTMLCanvasElement.prototype) {
      const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function () {
        if (isFpShieldOn() && this.width >= 16 && this.height >= 16) {
          try {
            const ctx = this.getContext('2d');
            if (ctx) {
              const img = ctx.getImageData(0, 0, 1, 1);
              img.data[0] = (img.data[0] + FP_NOISE) & 255;
              ctx.putImageData(img, 0, 0);
            }
          } catch (_) {}
        }
        return origToDataURL.apply(this, arguments);
      };
    }

    if (typeof CanvasRenderingContext2D !== 'undefined' && CanvasRenderingContext2D.prototype) {
      const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh) {
        const res = origGetImageData.apply(this, arguments);
        if (isFpShieldOn() && res && res.data && sw >= 16 && sh >= 16) {
          res.data[0] = (res.data[0] + FP_NOISE) & 255;
        }
        return res;
      };
    }

    if (typeof AudioBuffer !== 'undefined' && AudioBuffer.prototype && AudioBuffer.prototype.getChannelData) {
      const origGetChannelData = AudioBuffer.prototype.getChannelData;
      AudioBuffer.prototype.getChannelData = function () {
        const buf = origGetChannelData.apply(this, arguments);
        if (isFpShieldOn() && buf && buf.length > 0 && !noisedBuffers.has(buf)) {
          noisedBuffers.add(buf);
          buf[0] = buf[0] + (FP_NOISE * 1e-7);
        }
        return buf;
      };
    }

    const patchWebGl = (Proto) => {
      if (!Proto || !Proto.getParameter) return;
      const origGetParam = Proto.getParameter;
      Proto.getParameter = function (pname) {
        if (isFpShieldOn()) {
          if (pname === 0x9245) return 'Google Inc. (WebGL)';
          if (pname === 0x9246) return 'ANGLE (OpenGL, DueBlocker Shield Direct3D/Vulkan)';
        }
        return origGetParam.apply(this, arguments);
      };
    };
    if (typeof WebGLRenderingContext !== 'undefined') patchWebGl(WebGLRenderingContext.prototype);
    if (typeof WebGL2RenderingContext !== 'undefined') patchWebGl(WebGL2RenderingContext.prototype);

    if (typeof Navigator !== 'undefined' && Navigator.prototype) {
      const origHcDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'hardwareConcurrency');
      if (origHcDesc && origHcDesc.configurable && origHcDesc.get) {
        Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', {
          configurable: true,
          get: function () {
            const real = origHcDesc.get.call(this);
            return isFpShieldOn() ? 8 : real;
          }
        });
      }
      const origDmDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'deviceMemory');
      if (origDmDesc && origDmDesc.configurable && origDmDesc.get) {
        Object.defineProperty(Navigator.prototype, 'deviceMemory', {
          configurable: true,
          get: function () {
            const real = origDmDesc.get.call(this);
            return isFpShieldOn() ? 8 : real;
          }
        });
      }
    }
  } catch (_) {}
})();
