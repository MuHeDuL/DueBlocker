(function () {
  'use strict';

  const cfg = globalThis.WBlockConfig;
  if (!cfg || cfg.isCloudflareChallenge()) return;
  if (!/^https?:$/i.test(location.protocol)) return;

  const { api, STORAGE_KEY, getSettings, normalizeHost, isHostInList } = cfg;

  const generateToken = () => {
    try {
      const arr = new Uint32Array(4);
      crypto.getRandomValues(arr);
      return Array.from(arr, (n) => n.toString(36)).join('');
    } catch (_) {
      return Math.random().toString(36).slice(2) + Date.now().toString(36);
    }
  };

  let token = null;
  let injected = false;
  let currentlyActive = false;

  const shouldBeActive = (settings) => {
    const host = normalizeHost(location.hostname);
    if (!settings.enabled) return false;
    if (isHostInList(host, settings.disabledSites)) return false;
    if (!settings.features.noAutoplay) return false;
    if (isHostInList(host, settings.noAutoplayAllowedSites)) return false;
    return true;
  };

  const dispatchControl = (enable) => {
    if (!token) return;
    const eventName = (enable ? 'wblock-no-autoplay-enable-' : 'wblock-no-autoplay-disable-') + token;
    try {
      document.dispatchEvent(new CustomEvent(eventName));
    } catch (_) {}
  };

  const syncState = async () => {
    const settings = await getSettings();
    const wantActive = shouldBeActive(settings);

    if (wantActive && !injected) {
      token = generateToken();
      injected = true;
      currentlyActive = true;
      api.runtime.sendMessage({ action: 'wblock:noAutoplay:injectGate', token }).catch(() => {
        injected = false;
      });
      return;
    }

    if (injected && wantActive !== currentlyActive) {
      currentlyActive = wantActive;
      dispatchControl(wantActive);
    }
  };

  syncState();

  if (api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && changes[STORAGE_KEY]) {
        syncState();
      }
    });
  }
})();
