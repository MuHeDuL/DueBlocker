(function () {
  'use strict';

  const SPOTIFY_AD_URL_RE = /(?:spclient\.wg\.spotify\.com\/(?:ad-logic|ads\/|sponsored-playlists)|ads-fa\.spotify\.com|adeventtracker\.spotify\.com|gabo-receiver-service\.spotify\.com)/i;

  const isAdBlockEnabled = () => {
    const root = document.documentElement;
    return !root || root.getAttribute('data-dueblocker-spotify-adblock') !== '0';
  };

  // Track ALL media elements (including detached `new Audio()` instances not in DOM)
  const trackedMedia = new Set();
  const savedState = new WeakMap();
  const seekedAds = new WeakSet();
  let shieldMuted = false;
  let lastAdNotifyAt = 0;

  const trackMedia = (el) => {
    if (el && typeof el.play === 'function') {
      trackedMedia.add(el);
    }
  };

  const notifyAdBlocked = () => {
    const now = Date.now();
    if (now - lastAdNotifyAt > 2500) {
      lastAdNotifyAt = now;
      try {
        window.dispatchEvent(new CustomEvent('dueblocker:spotify-ad-blocked'));
      } catch (_) {}
    }
  };

  const isAdPlayingNow = () => {
    const title = String(document.title || '');
    if (/^(?:Spotify\s*[–-]\s*)?Advertisement\b/i.test(title)) return true;
    if (document.querySelector('[data-testid="context-item-info-ad"], [data-testid="ad-slot-container"], [data-testid="ad-companion-card"], [data-testid="ad-info"]')) {
      return true;
    }
    const np = document.querySelector('[data-testid="now-playing-widget"]');
    if (np) {
      const txt = np.textContent || '';
      if (/\bAdvertisement\b|\bSponsored\b/i.test(txt)) return true;
      const aria = np.getAttribute('aria-label') || '';
      if (/\bAdvertisement\b/i.test(aria)) return true;
      // If Now Playing has links, a real track/episode links to /track/, /episode/, /show/, or /album/
      const links = np.querySelectorAll('a[href]');
      if (links.length > 0) {
        const hasMediaLink = Array.from(links).some((a) => /\/(?:track|episode|show|album|artist)\//i.test(a.getAttribute('href') || ''));
        if (!hasMediaLink) return true;
      }
    }
    return false;
  };

  const enforceAdSilenceAndSkip = () => {
    // Include any DOM audio/video too
    for (const el of document.querySelectorAll('audio, video')) {
      trackMedia(el);
    }

    if (!isAdBlockEnabled()) {
      if (shieldMuted) {
        for (const el of trackedMedia) {
          if (savedState.has(el)) {
            const prev = savedState.get(el);
            el.muted = prev.muted;
            try { el.playbackRate = prev.rate || 1; } catch (_) {}
            savedState.delete(el);
          }
        }
        shieldMuted = false;
      }
      return;
    }

    const adNow = isAdPlayingNow();
    if (adNow) {
      shieldMuted = true;
      notifyAdBlocked();
      for (const el of trackedMedia) {
        if (!savedState.has(el)) {
          savedState.set(el, {
            muted: !!el.muted,
            volume: typeof el.volume === 'number' ? el.volume : 1,
            rate: el.playbackRate || 1
          });
        }
        el.muted = true;
        try { el.volume = 0; } catch (_) {}
        try {
          if (el.playbackRate < 16) el.playbackRate = 16;
        } catch (_) {}
        if (!seekedAds.has(el) && Number.isFinite(el.duration) && el.duration > 1 && el.currentTime < el.duration - 0.3) {
          seekedAds.add(el);
          try { el.currentTime = el.duration - 0.2; } catch (_) {}
        }
      }
    } else if (shieldMuted) {
      shieldMuted = false;
      for (const el of trackedMedia) {
        if (savedState.has(el)) {
          const prev = savedState.get(el);
          el.muted = prev.muted;
          try { el.volume = prev.volume; } catch (_) {}
          try { el.playbackRate = prev.rate || 1; } catch (_) {}
          savedState.delete(el);
        }
      }
    }
  };

  // Hook HTMLMediaElement.prototype.play & window.Audio to capture detached audio players
  const origMediaPlay = HTMLMediaElement.prototype.play;
  if (typeof origMediaPlay === 'function') {
    HTMLMediaElement.prototype.play = function () {
      trackMedia(this);
      enforceAdSilenceAndSkip();
      return origMediaPlay.apply(this, arguments);
    };
  }

  if (typeof window.Audio === 'function') {
    const OrigAudio = window.Audio;
    window.Audio = function () {
      const instance = new OrigAudio(...arguments);
      trackMedia(instance);
      return instance;
    };
    window.Audio.prototype = OrigAudio.prototype;
  }

  // Capture media lifecycle events in real time (0ms delay)
  for (const evt of ['play', 'playing', 'loadedmetadata', 'durationchange', 'timeupdate']) {
    document.addEventListener(evt, (e) => {
      if (e && e.target && typeof e.target.play === 'function') {
        trackMedia(e.target);
        enforceAdSilenceAndSkip();
      }
    }, true);
  }

  // Fallback lightweight check during title/DOM changes
  setInterval(enforceAdSilenceAndSkip, 250);

  // Neutralize Spotify ad-logic / ads fetch requests
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input) {
      try {
        if (isAdBlockEnabled()) {
          const url = typeof input === 'string'
            ? input
            : (input && typeof input.url === 'string' ? input.url : '');
          if (url && SPOTIFY_AD_URL_RE.test(url)) {
            notifyAdBlocked();
            return Promise.resolve(new Response('{"ad_slots":[],"ads":[]}', {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            }));
          }
        }
      } catch (_) {}
      return origFetch.apply(this, arguments);
    };
  }

  // Neutralize XMLHttpRequest ad requests as well
  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  if (typeof origXhrOpen === 'function' && typeof origXhrSend === 'function') {
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__dueblockerUrl = typeof url === 'string' ? url : '';
      return origXhrOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      try {
        if (isAdBlockEnabled() && this.__dueblockerUrl && SPOTIFY_AD_URL_RE.test(this.__dueblockerUrl)) {
          notifyAdBlocked();
          Object.defineProperty(this, 'readyState', { value: 4, configurable: true });
          Object.defineProperty(this, 'status', { value: 200, configurable: true });
          Object.defineProperty(this, 'responseText', { value: '{"ad_slots":[],"ads":[]}', configurable: true });
          Object.defineProperty(this, 'response', { value: '{"ad_slots":[],"ads":[]}', configurable: true });
          setTimeout(() => {
            try {
              this.dispatchEvent(new Event('readystatechange'));
              this.dispatchEvent(new Event('load'));
              if (typeof this.onload === 'function') this.onload();
            } catch (_) {}
          }, 0);
          return;
        }
      } catch (_) {}
      return origXhrSend.apply(this, arguments);
    };
  }
})();
