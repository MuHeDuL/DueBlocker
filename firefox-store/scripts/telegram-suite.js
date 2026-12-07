(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  const api = (cfg && cfg.api) || (typeof browser !== 'undefined' ? browser : chrome);
  if (!cfg) return;

  const FLAG_SAVER = 'data-dueblocker-tg-saver';
  const FLAG_UNLOCK = 'data-dueblocker-tg-unlock';
  const FLAG_SPOILER = 'data-dueblocker-tg-spoiler';
  const REQ_EVENT = 'dueblocker:tg:req';
  const RES_EVENT = 'dueblocker:tg:res';
  const STYLE_ID = 'dueblocker-tg-style';
  const UNLOCK_STYLE_ID = 'dueblocker-tg-unlock-style';
  const SPOILER_STYLE_ID = 'dueblocker-tg-spoiler-style';
  const ATTR_DONE = 'data-db-tg-wired';
  const ATTR_TOKEN = 'data-db-tg-token';

  const host = cfg.normalizeHost(location.hostname);
  let settings = null;
  let observer = null;
  let scanTimer = null;
  let tokenCounter = 0;
  let reqCounter = 0;
  let toastEl = null;
  let toastTimer = null;
  let selectMode = false;
  let bulkBarEl = null;
  let zipBtnEl = null;
  let selectBtnEl = null;
  const pendingReqs = new Map();

  const SPOILER_CSS = `
    .spoiler,
    .media-spoiler,
    .Spoiler,
    .spoiler-overlay,
    .text-entity-spoiler,
    [data-is-spoiler="true"],
    [class*="spoiler"] {
      filter: none !important;
      -webkit-filter: none !important;
      backdrop-filter: none !important;
    }
    .media-spoiler-container canvas,
    .media-spoiler canvas,
    .spoiler-overlay {
      opacity: 0 !important;
      pointer-events: none !important;
    }
    .media-spoiler-container img,
    .media-spoiler-container video {
      filter: none !important;
      opacity: 1 !important;
    }
  `;

  const UNLOCK_CSS = `
    .no-forwards .message,
    .no-forwards .translatable-message,
    .no-forwards .text-content,
    .no-forwards .document-name,
    .no-forwards .reply-subtitle,
    .no-forwards .quote,
    .no-selection .text-content,
    .Message .text-content,
    .media-viewer-caption {
      user-select: text !important;
      -webkit-user-select: text !important;
      -moz-user-select: text !important;
    }
    .bubble img,
    .bubble video,
    .bubble .media-container,
    .bubble .album-item,
    .Message img,
    .Message video,
    .Message .media-inner,
    .Message .album-item {
      user-select: none !important;
      -webkit-user-select: none !important;
    }
  `;

  const UI_CSS = `
    .db-tg-rel {
      position: relative !important;
    }
    .db-tg-msg-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      position: absolute;
      top: 6px;
      right: 6px;
      z-index: 35;
      padding: 2px 4px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(56, 189, 248, 0.35);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
      opacity: 0;
      transition: opacity 0.14s ease;
      pointer-events: none;
    }
    .db-tg-msg-actions .db-tg-btn {
      pointer-events: none;
    }
    .bubble:hover > .db-tg-msg-actions,
    .bubble-content:hover > .db-tg-msg-actions,
    .Message:hover .db-tg-msg-actions,
    .document-container:hover .db-tg-msg-actions,
    .Document:hover .db-tg-msg-actions,
    .db-tg-msg-actions:hover,
    .db-tg-msg-actions.is-always {
      opacity: 1;
    }
    .bubble:hover > .db-tg-msg-actions .db-tg-btn,
    .bubble-content:hover > .db-tg-msg-actions .db-tg-btn,
    .Message:hover .db-tg-msg-actions .db-tg-btn,
    .document-container:hover .db-tg-msg-actions .db-tg-btn,
    .Document:hover .db-tg-msg-actions .db-tg-btn,
    .db-tg-msg-actions:hover .db-tg-btn,
    .db-tg-msg-actions.is-always .db-tg-btn {
      pointer-events: auto;
    }
    .db-tg-btn {
      appearance: none;
      border: none;
      border-radius: 999px;
      background: rgba(30, 41, 59, 0.92);
      color: #e2e8f0;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      padding: 5px 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: background 0.14s, color 0.14s;
    }
    .db-tg-btn:hover {
      background: #0284c7;
      color: #ffffff;
    }
    .db-tg-btn.is-share:hover {
      background: #4f46e5;
    }
    .db-tg-mv-bar {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-right: 8px;
      z-index: 50;
    }
    .db-tg-mv-bar.is-floating {
      position: fixed;
      top: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 999px;
      padding: 5px 10px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      z-index: 999999;
    }
    .db-tg-mv-btn {
      appearance: none;
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.9);
      color: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 700;
      padding: 6px 12px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .db-tg-mv-btn:hover {
      background: #0284c7;
      border-color: #38bdf8;
    }
    .db-tg-mv-btn.is-share {
      border-color: rgba(129, 140, 248, 0.5);
    }
    .db-tg-mv-btn.is-share:hover {
      background: #4f46e5;
    }
    .db-tg-toast {
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483647;
      background: rgba(15, 23, 42, 0.96);
      color: #f8fafc;
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 10px;
      padding: 9px 14px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12.5px;
      font-weight: 600;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      max-width: 340px;
    }
    .db-tg-toast.is-error {
      border-color: rgba(244, 63, 94, 0.55);
      color: #fecdd3;
    }
    .db-tg-select-cb {
      position: absolute;
      top: 6px;
      left: 6px;
      z-index: 36;
      width: 18px;
      height: 18px;
      accent-color: #38bdf8;
      cursor: pointer;
      display: none;
    }
    body.db-tg-selecting .db-tg-select-cb {
      display: block;
    }
    .db-tg-bulk-bar {
      position: fixed;
      bottom: 14px;
      left: 16px;
      z-index: 999990;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 9px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.35);
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .db-tg-bulk-btn {
      appearance: none;
      border: 1px solid rgba(148, 163, 184, 0.25);
      border-radius: 999px;
      background: rgba(30, 41, 59, 0.9);
      color: #e2e8f0;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 9px;
      cursor: pointer;
    }
    .db-tg-bulk-btn:hover {
      background: #0284c7;
      border-color: #38bdf8;
      color: #fff;
    }
    .db-tg-bulk-btn.is-active {
      background: #4f46e5;
      border-color: #818cf8;
      color: #fff;
    }
  `;

  const isFeatureActive = (name) => {
    if (!settings || !settings.enabled) return false;
    if (cfg.isHostInList(host, settings.disabledSites)) return false;
    return !!(settings.features && settings.features[name]);
  };

  const ensureStyle = (id, cssText, active) => {
    const existing = document.getElementById(id);
    if (active && !existing) {
      const style = document.createElement('style');
      style.id = id;
      style.textContent = cssText;
      (document.head || document.documentElement).appendChild(style);
    } else if (!active && existing) {
      existing.remove();
    }
  };

  const syncFlagsAndStyles = () => {
    const saverOn = isFeatureActive('tgMediaSaver');
    const unlockOn = isFeatureActive('tgUnlockCopy');
    const spoilerOn = isFeatureActive('tgSpoilerReveal');
    const bulkOn = saverOn && isFeatureActive('tgBulkZip');
    const root = document.documentElement;
    if (root) {
      root.setAttribute(FLAG_SAVER, saverOn ? '1' : '0');
      root.setAttribute(FLAG_UNLOCK, unlockOn ? '1' : '0');
      root.setAttribute(FLAG_SPOILER, spoilerOn ? '1' : '0');
    }
    ensureStyle(STYLE_ID, UI_CSS, saverOn);
    ensureStyle(UNLOCK_STYLE_ID, UNLOCK_CSS, unlockOn);
    ensureStyle(SPOILER_STYLE_ID, SPOILER_CSS, spoilerOn);
    if (!bulkOn && bulkBarEl) {
      bulkBarEl.remove();
      bulkBarEl = null;
      selectMode = false;
      if (document.body) document.body.classList.remove('db-tg-selecting');
    }
    if (!saverOn) {
      for (const el of document.querySelectorAll('.db-tg-msg-actions, .db-tg-mv-bar, .db-tg-select-cb')) {
        el.remove();
      }
      for (const el of document.querySelectorAll(`[${ATTR_DONE}]`)) {
        el.removeAttribute(ATTR_DONE);
      }
    }
  };

  const showToast = (msg, isError = false, ms = 3000) => {
    if (!document.body && !document.documentElement) return;
    if (!toastEl || !toastEl.isConnected) {
      toastEl = document.createElement('div');
      toastEl.className = 'db-tg-toast';
      (document.body || document.documentElement).appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.toggle('is-error', Boolean(isError));
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    if (ms > 0) {
      toastTimer = setTimeout(() => {
        if (toastEl) toastEl.hidden = true;
      }, ms);
    }
  };

  window.addEventListener(RES_EVENT, (e) => {
    let detail = null;
    try {
      detail = typeof e.detail === 'string' ? JSON.parse(e.detail) : (e.detail || {});
    } catch (_) {
      return;
    }
    if (!detail) return;
    if (detail.progress) {
      showToast(`${detail.text || 'Downloading'}… ${detail.pct || 0}%`, false, 0);
      return;
    }
    const resolver = pendingReqs.get(detail.requestId);
    if (resolver) {
      pendingReqs.delete(detail.requestId);
      resolver(detail);
    }
  });

  const dispatchMainAction = ({ action, targetEl, targetTokens = null, mediaUrl = '', fileName = '', textContent = '' }) => {
    return new Promise((resolve) => {
      const requestId = `tg_${++reqCounter}_${Date.now()}`;
      let token = '';
      if (targetEl && targetEl.nodeType === 1) {
        token = targetEl.getAttribute(ATTR_TOKEN) || `tok_${++tokenCounter}`;
        targetEl.setAttribute(ATTR_TOKEN, token);
      }
      const timeout = setTimeout(() => {
        pendingReqs.delete(requestId);
        resolve({ ok: false, error: 'Timed out waiting for Telegram media stream.' });
      }, action === 'bulkZip' ? 180000 : 60000);

      pendingReqs.set(requestId, (res) => {
        clearTimeout(timeout);
        resolve(res);
      });

      window.dispatchEvent(new CustomEvent(REQ_EVENT, {
        detail: JSON.stringify({ requestId, action, targetToken: token, targetTokens, mediaUrl, fileName, textContent })
      }));
    });
  };

  const incrementSavedStat = () => {
    try {
      api.runtime.sendMessage({ action: 'wblock:stat', key: 'telegramSaved', delta: 1 }).catch(() => {});
    } catch (_) {}
  };

  const extractMessageMeta = (container) => {
    if (!container) return { mediaUrl: '', fileName: '', textContent: '', hasMedia: false, mediaCount: 0 };
    const albumSlots = Array.from(container.querySelectorAll('.album-item, .grouped-item, .GroupedMedia .media-inner, .Album .media-inner, .Album > div'))
      .filter((el, _, arr) => !arr.some((other) => other !== el && other.contains(el)));
    const mediaContainers = Array.from(container.querySelectorAll('.media-container-aspecter, .media-container, .media-inner')).filter((el, _, arr) =>
      !arr.some((other) => other !== el && other.contains(el))
    );
    const mediaCount = albumSlots.length >= 2 ? albumSlots.length : (mediaContainers.length >= 2 ? mediaContainers.length : 1);

    const video = container.querySelector('video');
    const audio = container.querySelector('audio');
    const docNameEl = container.querySelector('.document-name, .file-title, .title, [data-test-id="file-name"]');
    const img = Array.from(container.querySelectorAll('img')).find((el) =>
      !el.classList.contains('emoji') && !el.closest('.avatar') && (el.naturalWidth === 0 || el.naturalWidth > 48)
    );
    const canvas = container.querySelector('canvas:not(.emoji)');
    const textEl = container.querySelector('.message, .translatable-message, .text-content');

    const mediaUrl =
      mediaCount > 1
        ? ''
        : (
          (video && (video.currentSrc || video.src)) ||
          (audio && (audio.currentSrc || audio.src)) ||
          (img && (img.currentSrc || img.src)) ||
          ''
        );
    const fileName = docNameEl ? (docNameEl.textContent || '').trim() : '';
    const textContent = textEl ? (textEl.innerText || textEl.textContent || '').trim() : '';
    const hasMedia = Boolean(video || audio || img || canvas || docNameEl || albumSlots.length > 0 || mediaContainers.length > 0 || container.querySelector('.attachment, .document-container, .Document, .Audio'));
    return { mediaUrl, fileName, textContent, hasMedia, mediaCount: hasMedia ? mediaCount : 0 };
  };

  const runActionWithFeedback = async ({ action, targetEl, mediaUrl, fileName, textContent }) => {
    showToast(action === 'share' ? 'Preparing to share…' : 'Preparing download…', false, 0);
    const res = await dispatchMainAction({ action, targetEl, mediaUrl, fileName, textContent });
    if (!res || !res.ok) {
      if (res && res.aborted) {
        if (toastEl) toastEl.hidden = true;
        return;
      }
      showToast((res && res.error) || 'Could not capture media yet. Play/open it once first.', true, 4200);
      return;
    }
    incrementSavedStat();
    if (res.mode === 'downloaded-batch' || res.mode === 'downloaded-batch-fallback' || res.mode === 'web-share-batch') {
      const skippedNote = res.unbufferedVideos > 0 ? ` (${res.unbufferedVideos} video needed play/open first)` : '';
      showToast(`${res.mode === 'web-share-batch' ? 'Shared' : 'Saved'} ${res.count || 0} item(s)!${skippedNote}`, false, 4200);
    } else if (res.mode === 'clipboard-text') {
      showToast('Message text copied to clipboard!');
    } else if (res.mode === 'clipboard-image') {
      showToast(`Copied image (${res.fileName || 'photo'}) to clipboard!`);
    } else if (res.mode === 'web-share-file' || res.mode === 'web-share-text') {
      showToast('Shared via browser share sheet!');
    } else if (res.mode === 'downloaded-fallback') {
      showToast(`Saved ${res.fileName || 'file'} (share sheet unavailable here).`);
    } else {
      showToast(`Saved: ${res.fileName || 'Telegram media'}`);
    }
  };

  // --- Media Viewer Overlay Injection (Telegram Web K & Web A) ---
  const wireMediaViewer = () => {
    // Web K: .media-viewer-whole .media-viewer-buttons
    // Web A: #MediaViewer .MediaViewerActions
    const viewerRoots = [
      ...document.querySelectorAll('.media-viewer-whole'),
      ...document.querySelectorAll('#MediaViewer')
    ];

    for (const viewer of viewerRoots) {
      if (!viewer) continue;
      const cs = getComputedStyle(viewer);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (viewer.querySelector('.db-tg-mv-bar')) continue;

      const bar = document.createElement('div');
      bar.className = 'db-tg-mv-bar';

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'db-tg-mv-btn';
      dlBtn.textContent = '⬇ Save';
      dlBtn.title = 'Download this video, photo, or file';
      dlBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const caption = viewer.querySelector('.media-viewer-caption, .caption')?.textContent?.trim() || '';
        const nameEl = viewer.querySelector('.media-viewer-name, .file-title, .title');
        const meta = extractMessageMeta(viewer);
        runActionWithFeedback({
          action: 'download',
          targetEl: viewer,
          mediaUrl: meta.mediaUrl,
          fileName: (nameEl && nameEl.textContent.trim()) || meta.fileName,
          textContent: caption
        });
      });

      const shBtn = document.createElement('button');
      shBtn.type = 'button';
      shBtn.className = 'db-tg-mv-btn is-share';
      shBtn.textContent = '↗ Share';
      shBtn.title = 'Share or copy media';
      shBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const caption = viewer.querySelector('.media-viewer-caption, .caption')?.textContent?.trim() || '';
        const nameEl = viewer.querySelector('.media-viewer-name, .file-title, .title');
        const meta = extractMessageMeta(viewer);
        runActionWithFeedback({
          action: 'share',
          targetEl: viewer,
          mediaUrl: meta.mediaUrl,
          fileName: (nameEl && nameEl.textContent.trim()) || meta.fileName,
          textContent: caption
        });
      });

      bar.appendChild(dlBtn);
      bar.appendChild(shBtn);

      const toolbar =
        viewer.querySelector('.media-viewer-buttons') ||
        viewer.querySelector('.MediaViewerActions') ||
        viewer.querySelector('.media-viewer-topbar');
      if (toolbar) {
        toolbar.prepend(bar);
      } else {
        bar.classList.add('is-floating');
        viewer.appendChild(bar);
      }
    }
  };

  // --- Chat Message / Media / File Injection ---
  const wireMessages = () => {
    const candidates = document.querySelectorAll('.bubble-content, .Message .message-content, .document-container, .Document');
    for (const box of candidates) {
      if (!box || box.getAttribute(ATTR_DONE) === '1') continue;
      // Avoid double buttons when nested inside already-wired parent
      if (box.closest(`[${ATTR_DONE}="1"]`)) continue;
      if (box.classList.contains('is-service') || box.closest('.service')) continue;

      const meta = extractMessageMeta(box);
      if (!meta.hasMedia && !meta.textContent) continue;

      box.setAttribute(ATTR_DONE, '1');
      if (getComputedStyle(box).position === 'static') {
        box.classList.add('db-tg-rel');
      }

      const actions = document.createElement('div');
      actions.className = 'db-tg-msg-actions';
      if (meta.hasMedia && box.querySelector('.document-container, .Document, .document')) {
        actions.classList.add('is-always');
      }

      if (meta.hasMedia) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'db-tg-select-cb';
        cb.title = 'Include this message in Bulk ZIP export';
        cb.addEventListener('click', (e) => {
          e.stopPropagation();
        });
        cb.addEventListener('change', () => {
          updateBulkBarLabel();
        });
        box.appendChild(cb);

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'db-tg-btn';
        saveBtn.textContent = meta.mediaCount > 1 ? `⬇ All (${meta.mediaCount})` : '⬇ Save';
        saveBtn.title = meta.mediaCount > 1 ? `Download all ${meta.mediaCount} items in this message` : 'Save video, photo, audio, or file';
        saveBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const fresh = extractMessageMeta(box);
          runActionWithFeedback({
            action: 'download',
            targetEl: box,
            mediaUrl: fresh.mediaUrl,
            fileName: fresh.fileName,
            textContent: fresh.textContent
          });
        });
        actions.appendChild(saveBtn);
      }

      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'db-tg-btn is-share';
      shareBtn.textContent = meta.hasMedia ? '↗ Share' : 'Copy';
      shareBtn.title = meta.hasMedia ? 'Share media or copy text' : 'Copy message text';
      shareBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const fresh = extractMessageMeta(box);
        runActionWithFeedback({
          action: 'share',
          targetEl: box,
          mediaUrl: fresh.mediaUrl,
          fileName: fresh.fileName,
          textContent: fresh.textContent
        });
      });
      actions.appendChild(shareBtn);
      box.appendChild(actions);
    }
  };

  const revealAllSpoilers = (silent = false) => {
    let revealed = 0;
    for (const el of document.querySelectorAll('.media-spoiler, .spoiler, .Spoiler, .text-entity-spoiler, [data-is-spoiler="true"]')) {
      if (!el.getAttribute('data-db-spoiler-done')) {
        el.setAttribute('data-db-spoiler-done', '1');
        if (typeof el.click === 'function' && (el.classList.contains('media-spoiler') || el.classList.contains('Spoiler'))) {
          try { el.click(); } catch (_) {}
        }
        el.classList.remove('spoiler', 'media-spoiler', 'is-blurred');
        revealed++;
      }
    }
    if (!silent) {
      showToast(revealed > 0 ? `Revealed ${revealed} spoiler item(s)!` : 'No hidden spoilers in current chat view.');
    }
  };

  const updateBulkBarLabel = () => {
    if (!zipBtnEl) return;
    const checked = document.querySelectorAll('.db-tg-select-cb:checked').length;
    zipBtnEl.textContent = checked > 0 ? `📦 Export ZIP (${checked})` : '📦 Export Chat ZIP';
  };

  const ensureBulkBar = () => {
    if (!isFeatureActive('tgMediaSaver') || !isFeatureActive('tgBulkZip')) return;
    if (!document.body || (bulkBarEl && bulkBarEl.isConnected)) return;
    bulkBarEl = document.createElement('div');
    bulkBarEl.className = 'db-tg-bulk-bar';

    selectBtnEl = document.createElement('button');
    selectBtnEl.type = 'button';
    selectBtnEl.className = 'db-tg-bulk-btn';
    selectBtnEl.textContent = '☑ Select';
    selectBtnEl.title = 'Toggle multi-select checkboxes on media & files';
    selectBtnEl.addEventListener('click', () => {
      selectMode = !selectMode;
      selectBtnEl.classList.toggle('is-active', selectMode);
      if (document.body) document.body.classList.toggle('db-tg-selecting', selectMode);
      if (!selectMode) {
        for (const cb of document.querySelectorAll('.db-tg-select-cb:checked')) cb.checked = false;
      }
      updateBulkBarLabel();
    });

    zipBtnEl = document.createElement('button');
    zipBtnEl.type = 'button';
    zipBtnEl.className = 'db-tg-bulk-btn';
    zipBtnEl.textContent = '📦 Export Chat ZIP';
    zipBtnEl.title = 'Download selected media/files (or visible chat media) as one .zip archive';
    zipBtnEl.addEventListener('click', async () => {
      const checkedBoxes = Array.from(document.querySelectorAll('.db-tg-select-cb:checked'));
      let targetBoxes = checkedBoxes.map((cb) => cb.parentElement).filter(Boolean);
      if (targetBoxes.length === 0) {
        const allMediaBoxes = Array.from(document.querySelectorAll(`[${ATTR_DONE}="1"]`)).filter((el) => el.querySelector('.db-tg-select-cb'));
        targetBoxes = allMediaBoxes.slice(-20);
      }
      if (targetBoxes.length === 0) {
        showToast('No media or files found in current chat view.', true);
        return;
      }
      const tokens = [];
      for (const box of targetBoxes) {
        const tok = box.getAttribute(ATTR_TOKEN) || `tok_${++tokenCounter}`;
        box.setAttribute(ATTR_TOKEN, tok);
        tokens.push(tok);
      }
      showToast(`Collecting ${tokens.length} message(s) for ZIP…`, false, 0);
      const res = await dispatchMainAction({ action: 'bulkZip', targetTokens: tokens });
      if (!res || !res.ok) {
        showToast((res && res.error) || 'Bulk ZIP export failed.', true, 4200);
        return;
      }
      incrementSavedStat();
      const note = res.truncatedBySize ? ' (stopped at 450MB limit)' : '';
      showToast(`Saved ${res.fileName} (${res.count} files)${note}!`, false, 4500);
    });

    const spoilerBtn = document.createElement('button');
    spoilerBtn.type = 'button';
    spoilerBtn.className = 'db-tg-bulk-btn';
    spoilerBtn.textContent = '👁 Reveal Spoilers';
    spoilerBtn.title = 'Unblur all spoiler messages and media in view';
    spoilerBtn.addEventListener('click', () => revealAllSpoilers(false));

    bulkBarEl.appendChild(selectBtnEl);
    bulkBarEl.appendChild(zipBtnEl);
    bulkBarEl.appendChild(spoilerBtn);
    document.body.appendChild(bulkBarEl);
  };

  const scanDom = () => {
    if (!isFeatureActive('tgMediaSaver')) return;
    ensureBulkBar();
    wireMediaViewer();
    wireMessages();
    if (isFeatureActive('tgSpoilerReveal')) {
      revealAllSpoilers(true);
    }
  };

  const scheduleScan = () => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanDom();
    }, 180);
  };

  const startObserver = () => {
    if (observer || !document.documentElement) return;
    observer = new MutationObserver(() => {
      if (isFeatureActive('tgMediaSaver')) scheduleScan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  };

  const init = async () => {
    settings = await cfg.getSettings();
    syncFlagsAndStyles();
    if (isFeatureActive('tgMediaSaver')) {
      scanDom();
      startObserver();
    }
  };

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[cfg.STORAGE_KEY] && changes[cfg.STORAGE_KEY].newValue) {
        settings = cfg.mergeSettings(changes[cfg.STORAGE_KEY].newValue);
        syncFlagsAndStyles();
        if (isFeatureActive('tgMediaSaver')) {
          scheduleScan();
          startObserver();
        }
      }
    });
  }

  init();
})();
