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

    if (!body || body.length > 512 || !isAscii(body) || /[\s<>"{}\\`]/.test(body)) return null;

    // Require meaningful literal content in urlFilter so wildcard-only rules never block all sites/videos
    const literal = body.replace(/[*^|]/g, '');
    if (literal.length < 3 || /^https?:?\/?\/?$/i.test(literal)) return null;

    // Parse options with strict allowlist (never turn response/scriptlet modifiers into DNR block rules)
    let domainType = null;
    let hasDomainOpt = false;
    let hasPositiveDomain = false;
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
        } else if (lower === 'important' || lower === 'match-case' || lower === '~match-case') {
          // Safe priority/case hints
        } else if (lower.startsWith('domain=')) {
          hasDomainOpt = true;
          const doms = tok.slice(7).split('|').map((x) => x.trim()).filter(Boolean);
          for (const d of doms) {
            if (d.startsWith('~')) {
              const clean = normalizeDomain(d.slice(1));
              if (DOMAIN_RE.test(clean)) excludedInitiatorDomains.push(clean);
            } else {
              hasPositiveDomain = true;
              const clean = normalizeDomain(d);
              if (DOMAIN_RE.test(clean)) initiatorDomains.push(clean);
            }
          }
        } else if (lower.startsWith('~') && RESOURCE_TYPE_MAP[lower.slice(1)]) {
          excludedResourceTypes.push(RESOURCE_TYPE_MAP[lower.slice(1)]);
        } else if (RESOURCE_TYPE_MAP[lower]) {
          resourceTypes.push(RESOURCE_TYPE_MAP[lower]);
        } else {
          // Reject unknown/response-modifying options (e.g. $hls=, $jsonprune=, $replace=, $redirect=, $csp=, $badfilter)
          return null;
        }
      }
    }

    // Never turn a domain-scoped rule into a global rule if domain parsing yielded nothing
    if (hasDomainOpt && hasPositiveDomain && initiatorDomains.length === 0) return null;
    if (hasDomainOpt && initiatorDomains.length === 0 && excludedInitiatorDomains.length === 0) return null;
    if (!isException && initiatorDomains.length === 0 && !literal.includes('.') && !literal.includes('/') && literal.length < 6) {
      return null;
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

  const createFilterParser = (options = {}) => {
    const networkBlock = [];
    const networkAllow = [];
    const globalCosmetic = [];
    const globalCosmeticSeen = new Set();
    const domainCosmetic = Object.create(null); // domain -> Set(selector)
    const domainCosmeticExclude = Object.create(null); // domain -> Set(selector)
    const seenNetwork = new Set();

    const statsOnly = Boolean(options.statsOnly);
    const maxNetworkRules = Number.isFinite(options.maxNetworkRules) ? options.maxNetworkRules : Infinity;
    const maxExceptions = Number.isFinite(options.maxExceptions) ? options.maxExceptions : Infinity;
    const maxGlobalCosmetic = Number.isFinite(options.maxGlobalCosmetic) ? options.maxGlobalCosmetic : Infinity;
    const maxDomainCosmetic = Number.isFinite(options.maxDomainCosmetic) ? options.maxDomainCosmetic : Infinity;

    let totalLines = 0;
    let ignored = 0;
    let netBlockCount = 0;
    let netAllowCount = 0;
    let domainCosmeticCount = 0;
    let cosmeticExceptionCount = 0;

    const processLine = (raw) => {
      const line = raw.trim();
      if (!line) return;
      totalLines++;

      // Comments and metadata headers
      if (line.startsWith('!') || line.startsWith('[Adblock')) {
        return;
      }

      const blockCapReached = !statsOnly && networkBlock.length >= maxNetworkRules;
      const allowCapReached = !statsOnly && networkAllow.length >= maxExceptions;
      const cosmeticCapReached = !statsOnly && globalCosmeticSeen.size >= maxGlobalCosmetic && domainCosmeticCount >= maxDomainCosmetic;

      // Cosmetic exception: domain#@#selector
      const excCosmIdx = line.indexOf('#@#');
      if (excCosmIdx !== -1 && !line.startsWith('# ')) {
        if (cosmeticCapReached) return;
        const domainsPart = line.slice(0, excCosmIdx).trim();
        const selector = line.slice(excCosmIdx + 3).trim();
        if (selector && !selector.startsWith('^') && !selector.includes(':has-text(') && !selector.includes('+js(')) {
          if (domainsPart) {
            for (const d of domainsPart.split(',')) {
              const clean = normalizeDomain(d.replace(/^~/, ''));
              if (clean) {
                cosmeticExceptionCount++;
                if (!statsOnly) {
                  if (!domainCosmeticExclude[clean]) domainCosmeticExclude[clean] = new Set();
                  domainCosmeticExclude[clean].add(selector);
                }
              }
            }
          }
          return;
        }
        ignored++;
        return;
      }

      // Cosmetic hiding: ##selector or domain1,domain2##selector
      const cosmIdx = line.indexOf('##');
      if (cosmIdx !== -1 && !line.startsWith('# ')) {
        if (cosmeticCapReached) return;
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
          return;
        }
        if (!domainsPart) {
          if (globalCosmeticSeen.size < maxGlobalCosmetic && !globalCosmeticSeen.has(selector)) {
            globalCosmeticSeen.add(selector);
            if (!statsOnly) globalCosmetic.push(selector);
          }
        } else {
          const domTokens = domainsPart.split(',');
          let hasIncludes = false;
          for (let t = 0; t < domTokens.length; t++) {
            const tok = domTokens[t].trim();
            if (tok && !tok.startsWith('~')) {
              hasIncludes = true;
              break;
            }
          }
          if (!hasIncludes) {
            if (globalCosmeticSeen.size < maxGlobalCosmetic && !globalCosmeticSeen.has(selector)) {
              globalCosmeticSeen.add(selector);
              if (!statsOnly) globalCosmetic.push(selector);
            }
            if (!statsOnly) {
              for (let t = 0; t < domTokens.length; t++) {
                const tok = domTokens[t].trim();
                if (!tok.startsWith('~')) continue;
                const clean = normalizeDomain(tok.slice(1));
                if (clean) {
                  if (!domainCosmeticExclude[clean]) domainCosmeticExclude[clean] = new Set();
                  domainCosmeticExclude[clean].add(selector);
                }
              }
            }
          } else if (domainCosmeticCount < maxDomainCosmetic) {
            for (let t = 0; t < domTokens.length; t++) {
              const tok = domTokens[t].trim();
              if (!tok || tok.startsWith('~')) continue;
              const clean = normalizeDomain(tok);
              if (clean && domainCosmeticCount < maxDomainCosmetic) {
                if (statsOnly) {
                  domainCosmeticCount++;
                } else {
                  if (!domainCosmetic[clean]) domainCosmetic[clean] = new Set();
                  if (!domainCosmetic[clean].has(selector)) {
                    domainCosmetic[clean].add(selector);
                    domainCosmeticCount++;
                  }
                }
              }
            }
          }
        }
        return;
      }

      // Skip hash comments (hosts-file comments)
      if (line.startsWith('#')) {
        return;
      }

      // Fast skip if both network block & allow caps are already reached
      if (blockCapReached && allowCapReached) {
        return;
      }

      // Strip inline hosts comment
      const hashIdx = line.indexOf(' #');
      const cleanedLine = (hashIdx !== -1 ? line.slice(0, hashIdx) : line).trim();
      if (!cleanedLine) return;

      // Network exception rule: @@...
      if (cleanedLine.startsWith('@@')) {
        if (allowCapReached) return;
        const rule = parseNetworkRule(cleanedLine, true);
        if (rule) {
          if (statsOnly) {
            netAllowCount++;
          } else if (!seenNetwork.has(rule.key)) {
            seenNetwork.add(rule.key);
            networkAllow.push(rule);
            netAllowCount++;
          }
        } else {
          ignored++;
        }
        return;
      }

      if (blockCapReached) return;

      // Hosts file format: 0.0.0.0 example.com or 127.0.0.1 example.com
      if (
        cleanedLine.startsWith('0.0.0.0') ||
        cleanedLine.startsWith('127.0.0.1') ||
        cleanedLine.startsWith('::')
      ) {
        const hostsMatch = cleanedLine.match(/^(?:0\.0\.0\.0|127\.0\.0\.1|::1?)\s+([^\s]+)$/);
        if (hostsMatch) {
          const host = normalizeDomain(hostsMatch[1]);
          if (host && host !== 'localhost' && host !== 'localhost.localdomain' && DOMAIN_RE.test(host)) {
            if (statsOnly) {
              netBlockCount++;
            } else {
              const rule = parseNetworkRule(`||${host}^`, false);
              if (rule && !seenNetwork.has(rule.key)) {
                seenNetwork.add(rule.key);
                networkBlock.push(rule);
                netBlockCount++;
              }
            }
            return;
          }
          ignored++;
          return;
        }
      }

      // Plain domain per line
      if (!cleanedLine.includes('/') && !cleanedLine.includes('$') && !cleanedLine.includes('*') && DOMAIN_RE.test(cleanedLine)) {
        if (statsOnly) {
          netBlockCount++;
        } else {
          const host = normalizeDomain(cleanedLine);
          const rule = parseNetworkRule(`||${host}^`, false);
          if (rule && !seenNetwork.has(rule.key)) {
            seenNetwork.add(rule.key);
            networkBlock.push(rule);
            netBlockCount++;
          }
        }
        return;
      }

      // Standard ABP/uBO network block rule
      const rule = parseNetworkRule(cleanedLine, false);
      if (rule) {
        if (statsOnly) {
          netBlockCount++;
        } else if (!seenNetwork.has(rule.key)) {
          seenNetwork.add(rule.key);
          networkBlock.push(rule);
          netBlockCount++;
        }
      } else {
        ignored++;
      }
    };

    const capsReached = () => (
      !statsOnly &&
      networkBlock.length >= maxNetworkRules &&
      networkAllow.length >= maxExceptions &&
      globalCosmeticSeen.size >= maxGlobalCosmetic &&
      domainCosmeticCount >= maxDomainCosmetic
    );

    const finalize = () => {
      const domainCosmeticObj = {};
      let finalDomCount = 0;
      if (!statsOnly) {
        for (const [dom, set] of Object.entries(domainCosmetic)) {
          domainCosmeticObj[dom] = Array.from(set);
          finalDomCount += domainCosmeticObj[dom].length;
        }
      } else {
        finalDomCount = domainCosmeticCount;
      }

      const domainExcludeObj = {};
      let finalExcCount = 0;
      if (!statsOnly) {
        for (const [dom, set] of Object.entries(domainCosmeticExclude)) {
          domainExcludeObj[dom] = Array.from(set);
          finalExcCount += domainExcludeObj[dom].length;
        }
      } else {
        finalExcCount = cosmeticExceptionCount;
      }

      return {
        networkBlock,
        networkAllow,
        globalCosmetic,
        domainCosmetic: domainCosmeticObj,
        domainCosmeticExclude: domainExcludeObj,
        stats: {
          totalLines,
          networkBlock: statsOnly ? netBlockCount : networkBlock.length,
          networkAllow: statsOnly ? netAllowCount : networkAllow.length,
          cosmetic: globalCosmeticSeen.size + finalDomCount,
          cosmeticException: finalExcCount,
          ignored
        }
      };
    };

    return { processLine, capsReached, finalize };
  };

  const parseFilterText = (rawSources, options = {}) => {
    const parser = createFilterParser(options);
    const sources = Array.isArray(rawSources) ? rawSources : [rawSources];
    for (let s = 0; s < sources.length; s++) {
      if (parser.capsReached()) break;
      const text = typeof sources[s] === 'string' ? sources[s] : '';
      if (!text) continue;
      let start = 0;
      const len = text.length;
      while (start < len) {
        if (parser.capsReached()) break;
        let end = text.indexOf('\n', start);
        if (end === -1) end = len;
        let slice = text.slice(start, end);
        if (slice.endsWith('\r')) slice = slice.slice(0, -1);
        parser.processLine(slice);
        start = end + 1;
      }
    }
    return parser.finalize();
  };

  const parseFilterTextAsync = async (rawSources, options = {}) => {
    const parser = createFilterParser(options);
    const sources = Array.isArray(rawSources) ? rawSources : [rawSources];
    const CHUNK_LINES = Number.isFinite(options.chunkLines) ? options.chunkLines : 3500;
    let processedSinceYield = 0;
    for (let s = 0; s < sources.length; s++) {
      if (parser.capsReached()) break;
      const text = typeof sources[s] === 'string' ? sources[s] : '';
      if (!text) continue;
      let start = 0;
      const len = text.length;
      while (start < len) {
        if (parser.capsReached()) break;
        let end = text.indexOf('\n', start);
        if (end === -1) end = len;
        let slice = text.slice(start, end);
        if (slice.endsWith('\r')) slice = slice.slice(0, -1);
        parser.processLine(slice);
        start = end + 1;
        processedSinceYield++;
        if (processedSinceYield >= CHUNK_LINES) {
          processedSinceYield = 0;
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    }
    return parser.finalize();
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

  const collectEnabledChunks = (store) => {
    const chunks = [];
    // Parse user custom rules first so personal rules are never crowded out by caps
    if (store && typeof store.myFilters === 'string' && store.myFilters.trim()) {
      chunks.push(store.myFilters);
    }
    if (store && Array.isArray(store.lists)) {
      for (const list of store.lists) {
        if (list && list.enabled !== false && typeof list.rawText === 'string' && list.rawText.trim()) {
          chunks.push(list.rawText);
        }
      }
    }
    return chunks;
  };

  const compileAllEnabledFilters = (store, options = {}) => {
    return parseFilterText(collectEnabledChunks(store), {
      maxNetworkRules: Number.isFinite(options.maxNetworkRules) ? options.maxNetworkRules : CUSTOM_DNR_MAX_RULES + 1000,
      maxExceptions: Number.isFinite(options.maxExceptions) ? options.maxExceptions : 1500,
      maxGlobalCosmetic: Number.isFinite(options.maxGlobalCosmetic) ? options.maxGlobalCosmetic : 4000,
      maxDomainCosmetic: Number.isFinite(options.maxDomainCosmetic) ? options.maxDomainCosmetic : 18000
    });
  };

  const compileAllEnabledFiltersAsync = (store, options = {}) => {
    return parseFilterTextAsync(collectEnabledChunks(store), {
      maxNetworkRules: Number.isFinite(options.maxNetworkRules) ? options.maxNetworkRules : CUSTOM_DNR_MAX_RULES + 500,
      maxExceptions: Number.isFinite(options.maxExceptions) ? options.maxExceptions : 1000,
      maxGlobalCosmetic: Number.isFinite(options.maxGlobalCosmetic) ? options.maxGlobalCosmetic : 1800,
      maxDomainCosmetic: Number.isFinite(options.maxDomainCosmetic) ? options.maxDomainCosmetic : 10000,
      chunkLines: Number.isFinite(options.chunkLines) ? options.chunkLines : 3500
    });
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
  const YT_STALL_RISK_RE = /(?:doubleclick|googlesyndication|googleadservices|adservice\.google|2mdn|googleapis\.com|google-analytics|googletagmanager|youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|ggpht\.com|gstatic\.com|pagead)/i;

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
    parseFilterTextAsync,
    getFilterStore,
    saveFilterStore,
    saveCosmeticCache,
    getCosmeticCache,
    compileAllEnabledFilters,
    compileAllEnabledFiltersAsync,
    getCosmeticCssForHost,
    buildDnrRulesFromCompiled
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
