(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg || cfg.isCloudflareChallenge()) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, getSettings, normalizeHost, isHostInList } = cfg;
  const host = normalizeHost(location.hostname);

  const BPC_EXCLUDED_HOSTS = [
    'google.com', 'youtube.com', 'youtu.be', 'facebook.com', 'fb.com',
    'twitter.com', 'x.com', 'instagram.com', 'reddit.com', 'wikipedia.org',
    'github.com', 'gitlab.com', 'live.com', 'microsoft.com', 'apple.com',
    'paypal.com', 'stripe.com', 'bkash.com', 'nagad.com', 'sslcommerz.com',
    'aamarpay.com', 'razorpay.com', 'payoneer.com', 'wise.com', 'cloudflare.com'
  ];
  if (
    isHostInList(host, BPC_EXCLUDED_HOSTS) ||
    /(^|\.)google\./i.test(host) ||
    /(^|\.)amazon\./i.test(host) ||
    /^(accounts|auth|login|sso|mail|bank|checkout|pay)\./i.test(host)
  ) {
    return;
  }

  // Safe DOMParser-based HTML sanitizer (compatible with BPC dompurify_options)
  const DANGEROUS_TAGS = new Set(['SCRIPT', 'OBJECT', 'BASE', 'META', 'LINK', 'NOSCRIPT', 'APPLET']);
  const ALLOWED_CUSTOM_TAGS = new Set(['AMP-IMG', 'EMBED', 'IFRAME', 'LIST', 'STORY']);
  const ALLOWED_CUSTOM_ATTRS = new Set(['allow', 'allowfullscreen', 'frameborder', 'itemprop', 'layout', 'target']);

  const sanitizeHtml = (html, opts = {}) => {
    if (!html || typeof html !== 'string') return '';
    const extraTags = new Set(ALLOWED_CUSTOM_TAGS);
    if (Array.isArray(opts.ADD_TAGS)) {
      for (const t of opts.ADD_TAGS) extraTags.add(String(t).toUpperCase());
    }
    const extraAttrs = new Set(ALLOWED_CUSTOM_ATTRS);
    if (Array.isArray(opts.ADD_ATTR)) {
      for (const a of opts.ADD_ATTR) extraAttrs.add(String(a).toLowerCase());
    }

    const doc = new DOMParser().parseFromString(html, 'text/html');
    const cleanNode = (root) => {
      const nodes = Array.from(root.querySelectorAll('*'));
      for (const el of nodes) {
        const tag = el.tagName;
        if (DANGEROUS_TAGS.has(tag)) {
          el.remove();
          continue;
        }
        if ((tag === 'IFRAME' || tag === 'EMBED') && !extraTags.has(tag)) {
          el.remove();
          continue;
        }
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = (attr.value || '').trim();
          if (name.startsWith('on')) {
            el.removeAttribute(attr.name);
            continue;
          }
          if ((name === 'href' || name === 'src' || name === 'xlink:href') && /^(?:javascript|vbscript|data:text\/html)/i.test(val.replace(/[\s\u0000-\u001F]+/g, ''))) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (name === 'srcdoc') {
            el.removeAttribute(attr.name);
          }
        }
      }
    };
    if (doc.body) cleanNode(doc.body);
    return doc.body ? doc.body.innerHTML : '';
  };

  const DOMPurify = { sanitize: sanitizeHtml };
  const dompurify_loaded = true;

  const startBpc = (bpcFeatures = {}) => {
    const ext_chromium = navigator.userAgent.toLowerCase().includes('chrome');
    const mobile = navigator.userAgent.toLowerCase().includes('mobile');
    let domain;
    let func_post;
    let fetch_headers;
    let bg2csData_fetch;
    const data_ext_fetch = [];
    let data_ext_fetch_id = 0;
    let csDone;
    let csDoneOnce;
    let runOnce;
    let cs_param = {};
    const dompurify_options = {
      ADD_TAGS: ['amp-img', 'embed', 'iframe', 'list', 'story'],
      ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'itemprop', 'layout', 'target']
    };

    const gmFetch = async (url, options = {}) => {
      const res = await api.runtime.sendMessage({
        action: 'wblock:bpc:fetch',
        url,
        options
      }).catch(() => ({ ok: false, status: 0, text: '' }));
      const txt = res && typeof res.text === 'string' ? res.text : '';
      return {
        ok: Boolean(res && res.ok),
        status: (res && res.status) || 0,
        text: () => Promise.resolve(txt)
      };
    };

    const clearCookiesForDomain = (dom) => {
      try {
        document.cookie.split(';').forEach((c) => {
          const name = c.split('=')[0].trim();
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${dom}`;
          document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
        });
      } catch (_) {}
    };

    const matchDomain = (domains, hostname = window.location.hostname) => {
      if (typeof domains === 'string') domains = [domains];
      return domains.find((d) => hostname === d || hostname.endsWith('.' + d)) || false;
    };

    const removeDOMElement = (...elements) => {
      for (const el of elements) {
        if (el) el.remove();
      }
    };

    const hideDOMElement = (...elements) => {
      for (const el of elements) {
        if (el) el.style = 'display:none !important;';
      }
    };

    const hideDOMStyle = (selector, id = 1) => {
      const style = document.querySelector('head > style#bpc_ext' + id);
      if (!style && document.head) {
        const sheet = document.createElement('style');
        sheet.id = 'bpc_ext' + id;
        sheet.innerText = selector + ' {display: none !important;}';
        document.head.appendChild(sheet);
      }
    };

    const addStyle = (css, id = 1) => {
      const style = document.querySelector('head > style#bpc_add' + id);
      if (!style && document.head) {
        const sheet = document.createElement('style');
        sheet.id = 'bpc_add' + id;
        sheet.innerText = css;
        document.head.appendChild(sheet);
      }
    };

    const waitDOMElement = (selector, tagName = '', callback, multiple = false) => {
      new window.MutationObserver(function (mutations) {
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (!tagName || node.tagName === tagName) {
              if (node.matches && node.matches(selector)) {
                callback(node);
                if (!multiple) this.disconnect();
              }
            }
          }
        }
      }).observe(document, { subtree: true, childList: true });
    };

    const waitDOMAttribute = (selector, tagName = '', attributeName = '', callback, multiple = false) => {
      const targetNode = document.querySelector(selector);
      if (!targetNode) return;
      new window.MutationObserver(function (mutations) {
        for (const mutation of mutations) {
          if (mutation.target.attributes[attributeName]) {
            callback(mutation.target);
            if (!multiple) this.disconnect();
          }
        }
      }).observe(targetNode, { attributes: true, attributeFilter: [attributeName] });
    };

    const urlHost = (url) => {
      if (/^http/.test(url)) {
        try { return new URL(url).hostname; } catch (_) {}
      }
      return url;
    };

    const matchUrlDomain = (domains, url) => matchDomain(domains, urlHost(url));

    const makeFigure = (url, caption_text, img_attrib = {}, caption_attrib = {}) => {
      const elem = document.createElement('figure');
      const img = document.createElement('img');
      img.src = url;
      for (const attrib in img_attrib) {
        if (img_attrib[attrib]) img.setAttribute(attrib, img_attrib[attrib]);
      }
      elem.appendChild(img);
      if (caption_text) {
        const caption = document.createElement('figcaption');
        for (const attrib in caption_attrib) {
          if (caption_attrib[attrib]) caption.setAttribute(attrib, caption_attrib[attrib]);
        }
        const cap_par = document.createElement('p');
        cap_par.innerText = caption_text;
        caption.appendChild(cap_par);
        elem.appendChild(caption);
      }
      return elem;
    };

    const makeLink = (url, title, style = '') => {
      const a_link = document.createElement('a');
      a_link.href = url;
      a_link.innerText = title;
      if (style) a_link.style = style;
      return a_link;
    };

    const header_nofix = (header, cond_sel = '', msg = 'DueBlocker BPC > no fix', url = '') => {
      if (header && typeof header === 'string') header = document.querySelector(header);
      if (header && !document.querySelector('div#bpc_nofix')) {
        if (cond_sel) {
          const elem = document.querySelectorAll(cond_sel);
          if (elem.length) removeDOMElement(...elem);
          else return false;
        }
        const nofix_div = document.createElement('div');
        nofix_div.id = 'bpc_nofix';
        nofix_div.style = 'margin: 20px; font-size: 20px; font-weight: bold; color: red;';
        if (url) {
          const url_link = document.createElement('a');
          url_link.href = url;
          url_link.innerText = msg;
          if (!matchUrlDomain(window.location.hostname, url)) url_link.target = '_blank';
          nofix_div.appendChild(url_link);
        } else {
          nofix_div.innerText = msg;
        }
        header.before(nofix_div);
      }
    };

    const blockJsReferrer = () => {
      if (document.head && !document.querySelector('head > meta[name="referrer"][content="no-referrer"]')) {
        const meta = document.createElement('meta');
        meta.name = 'referrer';
        meta.content = 'no-referrer';
        document.head.appendChild(meta);
      }
    };

    const clearPaywall = (paywall, paywall_action) => {
      if (!paywall) return;
      if (!paywall_action) {
        removeDOMElement(...paywall);
      } else {
        for (const elem of paywall) {
          if (paywall_action.rm_class) elem.classList.remove(paywall_action.rm_class);
          else if (paywall_action.rm_attrib) elem.removeAttribute(paywall_action.rm_attrib);
        }
      }
    };

    const randomInt = (max) => Math.floor(Math.random() * Math.floor(max));
    const archiveRandomDomain = () => {
      const tld_array = ['fo', 'is', 'li', 'md', 'ph', 'vn'];
      return 'archive.' + tld_array[randomInt(6)];
    };

    const externalLink = (domains, ext_url_templ, url, text_fail = 'DueBlocker BPC > Full article text:\r\n') => {
      const text_fail_div = document.createElement('div');
      text_fail_div.id = 'bpc_archive';
      text_fail_div.setAttribute('style', 'margin: 20px; font-size: 20px; font-weight: bold; color: red; line-height: normal;');
      const span = document.createElement('span');
      span.textContent = text_fail;
      text_fail_div.appendChild(span);
      for (const dom of domains) {
        const ext_url = ext_url_templ.replace('{domain}', dom).replace('{url}', url.split('?')[0]);
        const a_link = document.createElement('a');
        a_link.innerText = dom;
        a_link.href = ext_url;
        a_link.target = '_blank';
        text_fail_div.appendChild(document.createTextNode(' | '));
        text_fail_div.appendChild(a_link);
      }
      return text_fail_div;
    };

    const archiveLink = (url, text_fail = 'BPC > Try for full article text:\r\n') => {
      url = url.includes('/#/') ? encodeURIComponent(url.split('?')[0]) : url.split(/[#?]/)[0];
      return externalLink(['archive.today', archiveRandomDomain()], 'https://{domain}?run=1&url={url}', url, text_fail);
    };

    const archiveLink_renew = (url, text_fail = 'BPC > Renew if text is incomplete:\r\n') => {
      return externalLink([new URL(url).hostname], '{url}/again?url=' + window.location.href.split(/[#?]/)[0], url, text_fail);
    };

    const googleSearchToolLink = (url, text_fail = 'BPC > Try Rich Results test:\r\n') => {
      return externalLink(['search.google.com'], 'https://search.google.com/test/rich-results?url={url}', encodeURIComponent(url), text_fail);
    };

    const check_loop = (interval = 2000) => {
      let loop = true;
      const loop_date = Number(sessionStorage.getItem('###_loop'));
      if (!(loop_date && (Date.now() - loop_date < interval))) {
        sessionStorage.setItem('###_loop', String(Date.now()));
        loop = false;
      }
      return loop;
    };

    const refreshCurrentTab = (not_loop = true, not_loop_msg = true) => {
      if (!not_loop || !check_loop(5000)) {
        window.setTimeout(() => window.location.reload(), 500);
      } else if (not_loop_msg) {
        const header = (document.body && document.body.firstChild) || document.documentElement;
        header_nofix(header, '', 'BPC > refresh loop stopped');
      }
    };

    const refreshCurrentTab_bg = () => refreshCurrentTab(false);

    const parseHtmlEntities = (encodedString) => {
      const parser = new DOMParser();
      const doc = parser.parseFromString('<textarea>' + encodedString + '</textarea>', 'text/html');
      return doc.querySelector('textarea').value;
    };

    const decode_utf8 = (str) => decodeURIComponent(escape(str));

    const breakText = (str, headers = false) => {
      str = str.replace(/(?:^|[A-Za-z\"\“\”\)])(\.+|\?|!)(?=[A-ZÖÜ\„\”\d][A-Za-zÀ-ÿ\„\d]{1,})/gm, '$&\n\n');
      if (headers) str = str.replace(/(([a-z]{2,}|[\"\“]))(?=[A-Z](?=[A-Za-zÀ-ÿ]+))/gm, '$&\n\n');
      return str;
    };

    const pageContains = (selector, text) => {
      const elements = document.querySelectorAll(selector);
      return Array.prototype.filter.call(elements, (el) => RegExp(text).test(el.textContent));
    };

    const getSourceJsonScript = (filter, attributes = ':not([src], [type])') => {
      if (typeof filter === 'string') filter = new RegExp(filter);
      for (const script of document.querySelectorAll('script' + attributes)) {
        if (script.text.match(filter)) return script;
      }
      return false;
    };

    const getArticleJsonScript = () => {
      for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        if (script.innerText.match(/"(articlebody|text)":/i)) return script;
      }
      return null;
    };

    const findKeyJson = (json, keys, min_val_len = 0) => {
      let source = '';
      const matchKey = (k) => typeof keys === 'string' ? k === keys : Array.isArray(keys) ? keys.includes(k) : keys instanceof RegExp ? keys.test(k) : false;
      if (Array.isArray(json)) {
        for (const elem of json) source = source || findKeyJson(elem, keys, min_val_len);
      } else if (json && typeof json === 'object') {
        for (const elem in json) {
          const val = json[elem];
          if (typeof val === 'string' && matchKey(elem)) {
            if (val.length > min_val_len) return val;
          } else if (Array.isArray(val) && val.length > 1 && matchKey(elem)) {
            return val;
          } else {
            source = source || findKeyJson(val, keys, min_val_len);
          }
        }
      }
      return source;
    };

    const getNestedKeys = (obj, key) => {
      if (obj && key in obj) return obj[key];
      let value = obj;
      for (const k of key.split('.')) {
        value = value && value[k];
        if (value == null) break;
      }
      return value;
    };

    const getSelectorLevel = (selector) => {
      if (selector.replace(/,\s+/g, ',').match(/[>\s]+/) && !selector.includes(':has(>')) {
        selector = selector.replace(/,\s+/g, ',').split(',').map((x) => x.match(/[>\s]+/) ? x + ', ' + x.split(/[>\s]+/).pop() : x).join(', ');
      }
      return selector;
    };

    const replaceTextFail = (url, article, proxy, text_fail) => {
      if (!text_fail || !article || document.getElementById('bpc_archive') || document.getElementById('bpc_fail')) return;
      let text_fail_div;
      if (proxy && url.startsWith('https://archive.')) {
        text_fail_div = archiveLink(url.replace(/^https:\/\/archive\.\w{2}\//, ''), text_fail);
      } else {
        text_fail_div = document.createElement('div');
        text_fail_div.id = 'bpc_fail';
        text_fail_div.setAttribute('style', 'margin: 0px 50px; font-weight: bold; color: red;');
        text_fail_div.appendChild(document.createTextNode(text_fail));
        if (proxy) {
          const a_link = document.createElement('a');
          a_link.innerText = url;
          a_link.href = url;
          a_link.target = '_blank';
          text_fail_div.appendChild(a_link);
        }
      }
      if (article.firstChild) article.firstChild.before(text_fail_div);
      else article.appendChild(text_fail_div);
    };

    let selector_level;
    const replaceDomElementExtSrc = (url, url_src, html, proxy, base64, selector, text_fail = '', selector_source = selector, selector_archive = selector) => {
      const article = document.querySelector(selector);
      const article_link = document.querySelector(selector_archive);
      if (html) {
        if (!proxy && base64) {
          html = decode_utf8(atob(html));
          selector_source = 'body';
        }
        const parser = new DOMParser();
        window.setTimeout(() => {
          if (url.startsWith('https://archive.') && url_src) {
            const domain_archive = url.match(/^https:\/\/(archive\.\w{2})/)[1];
            const pathname = new URL(url_src).pathname;
            html = html
              .replace(new RegExp('https:\\/\\/' + domain_archive.replace('.', '\\.') + '\\/o\\/\\w+\\/', 'g'), '')
              .replace(new RegExp("(src=\"|background-image:url\\(')" + pathname.replace('/', '\\/'), 'g'), '$1https://' + domain_archive + pathname);
          }
          const doc = parser.parseFromString(DOMPurify.sanitize(html, dompurify_options), 'text/html');
          if (selector_level) selector_source = getSelectorLevel(selector_source);
          const article_new = doc.querySelector(selector_source);
          if (article_new && article && article.parentNode) {
            article_new.querySelectorAll('img[src][currentsourceurl^="http"]').forEach((e) => {
              e.src = e.getAttribute('currentsourceurl');
            });
            if (url.startsWith('https://archive.')) {
              let arch_dom = selector_archive !== selector ? (article_new.querySelector(selector_archive) || document.querySelector(selector_archive)) : article_new;
              if (arch_dom) {
                if (arch_dom.firstChild) arch_dom = arch_dom.firstChild;
                const arch_div = document.createElement('div');
                if (url_src) arch_div.appendChild(archiveLink_renew(url_src));
                arch_div.appendChild(archiveLink(window.location.href.split(/[#?]/)[0], 'BPC > Full article text:\r\n'));
                arch_div.style = 'margin: 0px 0px 30px;';
                arch_dom.before(arch_div);
              }
            }
            window.setTimeout(() => {
              if (article.parentNode) {
                article.parentNode.replaceChild(article_new, article);
                if (func_post) func_post();
              }
            }, 200);
          } else {
            replaceTextFail(url, article_link, proxy, text_fail);
          }
        }, 800);
      } else {
        replaceTextFail(url, article_link, proxy, text_fail);
      }
    };

    const replaceDomElementExt = (url, proxy, base64, selector, text_fail = '', selector_source = selector, selector_archive = selector) => {
      const article = document.querySelector(selector);
      const archive_match = url.match(/https:\/\/archive\.\w{2}\//);
      if (!article) {
        if (archive_match && !document.getElementById('bpc_archive') && document.body && document.body.firstChild) {
          document.body.firstChild.before(archiveLink(window.location.href));
        }
        return;
      }
      if (proxy) {
        selector_level = true;
        if (!text_fail && archive_match) {
          text_fail = 'BPC > Try for full article text:\r\n';
        }
        gmFetch(url, { headers: fetch_headers || {} })
          .then((resp) => resp.text().then((html) => replaceDomElementExtSrc(url, '', html, true, base64, selector, text_fail, selector_source, selector_archive)))
          .catch(() => replaceTextFail(url, document.querySelector(selector), true, text_fail));
      } else {
        fetch(url, { headers: fetch_headers })
          .then((resp) => resp.ok ? resp.text().then((html) => replaceDomElementExtSrc(url, '', html, false, base64, selector, text_fail, selector_source)) : replaceTextFail(url, article, false, text_fail))
          .catch(() => replaceTextFail(url, article, false, text_fail));
      }
    };

    const getArchive = (url, paywall_sel, paywall_action = '', selector, text_fail = '', selector_source = selector, selector_archive = selector) => {
      const url_archive = 'https://' + archiveRandomDomain() + '/' + (url.includes('/#/') ? encodeURIComponent(url.split('?')[0]) : url.split(/[#?]/)[0]);
      const paywall = document.querySelectorAll(paywall_sel);
      if (paywall.length && dompurify_loaded) {
        clearPaywall(paywall, paywall_action);
        csDoneOnce = true;
        replaceDomElementExt(url_archive, true, false, selector, text_fail, selector_source, selector_archive);
      }
    };

    const getJsonUrlText = (article, callback, article_id = '', key = '', url_rest = false, url_slash = false) => {
      const json_url_dom = document.querySelector('head > link[rel="alternate"][type="application/json"][href]');
      let json_url = json_url_dom ? json_url_dom.href : '';
      if (!json_url && article_id) json_url = window.location.origin + '/wp-json/wp/v2/posts/' + article_id;
      if (url_rest) json_url = json_url.replace('/wp-json/', '/?rest_route=/');
      else if (url_slash) json_url = json_url.replace('/wp-json/', '//wp-json/');
      if (!json_url) return;
      fetch(json_url)
        .then((r) => r.ok ? r.text() : '')
        .then((html) => {
          if (!html) return;
          try {
            const json = JSON.parse(html.replace(/<script>[\S\s]+<\/script>/g, ''));
            const json_text = parseHtmlEntities(!key ? json.content.rendered : getNestedKeys(json, key));
            if (json_text && json_text !== 'undefined') callback(json_text, article);
          } catch (_) {}
        })
        .catch(() => {});
    };

    const getJsonUrlAdd = (json_text, article, art_options = {}) => {
      const art_type = art_options.art_type || 'div';
      let art_attrib = '';
      if (art_options.art_class) art_attrib += ` class="${art_options.art_class}"`;
      if (art_options.art_id) art_attrib += ` id="${art_options.art_id}"`;
      if (art_options.art_style) art_attrib += ` style="${art_options.art_style}"`;
      if (art_options.func_text) json_text = art_options.func_text(json_text);
      const doc = new DOMParser().parseFromString(`<${art_type}${art_attrib}>${DOMPurify.sanitize(json_text, dompurify_options)}</${art_type}>`, 'text/html');
      const article_new = doc.querySelector(art_type);
      if (!article_new) return;
      if (art_options.art_append || !article.parentNode) {
        if (!art_options.art_hold) article.innerHTML = '';
        article.appendChild(article_new);
      } else {
        article.parentNode.replaceChild(article_new, article);
      }
      if (func_post) func_post();
    };

    const getJsonUrl = (paywall_sel, paywall_action = '', article_sel, art_options = {}, article_id = '', key = '', url_rest = false, url_slash = false) => {
      const paywall = document.querySelectorAll(paywall_sel);
      const article = document.querySelector(article_sel);
      if (paywall.length && article && dompurify_loaded) {
        clearPaywall(paywall, paywall_action);
        getJsonUrlText(article, (txt, art) => getJsonUrlAdd(txt, art, art_options), article_id, key, url_rest, url_slash);
      }
    };

    const amp_iframes_replace = (weblink = false, source = '') => {
      for (const amp_iframe of document.querySelectorAll('amp-iframe' + (source ? '[src*="' + source + '"]' : ''))) {
        if (!weblink && amp_iframe.offsetHeight > 10) {
          const elem = document.createElement('iframe');
          elem.src = amp_iframe.getAttribute('src').replace(/^http:/, 'https:');
          elem.style = `height: ${amp_iframe.offsetHeight}px; width: 100%; border: 0px;`;
          amp_iframe.parentNode.replaceChild(elem, amp_iframe);
        }
      }
    };

    const amp_redirect_not_loop = (amphtml) => {
      if (!check_loop()) window.location.href = amphtml.href;
    };

    const amp_redirect = (paywall_sel, paywall_action = '', amp_url = '') => {
      const paywall = document.querySelectorAll(paywall_sel);
      let amphtml = document.querySelector('head > link[rel="amphtml"]');
      if (!amphtml && amp_url) amphtml = { href: amp_url };
      if (paywall.length && amphtml) {
        clearPaywall(paywall, paywall_action);
        amp_redirect_not_loop(amphtml);
      }
    };

    const amp_unhide_subscr_section = (amp_ads_sel = '', replace_iframes = true, amp_iframe_link = false, source = '') => {
      removeDOMElement(...document.querySelectorAll('[subscriptions-section="content-not-granted"]'));
      document.querySelectorAll('[subscriptions-section="content"]').forEach((e) => e.removeAttribute('subscriptions-section'));
      if (amp_ads_sel) hideDOMStyle(amp_ads_sel, 5);
      if (replace_iframes) amp_iframes_replace(amp_iframe_link, source);
    };

    const amp_unhide_access_hide = (amp_access = '', amp_access_not = '', amp_ads_sel = '', replace_iframes = true, amp_iframe_link = false, source = '') => {
      document.querySelectorAll('[amp-access' + amp_access + '][amp-access-hide]:not([amp-access="error"], [amp-access^="message"], .piano)').forEach((e) => e.removeAttribute('amp-access-hide'));
      if (amp_access_not) removeDOMElement(...document.querySelectorAll('[amp-access' + amp_access_not + ']'));
      if (amp_ads_sel) hideDOMStyle(amp_ads_sel, 6);
      if (replace_iframes) amp_iframes_replace(amp_iframe_link, source);
    };

    const ampToHtml = () => {
      window.setTimeout(() => {
        const canonical = document.querySelector('head > link[rel="canonical"][href]');
        if (canonical) window.location.href = canonical.href;
      }, 1000);
    };

    const ads_hide = () => {
      const overlay = document.querySelector('body.didomi-popup-open');
      if (overlay) overlay.classList.remove('didomi-popup-open');
      hideDOMStyle('div.OUTBRAIN, div[id^="taboola-" i], div.ad-container, div[class*="-ad-container"], div[class*="_ad-container"], div.arc_ad, div[id^="poool-"]:empty, amp-ad', 10);
    };

    const leaky_paywall_unhide = () => {
      if (document.querySelector('head > link[href*="/leaky-paywall"], script[src*="/leaky-paywall"], div[id^="issuem-leaky-paywall-"]')) {
        const js_cookie = document.querySelector('script#leaky_paywall_cookie_js-js-extra');
        if (js_cookie && js_cookie.text.includes('"post_container":"')) {
          const post_sel = js_cookie.text.split('"post_container":"')[1].split('"')[0];
          const post = post_sel && document.querySelector(post_sel);
          if (post) post.removeAttribute('class');
        }
      }
    };

    const unlockOverflow = () => {
      addStyle(
        'html, body { overflow-y: auto !important; overflow-x: clip !important; } div.css-mcm29f, section[name="articleBody"] { max-height: none !important; mask-image: none !important; -webkit-mask-image: none !important; }',
        9
      );
      for (const root of [document.documentElement, document.body]) {
        if (!root) continue;
        root.removeAttribute('inert');
        if (root.getAttribute('aria-hidden') === 'true') root.removeAttribute('aria-hidden');
        if (root.style && (root.style.overflow === 'hidden' || root.style.overflowY === 'hidden' || root.style.position === 'fixed')) {
          root.style.overflow = 'visible';
          root.style.overflowY = 'auto';
          if (root.style.position === 'fixed') root.style.position = 'static';
        }
      }
      for (const rootId of ['__next', 'app', 'site-content', 'main', 'story']) {
        const el = document.getElementById(rootId);
        if (!el) continue;
        el.removeAttribute('inert');
        if (el.getAttribute('aria-hidden') === 'true') el.removeAttribute('aria-hidden');
        if (el.style && el.style.pointerEvents === 'none') el.style.pointerEvents = 'auto';
      }
    };

    const normalizeExtractedBody = (val) => {
      if (typeof val === 'string') return val;
      if (Array.isArray(val)) {
        const parts = [];
        for (const item of val) {
          if (typeof item === 'string' && item.trim()) {
            parts.push(`<p>${item.trim()}</p>`);
          } else if (item && typeof item === 'object') {
            const txt = item.content || item.text || item.value || '';
            if (typeof txt === 'string' && txt.trim()) {
              parts.push(txt.includes('<p') ? txt : `<p>${txt.trim()}</p>`);
            }
          }
        }
        return parts.join('\n');
      }
      return '';
    };

    const addRecoveredReaderStyle = () => {
      addStyle(
        `[data-wblock-bpc-recovered="1"] {
          max-width: 740px;
          width: 100%;
          box-sizing: border-box;
          margin: 28px auto 48px;
          padding: 0 20px;
          color: #121212;
          font-family: nyt-imperial, Georgia, Cambria, "Times New Roman", serif;
          font-size: 19px;
          line-height: 1.7;
        }
        [data-wblock-bpc-recovered="1"] > header.bpc-recovered-header {
          margin: 0 0 24px;
          padding-bottom: 16px;
          border-bottom: 1px solid #e5e7eb;
        }
        [data-wblock-bpc-recovered="1"] h1 {
          margin: 0 0 12px;
          font-family: nyt-cheltenham, Georgia, serif;
          font-size: clamp(28px, 4vw, 40px);
          font-weight: 700;
          line-height: 1.15;
          color: #121212;
        }
        [data-wblock-bpc-recovered="1"] h2,
        [data-wblock-bpc-recovered="1"] h3,
        [data-wblock-bpc-recovered="1"] h4 {
          margin: 28px 0 12px;
          font-family: nyt-cheltenham, Georgia, serif;
          font-weight: 700;
          line-height: 1.25;
          color: #121212;
        }
        [data-wblock-bpc-recovered="1"] h2 { font-size: 26px; }
        [data-wblock-bpc-recovered="1"] h3 { font-size: 21px; }
        [data-wblock-bpc-recovered="1"] p { margin: 0 0 18px; }
        [data-wblock-bpc-recovered="1"] ul,
        [data-wblock-bpc-recovered="1"] ol { margin: 0 0 18px 24px; padding-left: 16px; }
        [data-wblock-bpc-recovered="1"] li { margin-bottom: 6px; }
        [data-wblock-bpc-recovered="1"] a { color: #0f766e; text-decoration: underline; text-underline-offset: 2px; }
        [data-wblock-bpc-recovered="1"] blockquote { margin: 20px 0; padding: 12px 18px; border-left: 3px solid #121212; background: #f9fafb; }
        [data-wblock-bpc-recovered="1"] hr { border: 0; border-top: 1px solid #e5e7eb; margin: 28px 0; }
        [data-wblock-bpc-recovered="1"] img,
        [data-wblock-bpc-recovered="1"] figure { max-width: 100%; height: auto; border-radius: 6px; }
        [data-wblock-bpc-recovered="1"] svg { max-width: 100%; max-height: 360px; }
        [data-wblock-bpc-recovered="1"] .birdkit-body { margin: 24px 0; padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px; background: #fafafa; font-family: nyt-franklin, system-ui, sans-serif; }
        [data-wblock-bpc-recovered="1"] .embed-title { font-size: 18px; font-weight: 700; margin-bottom: 4px; color: #111827; }
        [data-wblock-bpc-recovered="1"] .last-updated { font-size: 12px; color: #6b7280; margin-bottom: 12px; }
        [data-wblock-bpc-recovered="1"] .graphic-wrapper-link { display: block; text-decoration: none; color: inherit; overflow-x: auto; }
        [data-wblock-bpc-recovered="1"] table { width: 100%; border-collapse: collapse; font-family: nyt-franklin, system-ui, sans-serif; font-size: 13px; }
        [data-wblock-bpc-recovered="1"] th,
        [data-wblock-bpc-recovered="1"] td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center; vertical-align: middle; }
        [data-wblock-bpc-recovered="1"] th.left,
        [data-wblock-bpc-recovered="1"] td.team-cell-td { text-align: left; }
        [data-wblock-bpc-recovered="1"] td.data-cell { background: var(--ft-heat-bg, #f3f4f6); color: var(--ft-heat-text, #111827); font-weight: 600; }
        [data-wblock-bpc-recovered="1"] .team-with-seed { display: inline-flex; align-items: center; gap: 8px; }
        [data-wblock-bpc-recovered="1"] .team-mark { display: inline-flex; align-items: center; gap: 6px; }
        [data-wblock-bpc-recovered="1"] img.team-logo { width: 22px; height: 22px; object-fit: contain; }
        [data-wblock-bpc-recovered="1"] .th-mobile { display: none; }
        [data-wblock-bpc-recovered="1"] .recircLink { margin-top: 10px; font-size: 13px; font-weight: 600; }
        [data-wblock-bpc-recovered="1"] a.showcase-link-container { display: flex; flex-direction: column; gap: 10px; padding: 14px 0; margin: 22px 0; border-top: 1px solid #d1d5db; border-bottom: 1px solid #d1d5db; text-decoration: none; color: #121212; font-family: nyt-franklin, system-ui, sans-serif; }
        [data-wblock-bpc-recovered="1"] .showcase-link { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #6b7280; }
        [data-wblock-bpc-recovered="1"] .showcase-link-inner-content { display: flex; gap: 14px; align-items: center; }
        [data-wblock-bpc-recovered="1"] img.showcase-link-image { width: 120px; height: 90px; object-fit: cover; flex-shrink: 0; border-radius: 6px; }
        [data-wblock-bpc-recovered="1"] .showcase-link-title { font-family: nyt-cheltenham, Georgia, serif; font-size: 18px; font-weight: 600; line-height: 1.25; margin-bottom: 4px; }
        [data-wblock-bpc-recovered="1"] .showcase-link-excerpt { font-size: 13px; color: #4b5563; line-height: 1.4; }`,
        11
      );
    };

    const sanitizeRecoveredSubtree = (root) => {
      // Remove unmounted huge SVG Sankey/Birdkit diagrams (e.g., height="914763") & inline scripts/styles
      for (const el of root.querySelectorAll('.team-sankey-wrapper-class, .sankey, #svelte-announcer, [data-ath-video-stream], ignore style, style')) {
        el.remove();
      }
      for (const svg of root.querySelectorAll('svg')) {
        const h = Number(svg.getAttribute('height') || 0);
        if (h > 600 || svg.classList.contains('chart-svg')) {
          const birdkit = svg.closest('.birdkit-body');
          if (birdkit) birdkit.remove();
          else svg.remove();
        }
      }
    };

    const tryRecoverArticleJson = (articleSel, nextKeys = ['article_body_desktop', 'article_body', 'body_desktop', 'articleBody', 'body'], minLen = 450) => {
      const container = document.querySelector(articleSel);
      if (!container || container.getAttribute('data-wblock-bpc-unlocked') === '1' || !dompurify_loaded) return false;
      const visibleLen = Array.from(container.querySelectorAll('p'))
        .reduce((sum, p) => sum + ((p.textContent || '').trim().length), 0);
      let rawBody = '';
      let nextTitle = '';

      const nextScript = document.querySelector('script#__NEXT_DATA__');
      if (nextScript && nextScript.text) {
        try {
          const nextJson = JSON.parse(nextScript.text);
          const candidate = findKeyJson(nextJson, nextKeys, Math.max(minLen, visibleLen + 200));
          rawBody = normalizeExtractedBody(candidate);
          const foundTitle = findKeyJson(nextJson, ['article_title', 'headline', 'title'], 10);
          if (typeof foundTitle === 'string') nextTitle = foundTitle.trim();
        } catch (_) {}
      }

      if (!rawBody || rawBody.length <= Math.max(minLen, visibleLen + 200)) {
        const ldScript = getArticleJsonScript();
        if (ldScript && ldScript.text) {
          try {
            const ldJson = JSON.parse(ldScript.text);
            const candidate = findKeyJson(ldJson, ['articleBody', 'text'], Math.max(minLen, visibleLen + 200));
            const normalized = normalizeExtractedBody(candidate);
            if (normalized.length > rawBody.length) {
              rawBody = normalized;
            }
            if (!nextTitle && ldJson && typeof ldJson.headline === 'string') {
              nextTitle = ldJson.headline.trim();
            }
          } catch (_) {}
        }
      }

      if (!rawBody || rawBody.length <= Math.max(minLen, visibleLen + 200)) return false;

      const html = /<\s*(?:p|div|h[1-6]|blockquote|ul|ol)\b/i.test(rawBody)
        ? rawBody
        : breakText(rawBody, true)
            .split(/\n{2,}/)
            .map((seg) => `<p>${seg.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`)
            .join('\n');
      const doc = new DOMParser().parseFromString(`<div data-wblock-bpc-recovered="1">${DOMPurify.sanitize(html, dompurify_options)}</div>`, 'text/html');
      const recovered = doc.querySelector('div[data-wblock-bpc-recovered="1"]');
      if (!recovered || !recovered.textContent || recovered.textContent.trim().length <= visibleLen + 150) return false;

      sanitizeRecoveredSubtree(recovered);

      const existingH1 = container.querySelector('h1');
      const titleText = (existingH1 && existingH1.textContent.trim()) || nextTitle || document.title.replace(/\s*-\s*The Athletic.*$/i, '').trim();
      if (!recovered.querySelector('h1') && titleText) {
        const hdr = document.createElement('header');
        hdr.className = 'bpc-recovered-header';
        const h1 = document.createElement('h1');
        h1.textContent = titleText;
        hdr.appendChild(h1);
        recovered.prepend(hdr);
      }

      addRecoveredReaderStyle();
      container.setAttribute('data-wblock-bpc-unlocked', '1');
      container.innerHTML = '';
      container.appendChild(recovered);
      return true;
    };

    const NYT_ATHLETIC_GATE_SEL = 'div#gateway-content, div[data-testid="vi-gateway-container"], div.vi-gateway-container, div[id^="gateway-"], div[data-testid="paywall"], div[data-testid="regiwall"], div[data-testid="inline-message"], div[id^="slideup-"], div#free-apron-cta, div.slideup-free-apron-container, div[class*="regiwall" i], div[class*="paywall-gateway" i]';
    const NYT_IFRAME_GATE_SEL = 'iframe[src*="myaccount.nytimes.com"], iframe[src*="nytimes.com/auth"], iframe[src*="auth.nytimes.com"], iframe[src*="accounts.google.com/gsi"], iframe[title*="log in" i], iframe[title*="sign in" i], iframe[title*="account" i], iframe[id*="regi" i], iframe[id*="auth" i], iframe[id*="paywall" i]';
    const NYT_ATHLETIC_ARTICLE_SEL = 'section[name="articleBody"], article#story, div#article-container-grid, main article, article, main';
    const NYT_REGI_RE = /Keep reading The Times|creating a free account|Log in or create a free account|Unlock this article instantly|free registration|Create a free account|Create a free New York Times account|Subscribe to The Athletic|Log in or subscribe|Already a subscriber\?\s*Log in|You have reached your limit of free articles|Continue reading your article|Thank you for your patience while we verify access/i;
    let bpcNytArchiveTried = false;
    let bpcNytCleaning = false;

    const removeNytModalByTextAndBackdrop = () => {
      let removed = false;
      const safeToRemove = (el) => {
        if (!el || el === document.body || el === document.documentElement) return false;
        if (el.id === '__next' || el.id === 'app' || el.id === 'site-content' || el.id === 'main' || el.id === 'story') return false;
        if (el.matches('article, main, header, nav, footer')) return false;
        if (el.closest('header, nav, footer')) return false;
        return !el.querySelector('article, main, header, nav, footer');
      };

      const matchedLeaves = [];
      for (const el of document.querySelectorAll(`h1, h2, h3, h4, h5, h6, p, span, div, dialog, [role="dialog"], [aria-modal="true"], ${NYT_IFRAME_GATE_SEL}`)) {
        if (el.tagName === 'IFRAME') {
          matchedLeaves.push(el);
          continue;
        }
        if (el.tagName === 'DIV' && el.querySelector('article, main, header, nav, footer')) continue;
        const txt = (el.textContent || '').trim();
        if (txt && txt.length < 500 && NYT_REGI_RE.test(txt)) {
          matchedLeaves.push(el);
        }
      }

      for (const leaf of matchedLeaves) {
        if (!leaf.isConnected) continue;
        let curr = leaf;
        while (curr && curr.parentElement && safeToRemove(curr.parentElement)) {
          curr = curr.parentElement;
        }
        if (safeToRemove(curr)) {
          curr.remove();
          removed = true;
        }
      }

      // Check open Shadow DOM roots & fixed bottom-sheet / dimmed backdrop overlays
      const overlayCandidates = document.querySelectorAll(
        'body > div, body > dialog, #__next > div, #__next > div > div, #__next > div > div > div, #app > div, #app > div > div, #site-content > div, main > div, [role="presentation"], [role="dialog"], [aria-modal="true"], [aria-hidden="true"], [class*="backdrop" i], [class*="overlay" i], [class*="modal" i], [class*="gateway" i], [class*="regi" i], [class*="wall" i], [class*="curtain" i]'
      );
      for (const el of overlayCandidates) {
        if (!el.isConnected || !safeToRemove(el)) continue;
        if (el.shadowRoot && NYT_REGI_RE.test(el.shadowRoot.textContent || '')) {
          el.remove();
          removed = true;
          continue;
        }
        try {
          const st = window.getComputedStyle(el);
          if (st.position !== 'fixed') continue;
          const rect = el.getBoundingClientRect();
          const coversBackdrop = rect.width >= window.innerWidth * 0.5 && rect.height >= window.innerHeight * 0.35;
          const coversBottomSheet = rect.width >= window.innerWidth * 0.5 && rect.bottom >= window.innerHeight - 20 && rect.height >= 120;
          if (coversBackdrop || coversBottomSheet) {
            el.remove();
            removed = true;
          }
        } catch (_) {}
      }

      return removed;
    };

    const cleanNytAthleticOverlays = () => {
      if (bpcNytCleaning) return false;
      bpcNytCleaning = true;
      try {
        const overlays = document.querySelectorAll(
          `${NYT_ATHLETIC_GATE_SEL}, ${NYT_IFRAME_GATE_SEL}, div[id^="ad-"], div.expanded-dock, div.pz-ad-box`
        );
        const hadSel = overlays.length > 0;
        removeDOMElement(...overlays);
        const removedModal = removeNytModalByTextAndBackdrop();
        hideDOMStyle(`div#top-wrapper, div#bottom-wrapper, div#dock-container, div[data-testid="StandardAd"], ${NYT_ATHLETIC_GATE_SEL}, ${NYT_IFRAME_GATE_SEL}`);
        unlockOverflow();
        return hadSel || removedModal;
      } finally {
        bpcNytCleaning = false;
      }
    };

    const insertNytFallbackBanner = (anchor, rawUrl) => {
      if (!anchor || document.getElementById('bpc_archive')) return;
      const cleanUrl = rawUrl.split(/[#?]/)[0];
      const box = document.createElement('div');
      box.id = 'bpc_archive';
      box.setAttribute(
        'style',
        'margin: 14px 0; padding: 10px 14px; border: 1px solid #d1d5db; border-radius: 8px; background: #fffbeb; font-family: system-ui, sans-serif; font-size: 14px; font-weight: 600; color: #991b1b; line-height: 1.5;'
      );
      box.appendChild(document.createTextNode('DueBlocker BPC > Read full article: '));
      const links = [
        ['archive.today', `https://archive.today?run=1&url=${cleanUrl}`],
        ['archive.ph', `https://archive.ph?run=1&url=${cleanUrl}`],
        ['Wayback Machine', `https://web.archive.org/web/*/${cleanUrl}`]
      ];
      links.forEach(([label, href], idx) => {
        if (idx > 0) box.appendChild(document.createTextNode(' | '));
        const a = document.createElement('a');
        a.innerText = label;
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.cssText = 'color: #1d4ed8; text-decoration: underline;';
        box.appendChild(a);
      });
      if (anchor.parentNode) anchor.before(box);
      else anchor.prepend(box);
    };

    const extractAndSwapArticle = (html, targetEl, visibleLen) => {
      if (!html || !targetEl || !dompurify_loaded) return false;
      const parser = new DOMParser();
      const doc = parser.parseFromString(DOMPurify.sanitize(html, dompurify_options), 'text/html');
      const candidate = doc.querySelector(NYT_ATHLETIC_ARTICLE_SEL) || doc.body;
      if (!candidate) return false;

      // Extract only clean prose blocks so unstyled archive CSS/SVGs never break live layout
      const readerBox = document.createElement('div');
      readerBox.id = 'bpc_reader_body';
      readerBox.setAttribute('data-wblock-bpc-unlocked', '1');
      readerBox.setAttribute(
        'style',
        'max-width: 680px; margin: 20px auto; padding: 16px 18px; background: #ffffff; color: #111827; font-family: Georgia, Cambria, "Times New Roman", serif; font-size: 18px; line-height: 1.72; border-top: 2px solid #e5e7eb;'
      );

      let totalChars = 0;
      const seen = new Set();
      for (const node of candidate.querySelectorAll('h2, h3, h4, p, blockquote, li')) {
        if (node.closest('nav, header, footer, aside, form, [id*="paywall" i], [class*="paywall" i]')) continue;
        const txt = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length < 20 || NYT_REGI_RE.test(txt)) continue;
        if (/^Advertisement$|^Continue reading|^Read more/i.test(txt)) continue;
        if (seen.has(txt)) continue;
        seen.add(txt);
        const tag = node.tagName.toLowerCase();
        const out = document.createElement(tag === 'li' ? 'p' : tag);
        out.textContent = txt;
        out.setAttribute(
          'style',
          tag.startsWith('h')
            ? 'margin: 20px 0 10px; font-weight: 700; font-size: 22px; line-height: 1.3; color: #111827;'
            : 'margin: 0 0 16px; color: #1f2937;'
        );
        readerBox.appendChild(out);
        totalChars += txt.length;
      }

      if (totalChars <= visibleLen + 150 || document.getElementById('bpc_reader_body')) {
        return false;
      }

      targetEl.setAttribute('data-wblock-bpc-unlocked', '1');
      const bodySlot = targetEl.querySelector('section[name="articleBody"], #article-container-grid') || targetEl;
      bodySlot.appendChild(readerBox);
      if (func_post) func_post();
      return true;
    };

    const tryArchiveOrWayback = async (rawUrl, articleEl, headlineEl = null) => {
      const targetEl = articleEl || document.querySelector(NYT_ATHLETIC_ARTICLE_SEL);
      const bannerAnchor = headlineEl || targetEl || document.querySelector('main') || document.body;
      if (bannerAnchor) insertNytFallbackBanner(bannerAnchor, rawUrl);
      if (!targetEl || targetEl.getAttribute('data-wblock-bpc-unlocked') === '1') return;
      const visibleLen = Array.from(targetEl.querySelectorAll('p'))
        .reduce((sum, p) => sum + ((p.textContent || '').trim().length), 0);
      const cleanUrl = rawUrl.split(/[#?]/)[0];

      // 1) Try archive.<tld> snapshot fetch
      const archiveUrl = `https://${archiveRandomDomain()}/${cleanUrl}`;
      const archResp = await gmFetch(archiveUrl, { headers: fetch_headers || {} });
      const archHtml = await archResp.text();
      if (archResp.ok && archHtml && extractAndSwapArticle(archHtml, targetEl, visibleLen)) {
        return;
      }

      // 2) Fallback: Wayback Machine public availability API -> snapshot HTML
      try {
        const wbApi = `https://archive.org/wayback/available?url=${encodeURIComponent(cleanUrl)}`;
        const wbMetaResp = await gmFetch(wbApi);
        const wbMetaTxt = await wbMetaResp.text();
        const wbMeta = wbMetaResp.ok && wbMetaTxt ? JSON.parse(wbMetaTxt) : null;
        const snapUrl = wbMeta && wbMeta.archived_snapshots && wbMeta.archived_snapshots.closest
          && wbMeta.archived_snapshots.closest.available
          && wbMeta.archived_snapshots.closest.url;
        if (snapUrl && /^https?:\/\//i.test(snapUrl)) {
          const snapResp = await gmFetch(snapUrl.replace(/^http:\/\//i, 'https://'));
          const snapHtml = await snapResp.text();
          if (snapResp.ok && snapHtml) {
            extractAndSwapArticle(snapHtml, targetEl, visibleLen);
          }
        }
      } catch (_) {}
    };

    const handleNytAthletic = () => {
      if (matchDomain(['myaccount.nytimes.com', 'auth.nytimes.com', 'timesmachine.nytimes.com'])) {
        csDone = true;
        return;
      }

      if (matchDomain('theathletic.com')) {
        if (!window.__wblockAthleticLsCleared) {
          window.__wblockAthleticLsCleared = true;
          try { window.localStorage.clear(); } catch (_) {}
        }
      } else if (window.location.pathname.startsWith('/athletic')) {
        if (!window.__wblockNytAthLsCleared) {
          window.__wblockNytAthLsCleared = true;
          try {
            for (const key of Object.keys(window.localStorage)) {
              if (/athletic|meter|paywall|regi|gateway/i.test(key)) {
                window.localStorage.removeItem(key);
              }
            }
          } catch (_) {}
        }
      }

      if (window.location.pathname.endsWith('/amp') || window.location.pathname.includes('/amp/')) {
        amp_unhide_subscr_section();
        amp_unhide_access_hide('', '*="NOT granted"');
      }

      const gatePresent = Boolean(document.querySelector(NYT_ATHLETIC_GATE_SEL));
      const modalRemoved = cleanNytAthleticOverlays();

      if (!window.__wblockNytObserver && document.documentElement) {
        let lastHref = window.location.href;
        let scheduledClean = false;
        const obs = new window.MutationObserver((mutations) => {
          if (bpcNytCleaning) return;
          if (window.location.href !== lastHref) {
            lastHref = window.location.href;
            bpcNytArchiveTried = false;
            csDoneOnce = false;
            document.querySelectorAll('[data-wblock-bpc-unlocked]').forEach((el) => el.removeAttribute('data-wblock-bpc-unlocked'));
            window.setTimeout(() => handleNytAthletic(), 400);
          }
          let needsClean = false;
          for (const m of mutations) {
            if (m.type === 'attributes') {
              const t = m.target;
              if (t instanceof Element && (t.getAttribute('aria-hidden') === 'true' || t.hasAttribute('inert'))) {
                needsClean = true;
                break;
              }
              continue;
            }
            for (const node of m.addedNodes) {
              if (!(node instanceof Element)) continue;
              if (
                node.tagName === 'IFRAME' ||
                node.tagName === 'DIALOG' ||
                node.matches(NYT_ATHLETIC_GATE_SEL) ||
                node.matches('[role="dialog"], [aria-modal="true"]') ||
                node.querySelector(`${NYT_ATHLETIC_GATE_SEL}, [role="dialog"], [aria-modal="true"], dialog, iframe`) ||
                (!node.querySelector('article, main') && NYT_REGI_RE.test((node.textContent || '').slice(0, 800)))
              ) {
                needsClean = true;
                break;
              }
            }
            if (needsClean) break;
          }
          if (needsClean && !scheduledClean) {
            scheduledClean = true;
            window.requestAnimationFrame(() => {
              scheduledClean = false;
              handleNytAthletic();
            });
          }
        });
        obs.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['aria-hidden', 'inert']
        });
        window.__wblockNytObserver = obs;
        window.setTimeout(() => handleNytAthletic(), 1500);
        window.setTimeout(() => handleNytAthletic(), 3000);
      }

      const articleEl = document.querySelector(NYT_ATHLETIC_ARTICLE_SEL);
      const substantiveWords = articleEl
        ? Array.from(articleEl.querySelectorAll('p'))
            .map((p) => (p.textContent || '').trim())
            .filter((t) => t.length >= 60 && !NYT_REGI_RE.test(t))
            .join(' ')
            .split(/\s+/)
            .filter(Boolean).length
        : 0;
      const bodyText = document.body ? document.body.innerText : '';
      const loginPromptVisible = NYT_REGI_RE.test(bodyText);
      const isArticlePath = /\/\d{4}\/\d{2}\/|\/athletic\/\d+\//i.test(window.location.pathname);
      const looksGated = (gatePresent || modalRemoved || loginPromptVisible) && substantiveWords < 220;
      const silentTruncated = isArticlePath && substantiveWords < 220 && performance.now() > 1400;

      const bannerTarget = articleEl || document.querySelector('article, main');
      if (looksGated || silentTruncated) {
        const recovered = tryRecoverArticleJson(NYT_ATHLETIC_ARTICLE_SEL);
        if (!recovered && !bpcNytArchiveTried) {
          bpcNytArchiveTried = true;
          const headline = document.querySelector('article h1, main h1');
          tryArchiveOrWayback(window.location.href, bannerTarget, headline);
        }
      }
    };

    // Site-specific bypass rules (adapted from Bypass Paywalls Clean Userscript + Chrome Clean)
    const usa_mcc_domains = ['bnd.com', 'charlotteobserver.com', 'elnuevoherald.com', 'fresnobee.com', 'kansas.com', 'kansascity.com', 'kentucky.com', 'mcclatchydc.com', 'miamiherald.com', 'newsobserver.com', 'sacbee.com', 'star-telegram.com', 'thestate.com', 'tri-cityherald.com'];
    const usa_lee_ent_domains = ['buffalonews.com', 'journalnow.com', 'journalstar.com', 'madison.com', 'nwitimes.com', 'omaha.com', 'richmond.com', 'stltoday.com', 'tucson.com', 'tulsaworld.com'];
    const ca_torstar_domains = ['niagarafallsreview.ca', 'stcatharinesstandard.ca', 'thepeterboroughexaminer.com', 'therecord.com', 'thespec.com', 'thestar.com', 'wellandtribune.ca'];
    const uk_reach_domains = ['dailyrecord.co.uk', 'express.co.uk', 'irishmirror.ie', 'mirror.co.uk'];
    const uk_dmg_media_domains = ['dailymail.com', 'thisismoney.co.uk'];
    const uk_iconic_media_domains = ['scotsman.com', 'yorkshirepost.co.uk'];
    const usa_adv_local_domains = ['al.com', 'cleveland.com', 'lehighvalleylive.com', 'masslive.com', 'mlive.com', 'nj.com', 'oregonlive.com', 'pennlive.com', 'silive.com', 'syracuse.com'];
    const usa_arizent_domains = ['americanbanker.com', 'accountingtoday.com', 'benefitnews.com', 'bondbuyer.com', 'dig-in.com', 'financial-planning.com', 'nationalmortgagenews.com'];
    const usa_gannett_domains = ['usatoday.com', 'azcentral.com', 'cincinnati.com', 'commercialappeal.com', 'courier-journal.com', 'democratandchronicle.com', 'desmoinesregister.com', 'detroitnews.com', 'dispatch.com', 'freep.com', 'indystar.com', 'jacksonville.com', 'jsonline.com', 'knoxnews.com', 'news-press.com', 'northjersey.com', 'oklahoman.com', 'palmbeachpost.com', 'tennessean.com'];
    const usa_mng_domains = ['bostonherald.com', 'denverpost.com', 'eastbaytimes.com', 'mercurynews.com', 'ocregister.com', 'pressenterprise.com', 'sandiegouniontribune.com', 'twincities.com'];
    const usa_tribune_domains = ['baltimoresun.com', 'capitalgazette.com', 'chicagotribune.com', 'courant.com', 'dailypress.com', 'mcall.com', 'nydailynews.com', 'orlandosentinel.com', 'pilotonline.com', 'sun-sentinel.com'];
    const usa_conde_nast_domains = ['architecturaldigest.com', 'bonappetit.com', 'cntraveler.com', 'epicurious.com', 'gq.com', 'newyorker.com', 'vanityfair.com', 'vogue.co.uk', 'vogue.com', 'wired.com'];
    const ke_nation_domains = ['businessdailyafrica.com', 'nation.africa', 'monitor.co.ug', 'mwananchi.co.tz', 'mwanaspoti.co.tz', 'thecitizen.co.tz', 'theeastafrican.co.ke'];
    const au_newscorp_domains = ['theaustralian.com.au', 'dailytelegraph.com.au', 'heraldsun.com.au', 'couriermail.com.au', 'adelaidenow.com.au', 'ntnews.com.au', 'themercury.com.au', 'geelongadvertiser.com.au', 'goldcoastbulletin.com.au', 'townsvillebulletin.com.au', 'cairnspost.com.au'];
    const medium_custom_domains = ['medium.com', 'betterprogramming.pub', 'towardsdatascience.com'];

    const cs_default = () => {
      if (csDone || csDoneOnce) return;

      if (matchDomain(medium_custom_domains) || document.querySelector('head > link[href*=".medium.com/"]')) {
        const url = window.location.href;
        const paywall = document.querySelector('article.meteredContent');
        if (paywall) {
          paywall.removeAttribute('class');
          const header = paywall.querySelector('h1');
          if (header) {
            header.before(externalLink(['freedium-mirror.cfd'], 'https://{domain}/{url}', url, 'DueBlocker BPC > Full article:'));
          }
        }
      } else if (window.location.hostname.match(/^www\.thelocal\.(at|ch|com|de|dk|es|fr|it|no|se)$/)) {
        const paywall = document.querySelector('p#articleBodyForbidden');
        if (paywall) {
          removeDOMElement(paywall);
          const article = document.querySelector('div#articleBody');
          if (article) article.removeAttribute('style');
        }
      } else if (matchDomain(['crikey.com.au', 'smartcompany.com.au', 'themandarin.com.au'])) {
        const article = document.querySelector('div.entry-content');
        if (document.querySelector('div#pmc-zephr-paywall') && article) {
          getJsonUrl('div#pmc-zephr-paywall', '', 'div.entry-content > p');
          article.style['max-height'] = 'none';
        }
      } else if (matchDomain('asia.nikkei.com')) {
        const paywall = document.querySelector('div#paywall-offer');
        if (paywall) {
          removeDOMElement(paywall);
          const article = document.querySelector('div#article-body-preview > div');
          const json_script = document.querySelector('script#__NEXT_DATA__');
          if (article && json_script) {
            try {
              const json = JSON.parse(json_script.text);
              const body = json && json.props && json.props.pageProps && json.props.pageProps.data && json.props.pageProps.data.body;
              if (body) {
                const doc = new DOMParser().parseFromString(DOMPurify.sanitize(body.includes('<div>') ? body : `<div>${body}</div>`, dompurify_options), 'text/html');
                const artNew = doc.querySelector('div');
                if (artNew && article.parentNode) article.parentNode.replaceChild(artNew, article);
              }
            } catch (_) {}
          }
        }
      } else if (matchDomain('ft.com')) {
        const paywall_sel = 'div#barrier-page';
        if (document.querySelector(paywall_sel)) {
          const url = window.location.href.split(/[#?]/)[0];
          header_nofix('body', '', 'DueBlocker BPC > open full article (app)', url.replace('/www.', '/app.'));
          getArchive(url, paywall_sel, '', 'div.n-layout__row--content', '', 'div[style*="article-body"]', 'body');
        }
        const html = document.querySelector('html[style*="overflow"]');
        if (html) html.style.overflow = 'visible';
      } else if (matchDomain('wsj.com') && !window.location.pathname.startsWith('/livecoverage/')) {
        const paywall_sel = '.snippet-promotion, div[id*="-snippet-overlay"]';
        if (document.querySelector(paywall_sel)) {
          getArchive(window.location.href, paywall_sel, '', 'article section');
        }
      } else if (matchDomain('bloomberg.com')) {
        document.querySelectorAll('html[class], body[class]').forEach((e) => e.removeAttribute('class'));
        hideDOMStyle('div#fortress-container-root, div.canopy-container');
        unlockOverflow();
      } else if (matchDomain('foreignaffairs.com')) {
        window.setTimeout(() => {
          removeDOMElement(document.querySelector('.paywall'), document.querySelector('.loading-indicator'), document.querySelector('.messages--container--bottom'));
          document.querySelectorAll('.article-dropcap').forEach((e) => e.classList.add('loaded'));
        }, 800);
      } else if (matchDomain('foreignpolicy.com')) {
        const ungated = document.querySelector('div.content-ungated');
        if (ungated) {
          removeDOMElement(ungated);
          const gated = document.querySelector('div.content-gated');
          if (gated) {
            if (document.body.classList.contains('is-fp-insider')) getJsonUrl('div.content-gated', { rm_class: 'content-gated' }, 'div.content-gated');
            else gated.classList.remove('content-gated');
          }
        }
      } else if (matchDomain('businessinsider.com')) {
        document.querySelectorAll('section.post-story-body-content div.lazy-holder[style] > img[class]').forEach((elem) => {
          elem.removeAttribute('class');
          elem.parentNode.removeAttribute('class');
          elem.parentNode.removeAttribute('style');
        });
      } else if (matchDomain('businessinsider.jp')) {
        const pw = document.querySelector('div.piano-paywall-container[hidden]');
        if (pw) pw.removeAttribute('hidden');
      } else if (matchDomain('forbes.com')) {
        removeDOMElement(...document.querySelectorAll('div.halfway-hardwall-insertion-point'));
        document.querySelectorAll('html[class], body[class]').forEach((e) => e.removeAttribute('class'));
      } else if (matchDomain('telegraph.co.uk')) {
        hideDOMStyle('[class^="subwall"], .advert, .commercial-unit');
      } else if (matchDomain(['independent.co.uk', 'the-independent.com'])) {
        hideDOMStyle('div.indy-paywall-banner');
      } else if (matchDomain('theatlantic.com')) {
        hideDOMStyle('aside#paywall, div[class^="LostInventoryMessage_"]');
      } else if (matchDomain(['epaper.prothomalo.com', 'prothomalo.com'])) {
        hideDOMStyle('#paywallAnchor, .login-popup-backdrop, .paywall1, #premiumPopup, #divSubscriptionPopUpMessage, #TrialPopUpMessage, div.site-overlay { display: none !important; visibility: hidden !important; pointer-events: none !important; }');
        removeDOMElement(
          ...document.querySelectorAll('#paywallAnchor, .login-popup-backdrop, .paywall1, #premiumPopup, #divSubscriptionPopUpMessage, #TrialPopUpMessage, div.site-overlay, div.modal-backdrop')
        );
        document.querySelectorAll('[paywallpage]').forEach((el) => el.removeAttribute('paywallpage'));
        for (const root of [document.documentElement, document.body]) {
          if (root && root.style && (root.style.overflow === 'hidden' || root.style.position === 'fixed')) {
            root.style.overflow = 'auto';
            root.style.position = 'static';
          }
        }
      } else if (matchDomain(['nytimes.com', 'theathletic.com'])) {
        handleNytAthletic();
      } else if (matchDomain('washingtonpost.com')) {
        hideDOMStyle('wp-ad-wrapper, div[data-qa$="-ad"], div[data-component="Ad"], div[data-qa="overlay-container"]');
        unlockOverflow();
        const wapoGateSel = 'div[data-qa="paywall"], div[id^="paywall-"], div.paywall-overlay';
        if (document.querySelector(wapoGateSel) && !tryRecoverArticleJson('div.article-body, article, main')) {
          getArchive(window.location.href, wapoGateSel, '', 'div.article-body, article, main');
        }
      } else if (matchDomain('statnews.com')) {
        getArchive(window.location.href, 'div.restricted-content-breaker', '', '.the-content', '', 'main section, div[style*="counter-reset:"]');
      } else if (matchDomain('project-syndicate.org')) {
        if (!window.location.pathname.startsWith('/onpoint/')) {
          getArchive(window.location.href, 'div.paywall--base', '', 'main > article');
        }
      } else if (matchDomain('puck.news')) {
        getArchive(window.location.href, 'div.puck-article-page__paywall-slot', '', 'article');
      } else if (matchDomain('nature.com')) {
        getArchive(window.location.href, 'div.app-access-wall, h2#access-options', '', 'article');
      } else if (matchDomain(['belfasttelegraph.co.uk', 'independent.ie'])) {
        getArchive(window.location.href, 'div#flip-pay:not(:empty)', '', 'article section');
      } else if (matchDomain('thediplomat.com')) {
        const pw = document.querySelector('aside#tda-gated-appendix');
        if (pw) {
          removeDOMElement(pw, document.querySelector('section#tda-gated-body'));
          const hidden = document.querySelector('aside[hidden] > div#app_story_content');
          if (hidden) {
            hidden.removeAttribute('style');
            hidden.className = 'td-prose';
            hidden.parentNode.removeAttribute('hidden');
          }
        }
      } else if (matchDomain('economictimes.indiatimes.com')) {
        const pw = document.querySelector('section.prime_paywall');
        if (pw) {
          removeDOMElement(pw);
          const content = document.querySelector('div.content1, div.artText');
          const full_text = document.querySelector('div.paywall.p1');
          if (content && full_text) content.innerText = breakText(full_text.innerText);
          addStyle('div.pageContent {height: auto !important;}');
        }
      } else if (matchDomain('financialexpress.com')) {
        const pw = document.querySelector('div.paywall');
        if (pw) pw.classList.remove('paywall');
        hideDOMStyle('div.pcl-wrap');
      } else if (matchDomain('hindustantimes.com')) {
        const pw = document.querySelector('.paywall');
        if (pw) pw.classList.remove('paywall');
        document.querySelectorAll('.hide').forEach((e) => e.classList.remove('hide'));
        hideDOMStyle('div.paywall-container');
      } else if (matchDomain('indianexpress.com')) {
        if (window.location.pathname.endsWith('/lite/')) {
          amp_unhide_access_hide('="(usertrace.ruleEngineResponseDto.actionName = \'allow_access\')"', '', 'div.ev-premium-paywall');
        } else {
          const pw = document.querySelector('div.paywall[style]');
          if (pw) { pw.removeAttribute('class'); pw.removeAttribute('style'); }
        }
      } else if (matchDomain('livemint.com')) {
        const pw = document.querySelector('div.paywall');
        if (pw) pw.classList.remove('paywall');
        removeDOMElement(...document.querySelectorAll('div[class^="storyPaywall_paywallStory_"]'));
      } else if (matchDomain('deccanherald.com')) {
        if (!window.location.pathname.startsWith('/amp/')) amp_redirect('div.paywall');
      } else if (matchDomain(['thehindu.com', 'thehindubusinessline.com'])) {
        if (!window.location.pathname.endsWith('/amp/')) {
          if (matchDomain('www.thehindu.com')) amp_redirect('div#artmeterpv');
          else {
            const pw = document.querySelector('body.articlepaywall');
            if (pw) pw.classList.remove('articlepaywall');
          }
        }
      } else if (matchDomain('thequint.com')) {
        if (!window.location.pathname.startsWith('/amp/')) amp_redirect('div#paywall-widget', '', '/amp/story' + window.location.pathname);
        else {
          removeDOMElement(document.querySelector('div.paywall-card'));
          const div_hidden = document.querySelector('div.qt-amp-story-container-class');
          if (div_hidden) div_hidden.classList.remove('qt-amp-story-container-class');
        }
      } else if (matchDomain('outlookindia.com')) {
        const pw = document.querySelector('div.paywall');
        if (pw) {
          removeDOMElement(pw);
          const json_script = getArticleJsonScript();
          if (json_script) {
            try {
              const json = JSON.parse(json_script.text);
              const content = document.querySelector('div#articleBody');
              if (json && json.articleBody && content) {
                content.innerHTML = '';
                const p = document.createElement('p');
                p.innerText = parseHtmlEntities(json.articleBody).replace(/\n/g, '$&\r\n');
                content.appendChild(p);
              }
            } catch (_) {}
          }
        }
      } else if (matchDomain('interestingengineering.com')) {
        const pw = document.querySelector('div#paywall-div');
        if (pw) {
          removeDOMElement(pw);
          const json_script = document.querySelector('script[type="application/ld+json"]');
          if (json_script) {
            try {
              const json = JSON.parse(json_script.text);
              const art = json['@graph'] && json['@graph'].find((x) => x['@type'] === 'NewsArticle' && x.hasPart && x.hasPart.value);
              const body = document.querySelector('div.body-content') || document.querySelector('div#article-content');
              if (art && body) body.innerText = breakText(art.hasPart.value);
            } catch (_) {}
          }
        }
      } else if (matchDomain('science.org')) {
        removeDOMElement(document.querySelector('div.alert-read-limit'));
        document.body && document.body.classList.remove('alert-read-limit__overlay');
      } else if (matchDomain('quora.com')) {
        removeDOMElement(...document.querySelectorAll('div[class*="_overlay"]'));
        document.querySelectorAll('div.content-monetization-wall').forEach((w) => w.classList.remove('content-monetization-wall'));
      } else if (matchDomain('slideshare.net')) {
        document.querySelectorAll('.limit-overlay').forEach((e) => e.classList.remove('limit-overlay'));
      } else if (matchDomain('unherd.com')) {
        removeDOMElement(document.querySelector('div#premiumpreview'));
        const pc = document.querySelector('div#premiumcontent');
        if (pc) pc.removeAttribute('id');
      } else if (matchDomain('worldeconomics.com')) {
        removeDOMElement(document.querySelector('div#paywall'));
        document.querySelectorAll('div.blurred, div.blurredImage').forEach((e) => e.classList.remove('blurred', 'blurredImage'));
        document.body && document.body.classList.remove('noscroll');
      } else if (matchDomain('timeshighereducation.com')) {
        removeDOMElement(document.querySelector('div.paywall-active'));
        document.querySelectorAll('div.paywall-fade').forEach((e) => e.classList.remove('paywall-fade'));
      } else if (matchDomain(usa_arizent_domains)) {
        const gate = document.querySelector('.inline-gate');
        if (gate) gate.classList.remove('inline-gate');
        document.querySelectorAll('.inline-gated').forEach((e) => e.classList.remove('inline-gated'));
      } else if (matchDomain(usa_adv_local_domains)) {
        document.querySelectorAll('.article__paragraph--blur').forEach((e) => e.classList.remove('article__paragraph--blur'));
      } else if (matchDomain(usa_lee_ent_domains.concat(ca_torstar_domains)) || document.querySelector('head > meta[name="tncms-access-version"]')) {
        removeDOMElement(document.querySelector('div.subscriber-offers'), ...document.querySelectorAll('div.subscription-required, div.redacted-overlay'));
        document.querySelectorAll('div.subscriber-only').forEach((elem) => {
          if (elem.classList.contains('encrypted-content')) {
            let decoded = '';
            const t = elem.innerText;
            for (let i = 0; i < t.length; i++) {
              const s = t.charCodeAt(i);
              decoded += (s >= 33 && s <= 126) ? String.fromCharCode(33 + (s - 33 + 47) % 94) : t.charAt(i);
            }
            const doc = new DOMParser().parseFromString('<div>' + DOMPurify.sanitize(decoded) + '</div>', 'text/html');
            const cNew = doc.querySelector('div');
            if (cNew && elem.parentNode) elem.parentNode.replaceChild(cNew, elem);
          }
          elem.removeAttribute('style');
          elem.removeAttribute('class');
        });
      } else if (matchDomain(usa_mcc_domains) || document.querySelector('head > link[href^="https://mcclatchy-d.openx.net"]')) {
        window.setTimeout(() => {
          const pw = document.querySelector('p#yzwall');
          if (pw) {
            removeDOMElement(pw);
            document.querySelectorAll('.yzfade, .yzarret').forEach((e) => e.removeAttribute('class'));
          }
        }, 800);
      } else if (matchDomain(usa_mng_domains)) {
        if (window.location.pathname.endsWith('/amp/')) amp_unhide_subscr_section('div.ampWrapperInside, div#paywall');
        else getJsonUrl('#server-paywall', '', 'div.body-copy', { art_append: 1, art_class: 'body-copy' });
      } else if (matchDomain(usa_tribune_domains)) {
        getJsonUrl('div.sspw-wrapper', '', 'div.body-copy', { art_class: 'body-copy' });
      } else if (matchDomain(usa_gannett_domains)) {
        getArchive(window.location.href, 'aside.gnt_rb', '', 'article');
      } else if (matchDomain(usa_conde_nast_domains)) {
        document.querySelectorAll('div.map_wrapper').forEach((e) => { e.style.visibility = 'visible'; });
        hideDOMStyle('aside.paywall-bar, div[class^="MessageBannerWrapper-"]');
      } else if (matchDomain(au_newscorp_domains)) {
        if (window.location.pathname.endsWith('/amp') || window.location.pathname.includes('/amp/')) {
          amp_unhide_subscr_section();
          amp_unhide_access_hide('', '*="NOT granted"');
        }
        hideDOMStyle('div#story-paywall, div#subscription-barrier, div.paywall-handler, div[class*="subscription-wall" i], div[class*="subscribe-wall" i], div[class*="paywall-prompt" i], div.cdp-paywall, div[id^="newscorp-paywall"]', 13);
        const paywallNodes = document.querySelectorAll('div#story-paywall, div#subscription-barrier, div.paywall-handler, div[class*="subscription-wall" i], div[class*="subscribe-modal" i], div.cdp-paywall, div[data-t="paywall"]');
        for (const pw of paywallNodes) {
          if (pw && !pw.querySelector('article, main, header, nav, footer')) removeDOMElement(pw);
        }
        unlockOverflow();
        const isArticleView = window.location.pathname !== '/' && !document.querySelector('meta[property="og:type"][content*="product" i]');
        const art = document.querySelector('div#story-body, div.story-body, article#story, article, main');
        if (isArticleView && art && art.getAttribute('data-wblock-bpc-unlocked') !== '1') {
          const words = Array.from(art.querySelectorAll('p'))
            .map((p) => (p.textContent || '').trim())
            .filter((t) => t.length >= 50)
            .join(' ')
            .split(/\s+/)
            .filter(Boolean).length;
          if (words < 160 && !tryRecoverArticleJson('div#story-body, div.story-body, article, main') && paywallNodes.length > 0 && !bpcUniversalArchiveTried) {
            bpcUniversalArchiveTried = true;
            tryArchiveOrWayback(window.location.href, art, document.querySelector('article h1, main h1, h1'));
          }
        }
      } else if (matchDomain(ke_nation_domains)) {
        removeDOMElement(...document.querySelectorAll('div.modal, [id*="wall"], section.wall-guard'));
        document.querySelectorAll('.nmgp').forEach((e) => e.classList.remove('nmgp'));
        document.querySelectorAll('aside[hidden]').forEach((e) => e.removeAttribute('hidden'));
      } else if (matchDomain(uk_dmg_media_domains)) {
        document.body && document.body.classList.remove('is-paywalled-article');
      } else if (matchDomain(uk_iconic_media_domains)) {
        const prem = document.querySelector('div.premium.no-entitlement');
        if (prem) prem.classList.remove('premium', 'no-entitlement');
      } else if (matchDomain(uk_reach_domains)) {
        hideDOMStyle('div#pp-prompt');
      } else if (document.querySelector('head > script[src*=".axate.io/"]')) {
        const prem = document.querySelector('.premium, div[class*="-premium"]');
        if (prem) prem.removeAttribute('class');
      } else if (document.querySelector('head > link[href$=".wallkit.net"]')) {
        const pw = document.querySelector('div.wkwp-paywall');
        if (pw) pw.removeAttribute('class');
        hideDOMStyle('div.wkwp-paywall-block');
      } else {
        csDone = true;
      }

      ads_hide();
      leaky_paywall_unhide();
    };

    const UNIVERSAL_AUTH_PATH_RE = /^(?:\/(?:login|signin|sign-in|signup|register|auth|oauth|sso|account|subscribe|pricing|payment|billing|myaccount|cart|basket|checkouts|onepagecheckout)(?:\/|$)|\/checkout(?:\/(?:cart|bag|payment|shipping|review|confirm))?\/?$)/i;
    const UNIVERSAL_VENDOR_WALL_SEL = [
      '.tp-modal', '.tp-backdrop', '.tp-iframe-wrapper', '.piano-paywall',
      '[class*="piano-offer" i]', '[id^="piano_"]', '[id^="tinypass"]',
      '#pmc-zephr-paywall', '[class*="zephr-paywall" i]', '[id^="poool-"]:not(:empty)',
      '[class*="pelcro" i]', '.wkwp-paywall-block', '.qi-paywall-container',
      '#issuem-leaky-paywall-nag', '[class*="evolok" i]', '.fc-ab-root',
      '.fc-dialog-overlay', '#gateway-content', '.paywall-overlay', '.metered-paywall',
      '#paywallAnchor', '.login-popup-backdrop.paywall1', '#premiumPopup',
      '#subscription-barrier', '[class*="subscription-wall" i]',
      '[class*="paywall-prompt" i]',
      '#regwall', '.regwall', '#newscorp-paywall', '.cdp-paywall',
      '[data-testid="paywall-modal"]', '[data-testid="regiwall"]',
      '[class*="paywall-modal" i]', '[class*="paywall-overlay" i]', '[class*="paywall-backdrop" i]'
    ].join(', ');
    const UNIVERSAL_PAYWALL_TEXT_RE = /Keep reading The Times|Log in or create a free account|Unlock this article|Unlock full digital access|free registration to continue|Subscribe to continue reading|Subscribe to read|Subscribe now to read|Subscribe to unlock|Subscribe for unlimited access|Become a subscriber|This content is for subscribers|This story is for subscribers only|To read the full story|Already a subscriber\?|You have reached your.*(?:free article|reading) limit|Free articles remaining|Sign in to continue reading|Log in to continue reading|Create a free account to read|Sign up for free to continue reading|For an uninterrupted Ad free experience subscribe|পত্রিকা ফ্রি পড়তে সাইন ইন করুন|বাকি অংশ পড়তে.*(?:সাইন ইন|লগইন|সাবস্ক্রাইব)|ফ্রি পড়তে নিবন্ধন|সাবস্ক্রিপশন করলে পাবেন/i;
    let bpcUniversalArchiveTried = false;
    let bpcUniversalCleaning = false;

    const isLikelyPaywalledArticlePage = () => {
      const p = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
      if (p === '/' || p.length < 6) return false;
      if (/^\/(?:index\.html?|shop|store|cart|basket|checkouts?|category|categories|tag|tags|author|search|product|products|collections|deals|about|contact|privacy|terms)(?:\/|$)/i.test(p)) {
        return false;
      }
      if (document.querySelector('meta[property="og:type"][content*="product" i]') || document.body?.classList.contains('woocommerce')) {
        return false;
      }
      if (document.querySelector('meta[property="og:type"][content*="article" i], meta[name="parsely-type"][content="post"], [itemprop="articleBody"], article time')) {
        return true;
      }
      return /(?:\/\d{4}\/\d{2}\/|\/article\/|\/story\/|\/news\/|-\d{6,})/i.test(p);
    };

    const runUniversalPaywallEngine = () => {
      if (matchDomain(['nytimes.com', 'theathletic.com'])) return;
      if (UNIVERSAL_AUTH_PATH_RE.test(window.location.pathname)) return;
      if (document.body && (document.body.classList.contains('woocommerce') || document.querySelector('meta[name="shopify-digital-wallet"], script[src*="cdn.shopify.com"]'))) {
        if (!document.querySelector('meta[property="og:type"][content*="article" i]')) return;
      }
      if (bpcUniversalCleaning) return;
      bpcUniversalCleaning = true;

      try {
        let removedSomething = false;
        const safeEl = (el) => {
          if (!el || el === document.body || el === document.documentElement) return false;
          if (el.matches('main, article, header, nav, footer')) return false;
          if (el.closest('header, nav, footer')) return false;
          if (el.querySelector('main, article, header, nav, footer')) return false;
          if (el.querySelector('input[type="password"], form[action*="login"], form[action*="cart"]')) return false;
          return true;
        };

        // 1. Remove known A-Z vendor paywall gates cleanly (skip invisible placeholders or inline content)
        for (const el of document.querySelectorAll(UNIVERSAL_VENDOR_WALL_SEL)) {
          if (!safeEl(el)) continue;
          try {
            const st = window.getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            if (st.display === 'none' || (rect.width === 0 && rect.height === 0)) continue;
          } catch (_) {}
          el.remove();
          removedSomething = true;
        }

        // 2. Detect multi-language paywall/login modals & popups by text + modal structure
        for (const leaf of document.querySelectorAll('h1, h2, h3, h4, p, span, div, [role="dialog"], [aria-modal="true"]')) {
          if (leaf.tagName === 'DIV' && leaf.querySelector('main, article, header, nav, footer')) continue;
          const txt = (leaf.textContent || '').trim();
          if (!txt || txt.length > 600 || !UNIVERSAL_PAYWALL_TEXT_RE.test(txt)) continue;

          let curr = leaf;
          while (curr && curr.parentElement && safeEl(curr.parentElement) && (curr.parentElement.textContent || '').length < 3500) {
            curr = curr.parentElement;
          }
          if (!safeEl(curr)) continue;
          let stPos = '';
          try { stPos = window.getComputedStyle(curr).position; } catch (_) {}
          const looksLikeWall = stPos === 'fixed' || stPos === 'sticky' ||
            curr.matches('[role="dialog"], [aria-modal="true"]') ||
            /paywall|wall|popup|modal|overlay|backdrop|gate|regi|curtain|subscribe|nag/i.test(`${curr.id || ''} ${curr.className || ''}`);
          if (looksLikeWall) {
            curr.remove();
            removedSomething = true;
          }
        }

        if (removedSomething) {
          // 3. Sweep orphaned dimmed backdrops, unlock scroll, and unblur content
          for (const bg of document.querySelectorAll('div.site-overlay, div.modal-backdrop, [class*="backdrop" i], [class*="paywall-overlay" i], body > div[style*="position: fixed"]')) {
            if (!safeEl(bg)) continue;
            try {
              const st = window.getComputedStyle(bg);
              const rect = bg.getBoundingClientRect();
              if (st.position === 'fixed' && rect.width >= window.innerWidth * 0.5 && rect.height >= window.innerHeight * 0.4 && !(bg.innerText || '').trim()) {
                bg.remove();
              } else if (bg.classList.contains('site-overlay') || bg.classList.contains('modal-backdrop')) {
                bg.remove();
              }
            } catch (_) {}
          }

          addStyle(
            'html, body { overflow-y: auto !important; } article *, main *, .entry-content *, .post-content *, .article-body * { filter: none !important; -webkit-filter: none !important; mask-image: none !important; -webkit-mask-image: none !important; }',
            12
          );
          for (const root of [document.documentElement, document.body]) {
            if (!root) continue;
            root.removeAttribute('inert');
            if (root.getAttribute('aria-hidden') === 'true') root.removeAttribute('aria-hidden');
            if (root.style && (root.style.overflow === 'hidden' || root.style.overflowY === 'hidden' || root.style.position === 'fixed')) {
              root.style.overflow = 'auto';
              if (root.style.position === 'fixed') root.style.position = 'static';
            }
          }
          for (const blurred of document.querySelectorAll('.blurred, .blurredImage, .truncated, [class*="paywall-blur" i]')) {
            blurred.classList.remove('blurred', 'blurredImage', 'truncated');
            blurred.style.maxHeight = 'none';
            blurred.style.filter = 'none';
          }

          amp_unhide_subscr_section();
          amp_unhide_access_hide();

          // 4. Silent inline JSON recovery ONLY on truncated article pages (never inject archive banners on generic sites)
          if (isLikelyPaywalledArticlePage() && !matchDomain(['epaper.prothomalo.com']) && !/^epaper\./i.test(host)) {
            const art = document.querySelector('article, main, div.entry-content, div.post-content, div.article-body');
            if (art && art.getAttribute('data-wblock-bpc-unlocked') !== '1') {
              const words = Array.from(art.querySelectorAll('p'))
                .map((p) => (p.textContent || '').trim())
                .filter((t) => t.length >= 50)
                .join(' ')
                .split(/\s+/)
                .filter(Boolean).length;
              if (words < 160) {
                tryRecoverArticleJson('article, main, div.entry-content, div.post-content, div.article-body');
              }
            }
          }
        }
      } finally {
        bpcUniversalCleaning = false;
      }
    };

    const run = () => {
      for (let n = 0; n < 4; n++) {
        setTimeout(() => {
          if (bpcFeatures.bpcPaywallBypass !== false) cs_default();
          if (bpcFeatures.universalLoginWallBypass !== false) runUniversalPaywallEngine();
        }, n * 300);
      }
      if (bpcFeatures.universalLoginWallBypass !== false && !window.__wblockUniversalObs && document.documentElement) {
        let scheduled = false;
        const obs = new window.MutationObserver((mutations) => {
          if (bpcUniversalCleaning) return;
          for (const m of mutations) {
            if (m.addedNodes && m.addedNodes.length > 0) {
              if (!scheduled) {
                scheduled = true;
                window.requestAnimationFrame(() => {
                  scheduled = false;
                  if (bpcFeatures.bpcPaywallBypass !== false) cs_default();
                  runUniversalPaywallEngine();
                });
              }
              break;
            }
          }
        });
        obs.observe(document.documentElement, { childList: true, subtree: true });
        window.__wblockUniversalObs = obs;
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
      run();
    }
  };

  getSettings().then((settings) => {
    if (!settings.enabled || isHostInList(host, settings.disabledSites)) return;
    if (!settings.features.bpcPaywallBypass && !settings.features.universalLoginWallBypass) return;
    startBpc(settings.features);
  });
})();
