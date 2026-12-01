(function () {
  'use strict';

  if (globalThis.__dueblockerFbMainActive) return;
  globalThis.__dueblockerFbMainActive = true;

  const isEnabled = () => {
    try {
      const docEl = document.documentElement;
      return !docEl || docEl.getAttribute('data-dueblocker-fb-adblock') !== '0';
    } catch (_) {
      return true;
    }
  };

  const isSponsoredNode = (obj) => {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.category === 'SPONSORED' || obj.is_sponsored === true) return true;
    if (obj.sponsored_data && typeof obj.sponsored_data === 'object') return true;
    if (obj.__typename === 'SponsoredStory') return true;
    // Nested node inside Relay edge
    if (obj.node && typeof obj.node === 'object') {
      if (obj.node.sponsored_data && typeof obj.node.sponsored_data === 'object') return true;
      if (obj.node.category === 'SPONSORED' || obj.node.is_sponsored === true) return true;
      const meta = obj.node.comet_sections && obj.node.comet_sections.context_layout;
      if (meta && meta.story && meta.story.sponsored_data && typeof meta.story.sponsored_data === 'object') {
        return true;
      }
      const contentStory = obj.node.comet_sections && obj.node.comet_sections.content && obj.node.comet_sections.content.story;
      if (contentStory && contentStory.sponsored_data && typeof contentStory.sponsored_data === 'object') {
        return true;
      }
    }
    return false;
  };

  const SKIP_FB_KEYS = new Set([
    'attachments',
    'feedback',
    'actors',
    'message',
    'comments',
    'page_info',
    'extensions',
    'video',
    'image',
    'thumbnailImage'
  ]);

  const pruneFacebookPayload = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 14) return node;

    if (Array.isArray(node)) {
      let writeIdx = 0;
      for (let i = 0; i < node.length; i++) {
        const el = node[i];
        if (isSponsoredNode(el)) continue;
        if (el && typeof el === 'object') pruneFacebookPayload(el, depth + 1);
        node[writeIdx++] = el;
      }
      if (writeIdx !== node.length) {
        node.length = writeIdx;
      }
      return node;
    }

    // Right-hand column ad containers
    if ('side_ads' in node) delete node.side_ads;
    if ('rhc_ads' in node) delete node.rhc_ads;

    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (SKIP_FB_KEYS.has(k)) continue;
      const val = node[k];
      if (val && typeof val === 'object') {
        pruneFacebookPayload(val, depth + 1);
      }
    }
    return node;
  };

  const looksLikeFbFeedJson = (obj) => {
    if (!obj || typeof obj !== 'object') return false;
    return (
      'data' in obj ||
      'edges' in obj ||
      'news_feed' in obj ||
      'sponsored_data' in obj ||
      'side_ads' in obj ||
      'require' in obj
    );
  };

  try {
    const origParse = JSON.parse;
    JSON.parse = function () {
      const parsed = origParse.apply(this, arguments);
      if (isEnabled() && looksLikeFbFeedJson(parsed)) {
        pruneFacebookPayload(parsed);
      }
      return parsed;
    };
  } catch (_) {}

  try {
    const origRespJson = Response.prototype.json;
    Response.prototype.json = function () {
      return origRespJson.apply(this, arguments).then((data) => {
        if (isEnabled() && looksLikeFbFeedJson(data)) {
          pruneFacebookPayload(data);
        }
        return data;
      });
    };
  } catch (_) {}
})();
