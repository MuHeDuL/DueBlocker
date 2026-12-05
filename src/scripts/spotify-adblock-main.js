(function () {
  'use strict';

  const SPOTIFY_AD_URL_RE = /(?:spclient\.wg\.spotify\.com\/(?:ad-logic|ads\/|sponsored-playlists)|ads-fa\.spotify\.com|adeventtracker\.spotify\.com|gabo-receiver-service\.spotify\.com)/i;

  const isAdBlockEnabled = () => {
    const root = document.documentElement;
    return !root || root.getAttribute('data-dueblocker-spotify-adblock') !== '0';
  };

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      try {
        if (isAdBlockEnabled()) {
          const url = typeof input === 'string'
            ? input
            : (input && typeof input.url === 'string' ? input.url : '');
          if (url && SPOTIFY_AD_URL_RE.test(url)) {
            window.dispatchEvent(new CustomEvent('dueblocker:spotify-ad-blocked'));
            return Promise.resolve(new Response('{}', {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            }));
          }
        }
      } catch (_) {}
      return origFetch.apply(this, arguments);
    };
  }
})();
