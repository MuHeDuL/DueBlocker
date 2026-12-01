(function () {
  'use strict';

  const { getSettings, saveSettings, mergeSettings, normalizeHost, DEFAULT_SETTINGS } = globalThis.WBlockConfig;

  const statusMsg = document.getElementById('statusMsg');
  const tubeHideComments = document.getElementById('tubeHideComments');
  const tubeHideRelated = document.getElementById('tubeHideRelated');
  const tubeHideHomeFeed = document.getElementById('tubeHideHomeFeed');
  const fbHideReels = document.getElementById('fbHideReels');
  const sbCategories = document.getElementById('sbCategories');
  const disabledSites = document.getElementById('disabledSites');
  const noAutoplayAllowedSites = document.getElementById('noAutoplayAllowedSites');
  const zapperList = document.getElementById('zapperList');
  const statsGrid = document.getElementById('statsGrid');
  const saveBtn = document.getElementById('saveBtn');
  const resetStatsBtn = document.getElementById('resetStatsBtn');
  const exportBtn = document.getElementById('exportBtn');
  const importInput = document.getElementById('importInput');

  let settings = null;

  const showStatus = (msg) => {
    statusMsg.textContent = msg;
    statusMsg.hidden = false;
    setTimeout(() => {
      statusMsg.hidden = true;
    }, 3000);
  };

  const parseDomainLines = (text) => {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const host = normalizeHost(line);
      if (host && !out.includes(host)) out.push(host);
    }
    return out;
  };

  const renderZapper = () => {
    zapperList.innerHTML = '';
    const entries = Object.entries(settings.zapperRules || {}).filter(([, list]) => Array.isArray(list) && list.length > 0);
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'desc';
      empty.textContent = 'No elements zapped yet. Use "Zap Element" from the popup or right-click menu on any website.';
      zapperList.appendChild(empty);
      return;
    }

    for (const [domain, selectors] of entries) {
      for (const selector of selectors) {
        const row = document.createElement('div');
        row.className = 'zapper-item';

        const left = document.createElement('div');
        const domStrong = document.createElement('strong');
        domStrong.textContent = domain + ' — ';
        const code = document.createElement('code');
        code.textContent = selector;
        left.appendChild(domStrong);
        left.appendChild(code);

        const rmBtn = document.createElement('button');
        rmBtn.className = 'btn btn-outline';
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', async () => {
          settings.zapperRules[domain] = settings.zapperRules[domain].filter((s) => s !== selector);
          if (settings.zapperRules[domain].length === 0) delete settings.zapperRules[domain];
          settings = await saveSettings(settings);
          renderZapper();
          showStatus('Zapper rule removed.');
        });

        row.appendChild(left);
        row.appendChild(rmBtn);
        zapperList.appendChild(row);
      }
    }
  };

  const renderStats = () => {
    const s = settings.stats || {};
    const items = [
      ['YT Ads Blocked', s.adsBlocked || 0],
      ['FB Ads Blocked', s.fbAdsBlocked || 0],
      ['Shorts Hidden', s.shortsHidden || 0],
      ['Sponsors Skipped', s.sponsorsSkipped || 0],
      ['DeArrow Titles', s.deArrowApplied || 0],
      ['Trackers Cleaned', s.trackersCleaned || 0],
      ['Paywalls Cleaned', s.paywallsCleaned || 0]
    ];
    statsGrid.innerHTML = '';
    for (const [label, val] of items) {
      const pill = document.createElement('div');
      pill.className = 'stat-pill';
      pill.textContent = label;
      const strong = document.createElement('strong');
      strong.textContent = String(val);
      pill.appendChild(strong);
      statsGrid.appendChild(pill);
    }
  };

  const render = () => {
    tubeHideComments.checked = Boolean(settings.features.tubeHideComments);
    tubeHideRelated.checked = Boolean(settings.features.tubeHideRelated);
    tubeHideHomeFeed.checked = Boolean(settings.features.tubeHideHomeFeed);
    fbHideReels.checked = Boolean(settings.features.fbHideReels);

    const activeCats = new Set(settings.sponsorCategories || []);
    for (const input of sbCategories.querySelectorAll('input[type="checkbox"]')) {
      input.checked = activeCats.has(input.value);
    }

    disabledSites.value = (settings.disabledSites || []).join('\n');
    noAutoplayAllowedSites.value = (settings.noAutoplayAllowedSites || []).join('\n');

    renderZapper();
    renderStats();
  };

  const init = async () => {
    settings = await getSettings();
    render();
  };

  saveBtn.addEventListener('click', async () => {
    settings.features.tubeHideComments = tubeHideComments.checked;
    settings.features.tubeHideRelated = tubeHideRelated.checked;
    settings.features.tubeHideHomeFeed = tubeHideHomeFeed.checked;
    settings.features.fbHideReels = fbHideReels.checked;

    const cats = [];
    for (const input of sbCategories.querySelectorAll('input[type="checkbox"]')) {
      if (input.checked) cats.push(input.value);
    }
    settings.sponsorCategories = cats.length > 0 ? cats : ['sponsor'];
    settings.disabledSites = parseDomainLines(disabledSites.value);
    settings.noAutoplayAllowedSites = parseDomainLines(noAutoplayAllowedSites.value);

    settings = await saveSettings(settings);
    render();
    showStatus('Settings saved.');
  });

  resetStatsBtn.addEventListener('click', async () => {
    settings.stats = { ...DEFAULT_SETTINGS.stats };
    settings = await saveSettings(settings);
    renderStats();
    showStatus('Statistics reset.');
  });

  exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dueblocker-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      settings = await saveSettings(mergeSettings(parsed));
      render();
      showStatus('Settings imported successfully.');
    } catch (_) {
      showStatus('Invalid JSON settings file.');
    } finally {
      importInput.value = '';
    }
  });

  init();
})();
