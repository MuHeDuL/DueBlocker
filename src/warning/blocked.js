(function () {
  'use strict';

  const { api, normalizeHost, getSettings, saveSettings } = globalThis.WBlockConfig;

  const params = new URLSearchParams(location.search);
  const rawCategory = (params.get('type') || 'malware').toLowerCase();
  const category = rawCategory === 'scam' ? 'scam' : 'malware';
  const rawTargetUrl = params.get('url') || '';
  const source = params.get('source') || 'Offline Threat Database';
  const reason = params.get('reason') || 'Suspicious or known malicious behavior detected.';
  const filename = params.get('filename') || '';

  let safeTargetUrl = '';
  let targetHost = '';
  try {
    const parsed = new URL(rawTargetUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      safeTargetUrl = parsed.href;
      targetHost = normalizeHost(parsed.hostname);
    }
  } catch (_) {}

  document.body.setAttribute('data-category', category);

  const categoryBadge = document.getElementById('categoryBadge');
  const headlineText = document.getElementById('headlineText');
  const subheadText = document.getElementById('subheadText');
  const blockedHost = document.getElementById('blockedHost');
  const blockedCategory = document.getElementById('blockedCategory');
  const blockedSource = document.getElementById('blockedSource');
  const blockedReason = document.getElementById('blockedReason');
  const blockedFileRow = document.getElementById('blockedFileRow');
  const blockedFilename = document.getElementById('blockedFilename');
  const blockedUrl = document.getElementById('blockedUrl');
  const goBackBtn = document.getElementById('goBackBtn');
  const toggleBypassBtn = document.getElementById('toggleBypassBtn');
  const bypassDrawer = document.getElementById('bypassDrawer');
  const allowOnceBtn = document.getElementById('allowOnceBtn');
  const allowAlwaysBtn = document.getElementById('allowAlwaysBtn');
  const openSettingsBtn = document.getElementById('openSettingsBtn');

  if (category === 'scam') {
    categoryBadge.textContent = 'Scam & Phishing';
    headlineText.textContent = 'Website blocked due to Scam / Phishing';
    subheadText.textContent = 'DueBlocker blocked this page because it resembles a phishing site, tech support scareware, or deceptive scam trap.';
    blockedCategory.textContent = 'Scam / Phishing / Impersonation';
  } else {
    categoryBadge.textContent = 'Malware Blocked';
    headlineText.textContent = 'Website blocked due to Malware';
    subheadText.textContent = 'DueBlocker intercepted this page to protect your device from malicious scripts, cryptojacking, ClickFix traps, or dangerous downloads.';
    blockedCategory.textContent = 'Malware / Trojan / Cryptojacking';
  }

  blockedHost.textContent = targetHost || 'Unknown website';
  blockedSource.textContent = source;
  blockedReason.textContent = reason;
  if (filename && blockedFileRow && blockedFilename) {
    blockedFileRow.hidden = false;
    blockedFilename.textContent = filename;
    headlineText.textContent = 'Dangerous file download blocked';
  }
  blockedUrl.textContent = safeTargetUrl || 'Not available';

  const isSimulationUrl =
    targetHost.endsWith('.dueblocker.local') ||
    /#dueblocker-test-(?:malware|scam)$/i.test(safeTargetUrl);

  if (!safeTargetUrl || isSimulationUrl) {
    allowAlwaysBtn.hidden = isSimulationUrl;
  }

  goBackBtn.addEventListener('click', async () => {
    if (window.history.length > 1) {
      window.history.back();
      setTimeout(() => {
        if (!document.hidden) {
          api.runtime.sendMessage({ action: 'wblock:security:goBack' }).catch(() => {});
        }
      }, 350);
    } else {
      await api.runtime.sendMessage({ action: 'wblock:security:goBack' }).catch(() => {});
    }
  });

  toggleBypassBtn.addEventListener('click', () => {
    bypassDrawer.hidden = !bypassDrawer.hidden;
  });

  allowOnceBtn.addEventListener('click', async () => {
    if (!safeTargetUrl) return;
    if (isSimulationUrl) {
      allowOnceBtn.textContent = 'Simulation test — safe page not loaded';
      return;
    }
    await api.runtime.sendMessage({
      action: 'wblock:security:allowSession',
      host: targetHost,
      category
    }).catch(() => {});
    location.replace(safeTargetUrl);
  });

  allowAlwaysBtn.addEventListener('click', async () => {
    if (!safeTargetUrl || !targetHost || isSimulationUrl) return;
    const settings = await getSettings();
    const listKey = category === 'scam' ? 'scamAllowedSites' : 'malwareAllowedSites';
    const nextList = Array.isArray(settings[listKey]) ? [...settings[listKey]] : [];
    if (!nextList.includes(targetHost)) {
      nextList.push(targetHost);
      settings[listKey] = nextList;
      await saveSettings(settings);
    }
    await api.runtime.sendMessage({
      action: 'wblock:security:allowSession',
      host: targetHost,
      category
    }).catch(() => {});
    await api.runtime.sendMessage({ action: 'wblock:syncRules' }).catch(() => {});
    location.replace(safeTargetUrl);
  });

  openSettingsBtn.addEventListener('click', () => {
    if (api.runtime.openOptionsPage) api.runtime.openOptionsPage();
  });
})();
