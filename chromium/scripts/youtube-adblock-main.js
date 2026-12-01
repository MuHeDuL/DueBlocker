(function () {
  'use strict';

  if (globalThis.__wblockYtAdblockMainActive) return;
  globalThis.__wblockYtAdblockMainActive = true;

  const isEnabled = () => {
    try {
      const docEl = document.documentElement;
      return !docEl || docEl.getAttribute('data-wblock-yt-adblock') !== '0';
    } catch (_) {
      return true;
    }
  };

  try {
    if (document.documentElement) {
      document.documentElement.setAttribute('data-wblock-yt-main', '1');
    }
  } catch (_) {}

  const AD_RENDERER_KEYS = new Set([
    'adSlotRenderer',
    'promotedSparklesWebRenderer',
    'promotedSparklesTextSearchRenderer',
    'displayAdRenderer',
    'bannerPromoRenderer',
    'statementBannerRenderer',
    'mealbarPromoRenderer',
    'primetimePromoRenderer',
    'brandVideoShelfRenderer',
    'playerLegacyDesktopWatchAdsRenderer',
    'companionAdRenderer',
    'actionCompanionAdRenderer',
    'inFeedAdLayoutRenderer',
    'compactPromotedVideoRenderer',
    'promotedVideoRenderer',
    'searchPyvRenderer',
    'movieUpsellRenderer',
    'enforcementMessageViewModel'
  ]);

  // Huge subtrees that never contain ad containers — skipping them makes pruning <0.2ms
  const SKIP_SUBTREES = new Set([
    'streamingData',
    'formats',
    'adaptiveFormats',
    'storyboards',
    'captions',
    'videoDetails',
    'thumbnails',
    'runs',
    'accessibility',
    'trackingParams',
    'loggingContext',
    'playbackTracking',
    'playerConfig',
    'heartbeatParams',
    'cards',
    'endscreen',
    'microformat',
    'topbar',
    'responseContext',
    'videoRenderer',
    'compactVideoRenderer',
    'gridVideoRenderer',
    'playlistRenderer',
    'channelRenderer',
    'reelItemRenderer',
    'shortsLockupViewModel',
    'navigationEndpoint',
    'serviceEndpoint',
    'menu',
    'thumbnailOverlays',
    'badges',
    'metadata',
    'subscribeButton',
    'owner',
    'channelThumbnailSupportedRenderers',
    'title',
    'descriptionSnippet',
    'publishedTimeText',
    'lengthText',
    'viewCountText',
    'frameworkUpdates',
    'entityBatchUpdate',
    'engagementPanels',
    'playerOverlays',
    'commandMetadata',
    'clickTrackingParams',
    'loggingDirectives',
    'accessibilityData',
    'buttonRenderer'
  ]);

  const isAdContainerItem = (item) => {
    if (!item || typeof item !== 'object') return false;
    for (const key of AD_RENDERER_KEYS) {
      if (key in item) return true;
    }
    const richContent = item.richItemRenderer && item.richItemRenderer.content;
    if (richContent && typeof richContent === 'object') {
      for (const key of AD_RENDERER_KEYS) {
        if (key in richContent) return true;
      }
    }
    const secContent = item.richSectionRenderer && item.richSectionRenderer.content;
    if (secContent && typeof secContent === 'object') {
      for (const key of AD_RENDERER_KEYS) {
        if (key in secContent) return true;
      }
    }
    if (item.openPopupAction && item.openPopupAction.popup && item.openPopupAction.popup.enforcementMessageViewModel) {
      return true;
    }
    return false;
  };

  const pruneYouTubeObject = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 14) return node;

    if (Array.isArray(node)) {
      let writeIdx = 0;
      for (let i = 0; i < node.length; i++) {
        const el = node[i];
        if (isAdContainerItem(el)) continue;
        if (el && typeof el === 'object') pruneYouTubeObject(el, depth + 1);
        node[writeIdx++] = el;
      }
      if (writeIdx !== node.length) {
        node.length = writeIdx;
      }
      return node;
    }

    if ('adPlacements' in node) delete node.adPlacements;
    if ('playerAds' in node) delete node.playerAds;
    if ('adSlots' in node) delete node.adSlots;
    if ('adBreakHeartbeatParams' in node) delete node.adBreakHeartbeatParams;
    if ('enforcementMessageViewModel' in node) delete node.enforcementMessageViewModel;

    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (AD_RENDERER_KEYS.has(key)) {
        delete node[key];
        continue;
      }
      if (SKIP_SUBTREES.has(key)) continue;
      const val = node[key];
      if (val && typeof val === 'object') {
        pruneYouTubeObject(val, depth + 1);
      }
    }

    return node;
  };

  const looksLikeYouTubePayload = (obj) => {
    if (!obj || typeof obj !== 'object') return false;
    return (
      'adPlacements' in obj ||
      'playerAds' in obj ||
      'adSlots' in obj ||
      'playerResponse' in obj ||
      'streamingData' in obj ||
      'onResponseReceivedActions' in obj ||
      'onResponseReceivedEndpoints' in obj ||
      ('responseContext' in obj && ('contents' in obj || 'engagementPanels' in obj || 'overlay' in obj))
    );
  };

  // 1. Property traps for window.ytInitialPlayerResponse and window.ytInitialData
  const trapGlobal = (propName) => {
    try {
      let internalVal = window[propName];
      if (isEnabled() && internalVal && typeof internalVal === 'object') {
        pruneYouTubeObject(internalVal);
      }
      Object.defineProperty(window, propName, {
        configurable: true,
        enumerable: true,
        get() {
          return internalVal;
        },
        set(nextVal) {
          internalVal = isEnabled() && nextVal && typeof nextVal === 'object'
            ? pruneYouTubeObject(nextVal)
            : nextVal;
        }
      });
    } catch (_) {}
  };

  trapGlobal('ytInitialPlayerResponse');
  trapGlobal('ytInitialData');

  // 2. Hook JSON.parse
  try {
    const origParse = JSON.parse;
    JSON.parse = function () {
      const parsed = origParse.apply(this, arguments);
      if (isEnabled() && looksLikeYouTubePayload(parsed)) {
        pruneYouTubeObject(parsed);
      }
      return parsed;
    };
  } catch (_) {}

  // 3. Hook Response.prototype.json
  try {
    const origRespJson = Response.prototype.json;
    Response.prototype.json = function () {
      return origRespJson.apply(this, arguments).then((data) => {
        if (isEnabled() && looksLikeYouTubePayload(data)) {
          pruneYouTubeObject(data);
        }
        return data;
      });
    };
  } catch (_) {}

  // 4. Clean 200 OK interception for ad_break / midroll / ad-beacon endpoints
  // Returning 200 OK instead of DNR ERR_BLOCKED_BY_CLIENT avoids YouTube's
  // "Experiencing interruptions?" 4-10s playback delay.
  const AD_PATH_RE = /\/(?:youtubei\/v1\/player\/ad_break|get_midroll_info|api\/stats\/ads|pagead\/|ptracking)/;

  try {
    const origFetch = window.fetch;
    window.fetch = function (input) {
      if (isEnabled()) {
        try {
          const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          if (urlStr && AD_PATH_RE.test(urlStr)) {
            return Promise.resolve(new Response('{}', {
              status: 200,
              headers: { 'Content-Type': 'application/json' }
            }));
          }
        } catch (_) {}
      }
      return origFetch.apply(this, arguments);
    };
  } catch (_) {}

  try {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url) {
      this.__wblockAdUrl = typeof url === 'string' ? url : String(url || '');
      return origOpen.apply(this, arguments);
    };

    XMLHttpRequest.prototype.send = function () {
      if (isEnabled() && this.__wblockAdUrl && AD_PATH_RE.test(this.__wblockAdUrl)) {
        try {
          Object.defineProperty(this, 'readyState', { value: 4 });
          Object.defineProperty(this, 'status', { value: 200 });
          Object.defineProperty(this, 'responseText', { value: '{}' });
          Object.defineProperty(this, 'response', { value: '{}' });
          setTimeout(() => {
            this.dispatchEvent(new Event('readystatechange'));
            this.dispatchEvent(new Event('load'));
            this.dispatchEvent(new Event('loadend'));
          }, 0);
          return;
        } catch (_) {}
      }
      return origSend.apply(this, arguments);
    };
  } catch (_) {}

  try {
    if (navigator && typeof navigator.sendBeacon === 'function') {
      const origBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = function (url, data) {
        if (isEnabled() && typeof url === 'string' && AD_PATH_RE.test(url)) {
          return true;
        }
        return origBeacon(url, data);
      };
    }
  } catch (_) {}
})();
