(function () {
  'use strict';

  const { api, isStoreEdition, getSettings, saveSettings, normalizeHost, isHostInList } = globalThis.WBlockConfig;

  const masterToggle = document.getElementById('masterToggle');
  const togglesContainer = document.getElementById('togglesContainer');
  const siteHostEl = document.getElementById('siteHost');
  const toggleSiteBtn = document.getElementById('toggleSiteBtn');
  const toggleAutoplaySiteBtn = document.getElementById('toggleAutoplaySiteBtn');
  const zapBtn = document.getElementById('zapBtn');
  const clearZapBtn = document.getElementById('clearZapBtn');
  const zapCountEl = document.getElementById('zapCount');
  const statsLineEl = document.getElementById('statsLine');
  const openLoggerBtn = document.getElementById('openLoggerBtn');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const extVersionEl = document.getElementById('extVersion');

  if (extVersionEl && api.runtime && typeof api.runtime.getManifest === 'function') {
    const ver = api.runtime.getManifest().version;
    if (ver) extVersionEl.textContent = isStoreEdition ? `v${ver} (AMO Store)` : `v${ver}`;
  }

  if (isStoreEdition && togglesContainer) {
    for (const feat of ['bpcPaywallBypass', 'universalLoginWallBypass', 'userscriptsEnabled']) {
      const input = togglesContainer.querySelector(`input[data-feature="${feat}"]`);
      const row = input && input.closest('label.row');
      if (row) row.hidden = true;
    }
    for (const title of togglesContainer.querySelectorAll('.group-title')) {
      if (title.textContent.trim() === 'Paywall Bypass') {
        title.textContent = 'Popups & Adblock Nags';
      }
    }
  }

  let activeTab = null;
  let activeHost = '';
  let settings = null;

  const render = () => {
    if (!settings) return;

    masterToggle.checked = Boolean(settings.enabled);
    const sitePaused = activeHost && isHostInList(activeHost, settings.disabledSites);
    togglesContainer.classList.toggle('disabled', !settings.enabled || sitePaused);

    for (const input of togglesContainer.querySelectorAll('input[data-feature]')) {
      const key = input.dataset.feature;
      input.checked = Boolean(settings.features[key]);
    }

    if (activeHost) {
      siteHostEl.textContent = activeHost;
      toggleSiteBtn.disabled = false;
      toggleSiteBtn.textContent = sitePaused ? 'Resume Site' : 'Pause Site';
      toggleSiteBtn.classList.toggle('active', sitePaused);

      const autoplayAllowed = isHostInList(activeHost, settings.noAutoplayAllowedSites);
      toggleAutoplaySiteBtn.disabled = false;
      toggleAutoplaySiteBtn.textContent = autoplayAllowed ? 'Block Play' : 'Allow Play';
      toggleAutoplaySiteBtn.classList.toggle('active', autoplayAllowed);

      const zapList = Array.isArray(settings.zapperRules[activeHost]) ? settings.zapperRules[activeHost] : [];
      if (zapList.length > 0) {
        clearZapBtn.hidden = false;
        zapCountEl.textContent = String(zapList.length);
      } else {
        clearZapBtn.hidden = true;
      }
    } else {
      siteHostEl.textContent = 'System / Internal Page';
      toggleSiteBtn.disabled = true;
      toggleAutoplaySiteBtn.disabled = true;
      zapBtn.disabled = true;
      clearZapBtn.hidden = true;
    }

    const s = settings.stats || {};
    const threatsTotal = (s.malwareBlocked || 0) + (s.scamsBlocked || 0);
    statsLineEl.textContent = `Shield: ${threatsTotal} · YT: ${s.adsBlocked || 0} · Web: ${s.webAdsBlocked || 0} · FB: ${s.fbAdsBlocked || 0}`;
  };

  const toggleDomainInList = (list, domain) => {
    const clean = normalizeHost(domain);
    const next = list.filter((item) => normalizeHost(item) !== clean);
    if (next.length === list.length) {
      next.push(clean);
    }
    return next;
  };

  const init = async () => {
    settings = await getSettings();
    const tabs = await api.tabs.query({ active: true, currentWindow: true }).catch(() => []);
    activeTab = tabs && tabs[0] ? tabs[0] : null;
    if (activeTab && activeTab.url && /^https?:/i.test(activeTab.url)) {
      activeHost = normalizeHost(activeTab.url);
    }
    render();
  };

  masterToggle.addEventListener('change', async () => {
    settings.enabled = masterToggle.checked;
    settings = await saveSettings(settings);
    render();
  });

  togglesContainer.addEventListener('change', async (e) => {
    const input = e.target;
    if (!input || !input.dataset || !input.dataset.feature) return;
    settings.features[input.dataset.feature] = input.checked;
    settings = await saveSettings(settings);
    render();
  });

  toggleSiteBtn.addEventListener('click', async () => {
    if (!activeHost) return;
    settings.disabledSites = toggleDomainInList(settings.disabledSites, activeHost);
    settings = await saveSettings(settings);
    render();
  });

  toggleAutoplaySiteBtn.addEventListener('click', async () => {
    if (!activeHost) return;
    settings.noAutoplayAllowedSites = toggleDomainInList(settings.noAutoplayAllowedSites, activeHost);
    settings = await saveSettings(settings);
    render();
  });

  zapBtn.addEventListener('click', async () => {
    if (!activeTab || typeof activeTab.id !== 'number') return;
    await api.tabs.sendMessage(activeTab.id, { type: 'wblock:zapper:activate' }).catch(() => {});
    window.close();
  });

  clearZapBtn.addEventListener('click', async () => {
    if (!activeHost) return;
    delete settings.zapperRules[activeHost];
    settings = await saveSettings(settings);
    render();
  });

  if (openLoggerBtn) {
    openLoggerBtn.addEventListener('click', () => {
      const url = api.runtime.getURL('options/options.html#tab=logger');
      api.tabs.create({ url });
    });
  }

  openOptionsBtn.addEventListener('click', () => {
    api.runtime.openOptionsPage();
  });

  init();
})();
