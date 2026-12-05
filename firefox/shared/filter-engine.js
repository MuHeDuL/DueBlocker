(function (root) {
  'use strict';

  const cfg = root.WBlockConfig;
  const api = (cfg && cfg.api) || (typeof browser !== 'undefined' ? browser : chrome);
  const FILTERS_STORAGE_KEY = 'dueblockerCustomFiltersV1';
  const COSMETIC_CACHE_KEY = 'dueblockerCosmeticCacheV1';
  const CUSTOM_DNR_START_ID = 10000;
  const CUSTOM_DNR_MAX_RULES = 4500;

  const DEFAULT_FILTER_STORE = {
    lists: [],
    myFilters: ''
  };

  const RESOURCE_TYPE_MAP = {
    script: 'script',
    image: 'image',
    stylesheet: 'stylesheet',
    css: 'stylesheet',
    xmlhttprequest: 'xmlhttprequest',
    xhr: 'xmlhttprequest',
    subdocument: 'sub_frame',
    frame: 'sub_frame',
    font: 'font',
    media: 'media',
    websocket: 'websocket',
    ping: 'ping',
    other: 'other',
    document: 'main_frame',
    main_frame: 'main_frame'
  };

  const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

  const normalizeDomain = (d) => {
    return String(d || '')
      .trim()
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/\.+$/, '');
  };

  const isAscii = (str) => /^[\x20-\x7E]+$/.test(str);

  const parseNetworkRule = (line, isException) => {
    let body = isException ? line.slice(2).trim() : line.trim();
    if (!body) return null;

    // Split optional $options
    let optionsPart = '';
    const dollarIdx = body.lastIndexOf('$');
    if (dollarIdx > 0) {
      const candidate = body.slice(dollarIdx + 1);
      // Only treat as options if it looks like filter options (no slashes)
      if (candidate && !candidate.includes('/')) {
        optionsPart = candidate;
        body = body.slice(0, dollarIdx);
      }
    }

    // Skip regex rules /.../ for DNR safety unless simple
    if (body.startsWith('/') && body.endsWith('/') && body.length > 2) {
      return null;
    }

    if (!body || !isAscii(body)) return null;

    // Parse options
    let domainType = null;
    const resourceTypes = [];
    const excludedResourceTypes = [];
    const initiatorDomains = [];
    const excludedInitiatorDomains = [];

    if (optionsPart) {
      const tokens = optionsPart.split(',').map((t) => t.trim()).filter(Boolean);
      for (const tok of tokens) {
        const lower = tok.toLowerCase();
        if (lower === 'third-party' || lower === '3p') {
          domainType = 'thirdParty';
        } else if (lower === '~third-party' || lower === 'first-party' || lower === '1p') {
          domainType = 'firstParty';
        } else if (lower.startsWith('domain=')) {
          const doms = tok.slice(7).split('|').map((x) => x.trim()).filter(Boolean);
          for (const d of doms) {
            if (d.startsWith('~')) {
              const clean = normalizeDomain(d.slice(1));
              if (DOMAIN_RE.test(clean)) excludedInitiatorDomains.push(clean);
            } else {
              const clean = normalizeDomain(d);
              if (DOMAIN_RE.test(clean)) initiatorDomains.push(clean);
            }
          }
        } else if (lower.startsWith('~') && RESOURCE_TYPE_MAP[lower.slice(1)]) {
          excludedResourceTypes.push(RESOURCE_TYPE_MAP[lower.slice(1)]);
        } else if (RESOURCE_TYPE_MAP[lower]) {
          resourceTypes.push(RESOURCE_TYPE_MAP[lower]);
        }
        // Ignore unsupported modifiers like important, badfilter, redirect, csp, etc.
      }
    }

    const condition = { urlFilter: body };
    if (domainType) condition.domainType = domainType;
    if (resourceTypes.length > 0) {
      condition.resourceTypes = [...new Set(resourceTypes)];
    } else if (excludedResourceTypes.length > 0) {
      condition.excludedResourceTypes = [...new Set(excludedResourceTypes)];
    } else if (!isException) {
      condition.excludedResourceTypes = ['main_frame'];
    }
    if (initiatorDomains.length > 0) condition.initiatorDomains = [...new Set(initiatorDomains)];
    if (excludedInitiatorDomains.length > 0) condition.excludedInitiatorDomains = [...new Set(excludedInitiatorDomains)];

    return {
      isException,
      key: `${isException ? '@@' : ''}${body}$${optionsPart.toLowerCase()}`,
      action: { type: isException ? 'allow' : 'block' },
      priority: isException ? 20 : 5,
      condition
    };
  };

  const parseFilterText = (rawText) => {
    const networkBlock = [];
    const networkAllow = [];
    const globalCosmetic = [];
    const domainCosmetic = Object.create(null); // domain -> Set(selector)
    const domainCosmeticExclude = Object.create(null); // domain -> Set(selector)
    const seenNetwork = new Set();

    let totalLines = 0;
    let ignored = 0;

    const lines = String(rawText || '').split(/\r?\n/);
    for (let raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      totalLines++;

      // Comments and metadata headers
      if (line.startsWith('!') || line.startsWith('[Adblock')) {
        continue;
      }

      // Cosmetic exception: domain#@#selector
      const excCosmIdx = line.indexOf('#@#');
      if (excCosmIdx !== -1 && !line.startsWith('# ')) {
        const domainsPart = line.slice(0, excCosmIdx).trim();
        const selector = line.slice(excCosmIdx + 3).trim();
        if (selector && !selector.startsWith('^') && !selector.includes(':has-text(') && !selector.includes('+js(')) {
          if (!domainsPart) {
            // Global exception not commonly needed, ignore safely
          } else {
            for (const d of domainsPart.split(',')) {
              const clean = normalizeDomain(d.replace(/^~/, ''));
              if (clean) {
                if (!domainCosmeticExclude[clean]) domainCosmeticExclude[clean] = new Set();
                domainCosmeticExclude[clean].add(selector);
              }
            }
          }
          continue;
        }
        ignored++;
        continue;
      }

      // Cosmetic hiding: ##selector or domain1,domain2##selector
      const cosmIdx = line.indexOf('##');
      if (cosmIdx !== -1 && !line.startsWith('# ')) {
        const domainsPart = line.slice(0, cosmIdx).trim();
        const selector = line.slice(cosmIdx + 2).trim();
        // Skip uBO procedural/scriptlet syntax (+js, :has-text, :upward, :style, ^script)
        if (
          !selector ||
          selector.startsWith('+js(') ||
          selector.startsWith('^') ||
          /:(?:has-text|matches-css|upward|xpath|min-text-length|style|remove|watch-attr)\(/i.test(selector)
        ) {
          ignored++;
          continue;
        }
        if (!domainsPart) {
          globalCosmetic.push(selector);
        } else {
          const domTokens = domainsPart.split(',').map((s) => s.trim()).filter(Boolean);
          const includes = domTokens.filter((d) => !d.startsWith('~'));
          const excludes = domTokens.filter((d) => d.startsWith('~'));
          if (includes.length === 0 && excludes.length > 0) {
            globalCosmetic.push(selector);
            for (const ex of excludes) {
              const clean = normalizeDomain(ex.slice(1));
              if (clean) {
                if (!domainCosmeticExclude[clean]) domainCosmeticExclude[clean] = new Set();
                domainCosmeticExclude[clean].add(selector);
              }
            }
          } else {
            for (const inc of includes) {
              const clean = normalizeDomain(inc);
              if (clean) {
                if (!domainCosmetic[clean]) domainCosmetic[clean] = new Set();
                domainCosmetic[clean].add(selector);
              }
            }
          }
        }
        continue;
      }

      // Skip hash comments (hosts-file comments)
      if (line.startsWith('#')) {
        continue;
      }

      // Strip inline hosts comment
      const cleanedLine = line.replace(/\s+#.*$/, '').trim();
      if (!cleanedLine) continue;

      // Hosts file format: 0.0.0.0 example.com or 127.0.0.1 example.com
      const hostsMatch = cleanedLine.match(/^(?:0\.0\.0\.0|127\.0\.0\.1|::1?)\s+([^\s]+)$/);
      if (hostsMatch) {
        const host = normalizeDomain(hostsMatch[1]);
        if (host && host !== 'localhost' && host !== 'localhost.localdomain' && DOMAIN_RE.test(host)) {
          const rule = parseNetworkRule(`||${host}^`, false);
          if (rule && !seenNetwork.has(rule.key)) {
            seenNetwork.add(rule.key);
            networkBlock.push(rule);
          }
          continue;
        }
        ignored++;
        continue;
      }

      // Plain domain per line
      if (DOMAIN_RE.test(cleanedLine)) {
        const host = normalizeDomain(cleanedLine);
        const rule = parseNetworkRule(`||${host}^`, false);
        if (rule && !seenNetwork.has(rule.key)) {
          seenNetwork.add(rule.key);
          networkBlock.push(rule);
        }
        continue;
      }

      // Network exception rule: @@...
      if (cleanedLine.startsWith('@@')) {
        const rule = parseNetworkRule(cleanedLine, true);
        if (rule && !seenNetwork.has(rule.key)) {
          seenNetwork.add(rule.key);
          networkAllow.push(rule);
        } else {
          ignored++;
        }
        continue;
      }

      // Standard ABP/uBO network block rule
      const rule = parseNetworkRule(cleanedLine, false);
      if (rule && !seenNetwork.has(rule.key)) {
        seenNetwork.add(rule.key);
        networkBlock.push(rule);
      } else {
        ignored++;
      }
    }

    const domainCosmeticObj = {};
    let domainCosmeticCount = 0;
    for (const [dom, set] of Object.entries(domainCosmetic)) {
      domainCosmeticObj[dom] = Array.from(set);
      domainCosmeticCount += domainCosmeticObj[dom].length;
    }

    const domainExcludeObj = {};
    let cosmeticExceptionCount = 0;
    for (const [dom, set] of Object.entries(domainCosmeticExclude)) {
      domainExcludeObj[dom] = Array.from(set);
      cosmeticExceptionCount += domainExcludeObj[dom].length;
    }

    const uniqueGlobalCosmetic = [...new Set(globalCosmetic)];

    return {
      networkBlock,
      networkAllow,
      globalCosmetic: uniqueGlobalCosmetic,
      domainCosmetic: domainCosmeticObj,
      domainCosmeticExclude: domainExcludeObj,
      stats: {
        totalLines,
        networkBlock: networkBlock.length,
        networkAllow: networkAllow.length,
        cosmetic: uniqueGlobalCosmetic.length + domainCosmeticCount,
        cosmeticException: cosmeticExceptionCount,
        ignored
      }
    };
  };

  const getFilterStore = async () => {
    try {
      const data = await api.storage.local.get(FILTERS_STORAGE_KEY);
      const raw = data && data[FILTERS_STORAGE_KEY];
      if (raw && typeof raw === 'object') {
        return {
          lists: Array.isArray(raw.lists) ? raw.lists : [],
          myFilters: typeof raw.myFilters === 'string' ? raw.myFilters : ''
        };
      }
    } catch (_) {}
    return { lists: [], myFilters: '' };
  };

  const saveFilterStore = async (store) => {
    const clean = {
      lists: Array.isArray(store && store.lists) ? store.lists : [],
      myFilters: typeof (store && store.myFilters) === 'string' ? store.myFilters : ''
    };
    await api.storage.local.set({ [FILTERS_STORAGE_KEY]: clean });
    return clean;
  };

  const saveCosmeticCache = async (compiled) => {
    const cache = compiled ? {
      globalCosmetic: Array.isArray(compiled.globalCosmetic) ? compiled.globalCosmetic : [],
      domainCosmetic: compiled.domainCosmetic || {},
      domainCosmeticExclude: compiled.domainCosmeticExclude || {}
    } : { globalCosmetic: [], domainCosmetic: {}, domainCosmeticExclude: {} };
    await api.storage.local.set({ [COSMETIC_CACHE_KEY]: cache }).catch(() => {});
    return cache;
  };

  const getCosmeticCache = async () => {
    try {
      const data = await api.storage.local.get(COSMETIC_CACHE_KEY);
      const raw = data && data[COSMETIC_CACHE_KEY];
      if (raw && typeof raw === 'object' && Array.isArray(raw.globalCosmetic)) {
        return raw;
      }
    } catch (_) {}
    return null;
  };

  const compileAllEnabledFilters = (store) => {
    const chunks = [];
    if (store && Array.isArray(store.lists)) {
      for (const list of store.lists) {
        if (list && list.enabled !== false && typeof list.rawText === 'string' && list.rawText.trim()) {
          chunks.push(list.rawText);
        }
      }
    }
    if (store && typeof store.myFilters === 'string' && store.myFilters.trim()) {
      chunks.push(store.myFilters);
    }
    return parseFilterText(chunks.join('\n'));
  };

  const getCosmeticCssForHost = (compiled, rawHost) => {
    if (!compiled) return '';
    const host = normalizeDomain(rawHost);
    if (!host) return '';

    const excluded = new Set();
    const parts = host.split('.');
    const suffixes = [];
    for (let i = 0; i < parts.length - 1; i++) {
      suffixes.push(parts.slice(i).join('.'));
    }

    for (const suf of suffixes) {
      const exList = compiled.domainCosmeticExclude && compiled.domainCosmeticExclude[suf];
      if (Array.isArray(exList)) {
        for (const sel of exList) excluded.add(sel);
      }
    }

    const selectors = [];
    const seen = new Set();
    const addSel = (sel) => {
      if (!sel || excluded.has(sel) || seen.has(sel)) return;
      seen.add(sel);
      selectors.push(sel);
    };

    if (Array.isArray(compiled.globalCosmetic)) {
      for (const sel of compiled.globalCosmetic) addSel(sel);
    }
    for (const suf of suffixes) {
      const domList = compiled.domainCosmetic && compiled.domainCosmetic[suf];
      if (Array.isArray(domList)) {
        for (const sel of domList) addSel(sel);
      }
    }

    if (selectors.length === 0) return '';
    // Chunk CSS rules so one invalid selector doesn't break the whole stylesheet
    const cssBlocks = [];
    const CHUNK = 40;
    for (let i = 0; i < selectors.length; i += CHUNK) {
      cssBlocks.push(`${selectors.slice(i, i + CHUNK).join(',\n')} { display: none !important; }`);
    }
    return cssBlocks.join('\n');
  };

  const YT_SAFE_INITIATORS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];
  const YT_STALL_RISK_RE = /(?:doubleclick|googlesyndication|googleadservices|adservice\.google|2mdn|googleapis\.com|google-analytics|googletagmanager|youtube\.com|pagead)/i;

  const buildDnrRulesFromCompiled = (compiled, excludedDomains = []) => {
    if (!compiled) return [];
    const rules = [];
    let nextId = CUSTOM_DNR_START_ID;
    const maxId = CUSTOM_DNR_START_ID + CUSTOM_DNR_MAX_RULES;

    const pushRule = (r) => {
      if (nextId >= maxId) return;
      const cond = { ...r.condition };
      if (!r.isException) {
        const mergedEx = new Set([...(cond.excludedInitiatorDomains || []), ...excludedDomains]);
        const uf = cond.urlFilter || '';
        if (YT_STALL_RISK_RE.test(uf)) {
          for (const d of YT_SAFE_INITIATORS) mergedEx.add(d);
        }
        if (mergedEx.size > 0) {
          cond.excludedInitiatorDomains = Array.from(mergedEx);
        }
      }
      rules.push({
        id: nextId++,
        priority: r.priority,
        action: r.action,
        condition: cond
      });
    };

    // Prioritize exception rules first so allowlists are never truncated
    for (const r of compiled.networkAllow || []) pushRule(r);
    for (const r of compiled.networkBlock || []) pushRule(r);
    return rules;
  };

  root.WBlockFilters = {
    FILTERS_STORAGE_KEY,
    COSMETIC_CACHE_KEY,
    CUSTOM_DNR_START_ID,
    CUSTOM_DNR_MAX_RULES,
    DEFAULT_FILTER_STORE,
    parseFilterText,
    getFilterStore,
    saveFilterStore,
    saveCosmeticCache,
    getCosmeticCache,
    compileAllEnabledFilters,
    getCosmeticCssForHost,
    buildDnrRulesFromCompiled
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
