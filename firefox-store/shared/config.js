(function (root) {
  'use strict';

  const api = typeof browser !== 'undefined' ? browser : chrome;
  const STORAGE_KEY = 'dueblockerSettingsV1';
  const LEGACY_STORAGE_KEY = 'wblockSuiteSettingsV1';

  const CURRENT_SCHEMA_VERSION = 2;

  const DEFAULT_SETTINGS = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    enabled: true,
    disabledSites: [],
    noAutoplayAllowedSites: [],
    malwareAllowedSites: [],
    scamAllowedSites: [],
    features: {
      malwareProtection: true,
      scamProtection: true,
      popunderShield: true,
      adaptiveLearning: true,
      threatFeedSync: true,
      youtubeAdBlocker: true,
      shortsBlocker: true,
      redirectShorts: true,
      tubeCleaner: true,
      tubeHideComments: false,
      tubeHideRelated: false,
      tubeHideHomeFeed: false,
      playerCleaner: true,
      sponsorBlock: true,
      deArrow: true,
      deArrowThumbnails: true,
      youtubeRyd: true,
      fbAdBlocker: true,
      fbHideSuggested: false,
      fbHideReels: false,
      spotifyAdBlocker: true,
      spotifyCleanUi: true,
      tgMediaSaver: true,
      tgUnlockCopy: true,
      tgBulkZip: true,
      tgSpoilerReveal: false,
      searchSafetyBadges: true,
      antiFingerprint: true,
      hoverLinkPreview: true,
      autoCookieReject: true,
      tabCloseCookieClean: false,
      networkLoggerEnabled: true,
      webAdBlocker: true,
      customFiltersEnabled: true,
      userscriptsEnabled: true,
      noAutoplay: false,
      paywallCleaner: true,
      bpcPaywallBypass: true,
      universalLoginWallBypass: true,
      trackingCleaner: true,
      gpc: true
    },
    sponsorCategories: ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'filler', 'hook'],
    zapperRules: {},
    stats: {
      malwareBlocked: 0,
      scamsBlocked: 0,
      popundersBlocked: 0,
      learnedRulesCount: 0,
      adsBlocked: 0,
      webAdsBlocked: 0,
      fbAdsBlocked: 0,
      spotifyAdsBlocked: 0,
      telegramSaved: 0,
      cookiesRejected: 0,
      searchBadgesChecked: 0,
      shortsHidden: 0,
      sponsorsSkipped: 0,
      trackersCleaned: 0,
      deArrowApplied: 0,
      paywallsCleaned: 0
    }
  };

  const GLOBAL_TRACKING_PARAMS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'utm_id', 'utm_name', 'utm_reader', 'utm_referrer', 'utm_social',
    'utm_social-type', 'fbclid', 'fb_action_ids', 'fb_action_types',
    'fb_source', 'fb_ref', 'gclid', 'dclid', 'gbraid', 'wbraid',
    'msclkid', 'mc_cid', 'mc_eid', 'igshid', 'igsh', 'yclid',
    '_hsenc', '_hsmi', 'mkt_tok', 'vero_id', 'oly_enc_id', 'oly_anon_id',
    'wickedid', 'twclid', 'ttclid', 's_cid', 'ref_src', 'ref_url'
  ];

  const YOUTUBE_TRACKING_PARAMS = ['si', 'pp', 'feature'];

  const normalizeHost = (value) => {
    if (!value || typeof value !== 'string') return '';
    try {
      const host = value.includes('://') ? new URL(value).hostname : value;
      return host.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    } catch (_) {
      return '';
    }
  };

  const isHostInList = (host, list) => {
    const normalized = normalizeHost(host);
    if (!normalized || !Array.isArray(list)) return false;
    return list.some((entry) => {
      const target = normalizeHost(entry);
      return target && (normalized === target || normalized.endsWith('.' + target));
    });
  };

  const mergeSettings = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const oldSchema = Number(src.schemaVersion || 0);
    const mergedFeatures = {
      ...DEFAULT_SETTINGS.features,
      ...(src.features && typeof src.features === 'object' ? src.features : {})
    };
    const mergedStats = {
      ...DEFAULT_SETTINGS.stats,
      ...(src.stats && typeof src.stats === 'object' ? src.stats : {})
    };
    // Migrate older v1.0/v1.1 settings cleanly once: keep autoplay ON by default
    // and clear inflated v1.1.1 fbAdsBlocked count from data-ad-preview bug.
    if (raw && oldSchema < CURRENT_SCHEMA_VERSION) {
      mergedFeatures.noAutoplay = false;
      mergedStats.fbAdsBlocked = 0;
    }
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
      disabledSites: Array.isArray(src.disabledSites) ? src.disabledSites : [],
      noAutoplayAllowedSites: Array.isArray(src.noAutoplayAllowedSites) ? src.noAutoplayAllowedSites : [],
      malwareAllowedSites: Array.isArray(src.malwareAllowedSites) ? src.malwareAllowedSites : [],
      scamAllowedSites: Array.isArray(src.scamAllowedSites) ? src.scamAllowedSites : [],
      features: mergedFeatures,
      sponsorCategories: Array.isArray(src.sponsorCategories) && src.sponsorCategories.length > 0
        ? src.sponsorCategories
        : [...DEFAULT_SETTINGS.sponsorCategories],
      zapperRules: src.zapperRules && typeof src.zapperRules === 'object' ? src.zapperRules : {},
      stats: mergedStats
    };
  };

  const getSettings = async () => {
    try {
      const data = await api.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY]);
      if (data && data[STORAGE_KEY]) {
        const merged = mergeSettings(data[STORAGE_KEY]);
        if (Number(data[STORAGE_KEY].schemaVersion || 0) < CURRENT_SCHEMA_VERSION) {
          await api.storage.local.set({ [STORAGE_KEY]: merged }).catch(() => {});
        }
        return merged;
      }
      if (data && data[LEGACY_STORAGE_KEY]) {
        const migrated = mergeSettings(data[LEGACY_STORAGE_KEY]);
        await api.storage.local.set({ [STORAGE_KEY]: migrated }).catch(() => {});
        return migrated;
      }
      return mergeSettings(null);
    } catch (_) {
      return mergeSettings(null);
    }
  };

  const saveSettings = async (nextSettings) => {
    const merged = mergeSettings(nextSettings);
    await api.storage.local.set({ [STORAGE_KEY]: merged });
    return merged;
  };

  const cleanUrlString = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
    try {
      const url = new URL(rawUrl);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return rawUrl;
      const host = normalizeHost(url.hostname);
      const isYoutube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
      const isSpotify = host === 'open.spotify.com';
      let changed = false;

      for (const param of GLOBAL_TRACKING_PARAMS) {
        if (url.searchParams.has(param)) {
          url.searchParams.delete(param);
          changed = true;
        }
      }
      // Also catch any unknown utm_* parameter
      for (const key of Array.from(url.searchParams.keys())) {
        if (key.startsWith('utm_')) {
          url.searchParams.delete(key);
          changed = true;
        }
      }
      if (isYoutube) {
        for (const param of YOUTUBE_TRACKING_PARAMS) {
          if (url.searchParams.has(param)) {
            url.searchParams.delete(param);
            changed = true;
          }
        }
      } else if (isSpotify && url.searchParams.has('si')) {
        url.searchParams.delete('si');
        changed = true;
      }

      return changed ? url.toString() : rawUrl;
    } catch (_) {
      return rawUrl;
    }
  };

  const isCloudflareChallenge = () => {
    try {
      const host = location.hostname || '';
      const path = location.pathname || '';
      if (host === 'challenges.cloudflare.com') return true;
      if (path.startsWith('/cdn-cgi/challenge')) return true;
      if (/just a moment|verifying you are human|attention required/i.test(document.title || '')) return true;
    } catch (_) {}
    return false;
  };

  const isStoreEdition = (() => {
    try {
      if (api && api.runtime) {
        if (api.runtime.id === 'dueblocker-store@muhedul.dev') return true;
        if (typeof api.runtime.getManifest === 'function') {
          const mf = api.runtime.getManifest();
          const geckoId = mf && mf.browser_specific_settings && mf.browser_specific_settings.gecko && mf.browser_specific_settings.gecko.id;
          if (geckoId === 'dueblocker-store@muhedul.dev') return true;
          if (mf && typeof mf.version === 'string' && /\.100$/.test(mf.version)) return true;
        }
      }
    } catch (_) {}
    return false;
  })();

  root.WBlockConfig = {
    api,
    isStoreEdition,
    STORAGE_KEY,
    DEFAULT_SETTINGS,
    GLOBAL_TRACKING_PARAMS,
    YOUTUBE_TRACKING_PARAMS,
    normalizeHost,
    isHostInList,
    mergeSettings,
    getSettings,
    saveSettings,
    cleanUrlString,
    isCloudflareChallenge
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
