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
  const POPUNDER_OPEN_RE = /(?:popads\.net|popcash\.net|propellerads\.com|adsterra\.com|effectivegatecpm\.com|highcpmgate\.com|profitableratecpm\.com|exoclick\.com|juicyads\.com|trafficjunky\.com|clickadu\.com|hilltopads\.net|adcash\.com|monetag\.com|onclickalgo\.com|acscdn\.com|redirectvoluum\.com|ad-maven\.com|admaven\.com|budgetezy\.org|gripping-table\.com|imgcdnngx\.com|rapidadexchange\.com|phojpirkmivux\.space|vmtkqtpjuitbv\.space|czernik\.org|nresystems\.com|storageimagedisplay\.com|\/afu\.php|[?&](?:zoneid|clickid|popunder|bannerid)=)/i;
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
  document.addEventListener('click', trackGesture, true);

  const isPopunderShieldOn = () => {
    try {
      const el = document.documentElement;
      return !el || el.dataset.wblockPopunderShield !== '0';
    } catch (_) {
      return true;
    }
  };

  try {
    const origOpen = window.open.bind(window);
    window.open = function (rawUrl, target, features) {
      if (isPopunderShieldOn() && typeof rawUrl === 'string' && rawUrl.trim()) {
        try {
          const abs = new URL(rawUrl, location.href);
          const curHost = (location.hostname || '').toLowerCase().replace(/^www\./, '');
          const nextHost = (abs.hostname || '').toLowerCase().replace(/^www\./, '');
          const sameSite = nextHost && curHost && (nextHost === curHost || nextHost.endsWith('.' + curHost) || curHost.endsWith('.' + nextHost));
          if (!sameSite && !AUTH_PAY_RE.test(nextHost)) {
            const now = Date.now();
            const fromMatchedAnchor = (now - lastTrustedAnchorAt < 700) && lastTrustedAnchorHref === abs.href;
            const recentGesture = (now - Math.max(lastBgClickAt, lastTrustedAnchorAt)) < 1200;
            const fromNonLinkClick = recentGesture && !fromMatchedAnchor;
            if (POPUNDER_OPEN_RE.test(abs.href) || fromNonLinkClick) {
              try {
                document.dispatchEvent(new CustomEvent('wblock-popunder-blocked', { detail: { url: abs.href } }));
              } catch (_) {}
              return { closed: true, focus() {}, blur() {}, close() {}, location: { href: 'about:blank' } };
            }
          }
        } catch (_) {}
      }
      return origOpen(rawUrl, target, features);
    };
  } catch (_) {}
})();
