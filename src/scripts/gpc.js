(function () {
  'use strict';
  try {
    if (navigator.globalPrivacyControl === true) return;
    Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
      configurable: true,
      enumerable: true,
      get: function () {
        return true;
      }
    });
  } catch (_) {}
})();
