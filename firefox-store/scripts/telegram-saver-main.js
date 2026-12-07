(function () {
  'use strict';

  const FLAG_SAVER = 'data-dueblocker-tg-saver';
  const FLAG_UNLOCK = 'data-dueblocker-tg-unlock';
  const REQ_EVENT = 'dueblocker:tg:req';
  const RES_EVENT = 'dueblocker:tg:res';
  const origAnchorClick = typeof HTMLAnchorElement !== 'undefined' && HTMLAnchorElement.prototype
    ? HTMLAnchorElement.prototype.click
    : null;
  const emitRes = (payload) => {
    window.dispatchEvent(new CustomEvent(RES_EVENT, {
      detail: JSON.stringify(payload)
    }));
  };
  const MAX_BLOB_ENTRIES = 120;
  const MAX_MSE_STREAMS = 12;
  const MAX_MSE_BYTES_PER_STREAM = 280 * 1024 * 1024;

  const isSaverEnabled = () => {
    const root = document.documentElement;
    return !root || root.getAttribute(FLAG_SAVER) !== '0';
  };

  const isUnlockEnabled = () => {
    const root = document.documentElement;
    return !root || root.getAttribute(FLAG_UNLOCK) !== '0';
  };

  // --- 1. Bounded Blob Registry, Passive Stream Index & MediaSource Capture ---
  const blobRegistry = new Map(); // blobUrl -> { blob, type, size, createdAt }
  const recentStreamUrls = []; // [{ url, fileName, mimeType, size, createdAt }]
  const mseByObjectUrl = new Map(); // blobUrl -> MediaSource
  const mseChunks = new WeakMap(); // MediaSource -> { tracks: WeakMap<SourceBuffer, { mime, chunks: Uint8Array[], bytes }> }

  const trackStreamMeta = (url) => {
    if (!url || typeof url !== 'string') return;
    if (!url.includes('/k/stream/') && !url.includes('/k/download/') && !url.includes('/a/progressive/')) return;
    const meta = parseTelegramStreamMeta(url);
    recentStreamUrls.push({
      url,
      fileName: meta.fileName || '',
      mimeType: meta.mimeType || '',
      size: meta.size || 0,
      createdAt: Date.now()
    });
    if (recentStreamUrls.length > 80) {
      recentStreamUrls.shift();
    }
  };

  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch;
    window.fetch = function (input) {
      if (isSaverEnabled()) {
        try {
          const reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          if (reqUrl && (reqUrl.includes('/k/stream/') || reqUrl.includes('/k/download/') || reqUrl.includes('/a/progressive/'))) {
            trackStreamMeta(reqUrl);
          }
        } catch (_) {}
      }
      return origFetch.apply(this, arguments);
    };
  }

  const trackBlob = (obj, url) => {
    if (!url || typeof url !== 'string' || !url.startsWith('blob:')) return;
    if (typeof MediaSource !== 'undefined' && obj instanceof MediaSource) {
      mseByObjectUrl.set(url, obj);
      while (mseByObjectUrl.size > MAX_MSE_STREAMS) {
        const oldestKey = mseByObjectUrl.keys().next().value;
        mseByObjectUrl.delete(oldestKey);
      }
      return;
    }
    if (typeof Blob !== 'undefined' && obj instanceof Blob) {
      blobRegistry.set(url, {
        blob: obj,
        type: obj.type || '',
        size: obj.size || 0,
        createdAt: Date.now()
      });
      while (blobRegistry.size > MAX_BLOB_ENTRIES) {
        const oldestKey = blobRegistry.keys().next().value;
        blobRegistry.delete(oldestKey);
      }
    }
  };

  const origCreateObjectURL = URL.createObjectURL;
  if (typeof origCreateObjectURL === 'function') {
    URL.createObjectURL = function (obj) {
      const url = origCreateObjectURL.apply(this, arguments);
      if (isSaverEnabled()) {
        try {
          trackBlob(obj, url);
        } catch (_) {}
      }
      return url;
    };
  }

  const origRevokeObjectURL = URL.revokeObjectURL;
  if (typeof origRevokeObjectURL === 'function') {
    URL.revokeObjectURL = function (url) {
      // Delay map deletion briefly in case user taps Save right after Telegram revokes transient URL
      if (blobRegistry.has(url)) {
        setTimeout(() => blobRegistry.delete(url), 15000);
      }
      return origRevokeObjectURL.apply(this, arguments);
    };
  }

  if (typeof MediaSource !== 'undefined' && MediaSource.prototype && typeof MediaSource.prototype.addSourceBuffer === 'function') {
    const origAddSourceBuffer = MediaSource.prototype.addSourceBuffer;
    MediaSource.prototype.addSourceBuffer = function (mimeType) {
      const sb = origAddSourceBuffer.apply(this, arguments);
      if (!isSaverEnabled()) return sb;
      try {
        let entry = mseChunks.get(this);
        if (!entry) {
          entry = { buffers: [], totalBytes: 0 };
          mseChunks.set(this, entry);
        }
        const rec = { mime: String(mimeType || ''), chunks: [], bytes: 0 };
        entry.buffers.push(rec);

        if (sb && typeof sb.appendBuffer === 'function') {
          const origAppend = sb.appendBuffer;
          const msRef = this;
          sb.appendBuffer = function (data) {
            if (isSaverEnabled() && data) {
              try {
                const view = data instanceof ArrayBuffer
                  ? new Uint8Array(data)
                  : (ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null);
                if (view && view.byteLength > 0 && entry.totalBytes + view.byteLength <= MAX_MSE_BYTES_PER_STREAM) {
                  rec.chunks.push(view.slice());
                  rec.bytes += view.byteLength;
                  entry.totalBytes += view.byteLength;
                }
              } catch (_) {}
            }
            return origAppend.apply(this, arguments);
          };
        }
        void this;
      } catch (_) {}
      return sb;
    };
  }

  // --- 2. Right-click & Copy Unlock (never touch selectstart/dragstart/click so single-click open works) ---
  for (const evtName of ['contextmenu', 'copy', 'cut']) {
    window.addEventListener(evtName, (e) => {
      if (!isUnlockEnabled()) return;
      const target = e.target && e.target.nodeType === 1 ? e.target : null;
      if (!target) return;
      if (target.closest('.no-forwards, .no-selection, .media-viewer-whole, #MediaViewer, .bubble, .Message')) {
        e.stopPropagation();
      }
    }, true);
  }

  // Strip nodownload / disableRemotePlayback attributes from video/audio when unlocked
  const stripMediaLocks = (mediaEl) => {
    if (!mediaEl || mediaEl.nodeType !== 1) return;
    if (mediaEl.hasAttribute('controlsList')) mediaEl.removeAttribute('controlsList');
    if (mediaEl.hasAttribute('disablePictureInPicture')) mediaEl.removeAttribute('disablePictureInPicture');
  };

  // --- 3. Filename, MIME & Stream Resolution Helpers ---
  const extFromMime = (mime) => {
    const m = String(mime || '').toLowerCase().split(';')[0].trim();
    const table = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'video/x-matroska': 'mkv',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'audio/ogg': 'ogg',
      'audio/opus': 'opus',
      'audio/mpeg': 'mp3',
      'audio/mp4': 'm4a',
      'audio/aac': 'aac',
      'audio/wav': 'wav',
      'application/pdf': 'pdf',
      'application/zip': 'zip',
      'application/x-zip-compressed': 'zip',
      'application/vnd.android.package-archive': 'apk',
      'text/plain': 'txt'
    };
    return table[m] || '';
  };

  const sanitizeFilename = (name, fallbackBase = 'telegram_media', mime = '') => {
    let clean = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim();
    if (!clean) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      clean = `${fallbackBase}_${stamp}`;
    }
    if (!/\.[a-z0-9]{1,8}$/i.test(clean)) {
      const ext = extFromMime(mime);
      if (ext) clean += `.${ext}`;
    }
    return clean;
  };

  const parseTelegramStreamMeta = (url) => {
    try {
      if (url.includes('/k/stream/')) {
        const encoded = url.split('/k/stream/')[1].split('?')[0];
        const parsed = JSON.parse(decodeURIComponent(encoded));
        return {
          fileName: parsed && parsed.fileName ? String(parsed.fileName) : '',
          mimeType: parsed && parsed.mimeType ? String(parsed.mimeType) : '',
          size: parsed && Number(parsed.size) ? Number(parsed.size) : 0
        };
      }
      if (url.includes('/a/progressive/')) {
        const u = new URL(url, location.origin);
        return {
          fileName: u.searchParams.get('fileName') || '',
          mimeType: u.searchParams.get('mimeType') || '',
          size: Number(u.searchParams.get('fileSize') || 0)
        };
      }
    } catch (_) {}
    return { fileName: '', mimeType: '', size: 0 };
  };

  const emitProgress = (requestId, pct, text) => {
    emitRes({ requestId, progress: true, pct, text });
  };

  const fetchRangeStreamAsBlob = async (url, requestId, suggestedName = '') => {
    const meta = parseTelegramStreamMeta(url);
    let mime = meta.mimeType || 'video/mp4';
    const chunks = [];
    let offset = 0;
    let totalSize = meta.size || 0;
    const CHUNK = 512 * 1024;
    let guard = 0;

    while (guard++ < 4096) {
      const endByte = totalSize > 0 ? Math.min(offset + CHUNK - 1, totalSize - 1) : offset + CHUNK - 1;
      const resp = await fetch(url, {
        method: 'GET',
        headers: { Range: `bytes=${offset}-${endByte}` },
        credentials: 'same-origin'
      });

      if (resp.status === 416) break;
      if (!resp.ok && resp.status !== 206) {
        if (offset === 0) {
          // Fallback non-range fetch
          const plain = await fetch(url, { credentials: 'same-origin' });
          if (!plain.ok) throw new Error(`HTTP ${plain.status}`);
          const b = await plain.blob();
          return {
            blob: b,
            fileName: sanitizeFilename(suggestedName || meta.fileName, 'telegram_video', b.type || mime)
          };
        }
        break;
      }

      const ct = resp.headers.get('content-type');
      if (ct && !ct.includes('octet-stream')) mime = ct;
      const cr = resp.headers.get('content-range');
      if (cr) {
        const m = cr.match(/bytes\s+\d+-(\d+)\/(\d+|\*)/i);
        if (m && m[2] && m[2] !== '*') {
          totalSize = Number(m[2]) || totalSize;
        }
      }

      const buf = await resp.arrayBuffer();
      if (!buf || buf.byteLength === 0) break;
      chunks.push(buf);
      offset += buf.byteLength;

      if (totalSize > 0) {
        emitProgress(requestId, Math.min(99, Math.round((offset / totalSize) * 100)), 'Downloading');
        if (offset >= totalSize) break;
      } else {
        emitProgress(requestId, Math.min(95, Math.round((offset / (offset + CHUNK * 2)) * 100)), 'Downloading');
        // Never break early on 206 Partial Content when server returns smaller chunks (<512 KB) without totalSize
        if (resp.status === 200 && !cr) break;
      }
    }

    const finalBlob = new Blob(chunks, { type: mime });
    return {
      blob: finalBlob,
      fileName: sanitizeFilename(suggestedName || meta.fileName, 'telegram_video', mime)
    };
  };

  const resolveBlobFromUrl = async (url, requestId, suggestedName = '') => {
    if (!url) return null;
    if (url.startsWith('blob:')) {
      // Check MSE chunks first if URL belongs to MediaSource
      const ms = mseByObjectUrl.get(url);
      if (ms) {
        const entry = mseChunks.get(ms);
        if (entry && entry.buffers.length > 0) {
          // Pick largest stream buffer (usually video track; audio+video MSE may have 2 buffers)
          let primary = entry.buffers[0];
          for (const b of entry.buffers) {
            if (b.mime.startsWith('video') && b.bytes > 0) {
              primary = b;
              break;
            }
            if (b.bytes > primary.bytes) primary = b;
          }
          if (primary && primary.chunks.length > 0) {
            const mime = primary.mime ? primary.mime.split(';')[0] : 'video/mp4';
            const blob = new Blob(primary.chunks, { type: mime });
            return {
              blob,
              fileName: sanitizeFilename(suggestedName, 'telegram_video', mime)
            };
          }
        }
      }

      const tracked = blobRegistry.get(url);
      if (tracked && tracked.blob && tracked.blob.size > 0) {
        return {
          blob: tracked.blob,
          fileName: sanitizeFilename(suggestedName, 'telegram_file', tracked.blob.type)
        };
      }

      try {
        const resp = await fetch(url);
        if (resp.ok) {
          const b = await resp.blob();
          if (b && b.size > 0) {
            return {
              blob: b,
              fileName: sanitizeFilename(suggestedName, 'telegram_media', b.type)
            };
          }
        }
      } catch (_) {}
      return null;
    }

    if (url.includes('/k/stream/') || url.includes('/a/progressive/')) {
      return fetchRangeStreamAsBlob(url, requestId, suggestedName);
    }

    if (/^(?:https?:|data:)/i.test(url)) {
      const resp = await fetch(url, { credentials: 'same-origin' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const b = await resp.blob();
      return {
        blob: b,
        fileName: sanitizeFilename(suggestedName, 'telegram_media', b.type)
      };
    }

    return null;
  };

  const canvasToBlob = (canvas) => new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b || null), 'image/png');
    } catch (_) {
      resolve(null);
    }
  });

  const imageBlobToPng = async (blob) => {
    if (!blob || blob.type === 'image/png') return blob;
    try {
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      if (typeof bmp.close === 'function') bmp.close();
      return await canvasToBlob(canvas);
    } catch (_) {
      return null;
    }
  };

  const triggerBrowserSave = (blob, fileName) => {
    const objUrl = origCreateObjectURL.call(URL, blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    if (origAnchorClick) {
      origAnchorClick.call(a);
    } else {
      a.click();
    }
    setTimeout(() => {
      try { a.remove(); } catch (_) {}
      try { origRevokeObjectURL.call(URL, objUrl); } catch (_) {}
    }, 30000);
  };

  const VIDEO_HINT_SELECTOR = 'video, .video-time, .video-duration, .media-video-duration, .video-play, .btn-icon.video-play, .tgico-play, .icon-play, .media-play-button, .VideoPlayer, [class*="video-time"], [class*="video-duration"]';

  const findVisibleMediaViewer = () => {
    const viewers = [
      ...document.querySelectorAll('.media-viewer-whole'),
      ...document.querySelectorAll('#MediaViewer')
    ];
    for (const v of viewers) {
      if (!v) continue;
      const cs = getComputedStyle(v);
      if (cs.display !== 'none' && cs.visibility !== 'hidden') return v;
    }
    return null;
  };

  const getViewerVideoSrc = () => {
    const viewer = findVisibleMediaViewer();
    if (!viewer) return '';
    const v = viewer.querySelector('video');
    return v ? (v.currentSrc || v.src || (v.querySelector('source') && v.querySelector('source').src) || '') : '';
  };

  const autoOpenAndCaptureVideoSlot = async (slotEl, requestId, fallbackName = '') => {
    if (!slotEl) return null;
    const prevViewer = findVisibleMediaViewer();
    const prevSrc = getViewerVideoSrc();
    const trigger =
      slotEl.querySelector('.video-play, .btn-icon.video-play, .media-play-button, .media-container, img, canvas') ||
      slotEl;

    if (typeof trigger.click === 'function') {
      trigger.click();
    } else {
      trigger.dispatchEvent(new MouseEvent('click', { view: window, bubbles: true, cancelable: true }));
    }

    let capturedSrc = '';
    const deadline = Date.now() + 5500;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 120));
      const inlineVid = slotEl.matches('video') ? slotEl : slotEl.querySelector('video');
      const inlineSrc = inlineVid ? (inlineVid.currentSrc || inlineVid.src || (inlineVid.querySelector('source') && inlineVid.querySelector('source').src) || '') : '';
      if (inlineSrc) {
        capturedSrc = inlineSrc;
        break;
      }
      const viewerSrc = getViewerVideoSrc();
      if (viewerSrc && viewerSrc !== prevSrc) {
        capturedSrc = viewerSrc;
        break;
      }
    }

    let result = null;
    if (capturedSrc) {
      result = await resolveBlobFromUrl(capturedSrc, requestId, fallbackName);
    }

    const nowViewer = findVisibleMediaViewer();
    if (!prevViewer && nowViewer) {
      const closeBtn = nowViewer.querySelector('.media-viewer-close, .tgico-close, button[aria-label="Close" i], button[title="Close" i]');
      if (closeBtn && typeof closeBtn.click === 'function') {
        closeBtn.click();
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      }
      await new Promise((r) => setTimeout(r, 180));
    }
    return result;
  };

  const resolveSingleContainerMedia = async (containerEl, requestId, fallbackName = '', explicitUrl = '') => {
    if (!containerEl && !explicitUrl) return { resolved: null, unbufferedVideo: false };
    const video = containerEl ? (containerEl.matches('video') ? containerEl : containerEl.querySelector('video')) : null;
    const vSrcInitial = video ? (video.currentSrc || video.src || (video.querySelector('source') && video.querySelector('source').src) || '') : '';
    const hasActiveVideoSrc = Boolean(
      vSrcInitial ||
      (explicitUrl && (explicitUrl.includes('/k/stream/') || explicitUrl.includes('/a/progressive/')))
    );
    const hasVideoHint = Boolean(containerEl && (containerEl.matches(VIDEO_HINT_SELECTOR) || containerEl.querySelector(VIDEO_HINT_SELECTOR)));
    const isVideoSlot = Boolean(hasActiveVideoSrc || hasVideoHint);

    let resolved = null;
    if (explicitUrl && (!hasVideoHint || explicitUrl.includes('/k/stream/') || explicitUrl.includes('/a/progressive/'))) {
      resolved = await resolveBlobFromUrl(explicitUrl, requestId, fallbackName);
    }

    if (!resolved && video && vSrcInitial) {
      stripMediaLocks(video);
      resolved = await resolveBlobFromUrl(vSrcInitial, requestId, fallbackName);
    }

    if (!resolved && isVideoSlot && containerEl) {
      resolved = await autoOpenAndCaptureVideoSlot(containerEl, requestId, fallbackName);
    }

    if (!resolved && containerEl) {
      const audio = containerEl.matches('audio') ? containerEl : containerEl.querySelector('audio');
      if (audio) {
        stripMediaLocks(audio);
        const aSrc = audio.currentSrc || audio.src || '';
        if (aSrc) resolved = await resolveBlobFromUrl(aSrc, requestId, fallbackName || 'telegram_audio');
      }
    }

    // Never fall back to poster/thumbnail JPG for a video slot
    if (!resolved && containerEl && !isVideoSlot) {
      const imgs = Array.from(containerEl.matches('img') ? [containerEl] : containerEl.querySelectorAll('img'));
      for (const img of imgs) {
        if (!img || img.classList.contains('emoji') || img.closest('.avatar') || (img.naturalWidth > 0 && img.naturalWidth <= 48 && !containerEl.classList.contains('media-sticker-wrapper'))) continue;
        const iSrc = img.currentSrc || img.src || '';
        if (iSrc && !iSrc.startsWith('data:image/svg')) {
          resolved = await resolveBlobFromUrl(iSrc, requestId, fallbackName || 'telegram_photo');
          if (resolved) break;
        }
      }
    }

    if (!resolved && containerEl && !isVideoSlot) {
      const canvas = containerEl.matches('canvas') ? containerEl : containerEl.querySelector('canvas:not(.emoji)');
      if (canvas && canvas.width > 40 && canvas.height > 40) {
        const cb = await canvasToBlob(canvas);
        if (cb && cb.size > 0) {
          resolved = { blob: cb, fileName: sanitizeFilename(fallbackName, 'telegram_image', 'image/png') };
        }
      }
    }

    if (!resolved && containerEl) {
      const link = containerEl.querySelector('a[href^="blob:"], a[href*="/k/stream/"], a[href*="/k/download/"], a[href*="/a/progressive/"]');
      if (link && link.href) {
        resolved = await resolveBlobFromUrl(link.href, requestId, fallbackName || link.download);
      }
    }

    // Document / PDF / APK direct capture (match recent stream/blob or trigger download buffer once)
    const isDocEl = Boolean(containerEl && (containerEl.matches('.document-container, .Document, .document') || containerEl.querySelector('.document-container, .Document, .document')));
    if (!resolved && isDocEl && !isVideoSlot) {
      const docNameNode = containerEl.querySelector('.document-name, .file-title, .title, [data-test-id="file-name"]');
      const docName = (docNameNode && docNameNode.textContent ? docNameNode.textContent.trim() : '') || fallbackName || 'telegram_file';

      const findMatchingStreamOrBlob = (minTime = 0) => {
        for (let i = recentStreamUrls.length - 1; i >= 0; i--) {
          const item = recentStreamUrls[i];
          if (item.createdAt < minTime) break;
          if (docName && item.fileName && item.fileName.toLowerCase() === docName.toLowerCase()) {
            return { kind: 'url', url: item.url };
          }
        }
        const entries = Array.from(blobRegistry.entries());
        for (let i = entries.length - 1; i >= 0; i--) {
          const [bUrl, info] = entries[i];
          if (info.createdAt < minTime) break;
          if (info.blob && info.size > 0 && !String(info.type).startsWith('image/')) {
            return { kind: 'blob', url: bUrl, blob: info.blob };
          }
        }
        return null;
      };

      const existingMatch = findMatchingStreamOrBlob(Date.now() - 120000);
      if (existingMatch) {
        if (existingMatch.kind === 'url') {
          resolved = await resolveBlobFromUrl(existingMatch.url, requestId, docName);
        } else if (existingMatch.blob) {
          resolved = { blob: existingMatch.blob, fileName: sanitizeFilename(docName, 'telegram_file', existingMatch.blob.type) };
        }
      }

      if (!resolved) {
        const dlTrigger = containerEl.querySelector('.document-ico, .document-download, .btn-circle.tgico-download, .DownloadButton, .document-thumb');
        if (dlTrigger && typeof dlTrigger.click === 'function') {
          const startedAt = Date.now();
          dlTrigger.click();
          const deadline = startedAt + 6500;
          while (Date.now() < deadline) {
            await new Promise((r) => setTimeout(r, 180));
            const freshMatch = findMatchingStreamOrBlob(startedAt - 50);
            if (freshMatch) {
              if (freshMatch.kind === 'url') {
                resolved = await resolveBlobFromUrl(freshMatch.url, requestId, docName);
              } else if (freshMatch.blob) {
                resolved = { blob: freshMatch.blob, fileName: sanitizeFilename(docName, 'telegram_file', freshMatch.blob.type) };
              }
              if (resolved) break;
            }
          }
        }
      }
    }

    return { resolved, unbufferedVideo: Boolean(!resolved && isVideoSlot) };
  };

  // --- Zero-Dependency ZIP Store + CRC32 Builder (no compression overhead on video/jpg/pdf) ---
  const crcTable = (() => {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  const crc32 = (u8) => {
    let crc = 0xffffffff;
    for (let i = 0; i < u8.length; i++) {
      crc = crcTable[(crc ^ u8[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const buildZipBlob = async (items) => {
    const encoder = new TextEncoder();
    const parts = [];
    const centralDir = [];
    let offset = 0;

    for (const item of items) {
      const nameBytes = encoder.encode(item.fileName);
      const data = new Uint8Array(await item.blob.arrayBuffer());
      const crc = crc32(data);
      const size = data.length;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // Store (0)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      const cdEntry = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cdEntry.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdEntry.set(nameBytes, 46);

      parts.push(localHeader, data);
      centralDir.push(cdEntry);
      offset += localHeader.length + size;
    }

    let cdSize = 0;
    for (const c of centralDir) {
      parts.push(c);
      cdSize += c.length;
    }

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, centralDir.length, true);
    ev.setUint16(10, centralDir.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    parts.push(eocd);

    return new Blob(parts, { type: 'application/zip' });
  };

  const getAlbumSlots = (rootEl) => {
    if (!rootEl) return [];
    const directAlbum = Array.from(rootEl.querySelectorAll('.album-item, .grouped-item, .GroupedMedia .media-inner, .Album .media-inner, .Album > div'));
    const topDirect = directAlbum.filter((el, _, arr) => !arr.some((other) => other !== el && other.contains(el)));
    if (topDirect.length >= 2) return topDirect;
    // Also detect multiple independent photo/video attachments in a single message bubble
    const multiMedia = Array.from(rootEl.querySelectorAll('.media-container-aspecter, .media-container, .media-inner')).filter((el, _, arr) =>
      !arr.some((other) => other !== el && other.contains(el))
    );
    return multiMedia.length >= 2 ? multiMedia : [];
  };

  const handleRequest = async (detail) => {
    const { requestId, action, targetToken, targetTokens, mediaUrl, fileName, textContent } = detail || {};
    const respond = (payload) => emitRes({ requestId, ...payload });

    try {
      // --- Bulk ZIP Multi-Message Export ---
      if (action === 'bulkZip' && Array.isArray(targetTokens) && targetTokens.length > 0) {
        const MAX_ZIP_BYTES = 450 * 1024 * 1024;
        const collected = [];
        const seenNames = new Set();
        let totalBytes = 0;
        let truncatedBySize = false;

        for (let idx = 0; idx < targetTokens.length; idx++) {
          emitProgress(requestId, Math.round(((idx + 1) / targetTokens.length) * 85), `Collecting ${idx + 1}/${targetTokens.length}`);
          const el = document.querySelector(`[data-db-tg-token="${CSS.escape(targetTokens[idx])}"]`);
          if (!el) continue;
          const subSlots = getAlbumSlots(el);
          const targets = subSlots.length >= 2 ? subSlots : [el];
          for (let j = 0; j < targets.length; j++) {
            const base = subSlots.length >= 2 ? `msg${idx + 1}_item${j + 1}` : `msg${idx + 1}_media`;
            const res = await resolveSingleContainerMedia(targets[j], requestId, base, '');
            if (res.resolved && res.resolved.blob && res.resolved.blob.size > 0) {
              if (totalBytes + res.resolved.blob.size > MAX_ZIP_BYTES) {
                truncatedBySize = true;
                break;
              }
              let name = res.resolved.fileName;
              let dedup = 2;
              while (seenNames.has(name)) {
                name = res.resolved.fileName.replace(/(\.[a-z0-9]+)?$/i, `_${dedup++}$1`);
              }
              seenNames.add(name);
              totalBytes += res.resolved.blob.size;
              collected.push({ blob: res.resolved.blob, fileName: name });
            }
          }
          if (truncatedBySize) break;
        }

        if (collected.length === 0) {
          respond({ ok: false, error: 'No ready media/files found in selection. Play or tap unbuffered videos first.' });
          return;
        }

        emitProgress(requestId, 95, `Building ZIP (${collected.length} files)`);
        const zipBlob = await buildZipBlob(collected);
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
        const zipName = `telegram_bulk_${stamp}.zip`;
        triggerBrowserSave(zipBlob, zipName);
        respond({
          ok: true,
          mode: 'bulk-zip',
          count: collected.length,
          fileName: zipName,
          truncatedBySize
        });
        return;
      }

      const rootEl = targetToken ? document.querySelector(`[data-db-tg-token="${CSS.escape(targetToken)}"]`) : null;
      const slots = getAlbumSlots(rootEl);

      // Batch / Album resolution (1-click all photos & videos in a message)
      if (slots.length >= 2) {
        const batchResults = [];
        const seenNames = new Set();
        let unbufferedVideos = 0;

        for (let i = 0; i < slots.length; i++) {
          emitProgress(requestId, Math.round(((i + 1) / slots.length) * 100), `Preparing ${i + 1}/${slots.length}`);
          const baseName = fileName ? `${fileName}_${i + 1}` : `telegram_album_${i + 1}`;
          const res = await resolveSingleContainerMedia(slots[i], requestId, baseName, '');
          if (res.resolved && res.resolved.blob) {
            let finalName = res.resolved.fileName;
            if (seenNames.has(finalName)) {
              finalName = finalName.replace(/(\.[a-z0-9]+)?$/i, `_${i + 1}$1`);
            }
            seenNames.add(finalName);
            batchResults.push({ blob: res.resolved.blob, fileName: finalName });
          } else if (res.unbufferedVideo) {
            unbufferedVideos++;
          }
        }

        if (batchResults.length === 0) {
          respond({
            ok: false,
            error: unbufferedVideos > 0
              ? 'Open/play the video(s) inside this album once so Telegram buffers them, then try again.'
              : 'Could not find buffered album items yet. Scroll or tap once and retry.'
          });
          return;
        }

        if (action === 'share' && navigator.canShare && navigator.share) {
          const files = batchResults.map((r) => new File([r.blob], r.fileName, { type: r.blob.type || 'application/octet-stream' }));
          if (navigator.canShare({ files })) {
            await navigator.share({ files, text: textContent || undefined });
            respond({ ok: true, mode: 'web-share-batch', count: files.length, unbufferedVideos });
            return;
          }
        }

        for (let i = 0; i < batchResults.length; i++) {
          triggerBrowserSave(batchResults[i].blob, batchResults[i].fileName);
          if (i < batchResults.length - 1) {
            await new Promise((r) => setTimeout(r, 260));
          }
        }
        respond({
          ok: true,
          mode: action === 'share' ? 'downloaded-batch-fallback' : 'downloaded-batch',
          count: batchResults.length,
          unbufferedVideos
        });
        return;
      }

      // Single media / Media Viewer / message resolution
      const single = await resolveSingleContainerMedia(rootEl, requestId, fileName, mediaUrl);
      const resolved = single.resolved;
      const isVideoPlaceholder = single.unbufferedVideo;

      if (!resolved && isVideoPlaceholder) {
        respond({
          ok: false,
          error: 'Click play / open the video first so Telegram buffers the stream, then click Save again.'
        });
        return;
      }

      if (action === 'share') {
        if (resolved && resolved.blob) {
          const file = new File([resolved.blob], resolved.fileName, {
            type: resolved.blob.type || 'application/octet-stream'
          });
          if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              text: textContent || undefined
            });
            respond({ ok: true, mode: 'web-share-file', fileName: resolved.fileName });
            return;
          }
          // Desktop fallback when Web Share file sharing isn't supported: copy image to clipboard OR save file cleanly
          if (resolved.blob.type.startsWith('image/') && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
            try {
              const pngBlob = await imageBlobToPng(resolved.blob);
              if (pngBlob && pngBlob.type === 'image/png') {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
                respond({ ok: true, mode: 'clipboard-image', fileName: resolved.fileName });
                return;
              }
            } catch (_) {}
          }
          triggerBrowserSave(resolved.blob, resolved.fileName);
          respond({ ok: true, mode: 'downloaded-fallback', fileName: resolved.fileName });
          return;
        }

        if (textContent) {
          if (navigator.share) {
            try {
              await navigator.share({ text: textContent });
              respond({ ok: true, mode: 'web-share-text' });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') {
                respond({ ok: false, aborted: true });
                return;
              }
            }
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(textContent);
            respond({ ok: true, mode: 'clipboard-text' });
            return;
          }
        }

        respond({ ok: false, error: 'Tap media or play/load the file first so Telegram buffers it, then try again.' });
        return;
      }

      // action === 'download'
      if (resolved && resolved.blob) {
        triggerBrowserSave(resolved.blob, resolved.fileName);
        respond({ ok: true, mode: 'downloaded', fileName: resolved.fileName, size: resolved.blob.size });
        return;
      }

      if (textContent && !mediaUrl) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(textContent);
          respond({ ok: true, mode: 'clipboard-text' });
          return;
        }
      }

      respond({
        ok: false,
        error: 'Tap/open the video or download icon once so Telegram buffers the stream, then click Save again.'
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        respond({ ok: false, aborted: true });
        return;
      }
      respond({ ok: false, error: (err && err.message) || 'Could not extract media' });
    }
  };

  window.addEventListener(REQ_EVENT, (e) => {
    if (!isSaverEnabled()) return;
    let payload = null;
    try {
      payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
    } catch (_) {
      payload = null;
    }
    if (payload && payload.requestId) {
      handleRequest(payload);
    }
  });
})();
