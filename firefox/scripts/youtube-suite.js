(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg) return;

  const { api, STORAGE_KEY, getSettings, mergeSettings, normalizeHost, isHostInList } = cfg;
  const host = normalizeHost(location.hostname);

  let settings = null;
  let sponsorSegments = [];
  let activeVideoId = '';
  let lastSkippedUuid = '';
  let undoneUuids = new Set();
  let sbToastTimer = null;

  // DeArrow client cache: videoId -> { title, thumbUrl } | null
  const deArrowLocalCache = new Map();
  const deArrowPendingIds = new Set();
  let deArrowBatchTimer = null;

  const isSuiteActive = () => Boolean(
    settings && settings.enabled && !isHostInList(host, settings.disabledSites)
  );

  // --- 1. Dynamic YouTube CSS Rules ---
  const SHORTS_CSS = `
    ytd-guide-entry-renderer:has(a[href*="/shorts"]),
    ytd-mini-guide-entry-renderer:has(a[href*="/shorts"]),
    yt-tab-shape[tab-title="Shorts"],
    ytd-rich-shelf-renderer[is-shorts],
    ytd-rich-section-renderer:has(> #contents > ytd-rich-shelf-renderer[is-shorts], ytd-rich-shelf-renderer[is-shorts]),
    ytd-reel-shelf-renderer,
    ytd-shelf-renderer:has(a[href*="/shorts"]),
    ytd-video-renderer:has(a[href*="/shorts"]),
    ytd-grid-video-renderer:has(a[href*="/shorts"]),
    ytd-compact-video-renderer:has(a[href*="/shorts"]),
    ytd-rich-item-renderer:has(a[href*="/shorts"]),
    yt-lockup-view-model:has(a[href^="/shorts/"]),
    grid-shelf-view-model:has(a[href*="/shorts"]),
    ytm-reel-shelf-renderer,
    ytm-shorts-lockup-view-model,
    ytm-shorts-lockup-view-model-v2,
    ytm-pivot-bar-item-renderer:has(.pivot-shorts) {
      display: none !important;
    }
  `;

  const TUBE_CLEANER_CSS = `
    ytd-banner-promo-renderer,
    ytd-statement-banner-renderer,
    ytd-mealbar-promo-renderer,
    yt-mealbar-promo-renderer,
    ytd-primetime-promo-renderer,
    ytd-clarification-renderer,
    ytd-info-panel-container-renderer,
    ytd-merch-shelf-renderer,
    ytd-ticket-shelf-renderer,
    ytd-brand-video-shelf-renderer,
    ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer),
    ytd-popup-container tp-yt-paper-dialog:has(ytd-mealbar-promo-renderer) {
      display: none !important;
    }
  `;

  const PLAYER_CLEANER_CSS = `
    .ytp-ce-element,
    .ytp-endscreen-content,
    .ytp-ce-covering-overlay,
    .ytp-ce-element-shadow,
    .iv-branding,
    .annotation,
    .ytp-cards-teaser,
    .ytp-cards-button,
    .ytp-paid-content-overlay,
    .ytp-suggested-action,
    #cinematics,
    #cinematics-container {
      display: none !important;
    }
  `;

  const YOUTUBE_AD_CSS = `
    ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
    ytd-rich-item-renderer:has(ad-slot-renderer),
    ytd-rich-item-renderer:has(ytd-in-feed-ad-layout-renderer),
    ytd-rich-section-renderer:has(ytd-ad-slot-renderer),
    ytd-rich-section-renderer:has(ytd-statement-banner-renderer),
    ytd-rich-section-renderer:has(ytd-banner-promo-renderer),
    ytd-rich-section-renderer:has(ytd-primetime-promo-renderer),
    ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer),
    ytd-item-section-renderer:has(> #contents > ytd-ad-slot-renderer),
    ytd-ad-slot-renderer,
    ad-slot-renderer,
    ytd-in-feed-ad-layout-renderer,
    ytd-display-ad-renderer,
    ytd-promoted-sparkles-web-renderer,
    ytd-promoted-sparkles-text-search-renderer,
    ytd-companion-slot-renderer,
    ytd-action-companion-ad-renderer,
    ytd-player-legacy-desktop-watch-ads-renderer,
    ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],
    #masthead-ad,
    #player-ads,
    #offer-module,
    ytm-promoted-sparkles-web-renderer,
    ytm-companion-slot-renderer,
    ytd-enforcement-message-view-model,
    tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),
    yt-notification-action-renderer:has(a[href*="3037019"]),
    tp-yt-paper-toast:has(a[href*="3037019"]),
    .ytp-ad-overlay-container,
    .ytp-ad-overlay-slot,
    .ytp-ad-text-overlay {
      display: none !important;
    }
  `;

  const RYD_CSS = `
    dislike-button-view-model button:has(.ryd-dislike-count),
    #segmented-dislike-button button:has(.ryd-dislike-count),
    ytd-toggle-button-renderer button:has(.ryd-dislike-count) {
      width: auto !important;
      padding-right: 14px !important;
      gap: 6px;
    }
    .ryd-dislike-count {
      margin-left: 6px;
      font-size: 14px;
      font-weight: 500;
      font-family: inherit;
      line-height: inherit;
      color: inherit;
      white-space: nowrap;
      pointer-events: none;
      user-select: none;
    }
  `;

  const applyYouTubeCSS = () => {
    try {
      if (document.documentElement) {
        document.documentElement.setAttribute(
          'data-wblock-yt-adblock',
          isSuiteActive() && settings.features.youtubeAdBlocker ? '1' : '0'
        );
      }
    } catch (_) {}

    const styleId = 'wblock-youtube-suite-style';
    let el = document.getElementById(styleId);
    if (!isSuiteActive()) {
      if (el) el.remove();
      return;
    }

    const parts = [];
    if (settings.features.youtubeAdBlocker) parts.push(YOUTUBE_AD_CSS);
    if (settings.features.shortsBlocker) parts.push(SHORTS_CSS);
    if (settings.features.tubeCleaner) parts.push(TUBE_CLEANER_CSS);
    if (settings.features.tubeHideComments) parts.push('ytd-comments#comments { display: none !important; }');
    if (settings.features.tubeHideRelated) parts.push('#related ytd-watch-next-secondary-results-renderer { display: none !important; }');
    if (settings.features.tubeHideHomeFeed) parts.push('ytd-browse[page-subtype="home"] #contents.ytd-rich-grid-renderer { display: none !important; }');
    if (settings.features.playerCleaner) parts.push(PLAYER_CLEANER_CSS);
    if (settings.features.youtubeRyd) parts.push(RYD_CSS);

    const css = parts.join('\n');
    if (!css) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = styleId;
      (document.head || document.documentElement).appendChild(el);
    }
    if (el.textContent !== css) {
      el.textContent = css;
    }
  };

  // --- 2. Shorts Redirect + Text-Chip Cleanup (:has-text replacement) ---
  const checkShortsRedirect = () => {
    if (!isSuiteActive()) return;
    if (!settings.features.shortsBlocker || !settings.features.redirectShorts) return;
    const match = location.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
    if (!match) return;
    const id = match[1];
    const params = new URLSearchParams(location.search);
    params.set('v', id);
    const target = `https://www.youtube.com/watch?${params.toString()}${location.hash || ''}`;
    location.replace(target);
  };

  const hideShortsChipsAndCount = () => {
    if (!isSuiteActive()) return;

    if (settings.features.youtubeAdBlocker) {
      for (const toast of document.querySelectorAll('snackbar-view-model, .snackbarViewModelEngagementBarWrapper')) {
        if (/experiencing interruptions/i.test(toast.textContent || '')) {
          toast.style.setProperty('display', 'none', 'important');
        }
      }
    }

    if (!settings.features.shortsBlocker) return;

    // Hide Shorts chips & tabs that rely on text matching
    const chips = document.querySelectorAll('yt-chip-cloud-chip-renderer, yt-tab-shape');
    for (const chip of chips) {
      const text = (chip.textContent || '').trim();
      if (text === 'Shorts') {
        chip.style.setProperty('display', 'none', 'important');
      }
    }

    // Count newly hidden Shorts shelves quickly (avoid expensive :has() scans in JS)
    const shortsItems = document.querySelectorAll('ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer');
    let newlyHidden = 0;
    for (const item of shortsItems) {
      if (!item.dataset.wblockShortCounted) {
        item.dataset.wblockShortCounted = '1';
        newlyHidden += 1;
      }
    }
    if (newlyHidden > 0) {
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'shortsHidden', delta: newlyHidden }).catch(() => {});
    }
  };

  // --- 3. YouTube Video Ad Auto-Skipper & SponsorBlock Integration ---
  let adWasShowing = false;
  let savedMuteBeforeAd = false;

  const isPlayerShowingAd = () => {
    const player = document.getElementById('movie_player');
    return Boolean(player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')));
  };

  const dismissEnforcementDialogs = (video) => {
    if (!isSuiteActive() || !settings || !settings.features.youtubeAdBlocker) return false;
    let removed = false;
    for (const el of document.querySelectorAll('tp-yt-paper-dialog ytd-enforcement-message-view-model')) {
      const dialog = el.closest('tp-yt-paper-dialog');
      if (dialog) {
        dialog.remove();
        removed = true;
      }
    }
    if (removed && video && video.paused) {
      try { video.play().catch(() => {}); } catch (_) {}
    }
    return removed;
  };

  const handleYouTubeAd = () => {
    const video = document.querySelector('video.html5-main-video, #movie_player video, video');
    dismissEnforcementDialogs(video);
    const adActive = isSuiteActive() && settings.features.youtubeAdBlocker && isPlayerShowingAd();

    if (adActive) {
      if (!adWasShowing) {
        adWasShowing = true;
        savedMuteBeforeAd = video ? Boolean(video.muted) : false;
        api.runtime.sendMessage({ action: 'wblock:stat', key: 'adsBlocked', delta: 1 }).catch(() => {});
      }
      if (video) {
        try { video.muted = true; } catch (_) {}
        try {
          if (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.1) {
            video.currentTime = video.duration;
          }
          if (video.playbackRate < 8) {
            video.playbackRate = 16;
          }
        } catch (_) {}
      }
      const skipBtns = document.querySelectorAll(
        '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button-container button, .ytp-ad-overlay-close-button'
      );
      for (const btn of skipBtns) {
        if (btn && typeof btn.click === 'function') {
          btn.click();
        }
      }
      return true;
    }

    if (adWasShowing) {
      adWasShowing = false;
      if (video) {
        try { video.muted = savedMuteBeforeAd; } catch (_) {}
        try { if (video.playbackRate > 2) video.playbackRate = 1; } catch (_) {}
      }
    }
    return false;
  };

  const getCurrentVideoId = () => {
    try {
      if (location.hostname === 'youtu.be') {
        return location.pathname.replace(/^\/+/, '').split('/')[0] || '';
      }
      if (location.pathname === '/watch') {
        return new URLSearchParams(location.search).get('v') || '';
      }
      const match = location.pathname.match(/^\/(?:live|embed)\/([a-zA-Z0-9_-]+)/);
      if (match) return match[1];
    } catch (_) {}
    return '';
  };

  const showSponsorToast = (category, fromTime, toTime, video) => {
    const player = document.getElementById('movie_player') || document.body;
    if (!player) return;

    const existing = document.getElementById('wblock-sb-toast');
    if (existing) existing.remove();
    if (sbToastTimer) clearTimeout(sbToastTimer);

    const labelMap = {
      sponsor: 'Sponsor',
      selfpromo: 'Self-Promo',
      interaction: 'Interaction Reminder',
      intro: 'Intro',
      outro: 'Outro',
      preview: 'Preview / Recap',
      filler: 'Filler Tangent',
      hook: 'Hook / Greetings',
      music_offtopic: 'Non-Music'
    };
    const label = labelMap[category] || category;

    const toast = document.createElement('div');
    toast.id = 'wblock-sb-toast';
    Object.assign(toast.style, {
      position: 'absolute',
      bottom: '64px',
      right: '16px',
      zIndex: '9999',
      background: 'rgba(15, 23, 42, 0.92)',
      color: '#f8fafc',
      border: '1px solid rgba(99, 102, 241, 0.6)',
      borderRadius: '8px',
      padding: '8px 12px',
      fontSize: '12px',
      fontFamily: 'Roboto, Arial, sans-serif',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      boxShadow: '0 6px 18px rgba(0,0,0,0.4)'
    });

    const span = document.createElement('span');
    span.textContent = `DueBlocker · Skipped ${label}`;
    toast.appendChild(span);

    const undoBtn = document.createElement('button');
    undoBtn.textContent = 'Undo';
    Object.assign(undoBtn.style, {
      background: '#4f46e5',
      color: '#fff',
      border: 'none',
      borderRadius: '4px',
      padding: '3px 8px',
      cursor: 'pointer',
      fontSize: '11px',
      fontWeight: '600'
    });
    undoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (video && Number.isFinite(fromTime)) {
        video.currentTime = fromTime;
      }
      toast.remove();
    });
    toast.appendChild(undoBtn);

    player.appendChild(toast);
    sbToastTimer = setTimeout(() => {
      toast.remove();
    }, 4500);
  };

  const loadSponsorSegments = async (videoId) => {
    sponsorSegments = [];
    lastSkippedUuid = '';
    undoneUuids = new Set();
    if (!videoId || !isSuiteActive() || !settings.features.sponsorBlock) return;

    const res = await api.runtime.sendMessage({
      action: 'wblock:sponsorblock:get',
      videoId,
      categories: settings.sponsorCategories
    }).catch(() => null);

    if (res && res.ok && Array.isArray(res.segments) && getCurrentVideoId() === videoId) {
      sponsorSegments = res.segments;
      const video = document.querySelector('video.html5-main-video, #movie_player video, video');
      if (video) checkSponsorSkip(video);
    }
  };

  const checkSponsorSkip = (video) => {
    if (handleYouTubeAd()) return;
    if (!video || !isSuiteActive() || !settings.features.sponsorBlock || sponsorSegments.length === 0) return;
    if (video.paused && video.currentTime === 0) return;
    const t = video.currentTime;
    for (const seg of sponsorSegments) {
      if (!seg || !Array.isArray(seg.segment) || seg.segment.length < 2) continue;
      if (seg.actionType && seg.actionType !== 'skip') continue;
      const [start, end] = seg.segment;
      const uuid = seg.UUID || `${start}-${end}`;
      if (undoneUuids.has(uuid)) continue;
      if (t >= start && t < end - 0.2) {
        // Prevent infinite loop if user manually clicked Undo
        if (lastSkippedUuid === uuid) continue;
        lastSkippedUuid = uuid;
        undoneUuids.add(uuid);
        video.currentTime = end;
        showSponsorToast(seg.category, start, end, video);
        api.runtime.sendMessage({ action: 'wblock:stat', key: 'sponsorsSkipped', delta: 1 }).catch(() => {});
        break;
      }
    }
  };

  let sbRafId = null;

  const startSponsorRaf = (video) => {
    if (sbRafId !== null) return;
    const tick = () => {
      checkSponsorSkip(video);
      if (video && !video.paused && !video.ended && isSuiteActive() && settings.features.sponsorBlock) {
        sbRafId = requestAnimationFrame(tick);
      } else {
        sbRafId = null;
      }
    };
    sbRafId = requestAnimationFrame(tick);
  };

  const stopSponsorRaf = () => {
    if (sbRafId !== null) {
      cancelAnimationFrame(sbRafId);
      sbRafId = null;
    }
  };

  const hookVideoElement = () => {
    const video = document.querySelector('video.html5-main-video, #movie_player video, video');
    if (!video || video.dataset.wblockSbHooked) return;
    video.dataset.wblockSbHooked = '1';
    video.addEventListener('timeupdate', () => checkSponsorSkip(video));
    video.addEventListener('playing', () => {
      checkSponsorSkip(video);
      startSponsorRaf(video);
    });
    video.addEventListener('play', () => startSponsorRaf(video));
    video.addEventListener('pause', stopSponsorRaf);
    video.addEventListener('ended', stopSponsorRaf);
    video.addEventListener('loadedmetadata', () => handleYouTubeAd());
    if (!video.paused && !video.ended) startSponsorRaf(video);
  };

  // --- 4. DeArrow Integration ---
  const extractVideoIdFromHref = (href) => {
    if (!href) return '';
    try {
      const u = new URL(href, location.origin);
      if (u.pathname === '/watch') return u.searchParams.get('v') || '';
      const shorts = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
      if (shorts) return shorts[1];
    } catch (_) {}
    return '';
  };

  const pickBestTitle = (entry) => {
    if (!entry || !Array.isArray(entry.titles) || entry.titles.length === 0) return '';
    const candidates = entry.titles.filter((t) => t && !t.original && typeof t.title === 'string' && t.title.trim() && (t.votes >= 0 || t.locked));
    if (candidates.length === 0) return '';
    candidates.sort((a, b) => (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (b.votes || 0) - (a.votes || 0));
    return candidates[0].title.replace(/>(\S)/g, '$1').trim();
  };

  const pickBestThumbnail = (videoId, entry) => {
    if (!entry || !Array.isArray(entry.thumbnails) || entry.thumbnails.length === 0) return '';
    const candidates = entry.thumbnails.filter((t) => t && !t.original && (t.votes >= 0 || t.locked));
    if (candidates.length === 0) return '';
    candidates.sort((a, b) => (b.locked ? 1 : 0) - (a.locked ? 1 : 0) || (b.votes || 0) - (a.votes || 0));
    const best = candidates[0];
    if (typeof best.timestamp === 'number' && Number.isFinite(best.timestamp)) {
      return `https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=${encodeURIComponent(videoId)}&time=${encodeURIComponent(best.timestamp)}`;
    }
    return `https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=${encodeURIComponent(videoId)}`;
  };

  const applyDeArrowToDom = () => {
    if (!isSuiteActive() || !settings.features.deArrow) return;
    if (document.readyState === 'loading') return;

    const toFetch = [];

    // Watch page main title
    const watchId = getCurrentVideoId();
    if (watchId) {
      const watchTitleEl = document.querySelector('ytd-watch-metadata #title h1 yt-formatted-string');
      if (watchTitleEl) {
        if (!deArrowLocalCache.has(watchId)) {
          toFetch.push(watchId);
        } else {
          const info = deArrowLocalCache.get(watchId);
          if (info && info.title && watchTitleEl.textContent !== info.title) {
            if (!watchTitleEl.dataset.wblockOrigTitle) {
              watchTitleEl.dataset.wblockOrigTitle = watchTitleEl.textContent;
            }
            watchTitleEl.textContent = info.title;
            watchTitleEl.title = `Original: ${watchTitleEl.dataset.wblockOrigTitle}`;
          }
        }
      }
    }

    // Feed / Search / Sidebar cards
    const cards = document.querySelectorAll(
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer'
    );
    for (const card of cards) {
      const link = card.querySelector('a#thumbnail[href*="/watch"], a#video-title-link[href*="/watch"], a#video-title[href*="/watch"]');
      if (!link) continue;
      const vid = extractVideoIdFromHref(link.getAttribute('href'));
      if (!vid) continue;

      if (!deArrowLocalCache.has(vid)) {
        toFetch.push(vid);
        continue;
      }

      const info = deArrowLocalCache.get(vid);
      if (!info) continue;

      if (info.title) {
        const titleEl = card.querySelector('#video-title');
        if (titleEl && titleEl.textContent.trim() !== info.title) {
          if (!titleEl.dataset.wblockOrigTitle) {
            titleEl.dataset.wblockOrigTitle = titleEl.textContent.trim();
          }
          titleEl.textContent = info.title;
          titleEl.title = `Original: ${titleEl.dataset.wblockOrigTitle}`;
          if (!card.dataset.wblockDaCounted) {
            card.dataset.wblockDaCounted = '1';
            api.runtime.sendMessage({ action: 'wblock:stat', key: 'deArrowApplied', delta: 1 }).catch(() => {});
          }
        }
      }

      if (info.thumbUrl && settings.features.deArrowThumbnails !== false) {
        const img = card.querySelector('ytd-thumbnail img#img, yt-image img');
        if (img && img.src && img.src !== info.thumbUrl) {
          if (!img.dataset.wblockOrigSrc) {
            img.dataset.wblockOrigSrc = img.src;
          }
          img.src = info.thumbUrl;
        }
      } else if (settings.features.deArrowThumbnails === false) {
        const img = card.querySelector('ytd-thumbnail img[data-wblock-orig-src], yt-image img[data-wblock-orig-src]');
        if (img && img.dataset.wblockOrigSrc) {
          img.src = img.dataset.wblockOrigSrc;
          delete img.dataset.wblockOrigSrc;
        }
      }
    }

    if (toFetch.length > 0) {
      for (const id of toFetch) {
        if (!deArrowLocalCache.has(id)) deArrowPendingIds.add(id);
      }
      scheduleDeArrowFetch();
    }
  };

  const restoreDeArrowDom = () => {
    for (const el of document.querySelectorAll('[data-wblock-orig-title]')) {
      el.textContent = el.dataset.wblockOrigTitle;
      delete el.dataset.wblockOrigTitle;
    }
    for (const img of document.querySelectorAll('img[data-wblock-orig-src]')) {
      img.src = img.dataset.wblockOrigSrc;
      delete img.dataset.wblockOrigSrc;
    }
  };

  const scheduleDeArrowFetch = () => {
    if (deArrowBatchTimer !== null || deArrowPendingIds.size === 0) return;
    deArrowBatchTimer = setTimeout(async () => {
      deArrowBatchTimer = null;
      const batch = Array.from(deArrowPendingIds).slice(0, 30);
      for (const id of batch) deArrowPendingIds.delete(id);
      if (batch.length === 0) return;

      const res = await api.runtime.sendMessage({
        action: 'wblock:dearrow:getBatch',
        videoIds: batch
      }).catch(() => null);

      const branding = res && res.ok && res.branding ? res.branding : {};
      for (const id of batch) {
        const entry = branding[id];
        if (!entry) {
          deArrowLocalCache.set(id, null);
        } else {
          deArrowLocalCache.set(id, {
            title: pickBestTitle(entry),
            thumbUrl: pickBestThumbnail(id, entry)
          });
        }
      }
      applyDeArrowToDom();
      if (deArrowPendingIds.size > 0) scheduleDeArrowFetch();
    }, 280);
  };

  // --- 4B. Return YouTube Dislike (RYD) ---
  const rydLocalCache = new Map();
  let rydRetryTimer = null;

  const formatCompactNumber = (num) => {
    if (typeof num !== 'number' || Number.isNaN(num)) return '';
    try {
      return new Intl.NumberFormat(undefined, {
        notation: 'compact',
        maximumFractionDigits: 1
      }).format(num);
    } catch (_) {
      if (num >= 1e6) return (num / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
      if (num >= 1e3) return (num / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
      return String(num);
    }
  };

  const clearStaleRydLabels = (keepVideoId) => {
    for (const el of document.querySelectorAll('.ryd-dislike-count')) {
      if (!keepVideoId || el.dataset.videoId !== keepVideoId) el.remove();
    }
  };

  const findDislikeButton = () => {
    const selectors = [
      'ytd-watch-metadata segmented-like-dislike-button-view-model dislike-button-view-model button',
      'ytd-watch-metadata dislike-button-view-model button',
      'segmented-like-dislike-button-view-model dislike-button-view-model button',
      'dislike-button-view-model button',
      '#segmented-dislike-button button',
      'ytd-segmented-like-dislike-button-renderer #segmented-dislike-button button',
      '#top-level-buttons-computed button[aria-label*="dislike" i]',
      'ytd-watch-metadata button[aria-label*="dislike" i]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  };

  const injectRydIntoDom = (videoId, data) => {
    if (!isSuiteActive() || !settings.features.youtubeRyd) return true;
    if (getCurrentVideoId() !== videoId || !data) return true;

    const formatted = formatCompactNumber(data.dislikes);
    const fullTitle = `${Number(data.dislikes).toLocaleString()} dislikes (Return YouTube Dislike)`;
    const existing = document.querySelector('.ryd-dislike-count');
    if (existing) {
      if (existing.dataset.videoId === videoId) {
        if (existing.textContent !== formatted) existing.textContent = formatted;
        return true;
      }
      existing.remove();
    }

    const label = document.createElement('span');
    label.className = 'ryd-dislike-count';
    label.dataset.videoId = videoId;
    label.textContent = formatted;

    const dislikeBtn = findDislikeButton();
    if (dislikeBtn) {
      dislikeBtn.appendChild(label);
      dislikeBtn.setAttribute('title', fullTitle);
      return true;
    }
    return false;
  };

  const applyRYD = async (videoId) => {
    if (rydRetryTimer) {
      clearInterval(rydRetryTimer);
      rydRetryTimer = null;
    }
    if (!videoId || !isSuiteActive() || !settings.features.youtubeRyd) {
      clearStaleRydLabels(null);
      return;
    }

    let data = rydLocalCache.get(videoId);
    if (data === undefined) {
      const res = await api.runtime.sendMessage({ action: 'wblock:ryd:get', videoId }).catch(() => null);
      data = res && res.ok && res.data ? res.data : null;
      if (data) rydLocalCache.set(videoId, data);
    }
    if (!data || getCurrentVideoId() !== videoId) return;
    if (injectRydIntoDom(videoId, data)) return;

    let attempts = 0;
    rydRetryTimer = setInterval(() => {
      attempts += 1;
      if (getCurrentVideoId() !== videoId || injectRydIntoDom(videoId, data) || attempts >= 40) {
        clearInterval(rydRetryTimer);
        rydRetryTimer = null;
      }
    }, 200);
  };

  const hookPlayerAdObserver = () => {
    const player = document.getElementById('movie_player');
    if (!player || player.dataset.wblockAdObs) return;
    player.dataset.wblockAdObs = '1';
    const adObs = new MutationObserver(() => handleYouTubeAd());
    adObs.observe(player, { attributes: true, attributeFilter: ['class'] });
  };

  // --- Navigation & Lifecycle ---
  const onNavigation = () => {
    checkShortsRedirect();
    const vid = getCurrentVideoId();
    if (vid !== activeVideoId) {
      activeVideoId = vid;
      clearStaleRydLabels(vid);
      loadSponsorSegments(vid);
      applyRYD(vid);
    } else if (vid && isSuiteActive() && settings.features.youtubeRyd && !document.querySelector(`.ryd-dislike-count[data-video-id="${vid}"]`)) {
      applyRYD(vid);
    }
    hookVideoElement();
    hookPlayerAdObserver();
    handleYouTubeAd();
    hideShortsChipsAndCount();
    applyDeArrowToDom();
  };

  let mutTimer = null;
  const runIdle = typeof requestIdleCallback === 'function'
    ? (fn) => requestIdleCallback(fn, { timeout: 900 })
    : (fn) => fn();

  const observer = new MutationObserver(() => {
    if (mutTimer !== null) return;
    mutTimer = setTimeout(() => {
      mutTimer = null;
      if (getCurrentVideoId() !== activeVideoId) {
        onNavigation();
        return;
      }
      hookVideoElement();
      hookPlayerAdObserver();
      dismissEnforcementDialogs(document.querySelector('video.html5-main-video, #movie_player video, video'));
      runIdle(() => {
        hideShortsChipsAndCount();
        applyDeArrowToDom();
      });
    }, 600);
  });

  const init = async () => {
    settings = await getSettings();
    applyYouTubeCSS();
    checkShortsRedirect();

    const startDom = () => {
      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }
      onNavigation();
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startDom, { once: true });
    } else {
      startDom();
    }
  };

  window.addEventListener('yt-navigate-finish', onNavigation);
  window.addEventListener('yt-page-data-updated', onNavigation);
  window.addEventListener('popstate', onNavigation);

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        const prev = settings;
        const next = mergeSettings(changes[STORAGE_KEY].newValue);
        settings = next;
        const cfgChanged = !prev ||
          prev.enabled !== next.enabled ||
          JSON.stringify(prev.disabledSites) !== JSON.stringify(next.disabledSites) ||
          JSON.stringify(prev.features) !== JSON.stringify(next.features) ||
          JSON.stringify(prev.sponsorCategories) !== JSON.stringify(next.sponsorCategories);
        if (!cfgChanged) return;
        applyYouTubeCSS();
        checkShortsRedirect();
        if (!isSuiteActive() || !settings.features.deArrow) {
          restoreDeArrowDom();
        } else {
          applyDeArrowToDom();
        }
        if (prev && (!prev.features.sponsorBlock && settings.features.sponsorBlock)) {
          loadSponsorSegments(getCurrentVideoId());
        }
        if (!isSuiteActive() || !settings.features.youtubeRyd) {
          clearStaleRydLabels(null);
        } else {
          applyRYD(getCurrentVideoId());
        }
      }
    });
  }

  init();
})();
