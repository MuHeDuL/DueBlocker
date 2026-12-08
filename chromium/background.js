(function () {
  'use strict';

  if (typeof importScripts === 'function') {
    if (!globalThis.WBlockConfig) importScripts('shared/config.js');
    if (!globalThis.WBlockThreatFeeds) importScripts('shared/threat-feeds.js');
    if (!globalThis.WBlockThreatIntel) importScripts('shared/threat-intel.js');
    if (!globalThis.WBlockLearningEngine) importScripts('shared/learning-engine.js');
    if (!globalThis.WBlockFilters) importScripts('shared/filter-engine.js');
    if (!globalThis.WBlockUserscripts) importScripts('shared/userscript-engine.js');
    if (!globalThis.defaultSites) importScripts('bpc/sites.js');
  }

  const {
    api,
    isStoreEdition,
    STORAGE_KEY,
    GLOBAL_TRACKING_PARAMS,
    YOUTUBE_TRACKING_PARAMS,
    normalizeHost,
    isHostInList,
    getSettings,
    saveSettings,
    mergeSettings
  } = globalThis.WBlockConfig;
  const { inspectUrlThreat, inspectDownloadThreat, setDynamicIntelligence, isPopunderAdUrl, isSafeBrandHost } = globalThis.WBlockThreatIntel || {};
  const learner = globalThis.WBlockLearningEngine;
  const BG_FEEDS_KEY = 'dueblockerBgFeedsV1';
  const MAX_NET_LOGS = 250;
  let netLogSeq = 1;
  const networkLogBuffer = [];
  const recentLogDedupe = new Map();
  const unshortenCache = new Map();
  const CAUTION_TLDS = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'zip', 'mov', 'top', 'click', 'buzz', 'work', 'cam', 'loan', 'xyz']);

  const pushNetworkLog = (entry) => {
    const s = cachedSettings;
    if (s && s.features && s.features.networkLoggerEnabled === false) return;
    const targetUrl = String(entry && entry.targetUrl ? entry.targetUrl : '').slice(0, 320);
    const targetHost = normalizeHost(entry && entry.targetHost ? entry.targetHost : targetUrl);
    const pageHost = normalizeHost(entry && entry.pageHost ? entry.pageHost : '');
    const action = entry && entry.action ? entry.action : 'allowed';
    if (!targetHost && !targetUrl) return;
    const dedupeKey = `${pageHost}|${targetHost}|${action}|${entry.type || ''}`;
    const now = Date.now();
    const prevTs = recentLogDedupe.get(dedupeKey) || 0;
    if (now - prevTs < 1500) return;
    recentLogDedupe.set(dedupeKey, now);
    if (recentLogDedupe.size > 300) {
      recentLogDedupe.delete(recentLogDedupe.keys().next().value);
    }

    networkLogBuffer.unshift({
      id: netLogSeq++,
      ts: now,
      tabId: typeof entry.tabId === 'number' ? entry.tabId : null,
      pageHost,
      targetUrl,
      targetHost,
      type: entry.type || 'request',
      action,
      source: entry.source || 'DueBlocker'
    });
    if (networkLogBuffer.length > MAX_NET_LOGS) {
      networkLogBuffer.length = MAX_NET_LOGS;
    }
  };

  if (api.declarativeNetRequest && api.declarativeNetRequest.onRuleMatchedDebug) {
    try {
      api.declarativeNetRequest.onRuleMatchedDebug.addListener((info) => {
        if (!info || !info.request) return;
        const tabId = typeof info.request.tabId === 'number' ? info.request.tabId : null;
        const pageHost = (tabId !== null && tabHostMap.get(tabId)) || normalizeHost(info.request.initiator || '');
        pushNetworkLog({
          tabId,
          pageHost,
          targetUrl: info.request.url || '',
          targetHost: normalizeHost(info.request.url || ''),
          type: info.request.type || 'request',
          action: 'blocked',
          source: `DNR #${info.rule && info.rule.ruleId ? info.rule.ruleId : 'rule'}`
        });
      });
    } catch (_) {}
  }

  const evaluateHostSafety = (targetUrl, hostOverride = '') => {
    const h = normalizeHost(hostOverride || targetUrl);
    if (!h) return { status: 'safe', source: 'DueBlocker', reason: 'Local or internal URL' };
    const safeBrand = typeof isSafeBrandHost === 'function' && isSafeBrandHost(h);
    const s = cachedSettings;
    const checkUrl = targetUrl && /^https?:/i.test(targetUrl) ? targetUrl : `https://${h}/`;
    const threat = typeof inspectUrlThreat === 'function' ? inspectUrlThreat(checkUrl) : null;
    if (threat) {
      const allowCat = threat.category === 'scam'
        ? (s && isHostInList(h, s.scamAllowedSites))
        : (s && isHostInList(h, s.malwareAllowedSites));
      if (!allowCat) {
        return { status: 'danger', source: threat.source || 'Threat Shield', reason: threat.reason || 'Known malicious/phishing domain' };
      }
    }
    const learn = cachedLearning;
    if (learn && learn.reputation && learn.reputation[h]) {
      const rep = learn.reputation[h];
      if (rep.verdict === 'blocked') {
        return { status: 'danger', source: 'Adaptive Learning', reason: 'Blocked by local threat intelligence' };
      }
      if (rep.verdict === 'caution' && !safeBrand) {
        return { status: 'caution', source: 'Adaptive Learning', reason: `Flagged caution (${(rep.signals || []).slice(0, 2).join(', ') || 'elevated risk'})` };
      }
    }
    if (safeBrand) {
      return { status: 'safe', source: 'Verified Domain', reason: 'Verified trusted domain' };
    }
    if (typeof isPopunderAdUrl === 'function' && isPopunderAdUrl(checkUrl)) {
      return { status: 'caution', source: 'Ad-Redirect Shield', reason: 'Known popunder / aggressive ad-redirect network' };
    }
    const tld = h.split('.').pop() || '';
    if (CAUTION_TLDS.has(tld) && (tld !== 'xyz' || h.split('-').length >= 3)) {
      return { status: 'caution', source: 'Heuristic Check', reason: `High-risk or commonly abused .${tld} TLD` };
    }
    return { status: 'safe', source: 'Threat Shield', reason: 'No threats detected' };
  };

  const unshortenSafeUrl = async (rawUrl) => {
    const cleanInput = String(rawUrl || '').trim();
    if (!cleanInput || !/^https?:\/\//i.test(cleanInput)) {
      return { ok: false, error: 'Unsupported URL' };
    }
    const cached = unshortenCache.get(cleanInput);
    if (cached && (Date.now() - cached.ts) < 15 * 60 * 1000) {
      return { ok: true, ...cached.data };
    }

    let currUrl = cleanInput;
    for (let hop = 0; hop < 4; hop++) {
      let parsed;
      try {
        parsed = new URL(currUrl);
      } catch (_) {
        break;
      }
      if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || isPrivateOrLocalHost(parsed.hostname)) {
        return { ok: false, error: 'Blocked private/unsafe redirect target' };
      }
      // Also unwrap common inline redirect params before hitting network
      const paramTarget = parsed.searchParams.get('url') || parsed.searchParams.get('u') || parsed.searchParams.get('target') || parsed.searchParams.get('dest');
      if (paramTarget && /^https?:\/\//i.test(paramTarget)) {
        try {
          const pNext = new URL(paramTarget);
          if (!isPrivateOrLocalHost(pNext.hostname)) {
            currUrl = pNext.href;
            continue;
          }
        } catch (_) {}
      }

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3800) : null;
      let nextLoc = '';
      try {
        let resp = await fetch(currUrl, {
          method: 'HEAD',
          redirect: 'manual',
          credentials: 'omit',
          signal: controller ? controller.signal : undefined
        }).catch(() => null);
        if (resp && resp.status === 405) {
          resp = await fetch(currUrl, {
            method: 'GET',
            redirect: 'manual',
            credentials: 'omit',
            signal: controller ? controller.signal : undefined
          }).catch(() => null);
        }
        if (resp && resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (loc) nextLoc = new URL(loc, currUrl).href;
        }
      } catch (_) {
      } finally {
        if (timer) clearTimeout(timer);
      }

      if (!nextLoc || nextLoc === currUrl) break;
      try {
        const nextParsed = new URL(nextLoc);
        if ((nextParsed.protocol !== 'https:' && nextParsed.protocol !== 'http:') || isPrivateOrLocalHost(nextParsed.hostname)) {
          return { ok: false, error: 'Blocked unsafe redirect hop' };
        }
      } catch (_) {
        break;
      }
      currUrl = nextLoc;
    }

    const evalRes = evaluateHostSafety(currUrl);
    const data = {
      originalUrl: cleanInput,
      finalUrl: currUrl,
      expanded: currUrl !== cleanInput,
      safety: evalRes.status,
      source: evalRes.source,
      reason: evalRes.reason
    };
    unshortenCache.set(cleanInput, { ts: Date.now(), data });
    if (unshortenCache.size > 200) {
      unshortenCache.delete(unshortenCache.keys().next().value);
    }
    return { ok: true, ...data };
  };

  const DNR_RULE_IDS = {
    GPC: 1001,
    GLOBAL_TRACKING: 2001,
    YOUTUBE_TRACKING: 2002,
    SPOTIFY_TRACKING: 2003,
    YT_AD_DOUBLECLICK: 3001,
    YT_AD_SYNDICATION: 3002,
    YT_AD_PAGEAD: 3003,
    YT_AD_STATS: 3004,
    YT_AD_PTRACKING: 3005,
    YT_AD_MIDROLL: 3006,
    YT_AD_BREAK: 3007,
    WEB_AD_ALLOW_INITIATOR: 4001,
    WEB_AD_ALLOW_REQUEST: 4002,
    BPC_NYT_METER_BLOCK: 5001,
    BPC_NYT_INT_METER_BLOCK: 5002,
    BPC_NYT_MWCM_BLOCK: 5003,
    BPC_NYT_COOKING_BLOCK: 5004,
    BPC_ATHLETIC_NEXT_BLOCK: 5005,
    BPC_AMP_ACCESS_BLOCK: 5006,
    BPC_AMP_SUBS_BLOCK: 5007,
    BPC_TINYPASS_BLOCK: 5008,
    BPC_PIANO_JS_BLOCK: 5009,
    BPC_NEWS_REFERER_HEADERS: 5010,
    BPC_NYT_METER_SVC_BLOCK: 5011,
    BPC_NYT_REGILITE_BLOCK: 5012,
    BPC_BUY_TINYPASS_BLOCK: 5013,
    BPC_EXP_TINYPASS_BLOCK: 5014,
    BPC_ZEPHR_BLOCK: 5015,
    BPC_POOOL_BLOCK: 5016,
    AD_RECOVERY_HTMLLOAD_SCRIPT: 5017,
    AD_RECOVERY_RFPX_SCRIPT: 5018,
    AD_RECOVERY_HTMLLOAD_BLOCK: 5019,
    AD_RECOVERY_FOU_BLOCK: 5020,
    AD_RECOVERY_BLOGHER_SCRIPT: 5021,
    SPOTIFY_AD_LOGIC_BLOCK: 5022,
    SPOTIFY_ADS_API_BLOCK: 5023,
    SPOTIFY_ADS_FA_BLOCK: 5024,
    SPOTIFY_AD_TRACKER_BLOCK: 5025,
    SPOTIFY_SPONSORED_PLAYLISTS_BLOCK: 5026,
    SPOTIFY_GABO_BLOCK: 5027,
    CRACKTV_AD_1: 5028,
    CRACKTV_AD_2: 5029,
    CRACKTV_AD_3: 5030,
    CRACKTV_AD_4: 5031,
    CRACKTV_AD_5: 5032,
    CRACKTV_AD_6: 5033,
    CRACKTV_AD_7: 5034,
    CRACKTV_AD_8: 5035,
    CRACKTV_AD_9: 5036,
    CRACKTV_AD_10: 5037,
    SECURITY_ALLOW_INITIATOR: 6001,
    SECURITY_ALLOW_REQUEST: 6002
  };
  const LEARNED_THREAT_BASE_ID = 7001;
  const LEARNED_THREAT_MAX_RULES = 60;
  const LEARNED_THREAT_RULE_IDS = Array.from(
    { length: LEARNED_THREAT_MAX_RULES },
    (_, i) => LEARNED_THREAT_BASE_ID + i
  );
  const ALL_DNR_RULE_IDS = [...Object.values(DNR_RULE_IDS), ...LEARNED_THREAT_RULE_IDS];

  const SCRIPT_IDS = {
    GPC: 'wblock-gpc-main',
    NO_AUTOPLAY: 'wblock-no-autoplay-gate-main'
  };

  const ZAP_MENU_ID = 'wblock-zap-element';
  const SESSION_ALLOW_KEY = 'dueblockerSessionSecurityAllow';
  const sessionAllowCache = { malware: new Set(), scam: new Set() };
  let sessionAllowLoaded = false;
  let cachedSettings = null;
  let cachedLearning = learner ? learner.mergeLearning(null) : null;
  let learningWriteChain = Promise.resolve();
  let activeFeedSyncPromise = null;
  let cachedBgFeeds = { malware: [], scam: [], lastSyncAt: 0 };
  const tabSafeHistory = new Map();
  const tabHostMap = new Map();
  const recentBlockedNavs = new Map();

  const applyDynamicIntelFromLearning = (learning, settingsOverride = null) => {
    if (!learning || typeof setDynamicIntelligence !== 'function') return;
    const s = settingsOverride || cachedSettings;
    const feats = s && s.features ? s.features : {};
    const masterOn = !s || s.enabled !== false;
    const useAdaptive = masterOn && feats.adaptiveLearning !== false;
    const useFeeds = masterOn && feats.threatFeedSync !== false;
    const malList = cachedBgFeeds.malware && cachedBgFeeds.malware.length > 0
      ? cachedBgFeeds.malware
      : (learning.syncedFeeds ? learning.syncedFeeds.malware : []);
    const scamList = cachedBgFeeds.scam && cachedBgFeeds.scam.length > 0
      ? cachedBgFeeds.scam
      : (learning.syncedFeeds ? learning.syncedFeeds.scam : []);
    setDynamicIntelligence({
      malware: useFeeds ? malList : [],
      scam: useFeeds ? scamList : [],
      learnedThreats: useAdaptive ? (learning.learnedThreats || {}) : {}
    });
  };

  const refreshCachedBgFeeds = async () => {
    try {
      const res = await api.storage.local.get(BG_FEEDS_KEY);
      const raw = res && res[BG_FEEDS_KEY];
      if (raw && typeof raw === 'object') {
        cachedBgFeeds = {
          malware: Array.isArray(raw.malware) ? raw.malware : [],
          scam: Array.isArray(raw.scam) ? raw.scam : [],
          lastSyncAt: Number(raw.lastSyncAt || 0)
        };
      }
      applyDynamicIntelFromLearning(cachedLearning, cachedSettings);
    } catch (_) {}
    return cachedBgFeeds;
  };

  const refreshCachedSettings = async () => {
    try {
      cachedSettings = await getSettings();
      applyDynamicIntelFromLearning(cachedLearning, cachedSettings);
    } catch (_) {}
    return cachedSettings;
  };

  const refreshCachedLearning = async () => {
    if (!learner) return null;
    try {
      const [learning] = await Promise.all([
        learner.getLearning(),
        refreshCachedBgFeeds()
      ]);
      cachedLearning = learning;
      applyDynamicIntelFromLearning(cachedLearning);
    } catch (_) {}
    return cachedLearning;
  };

  const mutateLearning = (mutator) => {
    if (!learner) return Promise.resolve(null);
    const next = learningWriteChain.then(async () => {
      const current = cachedLearning ? learner.mergeLearning(cachedLearning) : await learner.getLearning();
      const updated = (await mutator(current)) || current;
      cachedLearning = await learner.saveLearning(updated);
      applyDynamicIntelFromLearning(cachedLearning);
      return cachedLearning;
    });
    learningWriteChain = next.catch(() => {});
    return next;
  };

  const buildLearnedThreatsSig = (learning) => {
    if (!learning || !learning.learnedThreats) return '';
    return Object.entries(learning.learnedThreats)
      .map(([h, entry]) => `${h}:${entry && entry.category ? entry.category : 'malware'}`)
      .sort()
      .join('|');
  };

  const computeLearnedRulesCount = (learning) => {
    if (!learning) return 0;
    const threatCount = Object.keys(learning.learnedThreats || {}).length;
    let adCount = 0;
    for (const list of Object.values(learning.learnedAdRules || {})) {
      if (Array.isArray(list)) adCount += list.length;
    }
    return threatCount + adCount;
  };

  const syncLearnedRulesState = async (updatedLearning, prevThreatsSig = null) => {
    if (!updatedLearning) return;
    try {
      const count = computeLearnedRulesCount(updatedLearning);
      const settings = cachedSettings || await getSettings();
      if (settings && settings.stats && settings.stats.learnedRulesCount !== count) {
        settings.stats.learnedRulesCount = count;
        cachedSettings = await saveSettings(settings);
      }
      if (prevThreatsSig !== null && prevThreatsSig !== buildLearnedThreatsSig(updatedLearning)) {
        await syncBrowserRules(true);
      }
    } catch (_) {}
  };

  const isSessionHostAllowedSync = (host, category) => {
    const h = normalizeHost(host);
    if (!h) return false;
    const set = category === 'scam' ? sessionAllowCache.scam : sessionAllowCache.malware;
    for (const allowed of set) {
      if (h === allowed || h.endsWith('.' + allowed)) return true;
    }
    return false;
  };

  const loadSessionAllows = async () => {
    if (sessionAllowLoaded) return;
    sessionAllowLoaded = true;
    try {
      if (api.storage && api.storage.session) {
        const res = await api.storage.session.get(SESSION_ALLOW_KEY);
        const raw = res && res[SESSION_ALLOW_KEY];
        if (raw) {
          for (const h of Array.isArray(raw.malware) ? raw.malware : []) sessionAllowCache.malware.add(h);
          for (const h of Array.isArray(raw.scam) ? raw.scam : []) sessionAllowCache.scam.add(h);
        }
      }
    } catch (_) {}
  };

  refreshCachedSettings();
  refreshCachedLearning();
  loadSessionAllows().catch(() => {});

  const persistSessionAllows = async () => {
    try {
      if (api.storage && api.storage.session) {
        await api.storage.session.set({
          [SESSION_ALLOW_KEY]: {
            malware: Array.from(sessionAllowCache.malware),
            scam: Array.from(sessionAllowCache.scam)
          }
        });
      }
    } catch (_) {}
  };

  const isSessionHostAllowed = async (host, category) => {
    await loadSessionAllows();
    const h = normalizeHost(host);
    if (!h) return false;
    const set = category === 'scam' ? sessionAllowCache.scam : sessionAllowCache.malware;
    for (const allowed of set) {
      if (h === allowed || h.endsWith('.' + allowed)) return true;
    }
    return false;
  };

  // Bounded TTL caches for SponsorBlock, DeArrow & Return YouTube Dislike
  const sbCache = new Map();
  const daCache = new Map();
  const rydCache = new Map();
  const CACHE_MAX = 250;
  const SB_TTL_MS = 10 * 60 * 1000;
  const DA_TTL_MS = 15 * 60 * 1000;
  const RYD_TTL_MS = 15 * 60 * 1000;

  const setBoundedCache = (map, key, value, ttlMs) => {
    if (map.size >= CACHE_MAX) {
      map.delete(map.keys().next().value);
    }
    map.set(key, { value, expiresAt: Date.now() + ttlMs });
  };

  const getBoundedCache = (map, key) => {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      map.delete(key);
      return undefined;
    }
    return entry.value;
  };

  const sha256Hex = async (text) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const fetchSponsorBlockSegments = async (videoId, categories) => {
    if (!videoId || typeof videoId !== 'string') return [];
    const validCategories = Array.isArray(categories) && categories.length > 0
      ? categories
      : ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro'];

    const hash = await sha256Hex(videoId);
    const prefix = hash.slice(0, 4);
    const catKey = [...validCategories].sort().join(',');
    const cacheKey = `${prefix}:${catKey}`;

    let bucket = getBoundedCache(sbCache, cacheKey);
    if (bucket === undefined) {
      const url = `https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${encodeURIComponent(JSON.stringify(validCategories))}`;
      try {
        const res = await fetch(url, { method: 'GET', credentials: 'omit' });
        if (res.status === 404) {
          bucket = [];
        } else if (res.ok) {
          const json = await res.json();
          bucket = Array.isArray(json) ? json : [];
        } else {
          return [];
        }
        setBoundedCache(sbCache, cacheKey, bucket, SB_TTL_MS);
      } catch (_) {
        return [];
      }
    }

    const match = bucket.find((item) => item && item.videoID === videoId);
    return match && Array.isArray(match.segments) ? match.segments : [];
  };

  const fetchDeArrowBatch = async (videoIds) => {
    if (!Array.isArray(videoIds) || videoIds.length === 0) return {};
    const uniqueIds = [...new Set(videoIds.filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(id)))];
    if (uniqueIds.length === 0) return {};

    // Group video IDs by 4-char SHA-256 prefix
    const prefixMap = new Map();
    await Promise.all(uniqueIds.map(async (id) => {
      const prefix = (await sha256Hex(id)).slice(0, 4);
      if (!prefixMap.has(prefix)) prefixMap.set(prefix, []);
      prefixMap.get(prefix).push(id);
    }));

    const result = {};
    await Promise.all(Array.from(prefixMap.entries()).map(async ([prefix, ids]) => {
      let bucket = getBoundedCache(daCache, prefix);
      if (bucket === undefined) {
        try {
          const res = await fetch(`https://sponsor.ajay.app/api/branding/${prefix}`, { method: 'GET', credentials: 'omit' });
          if (res.status === 404) {
            bucket = {};
          } else if (res.ok) {
            const json = await res.json();
            bucket = json && typeof json === 'object' ? json : {};
          } else {
            bucket = null;
          }
          if (bucket !== null) {
            setBoundedCache(daCache, prefix, bucket, DA_TTL_MS);
          }
        } catch (_) {
          bucket = null;
        }
      }
      if (bucket) {
        for (const id of ids) {
          if (bucket[id]) result[id] = bucket[id];
        }
      }
    }));

    return result;
  };

  const fetchRydVotes = async (videoId) => {
    if (!videoId || typeof videoId !== 'string' || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) return null;
    const cached = getBoundedCache(rydCache, videoId);
    if (cached !== undefined) return cached;
    try {
      const res = await fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`, { method: 'GET', credentials: 'omit' });
      if (!res.ok) {
        if (res.status === 404) setBoundedCache(rydCache, videoId, null, RYD_TTL_MS);
        return null;
      }
      const data = await res.json();
      if (data && typeof data.dislikes === 'number') {
        setBoundedCache(rydCache, videoId, data, RYD_TTL_MS);
        return data;
      }
    } catch (_) {}
    return null;
  };

  const BPC_ALLOWED_ARCHIVE_HOSTS = new Set([
    'archive.today', 'archive.ph', 'archive.is', 'archive.md', 'archive.li', 'archive.vn',
    'web.archive.org', 'archive.org'
  ]);

  const isPrivateOrLocalHost = (hostname) => {
    const h = String(hostname || '').toLowerCase();
    if (!h) return true;
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0') return true;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)) return true;
    if (h.includes(':') || h.startsWith('[')) return true;
    return false;
  };

  const isDisallowedFetchHost = (hostname) => {
    const h = String(hostname || '').toLowerCase();
    return isPrivateOrLocalHost(h) || !BPC_ALLOWED_ARCHIVE_HOSTS.has(h);
  };

  const fetchBpcUrl = async (url, options = {}) => {
    if (!url || typeof url !== 'string') {
      return { ok: false, status: 0, text: '' };
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || isDisallowedFetchHost(parsed.hostname)) {
        return { ok: false, status: 0, text: '' };
      }
      const res = await fetch(parsed.href, {
        method: 'GET',
        credentials: 'omit',
        redirect: 'follow'
      });
      const text = await res.text();
      return { ok: res.ok, status: res.status, text };
    } catch (_) {
      return { ok: false, status: 0, text: '' };
    }
  };

  const MAX_FILTER_LIST_BYTES = 8 * 1024 * 1024;
  const fetchSafeFilterListUrl = async (url) => {
    if (!url || typeof url !== 'string') {
      return { ok: false, error: 'Please enter a valid https:// filter list URL.' };
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch (_) {
      return { ok: false, error: 'Malformed filter list URL.' };
    }
    if (parsed.protocol !== 'https:' || isPrivateOrLocalHost(parsed.hostname)) {
      return { ok: false, error: 'Only public https:// filter list URLs are allowed.' };
    }

    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const res = await fetch(parsed.href, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) {
        return { ok: false, error: `HTTP ${res.status}` };
      }
      const text = await res.text();
      if (text.length > MAX_FILTER_LIST_BYTES) {
        return { ok: false, error: 'Filter list exceeds 8 MB safety limit.' };
      }
      return { ok: true, text };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  // SSRF-hardened GM_xmlhttpRequest executor for Userscript Engine
  const fetchGmXhr = async (request) => {
    const rawUrl = request && request.url;
    if (!rawUrl || typeof rawUrl !== 'string') {
      return { error: 'Invalid URL' };
    }
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (_) {
      return { error: 'Malformed URL' };
    }
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || isPrivateOrLocalHost(parsed.hostname)) {
      return { error: 'Blocked private or unsupported URL protocol' };
    }
    const method = String((request && request.method) || 'GET').toUpperCase();
    const headers = (request && request.headers && typeof request.headers === 'object') ? request.headers : {};
    const timeout = typeof request.timeout === 'number' && request.timeout > 0 ? Math.min(request.timeout, 30000) : 15000;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
    try {
      const fetchOpts = {
        method,
        headers,
        credentials: 'omit'
      };
      if (controller) fetchOpts.signal = controller.signal;
      if (request && request.data !== null && request.data !== undefined && method !== 'GET' && method !== 'HEAD') {
        fetchOpts.body = request.data;
      }
      const res = await fetch(parsed.href, fetchOpts);
      const responseText = await res.text();
      if (responseText.length > MAX_FILTER_LIST_BYTES) {
        return { error: 'Response exceeds 8 MB safety limit' };
      }
      let responseHeaders = '';
      try {
        const pairs = [];
        res.headers.forEach((v, k) => pairs.push(`${k}: ${v}`));
        responseHeaders = pairs.join('\r\n');
      } catch (_) {}
      return {
        status: res.status,
        statusText: res.statusText || '',
        responseText,
        finalUrl: res.url || parsed.href,
        responseHeaders
      };
    } catch (err) {
      if (err && err.name === 'AbortError') return { error: 'timeout' };
      return { error: String(err && err.message ? err.message : err) };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  // Debounced stats accumulator
  let pendingStats = {};
  let statsTimer = null;
  const queueStatIncrement = (key, delta = 1) => {
    if (!key || typeof delta !== 'number' || delta <= 0) return;
    pendingStats[key] = (pendingStats[key] || 0) + delta;
    if (statsTimer !== null) return;
    statsTimer = setTimeout(async () => {
      statsTimer = null;
      const snapshot = pendingStats;
      pendingStats = {};
      try {
        const settings = await getSettings();
        for (const [k, v] of Object.entries(snapshot)) {
          settings.stats[k] = (Number(settings.stats[k]) || 0) + v;
        }
        await saveSettings(settings);
      } catch (_) {}
    }, 1200);
  };

  let customDnrSyncQueue = Promise.resolve();
  let customFilterSyncTimer = null;
  let lastCustomDnrSig = null;
  let lastCustomRuleCount = 0;
  let lastCosmeticCacheSig = null;

  const buildCustomDnrSig = (s) => JSON.stringify({
    enabled: Boolean(s && s.enabled),
    customFiltersEnabled: Boolean(s && s.features && s.features.customFiltersEnabled !== false),
    disabledSites: s && Array.isArray(s.disabledSites) ? s.disabledSites : []
  });

  const buildFilterStoreSig = (store) => {
    if (!store) return '';
    const myStr = typeof store.myFilters === 'string' ? store.myFilters : '';
    const mySig = `${myStr.length}:${myStr.slice(0, 48)}:${myStr.slice(-48)}`;
    const lists = Array.isArray(store.lists)
      ? store.lists.map((l) => `${l && l.id}:${l && l.enabled !== false ? 1 : 0}:${l && l.updatedAt ? l.updatedAt : 0}:${l && l.rawText ? l.rawText.length : 0}`)
      : [];
    return `${mySig}|${lists.join(',')}`;
  };

  const syncCustomFilterDnrRules = (force = false) => {
    if (customFilterSyncTimer) {
      clearTimeout(customFilterSyncTimer);
      customFilterSyncTimer = null;
    }
    customDnrSyncQueue = customDnrSyncQueue.then(async () => {
      const filtersApi = globalThis.WBlockFilters;
      const dnr = api.declarativeNetRequest;
      if (!filtersApi || !dnr || typeof dnr.updateDynamicRules !== 'function') {
        return { activeRules: 0 };
      }

      const settings = cachedSettings || await getSettings();
      const customSig = buildCustomDnrSig(settings);
      const wantCustom = Boolean(settings.enabled && settings.features.customFiltersEnabled !== false);
      if (!wantCustom) {
        if (!force && lastCustomDnrSig === `OFF|${customSig}`) {
          return { activeRules: 0, skipped: true };
        }
        const existingRules = typeof dnr.getDynamicRules === 'function'
          ? await dnr.getDynamicRules().catch(() => [])
          : [];
        const minId = filtersApi.CUSTOM_DNR_START_ID;
        const maxId = minId + filtersApi.CUSTOM_DNR_MAX_RULES;
        const oldCustomIds = existingRules
          .map((r) => r.id)
          .filter((id) => id >= minId && id < maxId);
        if (lastCosmeticCacheSig !== 'EMPTY') {
          await filtersApi.saveCosmeticCache(null);
          lastCosmeticCacheSig = 'EMPTY';
        }
        if (oldCustomIds.length > 0) {
          await dnr.updateDynamicRules({ removeRuleIds: oldCustomIds }).catch(() => {});
        }
        lastCustomDnrSig = `OFF|${customSig}`;
        lastCustomRuleCount = 0;
        return { activeRules: 0 };
      }

      const store = await filtersApi.getFilterStore();
      const fullSig = `ON|${customSig}|${buildFilterStoreSig(store)}`;
      if (!force && fullSig === lastCustomDnrSig) {
        return { activeRules: lastCustomRuleCount, skipped: true };
      }

      const existingRules = typeof dnr.getDynamicRules === 'function'
        ? await dnr.getDynamicRules().catch(() => [])
        : [];
      const minId = filtersApi.CUSTOM_DNR_START_ID;
      const maxId = minId + filtersApi.CUSTOM_DNR_MAX_RULES;
      const oldCustomIds = existingRules
        .map((r) => r.id)
        .filter((id) => id >= minId && id < maxId);

      const dynamicCap = Number(dnr.MAX_NUMBER_OF_DYNAMIC_RULES);
      const maxCustomAllowed = Number.isFinite(dynamicCap) && dynamicCap > 500
        ? Math.min(filtersApi.CUSTOM_DNR_MAX_RULES, dynamicCap - 250)
        : filtersApi.CUSTOM_DNR_MAX_RULES;

      const compileFn = typeof filtersApi.compileAllEnabledFiltersAsync === 'function'
        ? filtersApi.compileAllEnabledFiltersAsync
        : filtersApi.compileAllEnabledFilters;

      const compiled = await compileFn(store, {
        maxNetworkRules: maxCustomAllowed + 250,
        maxExceptions: 1000,
        maxGlobalCosmetic: 1800,
        maxDomainCosmetic: 10000
      });

      const cosSig = `${(compiled.globalCosmetic || []).length}:${Object.keys(compiled.domainCosmetic || {}).length}:${compiled.stats ? compiled.stats.cosmetic : 0}`;
      if (cosSig !== lastCosmeticCacheSig) {
        await filtersApi.saveCosmeticCache(compiled);
        lastCosmeticCacheSig = cosSig;
      }

      const excluded = (settings.disabledSites || [])
        .map((s) => normalizeHost(s))
        .filter(Boolean);
      const addRules = filtersApi.buildDnrRulesFromCompiled(compiled, excluded).slice(0, maxCustomAllowed);

      let activeCount = 0;
      try {
        await dnr.updateDynamicRules({
          removeRuleIds: oldCustomIds,
          addRules
        });
        activeCount = addRules.length;
      } catch (_) {
        await dnr.updateDynamicRules({ removeRuleIds: oldCustomIds }).catch(() => {});
        let applied = 0;
        let consecutiveSingleFailures = 0;
        let totalSingleFailures = 0;
        let quotaReached = false;

        const applyChunk = async (chunk) => {
          if (!chunk.length || quotaReached) return;
          try {
            await dnr.updateDynamicRules({ addRules: chunk });
            applied += chunk.length;
            consecutiveSingleFailures = 0;
          } catch (_) {
            if (chunk.length === 1) {
              consecutiveSingleFailures++;
              totalSingleFailures++;
              if (consecutiveSingleFailures >= 10 || totalSingleFailures >= 35) {
                quotaReached = true;
              }
              return;
            }
            const mid = Math.floor(chunk.length / 2);
            await applyChunk(chunk.slice(0, mid));
            await new Promise((r) => setTimeout(r, 0));
            if (!quotaReached) {
              await applyChunk(chunk.slice(mid));
            }
          }
        };

        const BATCH = 250;
        for (let i = 0; i < addRules.length && !quotaReached; i += BATCH) {
          await applyChunk(addRules.slice(i, i + BATCH));
          await new Promise((r) => setTimeout(r, 0));
        }
        activeCount = applied;
      }
      lastCustomDnrSig = fullSig;
      lastCustomRuleCount = activeCount;
      return { activeRules: activeCount };
    }).catch(() => ({ activeRules: 0 }));
    return customDnrSyncQueue;
  };

  let lastRulesConfigSig = null;
  let syncQueue = Promise.resolve();
  const buildRulesConfigSig = (s) => JSON.stringify({
    enabled: Boolean(s && s.enabled),
    disabledSites: s && Array.isArray(s.disabledSites) ? s.disabledSites : [],
    malwareAllowedSites: s && Array.isArray(s.malwareAllowedSites) ? s.malwareAllowedSites : [],
    scamAllowedSites: s && Array.isArray(s.scamAllowedSites) ? s.scamAllowedSites : [],
    gpc: Boolean(s && s.features && s.features.gpc),
    trackingCleaner: Boolean(s && s.features && s.features.trackingCleaner),
    noAutoplay: Boolean(s && s.features && s.features.noAutoplay),
    webAdBlocker: Boolean(s && s.features && s.features.webAdBlocker),
    customFiltersEnabled: Boolean(s && s.features && s.features.customFiltersEnabled !== false),
    malwareProtection: Boolean(s && s.features && s.features.malwareProtection),
    scamProtection: Boolean(s && s.features && s.features.scamProtection),
    bpcPaywallBypass: Boolean(s && s.features && s.features.bpcPaywallBypass),
    paywallCleaner: Boolean(s && s.features && s.features.paywallCleaner),
    adaptiveLearning: Boolean(s && s.features && s.features.adaptiveLearning)
  });

  const syncBrowserRules = (force = false) => {
    syncQueue = syncQueue.then(async () => {
      await loadSessionAllows();
      const settings = await getSettings();
      const sig = buildRulesConfigSig(settings);
      if (!force && sig === lastRulesConfigSig) return;
      lastRulesConfigSig = sig;

      const excluded = (settings.disabledSites || [])
        .map((s) => String(s || '').trim().toLowerCase().replace(/^www\./, ''))
        .filter(Boolean);

      // 1. Declarative Net Request rules (Tracking Cleaner + GPC)
      const dnr = api.declarativeNetRequest;
      if (dnr && typeof dnr.updateDynamicRules === 'function') {
        const addRules = [];
        if (settings.enabled && settings.features.gpc) {
          const condition = {
            resourceTypes: [
              'main_frame', 'sub_frame', 'stylesheet', 'script',
              'image', 'font', 'xmlhttprequest', 'ping', 'media',
              'websocket', 'other'
            ]
          };
          if (excluded.length > 0) {
            condition.excludedInitiatorDomains = excluded;
            condition.excludedRequestDomains = excluded;
          }
          addRules.push({
            id: DNR_RULE_IDS.GPC,
            priority: 2,
            action: {
              type: 'modifyHeaders',
              requestHeaders: [{ header: 'Sec-GPC', operation: 'set', value: '1' }]
            },
            condition
          });
        }

        if (settings.enabled && settings.features.trackingCleaner) {
          const baseCond = {
            resourceTypes: ['main_frame', 'sub_frame']
          };
          if (excluded.length > 0) {
            baseCond.excludedRequestDomains = excluded;
          }
          addRules.push({
            id: DNR_RULE_IDS.GLOBAL_TRACKING,
            priority: 1,
            action: {
              type: 'redirect',
              redirect: {
                transform: {
                  queryTransform: {
                    removeParams: GLOBAL_TRACKING_PARAMS
                  }
                }
              }
            },
            condition: baseCond
          });
          if (!excluded.includes('youtube.com') && !excluded.includes('youtu.be')) {
            addRules.push({
              id: DNR_RULE_IDS.YOUTUBE_TRACKING,
              priority: 1,
              action: {
                type: 'redirect',
                redirect: {
                  transform: {
                    queryTransform: {
                      removeParams: YOUTUBE_TRACKING_PARAMS
                    }
                  }
                }
              },
              condition: {
                requestDomains: ['youtube.com', 'youtu.be'],
                resourceTypes: ['main_frame', 'sub_frame']
              }
            });
          }
          if (!excluded.includes('open.spotify.com') && !excluded.includes('spotify.com')) {
            addRules.push({
              id: DNR_RULE_IDS.SPOTIFY_TRACKING,
              priority: 1,
              action: {
                type: 'redirect',
                redirect: {
                  transform: {
                    queryTransform: {
                      removeParams: ['si']
                    }
                  }
                }
              },
              condition: {
                requestDomains: ['open.spotify.com'],
                resourceTypes: ['main_frame', 'sub_frame']
              }
            });
          }
        }

        // Note: YouTube ad/beacon endpoints are handled cleanly in MAIN world
        // (youtube-adblock-main.js) without DNR network errors, preventing
        // YouTube's "Experiencing interruptions?" playback delay.

        if (settings.enabled && settings.features.webAdBlocker && excluded.length > 0) {
          addRules.push({
            id: DNR_RULE_IDS.WEB_AD_ALLOW_INITIATOR,
            priority: 100,
            action: { type: 'allow' },
            condition: {
              initiatorDomains: excluded,
              excludedResourceTypes: ['main_frame']
            }
          });
          addRules.push({
            id: DNR_RULE_IDS.WEB_AD_ALLOW_REQUEST,
            priority: 100,
            action: { type: 'allow' },
            condition: {
              requestDomains: excluded,
              resourceTypes: ['main_frame', 'sub_frame']
            }
          });
        }

        // BPC Paywall Bypass network layer (adapted from magnolia1234 BPC)
        if (!isStoreEdition && settings.enabled && settings.features.bpcPaywallBypass) {
          const nytExcludedReq = ['myaccount.nytimes.com', 'auth.nytimes.com', 'timesmachine.nytimes.com', ...excluded];
          const bpcBlockSpecs = [
            [DNR_RULE_IDS.BPC_NYT_METER_BLOCK, '||nytimes.com/meter.js', nytExcludedReq],
            [DNR_RULE_IDS.BPC_NYT_INT_METER_BLOCK, '||nytimes.com/svc/int/meter', nytExcludedReq],
            [DNR_RULE_IDS.BPC_NYT_METER_SVC_BLOCK, '||meter-svc.nytimes.com/', nytExcludedReq],
            [DNR_RULE_IDS.BPC_NYT_REGILITE_BLOCK, '||regilite.nytimes.com/', nytExcludedReq],
            [DNR_RULE_IDS.BPC_NYT_MWCM_BLOCK, '||mwcm.nyt.com/', nytExcludedReq],
            [DNR_RULE_IDS.BPC_NYT_COOKING_BLOCK, '||cooking.nytimes.com/api/*/access', excluded],
            [DNR_RULE_IDS.BPC_ATHLETIC_NEXT_BLOCK, '||theathletic.com/_next/static/chunks/pages/article/', excluded],
            [DNR_RULE_IDS.BPC_AMP_ACCESS_BLOCK, '||cdn.ampproject.org/v*/amp-access-', excluded],
            [DNR_RULE_IDS.BPC_AMP_SUBS_BLOCK, '||cdn.ampproject.org/v*/amp-subscriptions-', excluded],
            [DNR_RULE_IDS.BPC_TINYPASS_BLOCK, '||cdn.tinypass.com/', excluded],
            [DNR_RULE_IDS.BPC_PIANO_JS_BLOCK, '||cdn.piano.io/api/', excluded],
            [DNR_RULE_IDS.BPC_BUY_TINYPASS_BLOCK, '||buy.tinypass.com/', excluded],
            [DNR_RULE_IDS.BPC_EXP_TINYPASS_BLOCK, '||experience.tinypass.com/', excluded],
            [DNR_RULE_IDS.BPC_ZEPHR_BLOCK, '||assets.zephr.com/', excluded],
            [DNR_RULE_IDS.BPC_POOOL_BLOCK, '||cdn.poool.fr/', excluded]
          ];
          for (const [id, urlFilter, reqExcl] of bpcBlockSpecs) {
            const condition = {
              urlFilter,
              resourceTypes: ['script', 'xmlhttprequest']
            };
            if (excluded.length > 0) condition.excludedInitiatorDomains = excluded;
            if (reqExcl.length > 0) condition.excludedRequestDomains = reqExcl;
            addRules.push({
              id,
              priority: 10,
              action: { type: 'block' },
              condition
            });
          }

          const refererDomains = [
            'nytimes.com', 'theathletic.com', 'wsj.com', 'ft.com', 'economist.com',
            'washingtonpost.com', 'bloomberg.com', 'latimes.com', 'newyorker.com',
            'wired.com', 'vanityfair.com', 'theatlantic.com', 'reuters.com',
            'forbes.com', 'medium.com', 'towardsdatascience.com', 'betterprogramming.pub',
            'seekingalpha.com', 'hbr.org', 'technologyreview.com', 'spectator.co.uk',
            'newstatesman.com', 'statnews.com', 'puck.news', 'nature.com',
            'foreignaffairs.com', 'foreignpolicy.com',
            'theaustralian.com.au', 'dailytelegraph.com.au', 'heraldsun.com.au',
            'couriermail.com.au', 'adelaidenow.com.au', 'ntnews.com.au',
            'themercury.com.au', 'geelongadvertiser.com.au', 'goldcoastbulletin.com.au',
            'townsvillebulletin.com.au', 'cairnspost.com.au', 'afr.com',
            'smh.com.au', 'theage.com.au', 'brisbanetimes.com.au', 'watoday.com.au'
          ].filter((d) => !excluded.includes(d));
          if (refererDomains.length > 0) {
            addRules.push({
              id: DNR_RULE_IDS.BPC_NEWS_REFERER_HEADERS,
              priority: 5,
              action: {
                type: 'modifyHeaders',
                requestHeaders: [
                  { header: 'Referer', operation: 'set', value: 'https://www.google.com/' },
                  { header: 'X-Forwarded-For', operation: 'set', value: '66.249.66.1' }
                ]
              },
              condition: {
                requestDomains: refererDomains,
                excludedRequestDomains: ['myaccount.nytimes.com', 'auth.nytimes.com', 'timesmachine.nytimes.com', ...excluded],
                resourceTypes: ['main_frame']
              }
            });
          }
        }

        // Anti-adblock recovery proxy noop redirects (prevents repeated subdomain fallback & console error loops)
        if (settings.enabled && (settings.features.webAdBlocker || settings.features.paywallCleaner)) {
          const makeCond = (urlFilter, opts) => {
            const cond = { urlFilter, ...opts };
            if (excluded.length > 0) cond.excludedInitiatorDomains = excluded;
            return cond;
          };
          addRules.push(
            {
              id: DNR_RULE_IDS.AD_RECOVERY_HTMLLOAD_SCRIPT,
              priority: 20,
              action: { type: 'redirect', redirect: { extensionPath: '/noop/empty.js' } },
              condition: makeCond('||html-load.cc^', { resourceTypes: ['script'] })
            },
            {
              id: DNR_RULE_IDS.AD_RECOVERY_RFPX_SCRIPT,
              priority: 20,
              action: { type: 'redirect', redirect: { extensionPath: '/noop/empty.js' } },
              condition: makeCond('||rfpx1.com^', { resourceTypes: ['script'] })
            },
            {
              id: DNR_RULE_IDS.AD_RECOVERY_BLOGHER_SCRIPT,
              priority: 20,
              action: { type: 'redirect', redirect: { extensionPath: '/noop/empty.js' } },
              condition: makeCond('||ads.blogherads.com^', { resourceTypes: ['script'] })
            },
            {
              id: DNR_RULE_IDS.AD_RECOVERY_HTMLLOAD_BLOCK,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||html-load.cc^', { excludedResourceTypes: ['main_frame', 'script'] })
            },
            {
              id: DNR_RULE_IDS.AD_RECOVERY_FOU_BLOCK,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||fouanalytics.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_1,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||phojpirkmivux.space^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_2,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||rapidadexchange.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_3,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||vmtkqtpjuitbv.space^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_4,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||czernik.org^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_5,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||nresystems.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_6,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||storageimagedisplay.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_7,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||budgetezy.org^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_8,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||imgcdnngx.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_9,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||gripping-table.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.CRACKTV_AD_10,
              priority: 15,
              action: { type: 'block' },
              condition: makeCond('||openorder.pro^', { excludedResourceTypes: ['main_frame'] })
            }
          );
        }

        if (settings.enabled && settings.features.spotifyAdBlocker) {
          addRules.push(
            {
              id: DNR_RULE_IDS.SPOTIFY_AD_LOGIC_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||spclient.wg.spotify.com/ad-logic/', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.SPOTIFY_ADS_API_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||spclient.wg.spotify.com/ads/', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.SPOTIFY_ADS_FA_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||ads-fa.spotify.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.SPOTIFY_AD_TRACKER_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||adeventtracker.spotify.com^', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.SPOTIFY_SPONSORED_PLAYLISTS_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||spclient.wg.spotify.com/sponsored-playlists/', { excludedResourceTypes: ['main_frame'] })
            },
            {
              id: DNR_RULE_IDS.SPOTIFY_GABO_BLOCK,
              priority: 18,
              action: { type: 'block' },
              condition: makeCond('||gabo-receiver-service.spotify.com^', { excludedResourceTypes: ['main_frame'] })
            }
          );
        }

        // High-priority DNR overrides for Security Shield allowlists (permanent + session allow)
        const securityAllowed = Array.from(new Set([
          ...excluded,
          ...(settings.malwareAllowedSites || []),
          ...(settings.scamAllowedSites || []),
          ...Array.from(sessionAllowCache.malware),
          ...Array.from(sessionAllowCache.scam)
        ].map((s) => normalizeHost(s)).filter(Boolean)));
        if (settings.enabled && securityAllowed.length > 0) {
          addRules.push({
            id: DNR_RULE_IDS.SECURITY_ALLOW_INITIATOR,
            priority: 100,
            action: { type: 'allow' },
            condition: {
              initiatorDomains: securityAllowed,
              excludedResourceTypes: ['main_frame']
            }
          });
          addRules.push({
            id: DNR_RULE_IDS.SECURITY_ALLOW_REQUEST,
            priority: 100,
            action: { type: 'allow' },
            condition: {
              requestDomains: securityAllowed,
              excludedResourceTypes: ['main_frame']
            }
          });
        }

        // Auto-learned threat domain DNR subresource rules (main_frame goes to warning page)
        if (settings.enabled && settings.features.adaptiveLearning && learner) {
          if (!cachedLearning) await refreshCachedLearning();
          const learnedEntries = Object.entries((cachedLearning && cachedLearning.learnedThreats) || {});
          let ruleOffset = 0;
          for (const [threatHost, meta] of learnedEntries) {
            if (ruleOffset >= LEARNED_THREAT_MAX_RULES) break;
            const normThreat = normalizeHost(threatHost);
            if (!normThreat || normThreat.endsWith('.dueblocker.local')) continue;
            const cat = meta && meta.category === 'scam' ? 'scam' : 'malware';
            const catAllowed = cat === 'scam' ? !settings.features.scamProtection : !settings.features.malwareProtection;
            if (catAllowed) continue;
            if (isHostInList(normThreat, securityAllowed)) continue;
            addRules.push({
              id: LEARNED_THREAT_BASE_ID + ruleOffset,
              priority: 25,
              action: { type: 'block' },
              condition: {
                urlFilter: `||${normThreat}^`,
                excludedResourceTypes: ['main_frame']
              }
            });
            ruleOffset += 1;
          }
        }

        if (typeof dnr.updateEnabledRulesets === 'function') {
          const wantWebAds = Boolean(settings.enabled && settings.features.webAdBlocker);
          const wantMalware = Boolean(settings.enabled && settings.features.malwareProtection);
          const wantScam = Boolean(settings.enabled && settings.features.scamProtection);
          const enableRulesetIds = [];
          const disableRulesetIds = [];
          (wantWebAds ? enableRulesetIds : disableRulesetIds).push('dueblocker_ads');
          (wantMalware ? enableRulesetIds : disableRulesetIds).push('dueblocker_malware');
          (wantScam ? enableRulesetIds : disableRulesetIds).push('dueblocker_scam');
          await dnr.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds }).catch(() => {});
        }

        try {
          await dnr.updateDynamicRules({
            removeRuleIds: ALL_DNR_RULE_IDS,
            addRules
          });
        } catch (err) {
          // Fallback: if any rule shape isn't supported by an older runtime, clear ours and retry individually
          try {
            await dnr.updateDynamicRules({ removeRuleIds: ALL_DNR_RULE_IDS });
            let n = 0;
            for (const rule of addRules) {
              await dnr.updateDynamicRules({ addRules: [rule] }).catch(() => {});
              if (++n % 25 === 0) await new Promise((r) => setTimeout(r, 0));
            }
          } catch (_) {}
        }
      }

      // 2. MAIN-world script registration (GPC + No-Autoplay Gate)
      if (api.scripting && typeof api.scripting.registerContentScripts === 'function') {
        const wantGpc = Boolean(settings.enabled && settings.features.gpc);
        const wantNoAutoplay = Boolean(settings.enabled && settings.features.noAutoplay);

        try {
          const registered = await api.scripting.getRegisteredContentScripts({
            ids: [SCRIPT_IDS.GPC, SCRIPT_IDS.NO_AUTOPLAY, 'wblock-yt-adblock-main']
          });
          const hasGpc = registered.some((s) => s.id === SCRIPT_IDS.GPC);
          const hasNoAutoplay = registered.some((s) => s.id === SCRIPT_IDS.NO_AUTOPLAY);
          const hasLegacyYt = registered.some((s) => s.id === 'wblock-yt-adblock-main');

          const toRemove = [];
          if (hasGpc && !wantGpc) toRemove.push(SCRIPT_IDS.GPC);
          if (hasNoAutoplay && !wantNoAutoplay) toRemove.push(SCRIPT_IDS.NO_AUTOPLAY);
          if (hasLegacyYt) toRemove.push('wblock-yt-adblock-main');
          if (toRemove.length > 0) {
            await api.scripting.unregisterContentScripts({ ids: toRemove }).catch(() => {});
          }

          const toAdd = [];
          if (wantGpc && !hasGpc) {
            toAdd.push({
              id: SCRIPT_IDS.GPC,
              js: ['scripts/gpc.js'],
              matches: ['<all_urls>'],
              allFrames: true,
              runAt: 'document_start',
              world: 'MAIN'
            });
          }
          if (wantNoAutoplay && !hasNoAutoplay) {
            toAdd.push({
              id: SCRIPT_IDS.NO_AUTOPLAY,
              js: ['scripts/no-autoplay-gate.js'],
              matches: ['<all_urls>'],
              allFrames: true,
              runAt: 'document_start',
              world: 'MAIN'
            });
          }
          if (toAdd.length > 0) {
            await api.scripting.registerContentScripts(toAdd).catch(() => {});
          }
        } catch (_) {}
      }
    }).catch(() => {});
    return syncQueue;
  };

  const setupContextMenu = () => {
    const menus = api.contextMenus || api.menus;
    if (!menus) return;
    try {
      Promise.resolve(menus.removeAll())
        .then(() => menus.create({
          id: ZAP_MENU_ID,
          title: 'Zap Element (DueBlocker)',
          contexts: ['page', 'selection', 'link', 'image', 'video', 'audio', 'frame'],
          documentUrlPatterns: ['http://*/*', 'https://*/*']
        }))
        .catch(() => {});
    } catch (_) {}
  };

  const menus = api.contextMenus || api.menus;
  if (menus && menus.onClicked) {
    menus.onClicked.addListener((info, tab) => {
      if (info.menuItemId !== ZAP_MENU_ID || !tab || typeof tab.id !== 'number') return;
      const frameId = typeof info.frameId === 'number' ? info.frameId : 0;
      api.tabs.sendMessage(tab.id, { type: 'wblock:zapper:activate' }, { frameId }).catch(() => {});
    });
  }

  const injectNoAutoplayGate = async (tabId, frameId, token) => {
    if (typeof tabId !== 'number' || !api.scripting || typeof token !== 'string') {
      return { ok: false };
    }
    const target = { tabId, frameIds: [typeof frameId === 'number' ? frameId : 0] };
    try {
      const res = await api.scripting.executeScript({
        target,
        world: 'MAIN',
        injectImmediately: true,
        func: (t) => {
          if (typeof globalThis.__wblockNoAutoplayGate === 'function') {
            globalThis.__wblockNoAutoplayGate(t);
            return true;
          }
          return false;
        },
        args: [token]
      });
      if (res && res[0] && res[0].result === true) {
        return { ok: true };
      }
      await api.scripting.executeScript({
        target,
        world: 'MAIN',
        injectImmediately: true,
        files: ['scripts/no-autoplay-gate.js']
      });
      await api.scripting.executeScript({
        target,
        world: 'MAIN',
        injectImmediately: true,
        func: (t) => {
          if (typeof globalThis.__wblockNoAutoplayGate === 'function') {
            globalThis.__wblockNoAutoplayGate(t);
          }
        },
        args: [token]
      });
      return { ok: true };
    } catch (_) {
      return { ok: false };
    }
  };

  if (api.runtime.onInstalled) {
    api.runtime.onInstalled.addListener(async () => {
      const existing = await api.storage.local.get(STORAGE_KEY).catch(() => ({}));
      if (!existing || !existing[STORAGE_KEY]) {
        await saveSettings(mergeSettings(null));
      }
      setupContextMenu();
      syncBrowserRules();
    });
  }

  if (api.runtime.onStartup) {
    api.runtime.onStartup.addListener(() => {
      setupContextMenu();
      syncBrowserRules();
      syncCustomFilterDnrRules();
    });
  }

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        const ch = changes[STORAGE_KEY];
        if (ch.newValue) {
          cachedSettings = mergeSettings(ch.newValue);
          applyDynamicIntelFromLearning(cachedLearning, cachedSettings);
        }
        if (buildRulesConfigSig(ch.newValue) !== buildRulesConfigSig(ch.oldValue)) {
          syncBrowserRules();
        }
        if (buildCustomDnrSig(ch.newValue) !== buildCustomDnrSig(ch.oldValue)) {
          if (customFilterSyncTimer) clearTimeout(customFilterSyncTimer);
          customFilterSyncTimer = setTimeout(() => {
            customFilterSyncTimer = null;
            syncCustomFilterDnrRules();
          }, 250);
        }
        if (cachedSettings && cachedSettings.enabled && cachedSettings.features && cachedSettings.features.threatFeedSync) {
          maybeAutoSyncThreatFeeds();
        }
      }
      if (areaName === 'local' && learner && changes[learner.LEARNING_KEY]) {
        cachedLearning = learner.mergeLearning(changes[learner.LEARNING_KEY].newValue);
        applyDynamicIntelFromLearning(cachedLearning, cachedSettings);
      }
      const filtersApi = globalThis.WBlockFilters;
      if (areaName === 'local' && filtersApi && changes[filtersApi.FILTERS_STORAGE_KEY]) {
        if (customFilterSyncTimer) clearTimeout(customFilterSyncTimer);
        customFilterSyncTimer = setTimeout(() => {
          customFilterSyncTimer = null;
          syncCustomFilterDnrRules();
        }, 350);
      }
      const usApi = globalThis.WBlockUserscripts;
      if (areaName === 'local' && usApi && changes[usApi.USERSCRIPTS_STORAGE_KEY]) {
        syncImportedUserscripts();
      }
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        const ch2 = changes[STORAGE_KEY];
        if (!ch2.oldValue || !ch2.newValue || ch2.oldValue.enabled !== ch2.newValue.enabled ||
            Boolean(ch2.oldValue.features && ch2.oldValue.features.userscriptsEnabled) !== Boolean(ch2.newValue.features && ch2.newValue.features.userscriptsEnabled) ||
            JSON.stringify(ch2.oldValue.disabledSites) !== JSON.stringify(ch2.newValue.disabledSites)) {
          syncImportedUserscripts();
        }
      }
    });
  }

  let userscriptSyncQueue = Promise.resolve();
  const syncImportedUserscripts = () => {
    userscriptSyncQueue = userscriptSyncQueue.then(async () => {
      if (isStoreEdition) {
        return { activeScripts: 0, disabledByEdition: true };
      }
      const usApi = globalThis.WBlockUserscripts;
      const us = api.userScripts;
      if (!usApi || !us || typeof us.register !== 'function') {
        return { activeScripts: 0, permissionMissing: true };
      }
      const hasPerm = api.permissions && typeof api.permissions.contains === 'function'
        ? await api.permissions.contains({ permissions: ['userScripts'] }).catch(() => false)
        : true;
      if (!hasPerm) {
        return { activeScripts: 0, permissionMissing: true };
      }
      try {
        const existing = typeof us.getScripts === 'function' ? await us.getScripts().catch(() => []) : [];
        const oldIds = existing
          .map((s) => s && s.id)
          .filter((id) => id && String(id).startsWith('dueblocker-us-'));
        if (oldIds.length > 0 && typeof us.unregister === 'function') {
          await us.unregister({ ids: oldIds }).catch(() => {});
        }
      } catch (_) {}

      const settings = cachedSettings || await getSettings();
      if (!settings.enabled || settings.features.userscriptsEnabled === false) {
        return { activeScripts: 0 };
      }
      const store = await usApi.getUserscriptsStore();
      const enabledScripts = (store.scripts || []).filter((s) => s && s.enabled !== false && s.code);
      let activeCount = 0;
      for (const script of enabledScripts) {
        const desc = usApi.buildRegistrationDescriptor(script, settings.disabledSites || []);
        if (!desc) continue;
        try {
          await us.register([desc]);
          activeCount++;
        } catch (err) {
          console.warn('[DueBlocker] Failed to register userscript:', desc.id, err);
        }
      }
      return { activeScripts: activeCount };
    }).catch(() => ({ activeScripts: 0 }));
    return userscriptSyncQueue;
  };

  const FEED_URLS = {
    urlhaus: 'https://malware-filter.gitlab.io/urlhaus-filter/urlhaus-filter-domains-online.txt',
    hageziTifMini: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/tif.mini.txt',
    phishingArmy: 'https://phishing.army/download/phishing_army_blocklist.txt'
  };
  const FEED_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
  const BG_FEED_MAX_PER_CAT = 100000;

  const parseDomainBlocklist = (text, limit = BG_FEED_MAX_PER_CAT) => {
    const out = [];
    const seen = new Set();
    for (const rawLine of String(text || '').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('!')) continue;
      const domainToken = line.replace(/^\|\|/, '').split(/[\^/$*\s]/)[0];
      const h = normalizeHost(domainToken);
      if (!h || !h.includes('.') || seen.has(h)) continue;
      seen.add(h);
      out.push(h);
      if (out.length >= limit) break;
    }
    return out;
  };

  const fetchFeedText = async (url) => {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!res.ok) return null;
      return await res.text();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const syncCommunityThreatReports = async (force = false) => {
    if (!learner) return { synced: false, reason: 'unavailable' };
    if (activeFeedSyncPromise) return activeFeedSyncPromise;

    activeFeedSyncPromise = (async () => {
      try {
        if (!cachedLearning) await refreshCachedLearning();
        const lastSync = cachedBgFeeds.lastSyncAt || (cachedLearning && cachedLearning.syncedFeeds && cachedLearning.syncedFeeds.lastSyncAt) || 0;
        if (!force && lastSync && (Date.now() - lastSync < FEED_SYNC_INTERVAL_MS)) {
          return { synced: false, reason: 'fresh' };
        }

        const [urlhausText, hageziText, phishingText] = await Promise.all([
          fetchFeedText(FEED_URLS.urlhaus),
          fetchFeedText(FEED_URLS.hageziTifMini),
          fetchFeedText(FEED_URLS.phishingArmy)
        ]);
        const urlhausList = urlhausText ? parseDomainBlocklist(urlhausText, BG_FEED_MAX_PER_CAT) : [];
        const hageziList = hageziText ? parseDomainBlocklist(hageziText, BG_FEED_MAX_PER_CAT) : [];
        const malwareSet = new Set();
        for (const d of urlhausList) {
          if (malwareSet.size >= BG_FEED_MAX_PER_CAT) break;
          malwareSet.add(d);
        }
        for (const d of hageziList) {
          if (malwareSet.size >= BG_FEED_MAX_PER_CAT) break;
          malwareSet.add(d);
        }
        const malwareDomains = malwareSet.size > 0 ? Array.from(malwareSet) : null;
        const scamDomains = phishingText ? parseDomainBlocklist(phishingText, BG_FEED_MAX_PER_CAT) : null;

        if (!malwareDomains && !scamDomains) {
          return { synced: false, reason: 'network' };
        }

        const now = Date.now();
        cachedBgFeeds = {
          malware: malwareDomains && malwareDomains.length > 0 ? malwareDomains : cachedBgFeeds.malware,
          scam: scamDomains && scamDomains.length > 0 ? scamDomains : cachedBgFeeds.scam,
          lastSyncAt: now
        };
        await api.storage.local.set({ [BG_FEEDS_KEY]: cachedBgFeeds }).catch(() => {});

        await mutateLearning((learning) => {
          learning.syncedFeeds.malware = [];
          learning.syncedFeeds.scam = [];
          learning.syncedFeeds.malwareCount = cachedBgFeeds.malware.length;
          learning.syncedFeeds.scamCount = cachedBgFeeds.scam.length;
          learning.syncedFeeds.lastSyncAt = now;
          return learning;
        });

        return {
          synced: true,
          malwareCount: cachedBgFeeds.malware.length,
          scamCount: cachedBgFeeds.scam.length,
          lastSyncAt: now
        };
      } finally {
        activeFeedSyncPromise = null;
      }
    })();

    return activeFeedSyncPromise;
  };

  const maybeAutoSyncThreatFeeds = async () => {
    try {
      const settings = cachedSettings || await getSettings();
      if (!settings || !settings.enabled || !settings.features || !settings.features.threatFeedSync) return;
      if (!cachedLearning) await refreshCachedLearning();
      const lastSync = (cachedLearning && cachedLearning.syncedFeeds && cachedLearning.syncedFeeds.lastSyncAt) || 0;
      if (!lastSync || (Date.now() - lastSync >= FEED_SYNC_INTERVAL_MS)) {
        syncCommunityThreatReports(false).catch(() => {});
      }
    } catch (_) {}
  };

  const recordBlockedRedirect = async (targetUrl, openerHost = '', notifyTabId = null, forceKnown = false) => {
    queueStatIncrement('popundersBlocked', 1);
    const targetHost = normalizeHost(targetUrl);
    pushNetworkLog({
      tabId: notifyTabId,
      pageHost: openerHost,
      targetUrl,
      targetHost,
      type: 'popup',
      action: 'blocked',
      source: 'Popunder & Redirect Shield'
    });
    let autoLearned = false;
    try {
      const settings = cachedSettings || await getSettings();
      const learnEnabled = Boolean(learner && settings && settings.features && settings.features.adaptiveLearning !== false);
      const knownPop = forceKnown || (typeof isPopunderAdUrl === 'function' && isPopunderAdUrl(targetUrl, openerHost));
      const safeTarget = typeof isSafeBrandHost === 'function' && isSafeBrandHost(targetHost);
      if (learnEnabled && targetHost && !safeTarget && !targetHost.endsWith('.dueblocker.local') && targetHost !== openerHost) {
        const riskDelta = knownPop ? 80 : 40;
        const prevSig = buildLearnedThreatsSig(cachedLearning);
        const updated = await mutateLearning((learning) => {
          const res = learner.recordHostSignal(learning, targetHost, {
            riskDelta,
            signal: 'popunder-redirect',
            category: 'scam',
            reason: `Auto-learned popunder/ad-redirect domain (${openerHost ? 'blocked from ' + openerHost : 'blocked redirect'}).`,
            countVisit: true
          });
          autoLearned = Boolean(res && (res.promotedThreat || (learning.learnedThreats && learning.learnedThreats[targetHost])));
          return learning;
        });
        await syncLearnedRulesState(updated, prevSig);
      }
    } catch (_) {}
    if (typeof notifyTabId === 'number' && api.tabs && typeof api.tabs.sendMessage === 'function') {
      api.tabs.sendMessage(notifyTabId, {
        type: 'wblock:popunder:alert',
        targetHost: targetHost || String(targetUrl || '').slice(0, 60) || 'ad redirect',
        autoLearned
      }).catch(() => {});
    }
    return autoLearned;
  };

  const buildWarningPageUrl = (targetUrl, category, source, reason, filename = '') => {
    const base = api.runtime.getURL('warning/blocked.html');
    const qs = new URLSearchParams({
      type: category === 'scam' ? 'scam' : 'malware',
      url: String(targetUrl || ''),
      source: String(source || 'Offline Threat Database'),
      reason: String(reason || 'Suspicious or malicious activity detected.')
    });
    if (filename) qs.set('filename', String(filename));
    return `${base}?${qs.toString()}`;
  };

  const blockTabWithWarning = async (tabId, targetUrl, threat) => {
    if (typeof tabId !== 'number' || !targetUrl || !threat) return false;
    const now = Date.now();
    const dedupeKey = `${tabId}:${targetUrl}`;
    const lastTs = recentBlockedNavs.get(dedupeKey) || 0;
    if (now - lastTs < 2500) {
      await api.tabs.update(tabId, { url: buildWarningPageUrl(targetUrl, threat.category, threat.source, threat.reason) }).catch(() => {});
      return true;
    }
    recentBlockedNavs.set(dedupeKey, now);
    if (recentBlockedNavs.size > 100) {
      recentBlockedNavs.delete(recentBlockedNavs.keys().next().value);
    }

    const statKey = threat.category === 'scam' ? 'scamsBlocked' : 'malwareBlocked';
    queueStatIncrement(statKey, 1);
    pushNetworkLog({
      tabId,
      pageHost: tabHostMap.get(tabId) || '',
      targetUrl,
      targetHost: normalizeHost(targetUrl),
      type: 'main_frame',
      action: 'blocked',
      source: threat.source || 'Threat Shield'
    });

    if (learner && (!cachedSettings || (cachedSettings.features && cachedSettings.features.adaptiveLearning !== false))) {
      const host = normalizeHost(targetUrl);
      if (host && !host.endsWith('.dueblocker.local')) {
        const prevSig = buildLearnedThreatsSig(cachedLearning);
        mutateLearning((learning) => {
          learner.recordHostSignal(learning, host, {
            riskDelta: 55,
            signal: `blocked:${threat.source || threat.category || 'threat'}`,
            category: threat.category === 'scam' ? 'scam' : 'malware',
            reason: threat.reason || 'Blocked threat signal',
            countVisit: true
          });
          return learning;
        }).then((updated) => syncLearnedRulesState(updated, prevSig)).catch(() => {});
      }
    }

    await api.tabs.update(tabId, {
      url: buildWarningPageUrl(targetUrl, threat.category, threat.source, threat.reason)
    }).catch(() => {});
    return true;
  };

  const evaluateAndMaybeBlockTab = (tabId, nextUrl, openerTabId = null) => {
    if (typeof tabId !== 'number' || !nextUrl || !/^(?:https?:\/\/|data:text\/html)/i.test(nextUrl)) return;
    if (typeof inspectUrlThreat !== 'function') return;

    const threat = inspectUrlThreat(nextUrl);
    if (!threat) {
      const nextHost = normalizeHost(nextUrl);
      if (typeof openerTabId === 'number' && openerTabId !== tabId && typeof isPopunderAdUrl === 'function') {
        const openerHost = tabHostMap.get(openerTabId) || '';
        const s = cachedSettings;
        if (s && s.enabled && s.features && s.features.popunderShield !== false && !isHostInList(openerHost, s.disabledSites)) {
          if (isPopunderAdUrl(nextUrl, openerHost)) {
            if (api.tabs && typeof api.tabs.remove === 'function') {
              api.tabs.remove(tabId).catch(() => {});
            }
            recordBlockedRedirect(nextUrl, openerHost, openerTabId, true);
            return;
          }
        }
      }
      if (nextHost) {
        tabHostMap.set(tabId, nextHost);
        if (tabHostMap.size > 300) tabHostMap.delete(tabHostMap.keys().next().value);
      }
      tabSafeHistory.set(tabId, nextUrl);
      if (tabSafeHistory.size > 200) {
        tabSafeHistory.delete(tabSafeHistory.keys().next().value);
      }
      return;
    }

    const applyDecision = (settings) => {
      if (!settings) return;
      const host = normalizeHost(nextUrl);
      if (host && (!settings.enabled || isHostInList(host, settings.disabledSites))) return;
      const enabledForCat = threat.category === 'scam'
        ? Boolean(settings.features.scamProtection) && (!host || !isHostInList(host, settings.scamAllowedSites))
        : Boolean(settings.features.malwareProtection) && (!host || !isHostInList(host, settings.malwareAllowedSites));
      if (!enabledForCat) return;
      if (host && isSessionHostAllowedSync(host, threat.category)) return;
      blockTabWithWarning(tabId, nextUrl, threat);
    };

    // Fast synchronous path prevents DNS NXDOMAIN / page paint race
    if (cachedSettings && sessionAllowLoaded) {
      applyDecision(cachedSettings);
      return;
    }

    Promise.all([refreshCachedSettings(), loadSessionAllows()]).then(([settings]) => {
      applyDecision(settings);
    }).catch(() => {});
  };

  if (api.tabs && api.tabs.onCreated) {
    api.tabs.onCreated.addListener((tab) => {
      if (!tab || typeof tab.id !== 'number') return;
      const nextUrl = tab.pendingUrl || tab.url;
      if (nextUrl) evaluateAndMaybeBlockTab(tab.id, nextUrl, typeof tab.openerTabId === 'number' ? tab.openerTabId : null);
    });
  }

  if (api.tabs && api.tabs.onUpdated) {
    api.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      const nextUrl = changeInfo.url || (tab && (tab.pendingUrl || (changeInfo.status === 'loading' && tab.url)));
      if (nextUrl) evaluateAndMaybeBlockTab(tabId, nextUrl, tab && typeof tab.openerTabId === 'number' ? tab.openerTabId : null);
    });
  }

  if (api.tabs && api.tabs.onRemoved) {
    api.tabs.onRemoved.addListener((tabId) => {
      const closedHost = tabHostMap.get(tabId);
      tabSafeHistory.delete(tabId);
      tabHostMap.delete(tabId);
      if (!closedHost || !api.cookies) return;
      const s = cachedSettings;
      if (!s || !s.enabled || !s.features || !s.features.tabCloseCookieClean) return;
      if (isHostInList(closedHost, s.disabledSites)) return;
      if (typeof isSafeBrandHost === 'function' && isSafeBrandHost(closedHost)) return;
      if (/^(?:accounts\.|login\.|auth\.|id\.|banking\.)/i.test(closedHost)) return;

      setTimeout(async () => {
        try {
          const tabs = await api.tabs.query({});
          const stillOpen = (tabs || []).some((t) => t && t.url && normalizeHost(t.url) === closedHost);
          if (stillOpen) return;
          const list = await api.cookies.getAll({ domain: closedHost }).catch(() => []);
          let removed = 0;
          for (const c of list || []) {
            if (!c || !c.name) continue;
            const cDom = String(c.domain || closedHost).replace(/^\./, '');
            const url = `${c.secure ? 'https' : 'http'}://${cDom}${c.path || '/'}`;
            await api.cookies.remove({ url, name: c.name, storeId: c.storeId }).catch(() => {});
            removed++;
          }
          if (removed > 0) {
            pushNetworkLog({
              tabId: null,
              pageHost: closedHost,
              targetUrl: `https://${closedHost}/`,
              targetHost: closedHost,
              type: 'cookies',
              action: 'blocked',
              source: `Tab-Close Cleaner (${removed} cookies)`
            });
          }
        } catch (_) {}
      }, 1500);
    });
  }

  // Real-time Download Guard (cancels & erases risky downloads BEFORE saving/running)
  if (api.downloads && api.downloads.onCreated) {
    api.downloads.onCreated.addListener(async (item) => {
      if (!item || typeof item.id !== 'number') return;
      if (typeof inspectDownloadThreat !== 'function') return;

      const rawUrl = item.finalUrl || item.url || '';
      const referrer = item.referrer || '';
      if (!rawUrl || /^(?:moz|chrome|safari-web)-extension:/i.test(rawUrl)) return;

      const filename = String(item.filename || '').split(/[\\/]/).pop() || '';
      const hit = inspectDownloadThreat(rawUrl, referrer, filename);
      if (!hit) return;

      const settings = cachedSettings || await refreshCachedSettings();
      await loadSessionAllows();
      const targetUrl = /^(?:blob|data):/i.test(rawUrl) && /^https?:/i.test(referrer) ? referrer : rawUrl;
      const host = normalizeHost(targetUrl) || normalizeHost(referrer);

      if (!settings || !settings.enabled || isHostInList(host, settings.disabledSites)) return;
      if (!settings.features.malwareProtection || isHostInList(host, settings.malwareAllowedSites)) return;
      if (host && isSessionHostAllowedSync(host, 'malware')) return;

      // Cancel and remove immediately so no malicious file remains on disk
      await api.downloads.cancel(item.id).catch(() => {});
      if (typeof api.downloads.removeFile === 'function') {
        await api.downloads.removeFile(item.id).catch(() => {});
      }
      await api.downloads.erase({ id: item.id }).catch(() => {});

      queueStatIncrement('malwareBlocked', 1);
      pushNetworkLog({
        pageHost: normalizeHost(referrer || ''),
        targetUrl,
        targetHost: host,
        type: 'download',
        action: 'blocked',
        source: hit.source || 'Download Guard'
      });
      const displayName = filename || rawUrl.split('/').pop().split(/[?#]/)[0] || 'suspicious-file';
      const warnUrl = buildWarningPageUrl(targetUrl, 'malware', hit.source, hit.reason, displayName);
      await api.tabs.create({ url: warnUrl }).catch(() => {});
    });
  }

  const handleMessage = async (request, sender) => {
    if (!sender || (sender.id && api.runtime.id && sender.id !== api.runtime.id)) {
      return { ok: false };
    }
    if (!request || typeof request !== 'object') return { ok: false };

    switch (request.action) {
      case 'wblock:security:checkHosts': {
        const rawList = Array.isArray(request.urls)
          ? request.urls.slice(0, 45)
          : (Array.isArray(request.hosts) ? request.hosts.slice(0, 45) : []);
        const verdicts = {};
        for (const item of rawList) {
          const h = normalizeHost(item);
          if (!h) continue;
          const u = typeof item === 'string' && /^https?:\/\//i.test(item) ? item : `https://${h}/`;
          verdicts[h] = evaluateHostSafety(u, h);
        }
        return { ok: true, verdicts };
      }
      case 'wblock:link:unshorten': {
        return unshortenSafeUrl(request.url);
      }
      case 'wblock:logger:report': {
        const tabId = sender && sender.tab ? sender.tab.id : null;
        const pageHost = normalizeHost(request.pageHost || (sender && sender.tab && sender.tab.url) || '');
        const items = Array.isArray(request.entries) ? request.entries.slice(0, 40) : [];
        for (const it of items) {
          if (!it || !it.targetHost) continue;
          const th = normalizeHost(it.targetHost);
          if (!th) continue;
          const safety = evaluateHostSafety(it.targetUrl || `https://${th}/`, th);
          const action = it.action === 'blocked' || safety.status === 'danger' ? 'blocked' : 'allowed';
          pushNetworkLog({
            tabId,
            pageHost,
            targetUrl: it.targetUrl || `https://${th}/`,
            targetHost: th,
            type: it.type || 'resource',
            action,
            source: it.action === 'blocked' ? (it.source || 'Cosmetic / Shield') : (safety.status === 'danger' ? safety.source : 'Page Request')
          });
        }
        return { ok: true };
      }
      case 'wblock:logger:get': {
        const filterHost = request.pageHost ? normalizeHost(request.pageHost) : '';
        const logs = filterHost
          ? networkLogBuffer.filter((e) => e.pageHost === filterHost || e.targetHost === filterHost)
          : networkLogBuffer;
        return {
          ok: true,
          logs: logs.slice(0, 200),
          dnrDebugSupported: Boolean(api.declarativeNetRequest && api.declarativeNetRequest.onRuleMatchedDebug)
        };
      }
      case 'wblock:logger:clear': {
        networkLogBuffer.length = 0;
        recentLogDedupe.clear();
        return { ok: true };
      }
      case 'wblock:logger:quickRule': {
        const filtersApi = globalThis.WBlockFilters;
        const dom = normalizeHost(request.domain || '');
        if (!filtersApi || !dom) return { ok: false, error: 'Invalid domain' };
        const ruleLine = request.mode === 'allow' ? `@@||${dom}^` : `||${dom}^`;
        const store = await filtersApi.getFilterStore();
        const existingLines = String(store.myFilters || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const oppositeLine = request.mode === 'allow' ? `||${dom}^` : `@@||${dom}^`;
        const filtered = existingLines.filter((l) => l !== oppositeLine);
        if (!filtered.includes(ruleLine)) filtered.push(ruleLine);
        store.myFilters = filtered.join('\n');
        await filtersApi.saveFilterStore(store);
        const syncRes = await syncCustomFilterDnrRules();
        pushNetworkLog({
          pageHost: 'custom-filters',
          targetUrl: `https://${dom}/`,
          targetHost: dom,
          type: 'rule',
          action: request.mode === 'allow' ? 'allowed' : 'blocked',
          source: `Quick Rule (${ruleLine})`
        });
        return { ok: true, ruleLine, activeRules: syncRes ? syncRes.activeRules : 0 };
      }
      case 'wblock:security:isSessionAllowed': {
        const allowed = await isSessionHostAllowed(request.host, request.category);
        return { ok: true, allowed };
      }
      case 'wblock:security:blockTab': {
        const tabId = sender && sender.tab ? sender.tab.id : undefined;
        if (typeof tabId !== 'number') return { ok: false, blocked: false };
        const blocked = await blockTabWithWarning(tabId, request.url, {
          category: request.category,
          source: request.source,
          reason: request.reason
        });
        return { ok: true, blocked };
      }
      case 'wblock:security:testWarning': {
        const cat = request.category === 'scam' ? 'scam' : 'malware';
        const testUrl = cat === 'scam'
          ? 'https://scam.testing.dueblocker.local/#dueblocker-test-scam'
          : 'https://malware.testing.dueblocker.local/#dueblocker-test-malware';
        const threat = typeof inspectUrlThreat === 'function' ? inspectUrlThreat(testUrl) : null;
        if (!threat) return { ok: false };
        const warnUrl = buildWarningPageUrl(testUrl, threat.category, threat.source, threat.reason);
        await api.tabs.create({ url: warnUrl }).catch(() => {});
        return { ok: true };
      }
      case 'wblock:security:allowSession': {
        await loadSessionAllows();
        const host = normalizeHost(request.host);
        if (host) {
          const set = request.category === 'scam' ? sessionAllowCache.scam : sessionAllowCache.malware;
          set.add(host);
          await persistSessionAllows();
          await syncBrowserRules(true);
        }
        return { ok: true };
      }
      case 'wblock:security:goBack': {
        const tabId = sender && sender.tab ? sender.tab.id : undefined;
        if (typeof tabId === 'number') {
          const prevSafe = tabSafeHistory.get(tabId);
          if (prevSafe && /^https?:\/\//i.test(prevSafe)) {
            await api.tabs.update(tabId, { url: prevSafe }).catch(() => {});
          } else {
            await api.tabs.update(tabId, { url: 'about:blank' }).catch(() => {});
          }
        }
        return { ok: true };
      }
      case 'wblock:noAutoplay:injectGate': {
        const tabId = sender && sender.tab ? sender.tab.id : undefined;
        const frameId = sender && typeof sender.frameId === 'number' ? sender.frameId : 0;
        return injectNoAutoplayGate(tabId, frameId, request.token);
      }
      case 'wblock:sponsorblock:get': {
        const segments = await fetchSponsorBlockSegments(request.videoId, request.categories);
        return { ok: true, segments };
      }
      case 'wblock:dearrow:getBatch': {
        const branding = await fetchDeArrowBatch(request.videoIds);
        return { ok: true, branding };
      }
      case 'wblock:ryd:get': {
        const data = await fetchRydVotes(request.videoId);
        return { ok: Boolean(data), data };
      }
      case 'wblock:bpc:fetch': {
        if (isStoreEdition) return { ok: false, error: 'Unavailable in Store Edition' };
        return fetchBpcUrl(request.url, request.options);
      }
      case 'wblock:filters:sync': {
        const res = await syncCustomFilterDnrRules(Boolean(request && request.force));
        return { ok: true, activeRules: res ? res.activeRules : 0 };
      }
      case 'wblock:filters:fetchUrl': {
        return fetchSafeFilterListUrl(request.url);
      }
      case 'wblock:stat': {
        queueStatIncrement(request.key, request.delta || 1);
        return { ok: true };
      }
      case 'wblock:popunder:blocked': {
        const senderTabId = sender && sender.tab && typeof sender.tab.id === 'number' ? sender.tab.id : null;
        const openerHost = normalizeHost((sender && sender.tab && sender.tab.url) || request.pageHost || '');
        const autoLearned = await recordBlockedRedirect(request.url || '', openerHost, senderTabId, false);
        return { ok: true, autoLearned };
      }
      case 'wblock:syncRules': {
        await syncBrowserRules();
        maybeAutoSyncThreatFeeds();
        return { ok: true };
      }
      case 'wblock:gm:xhr': {
        if (isStoreEdition) return { ok: false, error: 'Unavailable in Store Edition' };
        return fetchGmXhr(request);
      }
      case 'wblock:userscripts:sync': {
        if (isStoreEdition) return { ok: false, error: 'Unavailable in Store Edition' };
        const res = await syncImportedUserscripts();
        return { ok: true, ...res };
      }
      case 'wblock:userscripts:status': {
        if (isStoreEdition) {
          return { ok: true, supported: false, granted: false, registeredCount: 0 };
        }
        const hasPerm = api.permissions && typeof api.permissions.contains === 'function'
          ? await api.permissions.contains({ permissions: ['userScripts'] }).catch(() => false)
          : Boolean(api.userScripts);
        const registered = (hasPerm && api.userScripts && typeof api.userScripts.getScripts === 'function')
          ? await api.userScripts.getScripts().catch(() => [])
          : [];
        return {
          ok: true,
          supported: Boolean(api.userScripts || (api.permissions && api.permissions.request)),
          granted: Boolean(hasPerm),
          registeredCount: registered.filter((s) => s && String(s.id || '').startsWith('dueblocker-us-')).length
        };
      }
      case 'wblock:learn:get': {
        if (!learner) return { ok: false };
        await refreshCachedLearning();
        return { ok: true, learning: cachedLearning };
      }
      case 'wblock:learn:signal': {
        if (!learner) return { ok: false };
        const settings = cachedSettings || await getSettings();
        if (settings && settings.features && settings.features.adaptiveLearning === false) {
          return { ok: true, skipped: true };
        }
        const host = normalizeHost(request.host);
        if (!host || host.endsWith('.dueblocker.local')) return { ok: false };
        const prevSig = buildLearnedThreatsSig(cachedLearning);
        const updated = await mutateLearning((learning) => {
          learner.recordHostSignal(learning, host, {
            riskDelta: Number(request.riskDelta || 0),
            trustDelta: Number(request.trustDelta || 0),
            signal: request.signal || '',
            category: request.category || '',
            reason: request.reason || '',
            countVisit: Boolean(request.countVisit)
          });
          return learning;
        });
        await syncLearnedRulesState(updated, prevSig);
        return { ok: true, learning: updated };
      }
      case 'wblock:learn:adSelector': {
        if (!learner) return { ok: false };
        const settings = cachedSettings || await getSettings();
        if (settings && settings.features && settings.features.adaptiveLearning === false) {
          return { ok: true, skipped: true };
        }
        const host = normalizeHost(request.host);
        if (!host || host.endsWith('.dueblocker.local')) return { ok: false };
        const rawList = Array.isArray(request.selectors)
          ? request.selectors
          : (request.selector ? [request.selector] : []);
        const validSelectors = rawList
          .map((s) => String(s || '').trim())
          .filter((s) => s && s.length <= 180 && !/[{}/*;:\r\n\\]/.test(s));
        if (validSelectors.length === 0) return { ok: false };

        const updated = await mutateLearning((learning) => {
          const existing = Array.isArray(learning.learnedAdRules[host]) ? [...learning.learnedAdRules[host]] : [];
          for (const sel of validSelectors) {
            if (!existing.includes(sel) && existing.length < learner.MAX_SELECTORS_PER_HOST) {
              existing.push(sel);
            }
          }
          learning.learnedAdRules[host] = existing;
          const adHosts = Object.keys(learning.learnedAdRules);
          if (adHosts.length > 120) {
            delete learning.learnedAdRules[adHosts[0]];
          }
          return learning;
        });
        await syncLearnedRulesState(updated, null);
        return { ok: true, learning: updated };
      }
      case 'wblock:learn:syncFeeds': {
        const result = await syncCommunityThreatReports(Boolean(request.force));
        return { ok: Boolean(result && result.synced), result, learning: cachedLearning };
      }
      case 'wblock:learn:clearSite': {
        if (!learner) return { ok: false };
        const host = normalizeHost(request.host);
        if (!host) return { ok: false };
        const prevSig = buildLearnedThreatsSig(cachedLearning);
        const updated = await mutateLearning((learning) => {
          delete learning.reputation[host];
          delete learning.learnedThreats[host];
          delete learning.learnedAdRules[host];
          return learning;
        });
        await syncLearnedRulesState(updated, prevSig);
        return { ok: true, learning: updated };
      }
      case 'wblock:learn:clearAll': {
        if (!learner) return { ok: false };
        const prevSig = buildLearnedThreatsSig(cachedLearning);
        const updated = await mutateLearning((learning) => {
          learning.reputation = {};
          learning.learnedThreats = {};
          learning.learnedAdRules = {};
          if (request.includeFeeds) {
            learning.syncedFeeds = { malware: [], scam: [], malwareCount: 0, scamCount: 0, lastSyncAt: 0 };
            cachedBgFeeds = { malware: [], scam: [], lastSyncAt: 0 };
            api.storage.local.remove(BG_FEEDS_KEY).catch(() => {});
          }
          return learning;
        });
        await syncLearnedRulesState(updated, prevSig);
        return { ok: true, learning: updated };
      }
      default:
        return { ok: false };
    }
  };

  api.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || typeof request !== 'object' || typeof request.action !== 'string' || !request.action.startsWith('wblock:')) {
      return false;
    }
    Promise.resolve()
      .then(() => handleMessage(request, sender))
      .then(sendResponse, (err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err) }));
    return true;
  });

  // Initial sync on worker/script start
  setupContextMenu();
  syncBrowserRules();
  syncCustomFilterDnrRules();
  if (!isStoreEdition) syncImportedUserscripts();
  maybeAutoSyncThreatFeeds();

  // In Chromium MV3 service worker, load full BPC v4.4.9.2 background after DueBlocker handlers register
  if (!isStoreEdition && typeof importScripts === 'function' && !globalThis.__wblockBpcBgLoaded) {
    globalThis.__wblockBpcBgLoaded = true;
    importScripts('bpc/background.js');
  }
})();
