(function (root) {
  'use strict';

  const api = typeof browser !== 'undefined' ? browser : chrome;
  const LEARNING_KEY = 'dueblockerLearningV1';
  const MAX_REPUTATION_SITES = 300;
  const MAX_SELECTORS_PER_HOST = 12;
  const MAX_AD_HOSTS = 120;
  const MAX_LEARNED_THREATS = 60;
  const MAX_SYNC_HOSTS = 2000;

  const DEFAULT_LEARNING = {
    reputation: {},       // host -> { host, trustScore, riskScore, visits, signals: [], verdict, lastSeen }
    learnedThreats: {},   // host -> { host, category, reason, learnedAt }
    learnedAdRules: {},   // host -> [selector, ...]
    syncedFeeds: {
      lastSyncAt: 0,
      malware: [],
      scam: [],
      status: 'Never synced'
    }
  };

  const normalizeHost = (value) => {
    if (!value || typeof value !== 'string') return '';
    try {
      const h = value.includes('://') ? new URL(value).hostname : value;
      return h.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    } catch (_) {
      return '';
    }
  };

  const mergeLearning = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const sf = src.syncedFeeds && typeof src.syncedFeeds === 'object' ? src.syncedFeeds : {};
    return {
      reputation: src.reputation && typeof src.reputation === 'object' ? { ...src.reputation } : {},
      learnedThreats: src.learnedThreats && typeof src.learnedThreats === 'object' ? { ...src.learnedThreats } : {},
      learnedAdRules: src.learnedAdRules && typeof src.learnedAdRules === 'object' ? { ...src.learnedAdRules } : {},
      syncedFeeds: {
        lastSyncAt: Number(sf.lastSyncAt || 0),
        malware: Array.isArray(sf.malware) ? sf.malware.slice(0, MAX_SYNC_HOSTS) : [],
        scam: Array.isArray(sf.scam) ? sf.scam.slice(0, MAX_SYNC_HOSTS) : [],
        status: typeof sf.status === 'string' ? sf.status : DEFAULT_LEARNING.syncedFeeds.status
      }
    };
  };

  const getLearning = async () => {
    try {
      const res = await api.storage.local.get(LEARNING_KEY);
      return mergeLearning(res && res[LEARNING_KEY]);
    } catch (_) {
      return mergeLearning(null);
    }
  };

  const saveLearning = async (next) => {
    const merged = mergeLearning(next);
    // Enforce bounded LRU on reputation map
    const repEntries = Object.entries(merged.reputation);
    if (repEntries.length > MAX_REPUTATION_SITES) {
      repEntries.sort((a, b) => Number((b[1] && b[1].lastSeen) || 0) - Number((a[1] && a[1].lastSeen) || 0));
      merged.reputation = Object.fromEntries(repEntries.slice(0, MAX_REPUTATION_SITES));
    }
    const threatEntries = Object.entries(merged.learnedThreats);
    if (threatEntries.length > MAX_LEARNED_THREATS) {
      threatEntries.sort((a, b) => Number((b[1] && b[1].learnedAt) || 0) - Number((a[1] && a[1].learnedAt) || 0));
      merged.learnedThreats = Object.fromEntries(threatEntries.slice(0, MAX_LEARNED_THREATS));
    }
    const adEntries = Object.entries(merged.learnedAdRules);
    if (adEntries.length > MAX_AD_HOSTS) {
      merged.learnedAdRules = Object.fromEntries(adEntries.slice(-MAX_AD_HOSTS));
    }
    await api.storage.local.set({ [LEARNING_KEY]: merged }).catch(() => {});
    return merged;
  };

  const computeVerdict = (entry) => {
    if (!entry) return 'neutral';
    if (entry.riskScore >= 75) return 'blocked';
    if (entry.riskScore >= 30) return 'caution';
    if (entry.trustScore >= 4 && entry.riskScore === 0) return 'trusted';
    return 'neutral';
  };

  const recordHostSignal = (learning, rawHost, opts = {}) => {
    const host = normalizeHost(rawHost);
    if (!host) return { learning, promotedThreat: null };

    const deltaRisk = Number(opts.riskDelta || 0);
    const deltaTrust = Number(opts.trustDelta || 0);
    const signal = typeof opts.signal === 'string' ? opts.signal.trim() : '';
    const category = opts.category === 'scam' ? 'scam' : 'malware';
    const reason = typeof opts.reason === 'string' ? opts.reason.trim() : '';

    const prev = learning.reputation[host] || {
      host,
      trustScore: 0,
      riskScore: 0,
      visits: 0,
      signals: [],
      verdict: 'neutral',
      lastSeen: 0
    };

    const nextSignals = Array.isArray(prev.signals) ? [...prev.signals] : [];
    if (signal && !nextSignals.includes(signal)) {
      nextSignals.push(signal);
      if (nextSignals.length > 8) nextSignals.shift();
    }

    const nextEntry = {
      host,
      trustScore: Math.max(0, Math.min(20, (Number(prev.trustScore) || 0) + deltaTrust - (deltaRisk > 0 ? 2 : 0))),
      riskScore: Math.max(0, Math.min(200, (Number(prev.riskScore) || 0) + deltaRisk)),
      visits: (Number(prev.visits) || 0) + (opts.countVisit ? 1 : 0),
      signals: nextSignals,
      verdict: 'neutral',
      lastSeen: Date.now()
    };
    nextEntry.verdict = computeVerdict(nextEntry);
    learning.reputation[host] = nextEntry;

    let promotedThreat = null;
    if (nextEntry.verdict === 'blocked' && !learning.learnedThreats[host]) {
      promotedThreat = {
        host,
        category,
        reason: reason || `Auto-learned repeat threat (${nextSignals.join(', ') || 'suspicious behavior'})`,
        learnedAt: Date.now()
      };
      learning.learnedThreats[host] = promotedThreat;
    }

    return { learning, promotedThreat };
  };

  // Strict check so self-learned CSS selectors never grab generic layout/hash classes
  const GENERIC_CLASS_RE = /^(?:flex|grid|row|col|card|box|container|wrapper|inner|outer|main|content|header|footer|nav|sidebar|section|block|item|list|title|text|btn|button|link|icon|image|img|hidden|active|open|close|show|hide|sticky|fixed|relative|absolute|dark|light|lrv-u-|u-|wp-|css-[a-z0-9]+|[a-f0-9]{6,})$/i;

  const extractSafeAdSelector = (el) => {
    if (!el || el.nodeType !== 1) return '';
    if (el.matches('main, article, header, nav, footer, section, body, html')) return '';
    if (el.querySelector('main, article, header, nav, footer, h1, h2, h3, p, form, input')) return '';

    if (el.id && /^[a-zA-Z][a-zA-Z0-9_-]{3,48}$/.test(el.id) && !/\d{4,}|[a-f0-9]{8,}/i.test(el.id)) {
      return `#${el.id}`;
    }

    for (const attr of ['data-ad-slot', 'data-ad-unit', 'data-ad-name', 'data-testid']) {
      const val = el.getAttribute(attr);
      if (val && /^[a-zA-Z0-9_-]{3,40}$/.test(val) && /ad|sponsor|promo|banner/i.test(`${attr} ${val}`)) {
        return `[${attr}="${val}"]`;
      }
    }

    for (const cls of Array.from(el.classList || [])) {
      if (cls.length < 5 || cls.length > 42) continue;
      if (!/^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(cls)) continue;
      if (GENERIC_CLASS_RE.test(cls)) continue;
      if (/(?:ad|sponsor|promo|banner|taboola|outbrain|dfp|slot|billboard)/i.test(cls) && !/[0-9]{4,}/.test(cls)) {
        return `.${cls}`;
      }
    }
    return '';
  };

  root.WBlockLearningEngine = {
    LEARNING_KEY,
    MAX_SELECTORS_PER_HOST,
    DEFAULT_LEARNING,
    getLearning,
    saveLearning,
    mergeLearning,
    recordHostSignal,
    extractSafeAdSelector
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
