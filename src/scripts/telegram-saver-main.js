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

  // --- 1. Bounded Blob Registry & MediaSource Capture ---
  const blobRegistry = new Map(); // blobUrl -> { blob, type, size, createdAt }
  const mseByObjectUrl = new Map(); // blobUrl -> MediaSource
  const mseChunks = new WeakMap(); // MediaSource -> { tracks: WeakMap<SourceBuffer, { mime, chunks: Uint8Array[], bytes }> }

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

  // --- 2. Right-click, Selection & Restricted Content Unlock ---
  const STOP_BLOCKERS = ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'];
  for (const evtName of STOP_BLOCKERS) {
    window.addEventListener(evtName, (e) => {
      if (!isUnlockEnabled()) return;
      // Only unlock event propagation where restricted classes block native menu/copy
      const target = e.target && e.target.nodeType === 1 ? e.target : null;
      if (!target) return;
      if (
        evtName === 'contextmenu' ||
        evtName === 'copy' ||
        evtName === 'selectstart' ||
        evtName === 'dragstart'
      ) {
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

  if (typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype) {
    const origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if (isUnlockEnabled() && (this.tagName === 'VIDEO' || this.tagName === 'AUDIO')) {
        const lower = String(name || '').toLowerCase();
        if (lower === 'controlslist' || lower === 'disablepictureinpicture') {
          return;
        }
      }
      return origSetAttr.apply(this, arguments);
    };
  }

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
        const m = cr.match(/\/(\d+)\s*$/);
        if (m) totalSize = Number(m[1]) || totalSize;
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
        if (resp.status === 200 || buf.byteLength < CHUNK) break;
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

  const handleRequest = async (detail) => {
    const { requestId, action, targetToken, mediaUrl, fileName, textContent } = detail || {};
    const respond = (payload) => emitRes({ requestId, ...payload });

    try {
      const rootEl = targetToken ? document.querySelector(`[data-db-tg-token="${CSS.escape(targetToken)}"]`) : null;
      let resolved = null;

      const hasVideoElem = rootEl ? Boolean(rootEl.matches('video') || rootEl.querySelector('video')) : false;
      const isVideoPlaceholder = Boolean(
        rootEl &&
        !hasVideoElem &&
        !mediaUrl.includes('/k/stream/') &&
        !mediaUrl.includes('/a/progressive/') &&
        rootEl.querySelector('.video-time, .btn-icon.video-play, .icon-play')
      );

      // Priority 1: explicit URL (video / audio / img / link)
      if (mediaUrl && !isVideoPlaceholder) {
        resolved = await resolveBlobFromUrl(mediaUrl, requestId, fileName);
      }

      // Priority 2: inspect target container DOM for video / audio / img / canvas
      if (!resolved && rootEl) {
        const video = rootEl.matches('video') ? rootEl : rootEl.querySelector('video');
        if (video) {
          stripMediaLocks(video);
          const vSrc = video.currentSrc || video.src || (video.querySelector('source') && video.querySelector('source').src) || '';
          if (vSrc) resolved = await resolveBlobFromUrl(vSrc, requestId, fileName);
        }
      }

      if (!resolved && rootEl) {
        const audio = rootEl.matches('audio') ? rootEl : rootEl.querySelector('audio');
        if (audio) {
          stripMediaLocks(audio);
          const aSrc = audio.currentSrc || audio.src || '';
          if (aSrc) resolved = await resolveBlobFromUrl(aSrc, requestId, fileName || 'telegram_audio');
        }
      }

      if (!resolved && rootEl && !isVideoPlaceholder) {
        const imgs = Array.from(rootEl.matches('img') ? [rootEl] : rootEl.querySelectorAll('img'));
        for (const img of imgs) {
          if (!img || img.classList.contains('emoji') || (img.naturalWidth > 0 && img.naturalWidth <= 48 && !rootEl.classList.contains('media-sticker-wrapper'))) continue;
          const iSrc = img.currentSrc || img.src || '';
          if (iSrc && !iSrc.startsWith('data:image/svg')) {
            resolved = await resolveBlobFromUrl(iSrc, requestId, fileName || 'telegram_photo');
            if (resolved) break;
          }
        }
      }

      if (!resolved && rootEl && !isVideoPlaceholder) {
        const canvas = rootEl.matches('canvas') ? rootEl : rootEl.querySelector('canvas:not(.emoji)');
        if (canvas && canvas.width > 40 && canvas.height > 40) {
          const cb = await canvasToBlob(canvas);
          if (cb && cb.size > 0) {
            resolved = { blob: cb, fileName: sanitizeFilename(fileName, 'telegram_image', 'image/png') };
          }
        }
      }

      // Priority 3: Check nested <a href="blob:..."> or matching named blob in registry
      if (!resolved && rootEl) {
        const link = rootEl.querySelector('a[href^="blob:"], a[href*="/k/stream/"], a[href*="/a/progressive/"]');
        if (link && link.href) {
          resolved = await resolveBlobFromUrl(link.href, requestId, fileName || link.download);
        }
      }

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
