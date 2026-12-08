(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const learner = globalThis.WBlockLearningEngine;
  const filtersApi = globalThis.WBlockFilters || null;
  if (!cfg || cfg.isCloudflareChallenge()) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, isStoreEdition, STORAGE_KEY, getSettings, saveSettings, normalizeHost, isHostInList, cleanUrlString } = cfg;
  const host = normalizeHost(location.hostname);
  const isTopFrame = window.top === window;

  let currentSettings = null;
  let currentLearning = null;
  let compiledCustomFilters = null;
  let paywallCleanedOnPage = false;
  const sentLearnedSelectors = new Set();
  let highAdDensityReported = false;

  // --- 1. Tracking URL Parameter Cleanup (Client-Side SPA & Redirect Fallback) ---
  const cleanCurrentUrl = () => {
    if (!isTopFrame || !currentSettings) return;
    if (!currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (!currentSettings.features.trackingCleaner) return;
    if (cfg.isCloudflareChallenge()) return;

    const orig = location.href;
    const cleaned = cleanUrlString(orig);
    if (cleaned && cleaned !== orig) {
      try {
        history.replaceState(history.state, '', cleaned);
        api.runtime.sendMessage({ action: 'wblock:stat', key: 'trackersCleaned', delta: 1 }).catch(() => {});
      } catch (_) {}
    }
  };

  // --- 2. Zapper Style Injection & Paywall / Anti-Adblock CSS ---
  const ADBLOCK_NAG_CSS = `
    .fc-ab-root,
    .fc-dialog-overlay,
    [data-wblock-nag-hidden="1"],
    body > div:has(img[src*="getadmiral.com"]):not(:has(main, article, header, footer)),
    body > div:has(a[href*="getadmiral.com"]):not(:has(main, article, header, footer)),
    body > div:has(a[href*="%67e%74%61%64%6d%69%72%61%6c" i]):not(:has(main, article, header, footer)),
    body > div:has(a[href*="/pb/?utm_source="]):not(:has(main, article, header, footer)),
    body > div:has(a[href*="utm_medium=pb"][href*="utm_campaign=e"]):not(:has(main, article, header, footer)),
    body > div:has(a[href*="6M6VTS3mmHXGbFjM8"]):not(:has(main, article, header, footer)),
    div:has(> div > a[href*="/pb/?utm_source="]):not(:has(main, article, header, footer)),
    [class^="fc-ab-"],
    [class*="adblock-modal"]:not(:has(main, article, header, footer)) {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  `;

  const PAYWALL_CSS = `
    .tp-modal,
    .tp-backdrop,
    #gateway-content,
    .paywall-overlay,
    .metered-paywall,
    .qi-paywall-container,
    #paywallAnchor,
    .login-popup-backdrop.paywall1,
    #premiumPopup,
    [data-testid="paywall-modal"]:not(:has(main, article, header, footer)),
    [class*="paywall-overlay"]:not(:has(main, article, header, footer)),
    [id*="paywall-modal"]:not(:has(main, article, header, footer)),
    #subscription-barrier:not(:has(main, article, header, footer)),
    [class*="subscription-wall" i]:not(:has(main, article, header, footer)),
    [class*="subscribe-wall" i]:not(:has(main, article, header, footer)),
    [class*="subscribe-modal" i]:not(:has(main, article, header, footer)),
    [class*="paywall-prompt" i]:not(:has(main, article, header, footer)) {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  `;

  const ensureStyleEl = (id, cssText) => {
    let el = document.getElementById(id);
    if (!cssText) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== cssText) {
      el.textContent = cssText;
    }
  };

  const SKIP_PAYWALL_HOSTS = ['youtube.com', 'youtu.be', 'google.com', 'github.com', 'gitlab.com', 'gmail.com', 'accounts.google.com'];
  const isAuthPath = () =>
    /^\/(?:login|signin|sign-in|signup|register|auth|oauth|sso|account|subscribe|pricing|payment|billing|cart|basket|checkouts|onepagecheckout)(?:\/|$)/i.test(location.pathname) ||
    /^\/checkout(?:\/(?:cart|bag|payment|shipping|review|confirm))?\/?$/i.test(location.pathname);
  const isYouTubeHost = isHostInList(host, ['youtube.com', 'youtu.be']);
  const isFacebookHost = isHostInList(host, ['facebook.com', 'fb.com']);
  const isGoogleSearchHost = host === 'google.com' || /^google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host);
  const isBingHost = isHostInList(host, ['bing.com']);
  const isDdgHost = isHostInList(host, ['duckduckgo.com']);
  const isYahooSearchHost = host === 'search.yahoo.com';
  const isNytOrAthleticHost = isHostInList(host, ['nytimes.com', 'theathletic.com']);
  const isProthomAloHost = isHostInList(host, ['prothomalo.com']);
  const isPmcHost = isHostInList(host, [
    'variety.com',
    'deadline.com',
    'hollywoodreporter.com',
    'rollingstone.com',
    'billboard.com',
    'indiewire.com',
    'tvline.com',
    'sheknows.com',
    'bgr.com',
    'robbreport.com',
    'spy.com',
    'sportico.com',
    'wwd.com',
    'goldderby.com'
  ]);

  const UNIVERSAL_WEB_AD_CSS = `
    ins.adsbygoogle,
    amp-ad,
    amp-embed[type="taboola"],
    amp-embed[type="outbrain"],
    amp-sticky-ad,
    [id^="div-gpt-ad"],
    [id^="google_ads_iframe"],
    iframe[id^="google_ads_"],
    iframe[name^="google_ads"],
    iframe[title="3rd party ad content"],
    iframe[title*="3rd party ad" i],
    iframe[aria-label="Advertisement"],
    iframe[src*="safeframe"],
    iframe[src*="doubleclick.net"],
    iframe[src*="googlesyndication.com"],
    iframe[src*="googleadservices.com"],
    iframe[src*="amazon-adsystem.com"],
    iframe[src*="adnxs.com"],
    iframe[src*="criteo."],
    iframe[src*="/adserver/"],
    iframe[src*="pubmatic"],
    iframe[src*="rubiconproject"],
    iframe[src*="openx"],
    [id^="taboola-"],
    .trc_rbox_outer,
    .trc_related_container,
    .OUTBRAIN,
    div.ob-widget,
    [id^="outbrain_widget"],
    .mgbox,
    [id^="mgid-"],
    [id^="cnx-"],
    .cnx-main-container,
    [class*="connatix"],
    [id^="vdo_ai_"],
    .vdo-container,
    .primis-ad,
    [id^="primis_"],
    [data-ad-slot],
    [data-ad-client],
    [data-ad-unit],
    [data-adunit],
    [data-ad-region],
    [data-ad-name],
    [data-ad-id],
    [data-ad-pod],
    [data-dfp],
    [data-gpt-ad],
    [data-google-query-id],
    [data-lang="বিজ্ঞাপন"],
    [data-lang="Advertisement"],
    [data-lang="Sponsored"],
    [aria-label="Advertisement"],
    [aria-label="advertisement"],
    [aria-label="Sponsored"],
    [aria-label="Sponsored Content"],
    [aria-label="Ads"],
    #top-ad,
    [id^="top-ad-"],
    [id^="anchor-ad"],
    [id^="bottom-ad"],
    [id^="mid-ad"],
    [id^="sidebar-ad"],
    [id^="right-ad"],
    [id^="left-ad"],
    .adsBox,
    .adBox,
    .adsbox,
    .adbox,
    .ad-box,
    .ad_box,
    .adunitContainer,
    .adUnitContainer,
    .ad-unit-container,
    .ad-banner,
    .ad_banner,
    .banner-ad,
    .banner_ad,
    #ad-banner,
    #ad_banner,
    #banner_ad,
    .ad-slot,
    .ad_slot,
    .adslot,
    .ad-unit,
    .ad_unit,
    .adunit,
    .ad-wrapper,
    .ad_wrapper,
    .ad-container,
    .ad_container,
    .dfp-ad,
    .dfp-ad-unit,
    [id^="dfp-ad-"],
    [class*="dfp-ad"],
    [class*="pmc-ad"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .pmc-a-ad:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .admz,
    .admz-label,
    [class*="AdSlot"],
    [class*="AdUnit"],
    .sticky-ad,
    #sticky-ad,
    .ad-sticky,
    [data-testid="sticky-ad"],
    [data-is-adhesion-ad]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [data-google-container-id]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [id^="pmc-adm-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [data-ad-size]:not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, form, input)),
    [data-ad-tar]:not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, form, input)),
    [class*="ads-container"]:not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, form, input)),
    [id^="ad-hybrid-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [id^="ad-halfpage-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [id^="ad-leaderboard-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [id^="ad-billboard-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    [id^="ad-mrec-"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-hybrid:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-block:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-halfpage:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-leaderboard:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-billboard:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .ad-mrec:not(:has(main, article, header, nav, footer, h1, h2, p)),
    div[data-type="billboard"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    div[data-type="halfpage"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    div[data-type="leaderboard"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    div[data-type="mrec"]:not(:has(main, article, header, nav, footer, h1, h2, p)),
    .advertisement,
    .advertisement-container,
    .ad-placeholder,
    .sponsored-content-banner,
    .stream-native-banner,
    .na-banner-slot,
    aside.na-banner-slot,
    .crack-stream-col-2.na-banner-slot,
    aside.stream-help-info,
    [data-openuri],
    iframe[src*="gripping-table.com"],
    iframe[src*="openorder.pro"],
    a[href*="openorder.pro"],
    body > a[target="_blank"]:empty,
    div[class^="▶"],
    [data-openuri*="budgetezy.org"],
    a[href*="imgcdnngx.com"],
    a[href="//"][target="_blank"],
    .wblock-hidden-ad {
      display: none !important;
      height: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      overflow: hidden !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
    }
  `;

  const PMC_VARIETY_AD_CSS = `
    /* Collapse ONLY genuine PMC / Variety ad wrappers (strict :not(:has(main, article, ...)) prevents hiding article shells) */
    .lrv-u-min-height-800:not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, figure, picture, video)),
    div[class*="lrv-u-min-height-"]:has(> div[data-device][data-width], > [id^="pmc-adm-"], > [id^="var-dsk-"], > [id^="var-mob-"], > [data-is-adhesion-ad]):not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, figure, picture, video)),
    div[data-device][data-width]:has([data-priority], [data-is-adhesion-ad], [id^="var-dsk-"], [id^="var-mob-"], [id^="pmc-adm-"], .adw-728, .adw-300, .adw-970, .adw-1, .adh-90, .adh-250, .adh-600, .adh-1):not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, figure, picture, video)),
    div[class*="u-margin-"]:has(> .lrv-u-min-height-800, > div[data-device][data-width], > [id^="pmc-adm-"], > [id^="var-dsk-"], > [id^="var-mob-"]):not(:has(main, article, header, nav, footer, h1, h2, h3, h4, p, section, ul, ol, figure, picture, video)),
    [id^="var-dsk-"]:not(:has(main, article, h1, h2, p)),
    [id^="var-mob-"]:not(:has(main, article, h1, h2, p)),
    .adw-728:not(:has(main, article, h1, h2, p)),
    .adw-300:not(:has(main, article, h1, h2, p)),
    .adw-970:not(:has(main, article, h1, h2, p)),
    .adw-1:not(:has(main, article, h1, h2, p)),
    .adh-90:not(:has(main, article, h1, h2, p)),
    .adh-250:not(:has(main, article, h1, h2, p)),
    .adh-600:not(:has(main, article, h1, h2, p)),
    .adh-1:not(:has(main, article, h1, h2, p)) {
      display: none !important;
      min-width: 0 !important;
      width: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      overflow: hidden !important;
    }
  `;

  const PROTHOMALO_AD_CSS = `
    .z0DEq:has(> iframe.row-widget[src*="/static-"]),
    iframe.row-widget[src*="/static-"] {
      display: none !important;
      height: 0 !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
  `;

  const GOOGLE_SEARCH_AD_CSS = `
    #tads,
    #tadsb,
    #bottomads,
    #tvcap,
    #rhs #tads,
    .commercial-unit-desktop-top,
    .commercial-unit-desktop-rhs,
    .commercial-unit-mobile-top,
    .cu-container,
    .pla-unit,
    .pla-unit-container,
    [data-text-ad],
    .uEierd,
    div[aria-label="Ads"],
    div[data-dtld]:has(a[href*="/aclk"]) {
      display: none !important;
    }
  `;

  const SEARCH_ENGINE_AD_CSS = `
    li.b_ad,
    .b_ad,
    .b_adTop,
    .b_adBottom,
    .sb_add,
    .results--ads,
    #ads,
    [data-testid="ad"],
    ol.searchCenterTopAds,
    ol.searchCenterBottomAds,
    .dd.ads,
    .compList.ads {
      display: none !important;
    }
  `;

  const NYT_ATHLETIC_AD_CSS = `
    div[data-testid="StandardAd"],
    [data-testid^="StandardAd"],
    [data-testid="ad-slot"],
    [data-testid^="ad-container"],
    #top-wrapper,
    #bottom-wrapper,
    #sponsor-wrapper,
    #leaderboard-wrapper,
    [id^="dfp-ad-"],
    [id^="story-ad-"],
    [class*="AdSlot"],
    [class*="AdUnit"],
    .nytc---ad {
      display: none !important;
      height: 0 !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
  `;

  const countedWebAds = new WeakSet();
  const clearHiddenAds = () => {
    for (const el of document.querySelectorAll('.wblock-hidden-ad')) {
      el.classList.remove('wblock-hidden-ad');
    }
  };

  const applyCustomFilterStyles = () => {
    if (!currentSettings || !filtersApi || !compiledCustomFilters) {
      ensureStyleEl('wblock-custom-filters-style', '');
      return;
    }
    const active = currentSettings.enabled &&
      !isHostInList(host, currentSettings.disabledSites) &&
      currentSettings.features.customFiltersEnabled !== false;
    if (!active) {
      ensureStyleEl('wblock-custom-filters-style', '');
      return;
    }
    const css = filtersApi.getCosmeticCssForHost(compiledCustomFilters, host);
    ensureStyleEl('wblock-custom-filters-style', css);
  };

  const refreshCustomFilters = async () => {
    if (!filtersApi) return;
    try {
      const cached = typeof filtersApi.getCosmeticCache === 'function'
        ? await filtersApi.getCosmeticCache()
        : null;
      if (cached) {
        compiledCustomFilters = cached;
        applyCustomFilterStyles();
        return;
      }
      const store = await filtersApi.getFilterStore();
      if ((!store.lists || store.lists.length === 0) && (!store.myFilters || !store.myFilters.trim())) {
        compiledCustomFilters = { globalCosmetic: [], domainCosmetic: {}, domainCosmeticExclude: {} };
        applyCustomFilterStyles();
        return;
      }
      // Guard content tabs against parsing multi-megabyte raw filter lists directly; compile small stores or myFilters only
      let approxBytes = (store.myFilters || '').length;
      for (const l of store.lists || []) approxBytes += (l && l.rawText ? l.rawText.length : 0);
      compiledCustomFilters = approxBytes <= 600000
        ? filtersApi.compileAllEnabledFilters(store)
        : filtersApi.parseFilterText(store.myFilters || '');
      applyCustomFilterStyles();
    } catch (_) {}
  };

  const applyStyles = () => {
    if (!currentSettings) return;
    const active = currentSettings.enabled && !isHostInList(host, currentSettings.disabledSites);

    applyCustomFilterStyles();

    // Zapper rules
    const zapSelectors = active && Array.isArray(currentSettings.zapperRules[host])
      ? currentSettings.zapperRules[host]
      : [];
    const zapCss = zapSelectors.map((sel) => `${sel} { display: none !important; }`).join('\n');
    ensureStyleEl('wblock-zapper-style', zapCss);

    // Anti-adblock nag CSS runs on all non-excluded sites (including /checkout/ articles); paywall CSS skips auth pages and Store Edition
    const shouldNagClean = isTopFrame && active && currentSettings.features.paywallCleaner && !isHostInList(host, SKIP_PAYWALL_HOSTS);
    const paywallCssText = shouldNagClean
      ? ((isStoreEdition || isAuthPath()) ? ADBLOCK_NAG_CSS : `${ADBLOCK_NAG_CSS}\n${PAYWALL_CSS}`)
      : '';
    ensureStyleEl('wblock-paywall-style', paywallCssText);

    // Universal Web & Search Ad Blocker CSS (YouTube and Facebook use dedicated suites)
    const shouldWebAdClean = active && currentSettings.features.webAdBlocker && !isYouTubeHost && !isFacebookHost;
    if (!shouldWebAdClean) {
      ensureStyleEl('wblock-web-ad-style', '');
      ensureStyleEl('wblock-learned-ad-style', '');
      clearHiddenAds();
      return;
    }
    let css = UNIVERSAL_WEB_AD_CSS;
    if (isGoogleSearchHost) css += '\n' + GOOGLE_SEARCH_AD_CSS;
    if (isBingHost || isDdgHost || isYahooSearchHost) css += '\n' + SEARCH_ENGINE_AD_CSS;
    if (isNytOrAthleticHost) css += '\n' + NYT_ATHLETIC_AD_CSS;
    if (isProthomAloHost) css += '\n' + PROTHOMALO_AD_CSS;
    if (isPmcHost) css += '\n' + PMC_VARIETY_AD_CSS;
    ensureStyleEl('wblock-web-ad-style', css);

    const learnedSelectors = currentSettings.features.adaptiveLearning &&
      currentLearning &&
      currentLearning.learnedAdRules &&
      Array.isArray(currentLearning.learnedAdRules[host])
      ? currentLearning.learnedAdRules[host]
      : [];
    const learnedCss = learnedSelectors
      .map((sel) => `${sel}:not(:has(main, article, header, nav, footer, h1, h2, h3, p, form, input)) { display: none !important; height: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }`)
      .join('\n');
    ensureStyleEl('wblock-learned-ad-style', learnedCss);
  };

  // --- 3. Soft-Paywall / Scroll-Lock Runtime Cleaner ---
  const PAYWALL_MODAL_SELECTORS = [
    '.fc-ab-root', '.fc-dialog-overlay', '.tp-modal', '.tp-backdrop',
    '#gateway-content', '.paywall-overlay', '.metered-paywall',
    '.qi-paywall-container', '[data-testid="paywall-modal"]',
    '#paywallAnchor', '.login-popup-backdrop.paywall1', '#premiumPopup',
    '[class^="fc-ab-"]', '#subscription-barrier', '[class*="subscription-wall" i]',
    '[class*="subscribe-wall" i]', '[class*="subscribe-modal" i]',
    '[class*="paywall-prompt" i]', '#regwall', '.regwall', '#newscorp-paywall', '.cdp-paywall'
  ];

  const ADBLOCK_NAG_TEXT_RE = /Please consider allowing ads|Please disable your ad\s?blocker|Disabl(?:e|ing) your ad\s?blocker|Turn off your ad\s?blocker|We noticed? you(?:'re| are) using an ad\s?blocker|detected an ad\s?blocker|Ad\s?blocker detected|It looks like you(?:'re| are) using an ad\s?blocker|Continue without supporting|By viewing ads, you help allow|Support Our Journalism by Disabling|adding us to your ad\s?blocker|Allow ads on\b|VRM by Admiral/i;

  const safeDecodeUrl = (raw) => {
    if (!raw || typeof raw !== 'string') return '';
    try {
      return decodeURIComponent(raw);
    } catch (_) {
      return raw.replace(/%([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
  };

  const hideNagOverlay = (el) => {
    if (!el || !el.style) return false;
    const already = el.getAttribute('data-wblock-nag-hidden') === '1';
    if (!already) el.setAttribute('data-wblock-nag-hidden', '1');
    el.style.setProperty('display', 'none', 'important');
    el.style.setProperty('visibility', 'hidden', 'important');
    el.style.setProperty('opacity', '0', 'important');
    el.style.setProperty('pointer-events', 'none', 'important');
    el.style.setProperty('z-index', '-9999', 'important');
    return !already;
  };

  const runPaywallCleanup = () => {
    if (!isTopFrame || !currentSettings) return;
    if (!currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (!currentSettings.features.paywallCleaner) return;
    if (isHostInList(host, SKIP_PAYWALL_HOSTS)) return;
    if (cfg.isCloudflareChallenge()) return;

    const safeNagEl = (el) => {
      if (!el || el === document.body || el === document.documentElement) return false;
      if (el.matches('main, article, header, nav, footer')) return false;
      if (el.closest('header, nav, footer')) return false;
      return !el.querySelector('main, article, header, nav, footer');
    };

    const strictAuth = isStoreEdition || isAuthPath();
    let removedSomething = false;
    const modalSelectors = strictAuth
      ? ['.fc-ab-root', '.fc-dialog-overlay', '[class^="fc-ab-"]']
      : PAYWALL_MODAL_SELECTORS;
    for (const sel of modalSelectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (node && node.parentNode && safeNagEl(node)) {
          node.remove();
          removedSomething = true;
        }
      }
    }

    // Hide Admiral (handles arbitrary percent-encoded links like g%65%74admiral / getadmir%61%6c / /pb/?utm_source=)
    for (const marker of document.querySelectorAll('a[href], img[src]')) {
      const rawUrl = marker.getAttribute('href') || marker.getAttribute('src') || '';
      if (!rawUrl) continue;
      const decodedUrl = safeDecodeUrl(rawUrl);
      if (!/(?:^|\/\/|\.)getadmiral\.com/i.test(decodedUrl) && !/forms\.gle\/6M6VTS3mmHXGbFjM8|\/pb\/\?utm_source=/i.test(rawUrl)) {
        continue;
      }
      let curr = marker;
      while (curr && curr.parentElement && safeNagEl(curr.parentElement) && (curr.parentElement.textContent || '').length < 3000) {
        curr = curr.parentElement;
      }
      if (safeNagEl(curr) && hideNagOverlay(curr)) {
        removedSomething = true;
      }
    }

    // Generic multi-site anti-adblock / "Allow ads" popup detection (Randomized classes like Admiral)
    for (const leaf of document.querySelectorAll('h1, h2, h3, h4, p, div, span, button')) {
      if (leaf.tagName === 'DIV' && leaf.querySelector('main, article, header, nav, footer')) continue;
      const txt = (leaf.textContent || '').trim();
      if (!txt || txt.length > 500 || !ADBLOCK_NAG_TEXT_RE.test(txt)) continue;

      let curr = leaf;
      while (curr && curr.parentElement && safeNagEl(curr.parentElement) && (curr.parentElement.textContent || '').length < 3000) {
        curr = curr.parentElement;
      }
      if (!safeNagEl(curr)) continue;
      let stPos = '';
      try { stPos = getComputedStyle(curr).position; } catch (_) {}
      const hasFixedChild = Array.from(curr.children).some((c) => {
        try { return getComputedStyle(c).position === 'fixed'; } catch (_) { return false; }
      });
      const looksLikeNagModal = stPos === 'fixed' || stPos === 'sticky' ||
        hasFixedChild ||
        curr.parentElement === document.body ||
        curr.matches('[role="dialog"], [aria-modal="true"]') ||
        /adblock|admiral|nag|modal|dialog|overlay|popup|fc-/i.test(`${curr.id || ''} ${curr.className || ''}`);
      if (looksLikeNagModal && hideNagOverlay(curr)) {
        removedSomething = true;
      }
    }

    // Unlock scroll ONLY if we actually hid/removed a paywall or anti-adblock overlay
    const hasExplicitWall = removedSomething || Boolean(
      document.querySelector('[data-wblock-nag-hidden="1"], [class*="paywall"][class*="backdrop"], [class*="paywall"][class*="wall"], [id*="paywall"][class*="lock"]')
    );

    if (hasExplicitWall) {
      for (const rootEl of [document.documentElement, document.body]) {
        if (!rootEl) continue;
        const cs = getComputedStyle(rootEl);
        if (cs.overflow === 'hidden' || cs.overflowY === 'hidden') {
          rootEl.style.setProperty('overflow', 'auto', 'important');
          rootEl.style.setProperty('overflow-y', 'auto', 'important');
          rootEl.style.setProperty('padding-right', '0px', 'important');
          removedSomething = true;
        }
        if (cs.position === 'fixed') {
          rootEl.style.setProperty('position', 'static', 'important');
          removedSomething = true;
        }
      }
    }

    if (removedSomething && !paywallCleanedOnPage) {
      paywallCleanedOnPage = true;
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'paywallsCleaned', delta: 1 }).catch(() => {});
    }
  };

  // --- 3B. Universal Web, Search Engine, NYTimes & The Athletic Ad Cleanup ---
  const GOOGLE_SPONSORED_LABELS = new Set([
    'sponsored', 'sponsored result', 'sponsored results', 'ad', 'ads', 'প্রায়োজিত'
  ]);

  const hideWebAdNode = (el) => {
    if (!el || el.nodeType !== 1) return 0;
    if (!el.classList.contains('wblock-hidden-ad')) {
      el.classList.add('wblock-hidden-ad');
    }
    if (countedWebAds.has(el)) return 0;
    countedWebAds.add(el);
    return 1;
  };

  const cleanGoogleSearchAds = () => {
    let delta = 0;
    const directSelectors = [
      '#tads', '#tadsb', '#bottomads', '#tvcap',
      '.commercial-unit-desktop-top', '.commercial-unit-desktop-rhs',
      '.commercial-unit-mobile-top', '.cu-container', '.pla-unit',
      '.pla-unit-container', '[data-text-ad]', '.uEierd', 'div[aria-label="Ads"]'
    ];
    for (const sel of directSelectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (el.closest('.wblock-hidden-ad') && !el.classList.contains('wblock-hidden-ad')) continue;
        delta += hideWebAdNode(el);
      }
    }

    const scope = document.getElementById('center_col') || document.getElementById('main') || document;
    const candidates = scope.querySelectorAll('.MjjYud, div[data-dtld], g-card, g-scrolling-carousel');
    for (const card of candidates) {
      if (card.classList.contains('wblock-hidden-ad') || card.closest('.wblock-hidden-ad')) continue;
      if (card.querySelector('#rso, #search, #center_col, #main, #botstuff, .MjjYud')) continue;

      const hasAclk = Boolean(card.querySelector('a[href*="/aclk?"], a[href*="googleadservices.com/pagead/aclk"], a[data-rw*="aclk"]'));
      if (hasAclk && (card.matches('div[data-dtld], g-scrolling-carousel') || card.querySelector('.pla-unit, [data-text-ad]'))) {
        delta += hideWebAdNode(card);
        continue;
      }

      const badges = card.querySelectorAll('span, div[role="heading"], h2, h3');
      let hasSponsoredLabel = false;
      let checked = 0;
      for (const b of badges) {
        if (++checked > 10) break;
        const txt = (b.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (txt && GOOGLE_SPONSORED_LABELS.has(txt)) {
          hasSponsoredLabel = true;
          break;
        }
      }
      if (hasSponsoredLabel && (hasAclk || card.querySelector('a[data-pcu], a[href*="googleadservices"]'))) {
        delta += hideWebAdNode(card);
      }
    }
    return delta;
  };

  const cleanNytimesAndAthleticAds = () => {
    let delta = 0;
    const adNodes = document.querySelectorAll(
      'div[data-testid="StandardAd"], [data-testid^="StandardAd"], [data-testid="ad-slot"], [data-testid^="ad-container"], [id^="dfp-ad-"], [id^="story-ad-"], [id^="div-gpt-ad"], #top-wrapper, #bottom-wrapper, #sponsor-wrapper, #leaderboard-wrapper, [class*="AdSlot"], [class*="AdUnit"], .nytc---ad'
    );
    for (const node of adNodes) {
      delta += hideWebAdNode(node);
      let cur = node.parentElement;
      for (let depth = 0; depth < 2 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
        if (cur.querySelector('article, h1, h2, h3, main')) break;
        const pTags = cur.querySelectorAll('p');
        if (pTags.length > 0) break;
        const label = (cur.textContent || '').replace(/\s+/g, ' ').trim();
        if (label.length <= 45 && /^(advertisement|skip advertisement|supported by)?$/i.test(label)) {
          delta += hideWebAdNode(cur);
          cur = cur.parentElement;
        } else {
          break;
        }
      }
    }
    return delta;
  };

  const AD_LABEL_RE = /^(advertisement|advertisements|sponsored|sponsored content|skip advertisement|supported by|বিজ্ঞাপন)$/i;

  const collapseEmptyAdAncestors = (node) => {
    let delta = 0;
    let cur = node.parentElement;
    for (let depth = 0; depth < 6 && cur && cur !== document.body && cur !== document.documentElement; depth++) {
      if (cur.classList.contains('wblock-hidden-ad')) break;
      if (cur.querySelector('article, main, nav, header, footer, h1, h2, h3, form, input')) break;
      const hasRealParagraph = Array.from(cur.querySelectorAll('p')).some(
        (p) => (p.textContent || '').trim().length > 40
      );
      if (hasRealParagraph) break;
      const text = (cur.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length <= 45 && (text === '' || AD_LABEL_RE.test(text))) {
        delta += hideWebAdNode(cur);
        cur = cur.parentElement;
      } else {
        break;
      }
    }
    return delta;
  };

  const cleanUniversalAdWrappers = () => {
    let delta = 0;
    const canLearnSelectors = Boolean(
      isTopFrame &&
      learner &&
      currentSettings &&
      currentSettings.features.adaptiveLearning &&
      !isGoogleSearchHost &&
      !isBingHost &&
      !isDdgHost &&
      !isYahooSearchHost &&
      !isYouTubeHost &&
      !isFacebookHost &&
      !isHostInList(host, ['github.com', 'stackoverflow.com'])
    );
    const knownLearned = canLearnSelectors &&
      currentLearning &&
      currentLearning.learnedAdRules &&
      Array.isArray(currentLearning.learnedAdRules[host])
      ? new Set(currentLearning.learnedAdRules[host])
      : new Set();
    const discoveredSelectors = [];
    const noteLearnedAdNode = (target) => {
      if (!canLearnSelectors || !target) return;
      if (sentLearnedSelectors.size + discoveredSelectors.length >= 12) return;
      const sel = learner.extractSafeAdSelector(target);
      if (!sel || sentLearnedSelectors.has(sel) || knownLearned.has(sel)) return;
      sentLearnedSelectors.add(sel);
      discoveredSelectors.push(sel);
    };

    const adNodes = document.querySelectorAll(
      'ins.adsbygoogle, amp-ad, amp-sticky-ad, [id^="div-gpt-ad"], [id^="google_ads_iframe"], iframe[name^="google_ads"], iframe[title="3rd party ad content"], iframe[src*="safeframe"], [id^="taboola-"], .OUTBRAIN, div.ob-widget, .mgbox, [id^="cnx-"], .cnx-main-container, [data-ad-slot], [data-ad-unit], [data-ad-size], [data-ad-tar], [data-google-query-id], [data-google-container-id], [data-is-adhesion-ad], [data-lang="বিজ্ঞাপন"], [data-lang="Advertisement"], #top-ad, [id^="top-ad-"], [id^="anchor-ad"], [id^="ad-hybrid-"], [id^="ad-halfpage-"], [id^="ad-leaderboard-"], [id^="ad-billboard-"], [id^="ad-mrec-"], .adsBox, .adBox, .adsbox, .adunitContainer, .adUnitContainer, [class*="ads-container"], .ad-banner, .ad_banner, .ad-slot, .ad-unit, .ad-wrapper, .ad-container, .ad-hybrid, .ad-block, .ad-halfpage, .ad-leaderboard, .ad-billboard, .ad-mrec, .advertisement, .pmc-a-ad, [id^="pmc-adm-"], [id^="var-dsk-"], [id^="var-mob-"], .adw-728, .adw-300, .adw-970, .adw-1, .adh-90, .adh-250, .adh-600, .adh-1, .admz, .dfp-ad-unit, [id^="dfp-ad-"], [class*="dfp-ad"], [class*="AdSlot"], [class*="AdUnit"]'
    );
    for (const node of adNodes) {
      if (node.closest('.wblock-hidden-ad') && !node.classList.contains('wblock-hidden-ad')) continue;
      if (node.querySelector('article, main, nav, header, footer, h1, h2, section')) continue;
      if (!countedWebAds.has(node)) {
        countedWebAds.add(node);
        delta += 1;
        noteLearnedAdNode(node);
      }
      delta += collapseEmptyAdAncestors(node);
    }

    // Catch 1st-party / direct-sold banner boxes labeled "Advertisement" or "বিজ্ঞাপন" (Prothom Alo, Variety, news sites)
    if (!isGoogleSearchHost && !isBingHost && !isDdgHost && !isYahooSearchHost && !isHostInList(host, ['github.com', 'stackoverflow.com'])) {
      const labelNodes = document.querySelectorAll('span, p, div');
      let scanned = 0;
      for (const lbl of labelNodes) {
        if (++scanned > 1800) break;
        if (lbl.children.length > 2) continue;
        const txt = (lbl.textContent || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length > 25 || !AD_LABEL_RE.test(txt)) continue;
        let box = lbl.parentElement;
        for (let up = 0; up < 2 && box && box !== document.body && box !== document.documentElement; up++) {
          if (box.classList.contains('wblock-hidden-ad')) break;
          if (box.querySelector('article, main, nav, h1, h2, form, input')) break;
          const boxText = (box.textContent || '').replace(/\s+/g, ' ').trim();
          const hasAdMedia = Boolean(box.querySelector('iframe, ins, [id^="div-gpt-ad"], a > img, img'));
          if (hasAdMedia && boxText.length <= 45) {
            const rect = box.getBoundingClientRect();
            if (rect.height <= 650) {
              delta += hideWebAdNode(box);
              noteLearnedAdNode(box);
              delta += collapseEmptyAdAncestors(box);
              break;
            }
          }
          box = box.parentElement;
        }
      }
    }

    if (discoveredSelectors.length > 0) {
      api.runtime.sendMessage({
        action: 'wblock:learn:adSelector',
        host,
        selectors: discoveredSelectors
      }).catch(() => {});
    }
    return delta;
  };

  const runWebAdCleanup = () => {
    if (!isTopFrame || !currentSettings) return;
    if (!currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (!currentSettings.features.webAdBlocker) return;
    if (isYouTubeHost || isFacebookHost || cfg.isCloudflareChallenge()) return;

    let delta = 0;
    if (isGoogleSearchHost) {
      delta += cleanGoogleSearchAds();
    }
    if (isNytOrAthleticHost) {
      delta += cleanNytimesAndAthleticAds();
    }
    delta += cleanUniversalAdWrappers();

    if (delta > 0) {
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'webAdsBlocked', delta }).catch(() => {});
      if (delta >= 8 && !highAdDensityReported && currentSettings.features.adaptiveLearning && host) {
        highAdDensityReported = true;
        api.runtime.sendMessage({
          action: 'wblock:learn:signal',
          host,
          riskDelta: 10,
          signal: 'high-ad-density',
          reason: 'Heavy intrusive ad density observed'
        }).catch(() => {});
      }
    }
  };

  // --- 4. Interactive Element Zapper ---
  let zapperActive = false;
  let zapperOverlay = null;
  let zapperBanner = null;
  let hoveredElement = null;

  const buildUniqueSelector = (el) => {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) {
      const sel = `#${CSS.escape(el.id)}`;
      try {
        if (document.querySelectorAll(sel).length === 1) return sel;
      } catch (_) {}
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        part = `#${CSS.escape(cur.id)}`;
        parts.unshift(part);
        break;
      }
      const classes = Array.from(cur.classList || [])
        .filter((c) => c && !c.startsWith('wblock-') && /^[A-Za-z_][\w-]*$/.test(c))
        .slice(0, 2);
      if (classes.length > 0) {
        part += '.' + classes.map((c) => CSS.escape(c)).join('.');
      }
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((s) => s.tagName === cur.tagName);
        if (siblings.length > 1) {
          const idx = siblings.indexOf(cur) + 1;
          part += `:nth-of-type(${idx})`;
        }
      }
      parts.unshift(part);
      const candidate = parts.join(' > ');
      try {
        if (document.querySelectorAll(candidate).length === 1) {
          return candidate;
        }
      } catch (_) {}
      cur = cur.parentElement;
      if (parts.length >= 5) break;
    }
    return parts.join(' > ');
  };

  const onZapperBlockTrap = (e) => {
    if (!zapperActive) return;
    if (zapperBanner && zapperBanner.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };

  const stopZapper = () => {
    zapperActive = false;
    hoveredElement = null;
    if (zapperOverlay) zapperOverlay.remove();
    if (zapperBanner) zapperBanner.remove();
    const activeStyle = document.getElementById('wblock-zapper-active-style');
    if (activeStyle) activeStyle.remove();
    zapperOverlay = null;
    zapperBanner = null;
    window.removeEventListener('mousemove', onZapperMove, true);
    window.removeEventListener('click', onZapperClick, true);
    window.removeEventListener('pointerdown', onZapperBlockTrap, true);
    window.removeEventListener('mousedown', onZapperBlockTrap, true);
    window.removeEventListener('mouseup', onZapperBlockTrap, true);
    window.removeEventListener('touchstart', onZapperBlockTrap, true);
    window.removeEventListener('keydown', onZapperKey, true);
  };

  const updateOverlayRect = (el) => {
    if (!zapperOverlay || !el) return;
    const r = el.getBoundingClientRect();
    zapperOverlay.style.top = `${r.top}px`;
    zapperOverlay.style.left = `${r.left}px`;
    zapperOverlay.style.width = `${r.width}px`;
    zapperOverlay.style.height = `${r.height}px`;
    zapperOverlay.style.display = r.width > 0 && r.height > 0 ? 'block' : 'none';
  };

  const onZapperMove = (e) => {
    if (!zapperActive) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (!target || target === zapperOverlay || target === zapperBanner || zapperBanner?.contains(target)) return;
    if (target === document.body || target === document.documentElement) return;
    hoveredElement = target;
    updateOverlayRect(target);
  };

  const onZapperKey = (e) => {
    if (!zapperActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stopZapper();
    } else if ((e.key === 'ArrowUp' || e.key === 'w') && hoveredElement && hoveredElement.parentElement && hoveredElement.parentElement !== document.body) {
      e.preventDefault();
      e.stopPropagation();
      hoveredElement = hoveredElement.parentElement;
      updateOverlayRect(hoveredElement);
    }
  };

  const onZapperClick = async (e) => {
    if (!zapperActive) return;
    if (zapperBanner && zapperBanner.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const target = hoveredElement || e.target;
    stopZapper();
    if (!target || target === document.body || target === document.documentElement) return;

    const selector = buildUniqueSelector(target);
    if (!selector) return;
    try { document.querySelector(selector); } catch (_) { return; }

    target.style.setProperty('display', 'none', 'important');
    const settings = await getSettings();
    const list = Array.isArray(settings.zapperRules[host]) ? settings.zapperRules[host] : [];
    if (!list.includes(selector)) {
      list.push(selector);
      settings.zapperRules[host] = list;
      currentSettings = await saveSettings(settings);
      applyZapperRules();
    }
  };

  const startZapper = () => {
    if (!isTopFrame || zapperActive) return;
    zapperActive = true;

    zapperOverlay = document.createElement('div');
    Object.assign(zapperOverlay.style, {
      position: 'fixed',
      zIndex: '2147483646',
      pointerEvents: 'none',
      background: 'rgba(99, 102, 241, 0.24)',
      border: '2px solid #6366f1',
      borderRadius: '4px',
      boxSizing: 'border-box',
      display: 'none'
    });

    zapperBanner = document.createElement('div');
    Object.assign(zapperBanner.style, {
      position: 'fixed',
      top: '14px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      background: '#0f172a',
      color: '#f8fafc',
      padding: '8px 14px',
      borderRadius: '999px',
      border: '1px solid #334155',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      display: 'flex',
      alignItems: 'center',
      gap: '10px'
    });
    zapperBanner.textContent = 'DueBlocker Zapper: Click element to hide · ↑ parent · Esc cancel';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    Object.assign(cancelBtn.style, {
      background: '#334155',
      color: '#f8fafc',
      border: 'none',
      borderRadius: '999px',
      padding: '3px 10px',
      cursor: 'pointer',
      fontSize: '12px'
    });
    cancelBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      stopZapper();
    });
    zapperBanner.appendChild(cancelBtn);

    (document.body || document.documentElement).appendChild(zapperOverlay);
    (document.body || document.documentElement).appendChild(zapperBanner);
    ensureStyleEl('wblock-zapper-active-style', 'iframe { pointer-events: none !important; }');

    window.addEventListener('mousemove', onZapperMove, true);
    window.addEventListener('click', onZapperClick, true);
    window.addEventListener('pointerdown', onZapperBlockTrap, true);
    window.addEventListener('mousedown', onZapperBlockTrap, true);
    window.addEventListener('mouseup', onZapperBlockTrap, true);
    window.addEventListener('touchstart', onZapperBlockTrap, true);
    window.addEventListener('keydown', onZapperKey, true);
  };

  // --- Initialization & Listeners ---
  let toastEl = null;
  let toastTimer = null;
  const showRedirectAlertToast = (targetHost, autoLearned) => {
    if (!isTopFrame) return;
    const parent = document.body || document.documentElement;
    if (!parent) return;
    if (toastEl) {
      try { toastEl.remove(); } catch (_) {}
      toastEl = null;
    }
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    const toast = document.createElement('div');
    toast.id = 'dueblocker-redirect-toast';
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '18px',
      right: '18px',
      zIndex: '2147483647',
      background: 'rgba(15, 23, 42, 0.96)',
      color: '#f8fafc',
      border: '1px solid #38bdf8',
      borderRadius: '10px',
      padding: '10px 14px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12.5px',
      lineHeight: '1.35',
      boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      maxWidth: '340px',
      display: 'flex',
      alignItems: 'center',
      gap: '10px'
    });
    const textWrap = document.createElement('div');
    const title = document.createElement('div');
    title.style.fontWeight = '600';
    title.style.color = '#7dd3fc';
    title.textContent = autoLearned
      ? 'Redirect Blocked & Auto-Learned'
      : 'Redirect Blocked (Logged to Learning)';
    const sub = document.createElement('div');
    sub.style.color = '#cbd5e1';
    sub.textContent = targetHost ? `Target: ${targetHost}` : 'Suspicious popunder/redirect stopped';
    textWrap.appendChild(title);
    textWrap.appendChild(sub);

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    Object.assign(closeBtn.style, {
      background: 'transparent',
      border: 'none',
      color: '#94a3b8',
      fontSize: '16px',
      cursor: 'pointer',
      padding: '0 4px',
      lineHeight: '1'
    });
    closeBtn.addEventListener('click', () => {
      try { toast.remove(); } catch (_) {}
      toastEl = null;
    });

    toast.appendChild(textWrap);
    toast.appendChild(closeBtn);
    parent.appendChild(toast);
    toastEl = toast;
    toastTimer = setTimeout(() => {
      try { toast.remove(); } catch (_) {}
      if (toastEl === toast) toastEl = null;
    }, 3800);
  };

  document.addEventListener('wblock-popunder-blocked', (ev) => {
    const blockedUrl = ev && ev.detail && typeof ev.detail.url === 'string' ? ev.detail.url : '';
    api.runtime.sendMessage({
      action: 'wblock:popunder:blocked',
      url: blockedUrl,
      pageHost: host
    }).catch(() => {});
  });

  // Forward sandboxed Userscript GM_xmlhttpRequest calls to background service worker
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.__dbUsBridge !== 'req') return;
    const { id, kind, payload } = ev.data;
    if (!currentSettings || !currentSettings.enabled || (currentSettings.features && currentSettings.features.userscriptsEnabled === false)) {
      window.postMessage({ __dbUsBridge: 'res', id, error: 'Userscripts disabled' }, '*');
      return;
    }
    if (kind === 'xhr' && payload && payload.url) {
      api.runtime.sendMessage({ action: 'wblock:gm:xhr', ...payload })
        .then((res) => {
          window.postMessage({ __dbUsBridge: 'res', id, ...(res || { error: 'Empty response' }) }, '*');
        })
        .catch((err) => {
          window.postMessage({ __dbUsBridge: 'res', id, error: String(err && err.message ? err.message : err) }, '*');
        });
    }
  });

  const cleanClickLocksAndStreamAds = () => {
    if (isYouTubeHost || isFacebookHost) return;
    if (!currentSettings || !currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;

    if (currentSettings.features.webAdBlocker) {
      let adDelta = 0;
      for (const el of document.querySelectorAll('.na-banner-slot, .stream-native-banner, aside.stream-help-info, [data-openuri], iframe[src*="gripping-table.com"], div[class^="▶"], a[href*="imgcdnngx.com"]')) {
        try {
          if (!countedWebAds.has(el)) {
            countedWebAds.add(el);
            adDelta += 1;
          }
          el.style.setProperty('display', 'none', 'important');
          el.style.setProperty('pointer-events', 'none', 'important');
          el.remove();
        } catch (_) {}
      }
      if (adDelta > 0) {
        api.runtime.sendMessage({ action: 'wblock:stat', key: 'webAdsBlocked', delta: adDelta }).catch(() => {});
      }
    }

    if (currentSettings.features.popunderShield !== false && document.body) {
      try {
        if (document.documentElement.style.pointerEvents === 'none') {
          document.documentElement.style.pointerEvents = '';
        }
        if (document.body.style.pointerEvents === 'none') {
          document.body.style.pointerEvents = '';
        }
      } catch (_) {}

      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      if (vw > 0 && vh > 0) {
        let trapDelta = 0;
        for (const el of document.body.children) {
          try {
            if (!el || el.nodeType !== 1 || el === zapperOverlay || el === zapperBanner || el === toastEl) continue;
            if (el.matches('nav, main, header, footer, script, style, .navbar, .na-shell')) continue;
            if (el.querySelector('video, audio, iframe[name^="video-embed"], main, article, form, input')) continue;
            const st = getComputedStyle(el);
            const zIdx = parseInt(st.zIndex || '0', 10) || 0;
            if (st.position !== 'fixed' && st.position !== 'absolute') continue;
            const r = el.getBoundingClientRect();
            const coversMost = r.width >= vw * 0.65 && r.height >= vh * 0.65;
            if (!coversMost) continue;
            const op = parseFloat(st.opacity || '1');
            const bg = st.backgroundColor || '';
            const darkOrTransparent = op <= 0.1 || bg === 'transparent' || /rgba?\(\s*\d{1,2}\s*,\s*\d{1,2}\s*,\s*\d{1,2}/.test(bg);
            if (zIdx >= 50 && (darkOrTransparent || (el.innerText || '').trim().length <= 40)) {
              el.remove();
              trapDelta += 1;
            }
          } catch (_) {}
        }
        if (trapDelta > 0) {
          api.runtime.sendMessage({ action: 'wblock:stat', key: 'popundersBlocked', delta: trapDelta }).catch(() => {});
        }
      }
    }
  };

  // Capture clicks on [data-openuri] / native banner links before page scripts trigger openPop
  const blockAdTrapClicks = (e) => {
    if (zapperActive || !currentSettings || !currentSettings.enabled || isHostInList(host, currentSettings.disabledSites)) return;
    if (currentSettings.features.popunderShield === false && !currentSettings.features.webAdBlocker) return;
    const trap = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-openuri], .na-banner-slot, .stream-native-banner, a[href*="imgcdnngx.com"], a[href*="openorder.pro"], a[href="//"][target="_blank"]')
      : null;
    if (trap) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const targetUrl = trap.getAttribute('data-openuri') || trap.getAttribute('href') || '';
      if (targetUrl && targetUrl !== '//') {
        try {
          document.dispatchEvent(new CustomEvent('wblock-popunder-blocked', {
            detail: { url: new URL(targetUrl, location.href).href }
          }));
        } catch (_) {}
      }
    }
  };
  window.addEventListener('pointerdown', blockAdTrapClicks, true);
  window.addEventListener('click', blockAdTrapClicks, true);

  const COOKIE_REJECT_SELECTORS = [
    '#onetrust-reject-all-handler',
    '#CybotCookiebotDialogBodyButtonDecline',
    '#didomi-notice-disagree-button',
    '[data-testid="uc-deny-all-button"]',
    '.qc-cmp2-summary-buttons button[mode="secondary"]',
    '[data-cookiefirst-action="reject"]',
    'button[aria-label*="reject all" i]',
    'button[aria-label*="decline all" i]',
    'a[aria-label*="reject all" i]'
  ];
  const COOKIE_REJECT_TEXT_RE = /^(?:reject\s+all|decline\s+all|deny\s+all|essential\s+only|only\s+necessary|only\s+essential|use\s+necessary\s+cookies\s+only|refuse\s+all|continue\s+without\s+accepting)$/i;
  let cookieRejectAttempted = false;

  const runAutoCookieReject = () => {
    if (!isTopFrame || cookieRejectAttempted) return;
    if (!currentSettings || !currentSettings.enabled || !currentSettings.features || !currentSettings.features.autoCookieReject) return;
    if (isHostInList(host, currentSettings.disabledSites)) return;

    for (const sel of COOKIE_REJECT_SELECTORS) {
      const btn = document.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        cookieRejectAttempted = true;
        try {
          btn.click();
          queueStat('cookiesRejected', 1);
        } catch (_) {}
        return;
      }
    }

    const banners = document.querySelectorAll('[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], [role="dialog"], [aria-modal="true"]');
    for (const banner of banners) {
      if (!banner || banner.offsetParent === null) continue;
      for (const btn of banner.querySelectorAll('button, a[role="button"]')) {
        if (!btn || btn.offsetParent === null) continue;
        const txt = (btn.innerText || btn.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt && txt.length <= 48 && COOKIE_REJECT_TEXT_RE.test(txt)) {
          cookieRejectAttempted = true;
          try {
            btn.click();
            queueStat('cookiesRejected', 1);
          } catch (_) {}
          return;
        }
      }
    }
  };

  const SHORTENER_HOST_RE = /^(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|is\.gd|ow\.ly|cutt\.ly|shorturl\.at|tiny\.cc|rebrand\.ly|bl\.ink|buff\.ly|lnkd\.in|t\.ly|amzn\.to|trib\.al|snip\.ly)$/i;
  const REDIRECT_PARAM_RE = /[?&](?:url|u|target|dest|destination|redirect)=https?%3A/i;
  let hoverTooltipEl = null;
  let hoverPreviewTimer = null;
  let hoverActiveAnchor = null;

  const hideHoverTooltip = () => {
    if (hoverPreviewTimer) {
      clearTimeout(hoverPreviewTimer);
      hoverPreviewTimer = null;
    }
    hoverActiveAnchor = null;
    if (hoverTooltipEl) hoverTooltipEl.hidden = true;
  };

  const showHoverTooltip = (anchor, payload) => {
    if (!document.body || !anchor || !anchor.isConnected) return;
    if (!hoverTooltipEl || !hoverTooltipEl.isConnected) {
      hoverTooltipEl = document.createElement('div');
      hoverTooltipEl.id = 'dueblocker-link-preview';
      hoverTooltipEl.style.cssText = [
        'position:fixed',
        'z-index:2147483647',
        'max-width:420px',
        'padding:7px 11px',
        'border-radius:9px',
        'background:rgba(15,23,42,0.97)',
        'color:#f8fafc',
        'border:1px solid rgba(56,189,248,0.45)',
        'font-family:system-ui,-apple-system,sans-serif',
        'font-size:12px',
        'line-height:1.35',
        'box-shadow:0 10px 26px rgba(0,0,0,0.45)',
        'pointer-events:none',
        'word-break:break-all'
      ].join(';');
      document.body.appendChild(hoverTooltipEl);
    }

    const rect = anchor.getBoundingClientRect();
    const badgeColor = payload.safety === 'danger' ? '#fb7185' : (payload.safety === 'caution' ? '#fbbf24' : '#34d399');
    const badgeLabel = payload.safety === 'danger' ? '✕ DANGER' : (payload.safety === 'caution' ? '⚠ CAUTION' : '✓ SAFE');
    hoverTooltipEl.style.borderColor = badgeColor;

    hoverTooltipEl.textContent = '';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:3px;';
    const badge = document.createElement('span');
    badge.style.color = badgeColor;
    badge.textContent = badgeLabel;
    const sub = document.createElement('span');
    sub.style.cssText = 'color:#94a3b8;font-weight:500;font-size:11px;';
    sub.textContent = payload.reason || '';
    head.appendChild(badge);
    head.appendChild(sub);

    const dest = document.createElement('div');
    dest.style.cssText = 'color:#e2e8f0;font-size:11.5px;';
    dest.textContent = payload.finalUrl || '';

    hoverTooltipEl.appendChild(head);
    hoverTooltipEl.appendChild(dest);
    hoverTooltipEl.hidden = false;

    const top = rect.top > 72 ? rect.top - hoverTooltipEl.offsetHeight - 8 : rect.bottom + 8;
    const left = Math.max(8, Math.min(window.innerWidth - 432, rect.left));
    hoverTooltipEl.style.top = `${Math.max(8, top)}px`;
    hoverTooltipEl.style.left = `${left}px`;
  };

  if (isTopFrame) {
    document.addEventListener('mouseover', (e) => {
      if (!currentSettings || !currentSettings.enabled || !currentSettings.features || !currentSettings.features.hoverLinkPreview) return;
      if (isHostInList(host, currentSettings.disabledSites)) return;
      const anchor = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
      if (!anchor || anchor === hoverActiveAnchor) return;
      const href = anchor.href || '';
      if (!/^https?:\/\//i.test(href)) return;
      let linkHost = '';
      try { linkHost = normalizeHost(new URL(href).hostname); } catch (_) { return; }
      if (!SHORTENER_HOST_RE.test(linkHost) && !REDIRECT_PARAM_RE.test(href)) return;

      hideHoverTooltip();
      hoverActiveAnchor = anchor;
      hoverPreviewTimer = setTimeout(async () => {
        if (hoverActiveAnchor !== anchor || !anchor.isConnected) return;
        const res = await api.runtime.sendMessage({ action: 'wblock:link:unshorten', url: href }).catch(() => null);
        if (hoverActiveAnchor !== anchor || !res || !res.ok || !res.finalUrl) return;
        showHoverTooltip(anchor, res);
      }, 260);
    }, true);

    document.addEventListener('mouseout', (e) => {
      if (!hoverActiveAnchor) return;
      const related = e.relatedTarget;
      if (!related || !hoverActiveAnchor.contains(related)) {
        hideHoverTooltip();
      }
    }, true);
    window.addEventListener('scroll', hideHoverTooltip, { passive: true });
    document.addEventListener('click', hideHoverTooltip, true);
  }

  const reportedNetHosts = new Set();
  const reportPageNetworkResources = () => {
    if (!isTopFrame || !currentSettings || !currentSettings.enabled || !currentSettings.features || !currentSettings.features.networkLoggerEnabled) return;
    if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return;
    const entries = performance.getEntriesByType('resource');
    if (!entries || !entries.length) return;
    const batch = [];
    for (const ent of entries) {
      if (!ent || !ent.name || !/^https?:\/\//i.test(ent.name)) continue;
      let targetHost = '';
      try { targetHost = normalizeHost(new URL(ent.name).hostname); } catch (_) { continue; }
      if (!targetHost || targetHost === host || reportedNetHosts.has(targetHost)) continue;
      reportedNetHosts.add(targetHost);
      const blockedByBrowser = ent.transferSize === 0 && ent.encodedBodySize === 0 && ent.duration > 0 && ent.duration < 35;
      batch.push({
        targetUrl: ent.name,
        targetHost,
        type: ent.initiatorType || 'resource',
        action: blockedByBrowser ? 'blocked' : 'allowed',
        source: blockedByBrowser ? 'DNR / Content Shield' : 'Page Request'
      });
      if (batch.length >= 35) break;
    }
    if (batch.length > 0) {
      api.runtime.sendMessage({ action: 'wblock:logger:report', pageHost: host, entries: batch }).catch(() => {});
    }
  };

  const runAllCleaners = () => {
    applyStyles();
    runPaywallCleanup();
    runWebAdCleanup();
    cleanClickLocksAndStreamAds();
    runAutoCookieReject();
  };

  const init = async () => {
    [currentSettings, currentLearning] = await Promise.all([
      getSettings(),
      learner ? learner.getLearning() : Promise.resolve(null)
    ]);
    cleanCurrentUrl();
    applyStyles();
    refreshCustomFilters();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', runAllCleaners, { once: true });
    } else {
      runAllCleaners();
    }
    window.addEventListener('load', () => {
      runAllCleaners();
      setTimeout(runAutoCookieReject, 1200);
      setTimeout(reportPageNetworkResources, 1600);
      setTimeout(reportPageNetworkResources, 5200);
    }, { once: true });
  };

  init();

  if (isTopFrame) {
    const onUrlChange = () => {
      cleanCurrentUrl();
      runWebAdCleanup();
    };
    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);
  }

  if (!isYouTubeHost && !isFacebookHost) {
    let observerTimer = null;
    const observerDelay = isPmcHost ? 16 : 300;
    const observer = new MutationObserver(() => {
      if (observerTimer !== null) return;
      observerTimer = setTimeout(() => {
        observerTimer = null;
        runAllCleaners();
      }, observerDelay);
    });
    const startObs = () => {
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
    };
    if (document.documentElement) startObs();
    else document.addEventListener('DOMContentLoaded', startObs, { once: true });
  }

  api.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'wblock:zapper:activate') {
      startZapper();
    } else if (msg.type === 'wblock:popunder:alert') {
      showRedirectAlertToast(msg.targetHost || '', Boolean(msg.autoLearned));
    }
  });

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        const prev = currentSettings;
        const next = cfg.mergeSettings(changes[STORAGE_KEY].newValue);
        currentSettings = next;
        const cfgChanged = !prev ||
          prev.enabled !== next.enabled ||
          JSON.stringify(prev.disabledSites) !== JSON.stringify(next.disabledSites) ||
          JSON.stringify(prev.features) !== JSON.stringify(next.features) ||
          JSON.stringify(prev.zapperRules) !== JSON.stringify(next.zapperRules);
        if (!cfgChanged) return;
        applyStyles();
        cleanCurrentUrl();
        runWebAdCleanup();
      } else if (areaName === 'local' && learner && changes[learner.LEARNING_KEY]) {
        currentLearning = learner.mergeLearning(changes[learner.LEARNING_KEY].newValue);
        applyStyles();
      } else if (areaName === 'local' && filtersApi && (changes[filtersApi.COSMETIC_CACHE_KEY] || changes[filtersApi.FILTERS_STORAGE_KEY])) {
        if (changes[filtersApi.COSMETIC_CACHE_KEY] && changes[filtersApi.COSMETIC_CACHE_KEY].newValue) {
          compiledCustomFilters = changes[filtersApi.COSMETIC_CACHE_KEY].newValue;
          applyCustomFilterStyles();
        } else if (changes[filtersApi.COSMETIC_CACHE_KEY] && !changes[filtersApi.COSMETIC_CACHE_KEY].newValue) {
          compiledCustomFilters = { globalCosmetic: [], domainCosmetic: {}, domainCosmeticExclude: {} };
          applyCustomFilterStyles();
        } else if (changes[filtersApi.FILTERS_STORAGE_KEY]) {
          refreshCustomFilters();
        }
      }
    });
  }
})();
