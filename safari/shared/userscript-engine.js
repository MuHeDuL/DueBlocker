(function (root) {
  'use strict';

  const cfg = root.WBlockConfig;
  const api = (cfg && cfg.api) || (typeof browser !== 'undefined' ? browser : chrome);
  const USERSCRIPTS_STORAGE_KEY = 'dueblockerUserscriptsV1';

  const RUN_AT_MAP = {
    'document-start': 'document_start',
    'document-body': 'document_start',
    'document-end': 'document_end',
    'document-idle': 'document_idle'
  };

  const resolveUserscriptUrl = (rawUrl) => {
    const url = String(rawUrl || '').trim();
    if (!url) return url;
    // Auto-convert GreasyFork / SleazyFork script page URLs to raw .user.js download URLs
    const gf = url.match(/^https?:\/\/(greasyfork|sleazyfork)\.org\/(?:[a-z-]+\/)?scripts\/(\d+)(?:-[^/?#]+)?(?:\/(?:code|feedback|versions))?\/?(?:\?.*)?$/i);
    if (gf) {
      return `https://update.${gf[1].toLowerCase()}.org/scripts/${gf[2]}/script.user.js`;
    }
    return url;
  };

  const parseUserscriptMetadata = (code, fallbackName = 'Untitled Userscript') => {
    const text = String(code || '');
    const meta = {
      name: fallbackName,
      version: '1.0.0',
      description: '',
      author: '',
      matches: [],
      includes: [],
      excludes: [],
      grants: [],
      runAt: 'document_idle',
      allFrames: true
    };

    const blockMatch = text.match(/\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/);
    if (!blockMatch) {
      meta.matches = ['*://*/*'];
      return meta;
    }

    const lines = blockMatch[1].split(/\r?\n/);
    for (const raw of lines) {
      const m = raw.match(/^\s*\/\/\s*@([a-zA-Z0-9_-]+)(?:\s+(.*))?$/);
      if (!m) continue;
      const key = m[1].toLowerCase();
      const val = (m[2] || '').trim();
      if (key === 'name' && val && meta.name === fallbackName) meta.name = val;
      else if (key === 'version' && val) meta.version = val;
      else if (key === 'description' && val && !meta.description) meta.description = val;
      else if (key === 'author' && val) meta.author = val;
      else if (key === 'match' && val) meta.matches.push(val);
      else if (key === 'include' && val) meta.includes.push(val);
      else if (key === 'exclude' && val) meta.excludes.push(val);
      else if (key === 'exclude-match' && val) meta.excludes.push(val);
      else if (key === 'grant' && val) meta.grants.push(val);
      else if (key === 'run-at' && val && RUN_AT_MAP[val.toLowerCase()]) {
        meta.runAt = RUN_AT_MAP[val.toLowerCase()];
      } else if (key === 'noframes') {
        meta.allFrames = false;
      }
    }

    if (meta.matches.length === 0 && meta.includes.length === 0) {
      meta.matches = ['*://*/*'];
    }
    return meta;
  };

  // Strictly validate Firefox WebExtension MatchPattern syntax.
  // Patterns like "https://*bing.com/*", "https://*amazon.*/*", "https://*yahoo.*" are NOT valid MatchPatterns
  // and MUST be routed to includeGlobs / excludeGlobs instead!
  const toValidMatchPattern = (pattern) => {
    const p = String(pattern || '').trim();
    if (!p) return null;
    if (p === '*' || p === '*://*/*' || p === '<all_urls>' || p === 'http*://*/*') return '<all_urls>';
    const m = p.match(/^(https?|\*):\/\/([^/]+)(\/.*)$/i);
    if (!m) return null;
    const scheme = m[1].toLowerCase();
    const host = m[2].toLowerCase();
    const pathPart = m[3];
    // Reject regex-like or invalid host wildcards (e.g. *bing.com, amazon.*, foo*bar)
    if (host.includes('*')) {
      if (host !== '*' && !(/^\*\.[a-z0-9.-]+$/i.test(host) && !host.slice(2).includes('*'))) {
        return null;
      }
    } else if (!/^[a-z0-9.-]+$/i.test(host)) {
      return null;
    }
    return `${scheme}://${host}${pathPart}`;
  };

  const toCleanGlob = (pattern) => {
    let p = String(pattern || '').trim();
    if (!p) return null;
    // Skip JS regex /.../ includes/excludes (not valid glob syntax)
    if (p.startsWith('/') && p.endsWith('/') && p.length > 2) return null;
    if (!p.includes('://') && !p.startsWith('*')) p = '*' + p;
    if (!p.endsWith('*') && !p.includes('/', p.indexOf('://') + 3)) p = p + '/*';
    return p;
  };

  const buildRegistrationDescriptor = (script, disabledSites = []) => {
    const meta = parseUserscriptMetadata(script.code, script.name);
    const matches = [];
    const includeGlobs = [];
    const excludeMatches = [];
    const excludeGlobs = [];

    for (const m of meta.matches) {
      const valid = toValidMatchPattern(m);
      if (valid) matches.push(valid);
      else {
        const g = toCleanGlob(m);
        if (g) includeGlobs.push(g);
      }
    }
    for (const inc of meta.includes) {
      const valid = toValidMatchPattern(inc);
      if (valid) matches.push(valid);
      else {
        const g = toCleanGlob(inc);
        if (g) includeGlobs.push(g);
      }
    }
    for (const ex of meta.excludes) {
      const valid = toValidMatchPattern(ex);
      if (valid) excludeMatches.push(valid);
      else {
        const g = toCleanGlob(ex);
        if (g) excludeGlobs.push(g);
      }
    }
    for (const dom of disabledSites || []) {
      const clean = String(dom || '').trim().toLowerCase().replace(/^www\./, '');
      if (clean && /^[a-z0-9.-]+$/i.test(clean)) {
        excludeMatches.push(`*://*.${clean}/*`, `*://${clean}/*`);
      }
    }

    if (matches.length === 0) matches.push('<all_urls>');

    // If script requests @grant unsafeWindow or @grant none (or references unsafeWindow),
    // run in MAIN world so page prototypes (e.g. Anti-AdBlocker Off's protectCore / jQuery) work natively!
    const grantsLower = meta.grants.map((g) => g.toLowerCase());
    const needsMainWorld =
      grantsLower.includes('unsafewindow') ||
      grantsLower.includes('none') ||
      grantsLower.length === 0 ||
      /\bunsafeWindow\b/.test(String(script.code || ''));
    const targetWorld = needsMainWorld ? 'MAIN' : 'USER_SCRIPT';

    const safeId = String(script.id || 'us').replace(/[^a-zA-Z0-9_-]/g, '_');
    const gmPrefix = `db_us_${safeId}_`;
    const wrappedCode = `(function(){
'use strict';
const __GM_STORE_KEY = ${JSON.stringify(gmPrefix)};
const __pending = new Map();
let __reqId = 1;
window.addEventListener('message', (ev) => {
  if (ev.source !== window || !ev.data || ev.data.__dbUsBridge !== 'res') return;
  const cb = __pending.get(ev.data.id);
  if (cb) { __pending.delete(ev.data.id); cb(ev.data); }
});
const __bridgeCall = (kind, payload) => new Promise((resolve) => {
  const id = __reqId++;
  __pending.set(id, resolve);
  window.postMessage({ __dbUsBridge: 'req', id, kind, payload }, '*');
  setTimeout(() => { if (__pending.has(id)) { __pending.delete(id); resolve({ error: 'timeout' }); } }, 20000);
});
const GM_addStyle = (css) => {
  const s = document.createElement('style');
  s.textContent = String(css || '');
  (document.head || document.documentElement).appendChild(s);
  return s;
};
const GM_getValue = (k, def) => {
  try { const raw = localStorage.getItem(__GM_STORE_KEY + k); return raw === null ? def : JSON.parse(raw); } catch (_) { return def; }
};
const GM_setValue = (k, v) => {
  try { localStorage.setItem(__GM_STORE_KEY + k, JSON.stringify(v)); } catch (_) {}
};
const GM_deleteValue = (k) => {
  try { localStorage.removeItem(__GM_STORE_KEY + k); } catch (_) {}
};
const GM_registerMenuCommand = () => null;
const GM_xmlhttpRequest = (details) => {
  if (!details || !details.url) return { abort(){} };
  __bridgeCall('xhr', {
    url: String(details.url),
    method: details.method || 'GET',
    headers: details.headers || {},
    data: details.data !== undefined ? details.data : null,
    timeout: typeof details.timeout === 'number' ? details.timeout : 15000,
    anonymous: Boolean(details.anonymous)
  }).then((res) => {
    if (!res || res.error) {
      if (res && res.error === 'timeout' && typeof details.ontimeout === 'function') details.ontimeout(res);
      else if (typeof details.onerror === 'function') details.onerror(new Error((res && res.error) || 'Network error'));
      return;
    }
    const obj = {
      status: res.status || 0,
      statusText: res.statusText || '',
      responseText: res.responseText || '',
      response: res.responseText || '',
      finalUrl: res.finalUrl || details.url,
      responseHeaders: res.responseHeaders || '',
      readyState: 4
    };
    if (typeof details.onload === 'function') details.onload(obj);
  });
  return { abort(){} };
};
const GM = {
  addStyle: GM_addStyle,
  getValue: async (k, def) => GM_getValue(k, def),
  setValue: async (k, v) => GM_setValue(k, v),
  deleteValue: async (k) => GM_deleteValue(k),
  registerMenuCommand: GM_registerMenuCommand,
  xmlHttpRequest: GM_xmlhttpRequest,
  info: { script: { name: ${JSON.stringify(meta.name)}, version: ${JSON.stringify(meta.version)} }, scriptHandler: 'DueBlocker' }
};
const GM_info = GM.info;
const unsafeWindow = typeof window.wrappedJSObject !== 'undefined' ? window.wrappedJSObject : window;
try {
${String(script.code || '')}
} catch (err) {
  console.error('[DueBlocker Userscript: ' + ${JSON.stringify(meta.name)} + ']', err);
}
})();`;

    const desc = {
      id: `dueblocker-us-${safeId}`,
      matches: [...new Set(matches)],
      js: [{ code: wrappedCode }],
      runAt: meta.runAt,
      allFrames: meta.allFrames,
      world: targetWorld
    };
    if (includeGlobs.length > 0) desc.includeGlobs = [...new Set(includeGlobs)];
    if (excludeMatches.length > 0) desc.excludeMatches = [...new Set(excludeMatches)];
    if (excludeGlobs.length > 0) desc.excludeGlobs = [...new Set(excludeGlobs)];
    return desc;
  };

  const getUserscriptsStore = async () => {
    try {
      const data = await api.storage.local.get(USERSCRIPTS_STORAGE_KEY);
      const raw = data && data[USERSCRIPTS_STORAGE_KEY];
      if (raw && typeof raw === 'object' && Array.isArray(raw.scripts)) {
        return { scripts: raw.scripts };
      }
    } catch (_) {}
    return { scripts: [] };
  };

  const saveUserscriptsStore = async (store) => {
    const clean = {
      scripts: Array.isArray(store && store.scripts) ? store.scripts : []
    };
    await api.storage.local.set({ [USERSCRIPTS_STORAGE_KEY]: clean });
    return clean;
  };

  root.WBlockUserscripts = {
    USERSCRIPTS_STORAGE_KEY,
    resolveUserscriptUrl,
    parseUserscriptMetadata,
    toValidMatchPattern,
    buildRegistrationDescriptor,
    getUserscriptsStore,
    saveUserscriptsStore
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
