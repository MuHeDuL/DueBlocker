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
})();
