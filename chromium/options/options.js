(function () {
  'use strict';

  const { api, STORAGE_KEY, getSettings, saveSettings, mergeSettings, normalizeHost, DEFAULT_SETTINGS } = globalThis.WBlockConfig;
  const learner = globalThis.WBlockLearningEngine;
  const filtersApi = globalThis.WBlockFilters || null;

  const statusMsg = document.getElementById('statusMsg');
  const extVersion = document.getElementById('extVersion');
  const masterEnabled = document.getElementById('masterEnabled');
  const protectionStateLabel = document.getElementById('protectionStateLabel');
  const navTabs = document.getElementById('navTabs');
  const panelsContainer = document.getElementById('panelsContainer');
  const settingsSearch = document.getElementById('settingsSearch');
  const sbCategories = document.getElementById('sbCategories');
  const sbSelectAll = document.getElementById('sbSelectAll');
  const sbSelectDefault = document.getElementById('sbSelectDefault');
  const disabledInput = document.getElementById('disabledInput');
  const addDisabledBtn = document.getElementById('addDisabledBtn');
  const disabledChips = document.getElementById('disabledChips');
  const disabledCount = document.getElementById('disabledCount');
  const toggleDisabledBulkBtn = document.getElementById('toggleDisabledBulkBtn');
  const disabledSites = document.getElementById('disabledSites');
  const autoplayInput = document.getElementById('autoplayInput');
  const addAutoplayBtn = document.getElementById('addAutoplayBtn');
  const autoplayChips = document.getElementById('autoplayChips');
  const autoplayCount = document.getElementById('autoplayCount');
  const toggleAutoplayBulkBtn = document.getElementById('toggleAutoplayBulkBtn');
  const noAutoplayAllowedSites = document.getElementById('noAutoplayAllowedSites');
  const zapperList = document.getElementById('zapperList');
  const zapperBadge = document.getElementById('zapperBadge');
  const clearAllZapperBtn = document.getElementById('clearAllZapperBtn');
  const statsGrid = document.getElementById('statsGrid');
  const saveBtn = document.getElementById('saveBtn');
  const resetStatsBtn = document.getElementById('resetStatsBtn');
  const exportBtn = document.getElementById('exportBtn');
  const exportBtn2 = document.getElementById('exportBtn2');
  const importInput = document.getElementById('importInput');
  const importInput2 = document.getElementById('importInput2');
  const resetAllBtn = document.getElementById('resetAllBtn');
  const presetRecommended = document.getElementById('presetRecommended');
  const presetFocus = document.getElementById('presetFocus');
  const presetMinimal = document.getElementById('presetMinimal');
  const malwareAllowedInput = document.getElementById('malwareAllowedInput');
  const addMalwareAllowedBtn = document.getElementById('addMalwareAllowedBtn');
  const malwareAllowedChips = document.getElementById('malwareAllowedChips');
  const malwareAllowedCount = document.getElementById('malwareAllowedCount');
  const scamAllowedInput = document.getElementById('scamAllowedInput');
  const addScamAllowedBtn = document.getElementById('addScamAllowedBtn');
  const scamAllowedChips = document.getElementById('scamAllowedChips');
  const scamAllowedCount = document.getElementById('scamAllowedCount');
  const testMalwareBtn = document.getElementById('testMalwareBtn');
  const testScamBtn = document.getElementById('testScamBtn');
  const learnedBadge = document.getElementById('learnedBadge');
  const learnedRulesPill = document.getElementById('learnedRulesPill');
  const reputationCountPill = document.getElementById('reputationCountPill');
  const feedSyncStatus = document.getElementById('feedSyncStatus');
  const syncFeedsNowBtn = document.getElementById('syncFeedsNowBtn');
  const clearAllLearningBtn = document.getElementById('clearAllLearningBtn');
  const learnedThreatsList = document.getElementById('learnedThreatsList');
  const learnedAdRulesList = document.getElementById('learnedAdRulesList');
  const reputationList = document.getElementById('reputationList');
  const customFiltersBadge = document.getElementById('customFiltersBadge');
  const sumNetRules = document.getElementById('sumNetRules');
  const sumCosmeticRules = document.getElementById('sumCosmeticRules');
  const sumListCount = document.getElementById('sumListCount');
  const dropZone = document.getElementById('dropZone');
  const filterFileInput = document.getElementById('filterFileInput');
  const filterUrlName = document.getElementById('filterUrlName');
  const filterUrlInput = document.getElementById('filterUrlInput');
  const importUrlBtn = document.getElementById('importUrlBtn');
  const installedListsContainer = document.getElementById('installedListsContainer');
  const myFiltersTextarea = document.getElementById('myFiltersTextarea');
  const myFiltersPreview = document.getElementById('myFiltersPreview');
  const saveMyFiltersBtn = document.getElementById('saveMyFiltersBtn');
  const updateAllListsBtn = document.getElementById('updateAllListsBtn');
  const syncFiltersBtn = document.getElementById('syncFiltersBtn');
  const bpcStatusVal = document.getElementById('bpcStatusVal');
  const bpcDefaultCount = document.getElementById('bpcDefaultCount');
  const bpcEnabledCount = document.getElementById('bpcEnabledCount');
  const bpcCustomCount = document.getElementById('bpcCustomCount');
  const bpcUpdateBtn = document.getElementById('bpcUpdateBtn');
  const bpcResetBtn = document.getElementById('bpcResetBtn');
  const bpcClearCookieDomain = document.getElementById('bpcClearCookieDomain');
  const bpcClearCookieBtn = document.getElementById('bpcClearCookieBtn');
  const bpcExcludedSites = document.getElementById('bpcExcludedSites');
  const bpcSaveExcludedBtn = document.getElementById('bpcSaveExcludedBtn');
  const bpcSiteSearch = document.getElementById('bpcSiteSearch');
  const bpcEnableAllBtn = document.getElementById('bpcEnableAllBtn');
  const bpcSaveSitesBtn = document.getElementById('bpcSaveSitesBtn');
  const bpcSitesGrid = document.getElementById('bpcSitesGrid');
  const bpcCustomFileInput = document.getElementById('bpcCustomFileInput');
  const bpcSaveCustomBtn = document.getElementById('bpcSaveCustomBtn');
  const bpcCustomJson = document.getElementById('bpcCustomJson');

  let settings = null;
  let learningState = learner ? learner.mergeLearning(null) : null;
  let filterStore = filtersApi ? { ...filtersApi.DEFAULT_FILTER_STORE } : { lists: [], myFilters: '' };
  let bpcState = null;
  let bpcWorkingSites = {};
  let activeTab = 'all';
  let toastTimer = null;

  const showStatus = (msg) => {
    statusMsg.textContent = msg;
    statusMsg.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      statusMsg.hidden = true;
    }, 2600);
  };

  const parseDomainLines = (text) => {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const host = normalizeHost(line);
      if (host && !out.includes(host)) out.push(host);
    }
    return out;
  };

  const formatNum = (val) => Number(val || 0).toLocaleString();

  const renderDomainChips = (list, container, countEl, placeholder, onRemove) => {
    container.innerHTML = '';
    const items = Array.isArray(list) ? list : [];
    countEl.textContent = String(items.length);
    if (items.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'desc';
      empty.style.marginBottom = '0';
      empty.textContent = placeholder;
      container.appendChild(empty);
      return;
    }
    for (const domain of items) {
      const chip = document.createElement('span');
      chip.className = 'domain-chip';
      const label = document.createElement('span');
      label.textContent = domain;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.title = `Remove ${domain}`;
      rm.textContent = '×';
      rm.addEventListener('click', () => onRemove(domain));
      chip.appendChild(label);
      chip.appendChild(rm);
      container.appendChild(chip);
    }
  };

  const renderZapper = () => {
    zapperList.innerHTML = '';
    const query = (settingsSearch.value || '').trim().toLowerCase();
    const entries = Object.entries(settings.zapperRules || {}).filter(([, list]) => Array.isArray(list) && list.length > 0);
    let totalRules = 0;
    for (const [, list] of entries) totalRules += list.length;
    zapperBadge.textContent = String(totalRules);
    clearAllZapperBtn.hidden = totalRules === 0;

    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'desc';
      empty.style.marginBottom = '0';
      empty.textContent = 'No elements zapped yet. Use "Zap Element" from the popup or right-click menu on any site.';
      zapperList.appendChild(empty);
      return;
    }

    let rendered = 0;
    for (const [domain, selectors] of entries) {
      for (const selector of selectors) {
        if (query && !domain.toLowerCase().includes(query) && !selector.toLowerCase().includes(query) && !'element zapper css selector rules'.includes(query)) {
          continue;
        }
        rendered++;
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
        rmBtn.className = 'btn btn-xs btn-outline';
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', async () => {
          settings.zapperRules[domain] = settings.zapperRules[domain].filter((s) => s !== selector);
          if (settings.zapperRules[domain].length === 0) delete settings.zapperRules[domain];
          settings = await saveSettings(settings);
          renderZapper();
          showStatus(`Removed Zapper rule for ${domain}`);
        });

        row.appendChild(left);
        row.appendChild(rmBtn);
        zapperList.appendChild(row);
      }
    }

    if (rendered === 0 && query) {
      const none = document.createElement('div');
      none.className = 'desc';
      none.textContent = `No Zapper rules match "${query}".`;
      zapperList.appendChild(none);
    }
  };

  const renderStats = () => {
    const s = settings.stats || {};
    const items = [
      ['Malware Blocked', s.malwareBlocked],
      ['Scams Blocked', s.scamsBlocked],
      ['Popunders Blocked', s.popundersBlocked],
      ['Learned Rules', s.learnedRulesCount],
      ['YouTube Ads Blocked', s.adsBlocked],
      ['Web & Search Ads', s.webAdsBlocked],
      ['Facebook Ads', s.fbAdsBlocked],
      ['Spotify Ads', s.spotifyAdsBlocked],
      ['Shorts Hidden', s.shortsHidden],
      ['Sponsors Skipped', s.sponsorsSkipped],
      ['Paywalls & Nags', s.paywallsCleaned],
      ['Trackers Cleaned', s.trackersCleaned],
      ['DeArrow Applied', s.deArrowApplied]
    ];
    statsGrid.innerHTML = '';
    for (const [label, val] of items) {
      const card = document.createElement('div');
      card.className = 'stat-card';
      const lbl = document.createElement('span');
      lbl.className = 'stat-label';
      lbl.textContent = label;
      const num = document.createElement('strong');
      num.className = 'stat-val';
      num.textContent = formatNum(val);
      card.appendChild(lbl);
      card.appendChild(num);
      statsGrid.appendChild(card);
    }
  };

  const renderLearning = () => {
    if (!learningState || !learnedBadge) return;
    const query = (settingsSearch.value || '').trim().toLowerCase();
    const threats = Object.entries(learningState.learnedThreats || {});
    const adEntries = Object.entries(learningState.learnedAdRules || {})
      .filter(([, sels]) => Array.isArray(sels) && sels.length > 0);
    const repEntries = Object.entries(learningState.reputation || {});

    let adSelectorCount = 0;
    for (const [, sels] of adEntries) adSelectorCount += sels.length;
    const totalLearned = threats.length + adSelectorCount;

    learnedBadge.textContent = String(totalLearned);
    if (learnedRulesPill) learnedRulesPill.textContent = String(totalLearned);
    if (reputationCountPill) reputationCountPill.textContent = String(repEntries.length);

    if (feedSyncStatus) {
      const feeds = learningState.syncedFeeds || {};
      const mCount = Number(feeds.malwareCount || (Array.isArray(feeds.malware) ? feeds.malware.length : 0));
      const sCount = Number(feeds.scamCount || (Array.isArray(feeds.scam) ? feeds.scam.length : 0));
      const lastTxt = feeds.lastSyncAt
        ? new Date(feeds.lastSyncAt).toLocaleString()
        : 'Not synced yet';
      feedSyncStatus.textContent = `Feed Sync: ${lastTxt} · Background Cache ${formatNum(mCount)} malware + ${formatNum(sCount)} scam domains`;
    }

    const clearSite = async (domain) => {
      const res = await api.runtime.sendMessage({ action: 'wblock:learn:clearSite', host: domain }).catch(() => null);
      if (res && res.ok && res.learning) {
        learningState = learner.mergeLearning(res.learning);
        renderLearning();
        showStatus(`Cleared learned data for ${domain}`);
      }
    };

    if (learnedThreatsList) {
      learnedThreatsList.innerHTML = '';
      if (threats.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'desc';
        empty.style.marginBottom = '0';
        empty.textContent = 'No repeat-threat domains promoted yet. Sites blocked twice or hitting high risk thresholds auto-promote here.';
        learnedThreatsList.appendChild(empty);
      } else {
        for (const [domain, meta] of threats) {
          if (query && !domain.toLowerCase().includes(query) && !String(meta.reason || '').toLowerCase().includes(query) && !'auto learned threats rules'.includes(query)) {
            continue;
          }
          const row = document.createElement('div');
          row.className = 'zapper-item';
          const left = document.createElement('div');
          const strong = document.createElement('strong');
          strong.textContent = domain;
          const badge = document.createElement('span');
          badge.className = 'verdict-badge verdict-blocked';
          badge.textContent = meta && meta.category === 'scam' ? 'scam rule' : 'malware rule';
          const sub = document.createElement('div');
          sub.className = 'learning-meta';
          sub.textContent = (meta && meta.reason) ? meta.reason : 'Auto-promoted threat rule';
          left.appendChild(strong);
          left.appendChild(badge);
          left.appendChild(sub);
          const rmBtn = document.createElement('button');
          rmBtn.className = 'btn btn-xs btn-outline';
          rmBtn.textContent = 'Forget';
          rmBtn.addEventListener('click', () => clearSite(domain));
          row.appendChild(left);
          row.appendChild(rmBtn);
          learnedThreatsList.appendChild(row);
        }
      }
    }

    if (learnedAdRulesList) {
      learnedAdRulesList.innerHTML = '';
      if (adEntries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'desc';
        empty.style.marginBottom = '0';
        empty.textContent = 'No per-site ad selectors learned yet. As you browse sites with ads, safe selectors appear here.';
        learnedAdRulesList.appendChild(empty);
      } else {
        for (const [domain, sels] of adEntries.slice(0, 40)) {
          if (query && !domain.toLowerCase().includes(query) && !sels.some((s) => s.toLowerCase().includes(query)) && !'learned ad selectors rules'.includes(query)) {
            continue;
          }
          const row = document.createElement('div');
          row.className = 'zapper-item';
          const left = document.createElement('div');
          const strong = document.createElement('strong');
          strong.textContent = `${domain} (${sels.length}) — `;
          const code = document.createElement('code');
          code.textContent = sels.slice(0, 3).join(', ') + (sels.length > 3 ? ` +${sels.length - 3} more` : '');
          left.appendChild(strong);
          left.appendChild(code);
          const rmBtn = document.createElement('button');
          rmBtn.className = 'btn btn-xs btn-outline';
          rmBtn.textContent = 'Clear';
          rmBtn.addEventListener('click', () => clearSite(domain));
          row.appendChild(left);
          row.appendChild(rmBtn);
          learnedAdRulesList.appendChild(row);
        }
      }
    }

    if (reputationList) {
      reputationList.innerHTML = '';
      const verdictWeight = { blocked: 4, caution: 3, neutral: 2, trusted: 1 };
      const sorted = [...repEntries].sort(([, a], [, b]) => {
        const vw = (verdictWeight[b.verdict] || 0) - (verdictWeight[a.verdict] || 0);
        if (vw !== 0) return vw;
        return Number(b.lastSeen || 0) - Number(a.lastSeen || 0);
      });

      if (sorted.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'desc';
        empty.style.marginBottom = '0';
        empty.textContent = 'No site history recorded yet. Browse normally and DueBlocker will build local trust/risk intelligence.';
        reputationList.appendChild(empty);
      } else {
        let shown = 0;
        for (const [domain, entry] of sorted) {
          if (query && !domain.toLowerCase().includes(query) && !String(entry.verdict || '').toLowerCase().includes(query) && !'site reputation history visited'.includes(query)) {
            continue;
          }
          if (++shown > 60) break;
          const row = document.createElement('div');
          row.className = 'zapper-item';
          const left = document.createElement('div');
          const strong = document.createElement('strong');
          strong.textContent = domain;
          const verdict = entry.verdict || 'neutral';
          const badge = document.createElement('span');
          badge.className = `verdict-badge verdict-${verdict}`;
          badge.textContent = verdict;
          const sub = document.createElement('div');
          sub.className = 'learning-meta';
          const sigs = Array.isArray(entry.signals) && entry.signals.length > 0 ? ` · Signals: ${entry.signals.join(', ')}` : '';
          sub.textContent = `Visits: ${entry.visits || 0} · Trust: ${entry.trustScore || 0} · Risk: ${entry.riskScore || 0}${sigs}`;
          left.appendChild(strong);
          left.appendChild(badge);
          left.appendChild(sub);
          const rmBtn = document.createElement('button');
          rmBtn.className = 'btn btn-xs btn-outline';
          rmBtn.textContent = 'Forget';
          rmBtn.addEventListener('click', () => clearSite(domain));
          row.appendChild(left);
          row.appendChild(rmBtn);
          reputationList.appendChild(row);
        }
      }
    }
  };

  const updateMyFiltersPreview = () => {
    if (!filtersApi || !myFiltersTextarea || !myFiltersPreview) return;
    const parsed = filtersApi.parseFilterText(myFiltersTextarea.value);
    const net = parsed.stats.networkBlock + parsed.stats.networkAllow;
    myFiltersPreview.textContent = `${net} network · ${parsed.stats.cosmetic} cosmetic`;
  };

  const renderFilters = () => {
    if (!filtersApi || !installedListsContainer) return;
    const compiled = filtersApi.compileAllEnabledFilters(filterStore);
    const netCount = compiled.stats.networkBlock + compiled.stats.networkAllow;
    const cosCount = compiled.stats.cosmetic;
    if (sumNetRules) sumNetRules.textContent = formatNum(netCount);
    if (sumCosmeticRules) sumCosmeticRules.textContent = formatNum(cosCount);
    if (sumListCount) sumListCount.textContent = String((filterStore.lists || []).length);
    if (customFiltersBadge) customFiltersBadge.textContent = String((filterStore.lists || []).length);

    if (myFiltersTextarea && document.activeElement !== myFiltersTextarea) {
      myFiltersTextarea.value = filterStore.myFilters || '';
    }
    updateMyFiltersPreview();

    installedListsContainer.innerHTML = '';
    const lists = filterStore.lists || [];
    if (!lists.length) {
      const empty = document.createElement('div');
      empty.className = 'desc';
      empty.style.marginBottom = '0';
      empty.textContent = 'No external filter lists imported yet. Drop a filter file above or import one from an HTTPS URL.';
      installedListsContainer.appendChild(empty);
      return;
    }

    const q = (settingsSearch.value || '').trim().toLowerCase();
    for (const list of lists) {
      if (q && !String(list.name || '').toLowerCase().includes(q) && !String(list.sourceUrl || '').toLowerCase().includes(q) && !'installed filter lists manage toggle'.includes(q)) {
        continue;
      }
      const row = document.createElement('div');
      row.className = 'filter-list-row';

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'switch';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = list.enabled !== false;
      cb.addEventListener('change', async () => {
        list.enabled = cb.checked;
        filterStore = await filtersApi.saveFilterStore(filterStore);
        await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => {});
        renderFilters();
        showStatus(`${list.name} ${list.enabled ? 'enabled' : 'disabled'}.`);
      });
      const slider = document.createElement('span');
      slider.className = 'slider';
      toggleLabel.appendChild(cb);
      toggleLabel.appendChild(slider);

      const meta = document.createElement('div');
      meta.className = 'filter-list-meta';
      const title = document.createElement('div');
      title.className = 'filter-list-title';
      title.textContent = list.name || 'Unnamed List';

      const sub = document.createElement('div');
      sub.className = 'filter-list-sub';
      const st = list.stats || {};
      const updated = list.updatedAt ? new Date(list.updatedAt).toLocaleString() : 'Imported';
      const badgeNet = document.createElement('span');
      badgeNet.className = 'filter-badge';
      badgeNet.textContent = `${(st.networkBlock || 0) + (st.networkAllow || 0)} network`;
      const badgeCos = document.createElement('span');
      badgeCos.className = 'filter-badge cosmetic';
      badgeCos.textContent = `${st.cosmetic || 0} cosmetic`;
      const metaText = document.createElement('span');
      metaText.textContent = `${list.sourceUrl ? `${list.sourceUrl} · ` : ''}${updated}`;
      sub.appendChild(badgeNet);
      sub.appendChild(badgeCos);
      sub.appendChild(metaText);
      meta.appendChild(title);
      meta.appendChild(sub);

      const actions = document.createElement('div');
      actions.className = 'filter-list-actions';
      if (list.sourceUrl) {
        const refBtn = document.createElement('button');
        refBtn.className = 'btn btn-xs btn-outline';
        refBtn.textContent = 'Update';
        refBtn.addEventListener('click', async () => {
          refBtn.disabled = true;
          refBtn.textContent = 'Updating...';
          const res = await api.runtime.sendMessage({ action: 'wblock:filters:fetchUrl', url: list.sourceUrl }).catch(() => null);
          refBtn.disabled = false;
          refBtn.textContent = 'Update';
          if (!res || !res.ok) {
            showStatus(`Failed updating ${list.name}: ${(res && res.error) || 'Network error'}`);
            return;
          }
          const parsed = filtersApi.parseFilterText(res.text);
          list.rawText = res.text;
          list.stats = parsed.stats;
          list.updatedAt = Date.now();
          filterStore = await filtersApi.saveFilterStore(filterStore);
          await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => {});
          renderFilters();
          showStatus(`Updated "${list.name}".`);
        });
        actions.appendChild(refBtn);
      }

      const expBtn = document.createElement('button');
      expBtn.className = 'btn btn-xs btn-outline';
      expBtn.textContent = 'Export';
      expBtn.addEventListener('click', () => {
        const blob = new Blob([list.rawText || ''], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(list.name || 'filters').replace(/[^a-z0-9._-]+/gi, '_')}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      actions.appendChild(expBtn);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-xs btn-danger-outline';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        filterStore.lists = filterStore.lists.filter((item) => item.id !== list.id);
        filterStore = await filtersApi.saveFilterStore(filterStore);
        await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => {});
        renderFilters();
        showStatus(`Removed "${list.name}".`);
      });
      actions.appendChild(delBtn);

      row.appendChild(toggleLabel);
      row.appendChild(meta);
      row.appendChild(actions);
      installedListsContainer.appendChild(row);
    }
  };

  const addFilterList = async ({ name, rawText, sourceType, sourceUrl = '' }) => {
    if (!filtersApi) return;
    const parsed = filtersApi.parseFilterText(rawText);
    const totalValid = parsed.stats.networkBlock + parsed.stats.networkAllow + parsed.stats.cosmetic;
    if (totalValid === 0) {
      showStatus('No valid filter rules found in that source.');
      return;
    }
    const existingIdx = sourceUrl
      ? filterStore.lists.findIndex((l) => l.sourceUrl === sourceUrl)
      : -1;
    const entry = {
      id: existingIdx >= 0 ? filterStore.lists[existingIdx].id : `list_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: name || 'Imported Filter List',
      sourceType,
      sourceUrl,
      enabled: true,
      rawText,
      updatedAt: Date.now(),
      stats: parsed.stats
    };
    if (existingIdx >= 0) {
      filterStore.lists[existingIdx] = entry;
    } else {
      filterStore.lists.unshift(entry);
    }
    filterStore = await filtersApi.saveFilterStore(filterStore);
    const syncRes = await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => null);
    renderFilters();
    const activeDnr = syncRes && typeof syncRes.activeRules === 'number' ? ` (${syncRes.activeRules} DNR rules active)` : '';
    showStatus(`Imported "${entry.name}": ${parsed.stats.networkBlock + parsed.stats.networkAllow} network, ${parsed.stats.cosmetic} cosmetic${activeDnr}.`);
  };

  const handleFilterFile = async (file) => {
    if (!file || !filtersApi) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (parsed && Array.isArray(parsed.lists)) {
          for (const item of parsed.lists) {
            if (item && typeof item.rawText === 'string') {
              await addFilterList({
                name: item.name || file.name,
                rawText: item.rawText,
                sourceType: item.sourceUrl ? 'url' : 'file',
                sourceUrl: item.sourceUrl || ''
              });
            }
          }
          return;
        }
      }
      await addFilterList({
        name: file.name.replace(/\.[^.]+$/, ''),
        rawText: text,
        sourceType: 'file'
      });
    } catch (_) {
      showStatus('Could not read filter file.');
    }
  };

  const renderBpcSitesGrid = () => {
    if (!bpcState || !bpcSitesGrid) return;
    const query = ((bpcSiteSearch && bpcSiteSearch.value) || (settingsSearch && settingsSearch.value) || '').trim().toLowerCase();
    const list = (bpcState.defaultList || []).filter((item) => {
      if (!query || 'supported bpc sites domains'.includes(query)) return true;
      return item.name.toLowerCase().includes(query) || item.domain.toLowerCase().includes(query);
    });

    bpcSitesGrid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (const item of list.slice(0, 400)) {
      const label = document.createElement('label');
      label.className = 'bpc-site-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = Boolean(bpcWorkingSites[item.name]);
      cb.addEventListener('change', () => {
        if (cb.checked) {
          bpcWorkingSites[item.name] = item.domain;
        } else {
          delete bpcWorkingSites[item.name];
        }
      });
      const text = document.createElement('span');
      text.textContent = `${item.name} (${item.domain})`;
      text.title = `${item.name} — ${item.domain}`;
      label.appendChild(cb);
      label.appendChild(text);
      fragment.appendChild(label);
    }
    bpcSitesGrid.appendChild(fragment);
  };

  const loadBpcState = async () => {
    const res = await api.runtime.sendMessage({ action: 'dueblocker:bpc:getState' }).catch(() => null);
    if (!res || !res.ok) return;
    bpcState = res;
    bpcWorkingSites = { ...(res.sites || {}) };

    if (bpcStatusVal) bpcStatusVal.textContent = settings && settings.enabled && settings.features.bpcPaywallBypass ? 'Active' : 'Paused';
    if (bpcDefaultCount) bpcDefaultCount.textContent = String(res.defaultCount || 0);
    if (bpcEnabledCount) bpcEnabledCount.textContent = String(res.enabledCount || 0);
    if (bpcCustomCount) bpcCustomCount.textContent = String(Object.keys(res.sitesCustom || {}).length);
    if (bpcExcludedSites && document.activeElement !== bpcExcludedSites) {
      bpcExcludedSites.value = (res.sitesExcluded || []).join('\n');
    }
    if (bpcCustomJson && document.activeElement !== bpcCustomJson) {
      bpcCustomJson.value = JSON.stringify(res.sitesCustom || {}, null, 2);
    }
    renderBpcSitesGrid();
  };

  const applyViewFilter = () => {
    const q = (settingsSearch.value || '').trim().toLowerCase();
    for (const group of panelsContainer.querySelectorAll('.panel-group')) {
      const sec = group.getAttribute('data-section');
      const tabVisible = activeTab === 'all' || activeTab === sec;
      if (!q) {
        group.hidden = !tabVisible;
        for (const row of group.querySelectorAll('.toggle-row')) row.hidden = false;
        continue;
      }

      // When searching, search across all panels
      let anyMatch = false;
      for (const row of group.querySelectorAll('.toggle-row')) {
        const hay = `${row.textContent || ''} ${row.getAttribute('data-search') || ''}`.toLowerCase();
        const hit = hay.includes(q);
        row.hidden = !hit;
        if (hit) anyMatch = true;
      }
      for (const card of group.querySelectorAll('[data-search]')) {
        if (!card.classList.contains('toggle-row')) {
          const hay = `${card.textContent || ''} ${card.getAttribute('data-search') || ''}`.toLowerCase();
          if (hay.includes(q)) anyMatch = true;
        }
      }
      if (sec === 'sites') {
        const hasDomainHit = [...(settings.disabledSites || []), ...(settings.noAutoplayAllowedSites || [])]
          .some((d) => d.toLowerCase().includes(q));
        const hasZapHit = Object.entries(settings.zapperRules || {})
          .some(([d, sels]) => d.toLowerCase().includes(q) || sels.some((s) => s.toLowerCase().includes(q)));
        if (hasDomainHit || hasZapHit) anyMatch = true;
      }
      if (sec === 'security') {
        const hasSecDomainHit = [...(settings.malwareAllowedSites || []), ...(settings.scamAllowedSites || [])]
          .some((d) => d.toLowerCase().includes(q));
        if (hasSecDomainHit) anyMatch = true;
      }
      if (sec === 'learning' && learningState) {
        const hasLearnHit = [
          ...Object.keys(learningState.reputation || {}),
          ...Object.keys(learningState.learnedThreats || {}),
          ...Object.keys(learningState.learnedAdRules || {})
        ].some((d) => d.toLowerCase().includes(q));
        if (hasLearnHit) anyMatch = true;
      }
      if (sec === 'filters' && filterStore) {
        const hasFilterHit = (filterStore.lists || []).some((l) =>
          String(l.name || '').toLowerCase().includes(q) || String(l.sourceUrl || '').toLowerCase().includes(q)
        ) || String(filterStore.myFilters || '').toLowerCase().includes(q);
        if (hasFilterHit) anyMatch = true;
      }
      if (sec === 'paywall' && bpcState) {
        const hasBpcHit = (bpcState.defaultList || []).some((item) =>
          item.name.toLowerCase().includes(q) || item.domain.toLowerCase().includes(q)
        );
        if (hasBpcHit) anyMatch = true;
      }
      group.hidden = !anyMatch;
    }
    renderZapper();
    renderLearning();
    renderFilters();
    renderBpcSitesGrid();
  };

  const render = () => {
    try {
      const mf = api.runtime.getManifest();
      if (mf && mf.version && extVersion) extVersion.textContent = `v${mf.version}`;
    } catch (_) {}

    masterEnabled.checked = Boolean(settings.enabled);
    protectionStateLabel.textContent = settings.enabled ? 'Protection Active' : 'Protection Paused';
    protectionStateLabel.classList.toggle('is-paused', !settings.enabled);

    for (const input of panelsContainer.querySelectorAll('input[data-feature]')) {
      const key = input.getAttribute('data-feature');
      input.checked = Boolean(settings.features && settings.features[key]);
    }

    const activeCats = new Set(settings.sponsorCategories || []);
    for (const input of sbCategories.querySelectorAll('input[type="checkbox"]')) {
      input.checked = activeCats.has(input.value);
    }

    if (document.activeElement !== disabledSites) {
      disabledSites.value = (settings.disabledSites || []).join('\n');
    }
    if (document.activeElement !== noAutoplayAllowedSites) {
      noAutoplayAllowedSites.value = (settings.noAutoplayAllowedSites || []).join('\n');
    }

    renderDomainChips(
      settings.disabledSites,
      disabledChips,
      disabledCount,
      'No paused sites.',
      async (domain) => {
        settings.disabledSites = (settings.disabledSites || []).filter((d) => d !== domain);
        settings = await saveSettings(settings);
        render();
        showStatus(`Resumed ${domain}`);
      }
    );

    renderDomainChips(
      settings.noAutoplayAllowedSites,
      autoplayChips,
      autoplayCount,
      'No allowlisted sites.',
      async (domain) => {
        settings.noAutoplayAllowedSites = (settings.noAutoplayAllowedSites || []).filter((d) => d !== domain);
        settings = await saveSettings(settings);
        render();
        showStatus(`Removed ${domain} from Autoplay Allowlist`);
      }
    );

    renderDomainChips(
      settings.malwareAllowedSites,
      malwareAllowedChips,
      malwareAllowedCount,
      'No malware allowlist exceptions.',
      async (domain) => {
        settings.malwareAllowedSites = (settings.malwareAllowedSites || []).filter((d) => d !== domain);
        settings = await saveSettings(settings);
        render();
        showStatus(`Removed ${domain} from Malware Allowlist`);
      }
    );

    renderDomainChips(
      settings.scamAllowedSites,
      scamAllowedChips,
      scamAllowedCount,
      'No scam allowlist exceptions.',
      async (domain) => {
        settings.scamAllowedSites = (settings.scamAllowedSites || []).filter((d) => d !== domain);
        settings = await saveSettings(settings);
        render();
        showStatus(`Removed ${domain} from Scam Allowlist`);
      }
    );

    renderStats();
    applyViewFilter();
  };

  const addDomainToList = async (inputEl, listKey, label) => {
    const host = normalizeHost(inputEl.value);
    if (!host) {
      showStatus('Enter a valid domain (e.g., example.com)');
      return;
    }
    const list = Array.isArray(settings[listKey]) ? [...settings[listKey]] : [];
    if (!list.includes(host)) {
      list.push(host);
      settings[listKey] = list;
      settings = await saveSettings(settings);
      render();
      showStatus(`Added ${host} to ${label}`);
    } else {
      showStatus(`${host} is already in ${label}`);
    }
    inputEl.value = '';
  };

  // --- Event Wiring ---
  navTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-item');
    if (!btn) return;
    activeTab = btn.getAttribute('data-tab') || 'all';
    for (const item of navTabs.querySelectorAll('.nav-item')) {
      item.classList.toggle('active', item === btn);
    }
    applyViewFilter();
  });

  settingsSearch.addEventListener('input', applyViewFilter);
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== settingsSearch && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
      e.preventDefault();
      settingsSearch.focus();
    }
  });

  masterEnabled.addEventListener('change', async () => {
    settings.enabled = masterEnabled.checked;
    settings = await saveSettings(settings);
    render();
    showStatus(settings.enabled ? 'DueBlocker protection resumed.' : 'DueBlocker paused globally.');
  });

  panelsContainer.addEventListener('change', async (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    const featKey = target.getAttribute('data-feature');
    if (featKey) {
      settings.features[featKey] = target.checked;
      settings = await saveSettings(settings);
      if (featKey === 'bpcPaywallBypass') loadBpcState();
      showStatus('Preference saved.');
      return;
    }
    if (target.closest('#sbCategories')) {
      const cats = [];
      for (const input of sbCategories.querySelectorAll('input[type="checkbox"]')) {
        if (input.checked) cats.push(input.value);
      }
      settings.sponsorCategories = cats.length > 0 ? cats : ['sponsor'];
      settings = await saveSettings(settings);
      showStatus('SponsorBlock categories updated.');
    }
  });

  sbSelectAll.addEventListener('click', async () => {
    settings.sponsorCategories = ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'preview', 'filler', 'hook', 'music_offtopic'];
    settings = await saveSettings(settings);
    render();
    showStatus('All SponsorBlock categories enabled.');
  });

  sbSelectDefault.addEventListener('click', async () => {
    settings.sponsorCategories = [...DEFAULT_SETTINGS.sponsorCategories];
    settings = await saveSettings(settings);
    render();
    showStatus('Default SponsorBlock categories restored.');
  });

  presetRecommended.addEventListener('click', async () => {
    settings.features = { ...DEFAULT_SETTINGS.features };
    settings = await saveSettings(settings);
    render();
    showStatus('Applied Recommended preset.');
  });

  presetFocus.addEventListener('click', async () => {
    settings.features = {
      ...DEFAULT_SETTINGS.features,
      tubeHideComments: true,
      tubeHideRelated: true,
      tubeHideHomeFeed: true,
      fbHideSuggested: true,
      fbHideReels: true,
      noAutoplay: true
    };
    settings = await saveSettings(settings);
    render();
    showStatus('Applied Strict Focus Mode preset.');
  });

  presetMinimal.addEventListener('click', async () => {
    settings.features = {
      ...DEFAULT_SETTINGS.features,
      shortsBlocker: false,
      redirectShorts: false,
      sponsorBlock: false,
      deArrow: false,
      deArrowThumbnails: false,
      youtubeRyd: false,
      bpcPaywallBypass: false,
      universalLoginWallBypass: false,
      noAutoplay: false
    };
    settings = await saveSettings(settings);
    render();
    showStatus('Applied Minimal Ads-Only preset.');
  });

  addDisabledBtn.addEventListener('click', () => addDomainToList(disabledInput, 'disabledSites', 'Paused Sites'));
  disabledInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomainToList(disabledInput, 'disabledSites', 'Paused Sites');
    }
  });

  addAutoplayBtn.addEventListener('click', () => addDomainToList(autoplayInput, 'noAutoplayAllowedSites', 'Autoplay Allowlist'));
  autoplayInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomainToList(autoplayInput, 'noAutoplayAllowedSites', 'Autoplay Allowlist');
    }
  });

  addMalwareAllowedBtn.addEventListener('click', () => addDomainToList(malwareAllowedInput, 'malwareAllowedSites', 'Malware Allowlist'));
  malwareAllowedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomainToList(malwareAllowedInput, 'malwareAllowedSites', 'Malware Allowlist');
    }
  });

  addScamAllowedBtn.addEventListener('click', () => addDomainToList(scamAllowedInput, 'scamAllowedSites', 'Scam Allowlist'));
  scamAllowedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomainToList(scamAllowedInput, 'scamAllowedSites', 'Scam Allowlist');
    }
  });

  testMalwareBtn.addEventListener('click', () => {
    if (!settings.enabled || !settings.features.malwareProtection) {
      showStatus('Enable Protection & Malware Protection first to test live blocking.');
      return;
    }
    api.runtime.sendMessage({ action: 'wblock:security:testWarning', category: 'malware' }).catch(() => {});
  });

  testScamBtn.addEventListener('click', () => {
    if (!settings.enabled || !settings.features.scamProtection) {
      showStatus('Enable Protection & Scam Protection first to test live blocking.');
      return;
    }
    api.runtime.sendMessage({ action: 'wblock:security:testWarning', category: 'scam' }).catch(() => {});
  });

  toggleDisabledBulkBtn.addEventListener('click', () => {
    disabledSites.hidden = !disabledSites.hidden;
    toggleDisabledBulkBtn.textContent = disabledSites.hidden ? 'Bulk Edit' : 'Hide Bulk';
  });

  toggleAutoplayBulkBtn.addEventListener('click', () => {
    noAutoplayAllowedSites.hidden = !noAutoplayAllowedSites.hidden;
    toggleAutoplayBulkBtn.textContent = noAutoplayAllowedSites.hidden ? 'Bulk Edit' : 'Hide Bulk';
  });

  saveBtn.addEventListener('click', async () => {
    if (!disabledSites.hidden) settings.disabledSites = parseDomainLines(disabledSites.value);
    if (!noAutoplayAllowedSites.hidden) settings.noAutoplayAllowedSites = parseDomainLines(noAutoplayAllowedSites.value);
    settings = await saveSettings(settings);
    render();
    showStatus('All changes saved.');
  });

  clearAllZapperBtn.addEventListener('click', async () => {
    if (!window.confirm('Clear all saved Element Zapper rules across all websites?')) return;
    settings.zapperRules = {};
    settings = await saveSettings(settings);
    renderZapper();
    showStatus('All Element Zapper rules cleared.');
  });

  resetStatsBtn.addEventListener('click', async () => {
    settings.stats = { ...DEFAULT_SETTINGS.stats };
    settings = await saveSettings(settings);
    renderStats();
    showStatus('Statistics reset.');
  });

  const doExport = async () => {
    const bpcRes = await api.runtime.sendMessage({ action: 'dueblocker:bpc:getState' }).catch(() => null);
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: settings.schemaVersion || 2,
      settings,
      customFilters: filterStore,
      bpc: bpcRes && bpcRes.ok ? {
        sitesCustom: bpcRes.sitesCustom || {},
        sitesExcluded: bpcRes.sitesExcluded || []
      } : undefined
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dueblocker-backup-v2.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  exportBtn.addEventListener('click', doExport);
  exportBtn2.addEventListener('click', doExport);

  const handleImport = async (inputEl) => {
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed && parsed.settings && typeof parsed.settings === 'object') {
        settings = await saveSettings(mergeSettings(parsed.settings));
        if (filtersApi && parsed.customFilters) {
          filterStore = await filtersApi.saveFilterStore(parsed.customFilters);
          await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => {});
        }
        if (parsed.bpc) {
          if (parsed.bpc.sitesCustom) {
            await api.runtime.sendMessage({ action: 'dueblocker:bpc:setCustomSites', sitesCustom: parsed.bpc.sitesCustom }).catch(() => {});
          }
          if (Array.isArray(parsed.bpc.sitesExcluded)) {
            await api.runtime.sendMessage({ action: 'dueblocker:bpc:setExcludedSites', sitesExcluded: parsed.bpc.sitesExcluded }).catch(() => {});
          }
          loadBpcState();
        }
      } else {
        settings = await saveSettings(mergeSettings(parsed));
      }
      render();
      renderFilters();
      showStatus('Backup restored successfully.');
    } catch (_) {
      showStatus('Invalid JSON settings file.');
    } finally {
      inputEl.value = '';
    }
  };
  importInput.addEventListener('change', () => handleImport(importInput));
  importInput2.addEventListener('change', () => handleImport(importInput2));

  resetAllBtn.addEventListener('click', async () => {
    if (!window.confirm('Reset all DueBlocker settings, site lists, and Zapper rules back to factory defaults?')) return;
    const clearRes = await api.runtime.sendMessage({ action: 'wblock:learn:clearAll', includeFeeds: false }).catch(() => null);
    if (clearRes && clearRes.learning) {
      learningState = learner ? learner.mergeLearning(clearRes.learning) : clearRes.learning;
    }
    settings = await saveSettings(mergeSettings({
      ...DEFAULT_SETTINGS,
      disabledSites: [],
      noAutoplayAllowedSites: [],
      malwareAllowedSites: [],
      scamAllowedSites: [],
      sponsorCategories: [...DEFAULT_SETTINGS.sponsorCategories],
      zapperRules: {}
    }));
    render();
    renderLearning();
    showStatus('Factory defaults restored.');
  });

  if (syncFeedsNowBtn) {
    syncFeedsNowBtn.addEventListener('click', async () => {
      const orig = syncFeedsNowBtn.textContent;
      syncFeedsNowBtn.disabled = true;
      syncFeedsNowBtn.textContent = 'Syncing...';
      try {
        const res = await api.runtime.sendMessage({ action: 'wblock:learn:syncFeeds', force: true }).catch(() => null);
        if (res && res.learning) {
          learningState = learner ? learner.mergeLearning(res.learning) : res.learning;
          renderLearning();
        }
        if (res && res.ok && res.result) {
          showStatus(`Synced ${formatNum(res.result.malwareCount)} malware & ${formatNum(res.result.scamCount)} scam domains.`);
        } else {
          showStatus('Could not reach public threat feeds right now — offline shield remains active.');
        }
      } finally {
        syncFeedsNowBtn.disabled = false;
        syncFeedsNowBtn.textContent = orig;
      }
    });
  }

  if (clearAllLearningBtn) {
    clearAllLearningBtn.addEventListener('click', async () => {
      if (!window.confirm('Clear learned site reputation history, auto-promoted threat rules, and learned ad selectors?')) return;
      const res = await api.runtime.sendMessage({ action: 'wblock:learn:clearAll', includeFeeds: false }).catch(() => null);
      if (res && res.ok && res.learning) {
        learningState = learner ? learner.mergeLearning(res.learning) : res.learning;
        renderLearning();
        showStatus('Learning memory cleared.');
      }
    });
  }

  if (dropZone && filterFileInput) {
    dropZone.addEventListener('click', () => filterFileInput.click());
    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFilterFile(file);
    });
    filterFileInput.addEventListener('change', async () => {
      const file = filterFileInput.files && filterFileInput.files[0];
      if (file) await handleFilterFile(file);
      filterFileInput.value = '';
    });
  }

  for (const btn of document.querySelectorAll('.chip-btn[data-preset-url]')) {
    btn.addEventListener('click', () => {
      if (filterUrlName) filterUrlName.value = btn.dataset.presetName || '';
      if (filterUrlInput) {
        filterUrlInput.value = btn.dataset.presetUrl || '';
        filterUrlInput.focus();
      }
    });
  }

  if (importUrlBtn && filterUrlInput) {
    importUrlBtn.addEventListener('click', async () => {
      const url = (filterUrlInput.value || '').trim();
      if (!url) {
        showStatus('Enter an https:// filter list URL first.');
        return;
      }
      importUrlBtn.disabled = true;
      importUrlBtn.textContent = 'Fetching...';
      const res = await api.runtime.sendMessage({ action: 'wblock:filters:fetchUrl', url }).catch(() => null);
      importUrlBtn.disabled = false;
      importUrlBtn.textContent = 'Fetch & Import';
      if (!res || !res.ok) {
        showStatus(`Fetch failed: ${(res && res.error) || 'Network error'}`);
        return;
      }
      let name = (filterUrlName && filterUrlName.value ? filterUrlName.value : '').trim();
      if (!name) {
        const titleMatch = String(res.text || '').match(/^!\s*Title:\s*(.+)$/im);
        try {
          name = titleMatch ? titleMatch[1].trim() : new URL(url).hostname;
        } catch (_) {
          name = 'Remote Filter List';
        }
      }
      await addFilterList({ name, rawText: res.text, sourceType: 'url', sourceUrl: url });
      if (filterUrlName) filterUrlName.value = '';
      filterUrlInput.value = '';
    });
  }

  if (updateAllListsBtn && filtersApi) {
    updateAllListsBtn.addEventListener('click', async () => {
      const urlLists = (filterStore.lists || []).filter((l) => l.sourceUrl);
      if (!urlLists.length) {
        showStatus('No URL-imported filter lists to update.');
        return;
      }
      updateAllListsBtn.disabled = true;
      updateAllListsBtn.textContent = 'Updating...';
      let updated = 0;
      for (const list of urlLists) {
        const res = await api.runtime.sendMessage({ action: 'wblock:filters:fetchUrl', url: list.sourceUrl }).catch(() => null);
        if (res && res.ok) {
          list.rawText = res.text;
          list.stats = filtersApi.parseFilterText(res.text).stats;
          list.updatedAt = Date.now();
          updated++;
        }
      }
      filterStore = await filtersApi.saveFilterStore(filterStore);
      await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => {});
      updateAllListsBtn.disabled = false;
      updateAllListsBtn.textContent = 'Update URL Lists';
      renderFilters();
      showStatus(`Updated ${updated} of ${urlLists.length} URL filter list(s).`);
    });
  }

  if (syncFiltersBtn) {
    syncFiltersBtn.addEventListener('click', async () => {
      const res = await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => null);
      showStatus(`Filter rules synced (${res && typeof res.activeRules === 'number' ? res.activeRules : 0} active DNR rules).`);
    });
  }

  if (myFiltersTextarea) {
    myFiltersTextarea.addEventListener('input', updateMyFiltersPreview);
  }
  if (saveMyFiltersBtn && filtersApi && myFiltersTextarea) {
    saveMyFiltersBtn.addEventListener('click', async () => {
      filterStore.myFilters = myFiltersTextarea.value;
      filterStore = await filtersApi.saveFilterStore(filterStore);
      const res = await api.runtime.sendMessage({ action: 'wblock:filters:sync' }).catch(() => null);
      renderFilters();
      showStatus(`Custom filters saved (${res && typeof res.activeRules === 'number' ? res.activeRules : 0} DNR rules active).`);
    });
  }

  if (bpcSiteSearch) bpcSiteSearch.addEventListener('input', renderBpcSitesGrid);
  if (bpcEnableAllBtn) {
    bpcEnableAllBtn.addEventListener('click', () => {
      if (!bpcState) return;
      for (const item of bpcState.defaultList || []) {
        bpcWorkingSites[item.name] = item.domain;
      }
      renderBpcSitesGrid();
      showStatus('All BPC sites checked — click "Save Site Toggles" to apply.');
    });
  }
  if (bpcSaveSitesBtn) {
    bpcSaveSitesBtn.addEventListener('click', async () => {
      await api.runtime.sendMessage({ action: 'dueblocker:bpc:setSites', sites: bpcWorkingSites }).catch(() => null);
      setTimeout(loadBpcState, 300);
      showStatus('BPC site toggles saved.');
    });
  }
  if (bpcResetBtn) {
    bpcResetBtn.addEventListener('click', async () => {
      await api.runtime.sendMessage({ action: 'dueblocker:bpc:resetSites' }).catch(() => null);
      setTimeout(loadBpcState, 300);
      showStatus('BPC sites reset to defaults.');
    });
  }
  if (bpcUpdateBtn) {
    bpcUpdateBtn.addEventListener('click', async () => {
      await api.runtime.sendMessage({ action: 'dueblocker:bpc:updateSites' }).catch(() => null);
      setTimeout(loadBpcState, 1200);
      showStatus('Triggered BPC sites_updated.json check.');
    });
  }
  if (bpcClearCookieBtn && bpcClearCookieDomain) {
    bpcClearCookieBtn.addEventListener('click', async () => {
      const dom = normalizeHost(bpcClearCookieDomain.value);
      if (!dom) {
        showStatus('Enter a valid domain name first.');
        return;
      }
      await api.runtime.sendMessage({ action: 'dueblocker:bpc:clearCookies', domain: dom }).catch(() => null);
      showStatus(`Cleared cookies for ${dom}.`);
    });
  }
  if (bpcSaveExcludedBtn && bpcExcludedSites) {
    bpcSaveExcludedBtn.addEventListener('click', async () => {
      const list = parseDomainLines(bpcExcludedSites.value);
      await api.runtime.sendMessage({ action: 'dueblocker:bpc:setExcludedSites', sitesExcluded: list }).catch(() => null);
      setTimeout(loadBpcState, 300);
      showStatus(`Saved ${list.length} excluded BPC domain(s).`);
    });
  }
  if (bpcSaveCustomBtn && bpcCustomJson) {
    bpcSaveCustomBtn.addEventListener('click', async () => {
      try {
        const parsed = JSON.parse(bpcCustomJson.value || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Must be a JSON object');
        }
        await api.runtime.sendMessage({ action: 'dueblocker:bpc:setCustomSites', sitesCustom: parsed }).catch(() => null);
        setTimeout(loadBpcState, 300);
        showStatus(`Saved ${Object.keys(parsed).length} custom BPC site(s).`);
      } catch (_) {
        showStatus('Invalid JSON format for custom BPC sites.');
      }
    });
  }
  if (bpcCustomFileInput && bpcCustomJson) {
    bpcCustomFileInput.addEventListener('change', async () => {
      const file = bpcCustomFileInput.files && bpcCustomFileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        bpcCustomJson.value = JSON.stringify(parsed, null, 2);
        await api.runtime.sendMessage({ action: 'dueblocker:bpc:setCustomSites', sitesCustom: parsed }).catch(() => null);
        setTimeout(loadBpcState, 300);
        showStatus(`Imported ${Object.keys(parsed).length} custom BPC site(s).`);
      } catch (_) {
        showStatus('Invalid BPC custom sites JSON file.');
      } finally {
        bpcCustomFileInput.value = '';
      }
    });
  }

  api.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue) {
      settings = mergeSettings(changes[STORAGE_KEY].newValue);
      render();
      loadBpcState();
    }
    if (area === 'local' && learner && changes[learner.LEARNING_KEY] && changes[learner.LEARNING_KEY].newValue) {
      learningState = learner.mergeLearning(changes[learner.LEARNING_KEY].newValue);
      renderLearning();
    }
    if (area === 'local' && filtersApi && changes[filtersApi.FILTERS_STORAGE_KEY]) {
      filtersApi.getFilterStore().then((next) => {
        filterStore = next;
        renderFilters();
      });
    }
  });

  (async () => {
    [settings, learningState, filterStore] = await Promise.all([
      getSettings(),
      learner ? learner.getLearning() : Promise.resolve(null),
      filtersApi ? filtersApi.getFilterStore() : Promise.resolve({ lists: [], myFilters: '' })
    ]);
    render();
    renderLearning();
    renderFilters();
    loadBpcState();
  })();
})();
