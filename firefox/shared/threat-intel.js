(function (root) {
  'use strict';

  const normalizeHost = (value) => {
    if (!value || typeof value !== 'string') return '';
    try {
      const h = value.includes('://') ? new URL(value).hostname : value;
      return h.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    } catch (_) {
      return '';
    }
  };

  // Legitimate verified domains that must never trigger brand-impersonation or download heuristics
  const SAFE_BRAND_DOMAINS = [
    'google.com', 'youtube.com', 'youtu.be', 'gmail.com', 'googleusercontent.com',
    'facebook.com', 'fb.com', 'instagram.com', 'whatsapp.com', 'messenger.com',
    'microsoft.com', 'live.com', 'office.com', 'outlook.com', 'azure.com', 'bing.com',
    'apple.com', 'icloud.com', 'amazon.com', 'aws.amazon.com', 'paypal.com', 'stripe.com',
    'netflix.com', 'github.com', 'githubusercontent.com', 'gitlab.com', 'bitbucket.org',
    'stackoverflow.com', 'cloudflare.com', 'binance.com', 'coinbase.com', 'kraken.com',
    'metamask.io', 'trustwallet.com', 'wikipedia.org', 'mozilla.org', 'firefox.com',
    'reddit.com', 'x.com', 'twitter.com', 'linkedin.com', 'discord.com', 'telegram.org',
    't.me', 'wordpress.org', 'shopify.com', 'myshopify.com', 'bkash.com', 'nagad.com.bd',
    'dutchbanglabank.com', 'steam.com', 'steampowered.com', 'steamcommunity.com',
    'adobe.com', 'dropbox.com', 'zoom.us', 'yahoo.com', 'nytimes.com', 'variety.com',
    'news.com.au', 'theaustralian.com.au', 'prothomalo.com', 'python.org', 'nodejs.org',
    'videolan.org', 'obsproject.com', '7-zip.org', 'notepad-plus-plus.org', 'gimp.org',
    'ubuntu.com', 'fedoraproject.org', 'debian.org', 'nvidia.com', 'amd.com', 'intel.com',
    'slack.com', 'spotify.com', 'npmjs.com', 'pypi.org', 'sourceforge.net', 'jetbrains.com'
  ];

  // Build O(1) offline lookup Sets from bundled Abuse.ch URLhaus & Phishing Army feeds
  let malwareFeedSet = null;
  let scamFeedSet = null;
  let syncedMalwareSet = new Set();
  let syncedScamSet = new Set();
  let learnedThreatMap = {};

  const ensureFeedSets = () => {
    if (!malwareFeedSet) {
      const f = root.WBlockThreatFeeds;
      malwareFeedSet = new Set(f && Array.isArray(f.malware) ? f.malware : []);
      scamFeedSet = new Set(f && Array.isArray(f.scam) ? f.scam : []);
    }
  };

  const setDynamicIntelligence = (data = {}) => {
    if (Array.isArray(data.malware)) {
      syncedMalwareSet = new Set(data.malware);
    }
    if (Array.isArray(data.scam)) {
      syncedScamSet = new Set(data.scam);
    }
    if (data.learnedThreats && typeof data.learnedThreats === 'object') {
      learnedThreatMap = { ...data.learnedThreats };
    }
  };

  const matchDomainSet = (host, set) => {
    if (!host || !set || set.size === 0) return null;
    if (set.has(host)) return host;
    const parts = host.split('.');
    for (let i = 1; i < parts.length - 1; i++) {
      const parent = parts.slice(i).join('.');
      if (set.has(parent)) return parent;
    }
    return null;
  };

  // Curated offline Malware / Cryptojacking / Dropper / Scareware / Malware-Test domains
  const MALWARE_DOMAIN_REASONS = {
    'coinhive.com': 'Known browser cryptojacking miner (CoinHive)',
    'coin-hive.com': 'Known browser cryptojacking miner (CoinHive)',
    'authedmine.com': 'Known browser cryptojacking miner (AuthedMine)',
    'crypto-loot.com': 'Known browser cryptojacking miner (Crypto-Loot)',
    'cryptoloot.pro': 'Known browser cryptojacking miner (CryptoLoot)',
    'jsecoin.com': 'Known browser cryptojacking miner (JSEcoin)',
    'minero.cc': 'Known browser cryptojacking script host',
    'webminepool.com': 'Known browser cryptojacking pool',
    'minr.pw': 'Known browser cryptojacking miner',
    'ppoi.org': 'Known browser cryptojacking miner proxy',
    'monerominer.rocks': 'Known Monero web miner script host',
    'coinnebula.com': 'Known browser cryptojacking miner',
    'coinerra.com': 'Known browser cryptojacking miner',
    'coinimp.com': 'Known browser cryptojacking miner (CoinImp)',
    'browsermine.com': 'Known browser cryptojacking miner',
    'papoto.com': 'Known browser cryptojacking miner',
    'webmine.cz': 'Known browser cryptojacking script host',
    'bmst.pw': 'Known browser cryptojacking host',
    'deepminer.net': 'Known browser cryptojacking script host',
    'coinblind.com': 'Known browser cryptojacking miner',
    'monerise.com': 'Known browser cryptojacking host',
    'hashforcash.us': 'Known browser cryptojacking script host',
    'mineralt.io': 'Known browser cryptojacking miner',
    'crypto-webminer.com': 'Known browser cryptojacking miner',
    'browser-update.org': 'Deceptive fake browser-update malware domain',
    'update-browser.net': 'Deceptive fake browser-update malware domain',
    'flash-player-update.com': 'Deceptive fake Flash update malware trap',
    'mackeeper.com': 'Known unwanted scareware / PUP distribution domain',
    'installmac.com': 'Known adware / PUP installer distribution domain',
    'downloadadmin.com': 'Known PUP / bundleware installer host',
    'opencandy.com': 'Known adware / bundleware injection domain',
    'installiq.com': 'Known PUP / bundleware downloader host',
    'crossrider.com': 'Known browser adware / malware extension platform',
    'superfish.com': 'Known MITM adware injection domain',
    'wajam.com': 'Known browser hijacker / adware domain',
    'reimageplus.com': 'Known scareware / fake PC repair PUP domain',
    'restoro.com': 'Known scareware / fake PC repair PUP domain',
    'systweak.com': 'Known scareware / unwanted optimizer distribution domain',
    'malware.wicar.org': 'Known malware exploit testing domain (WICAR)',
    'iptest.malwarebytes.com': 'Malwarebytes protection verification test host',
    'malware.testing.dueblocker.local': 'DueBlocker Malware Warning simulation test'
  };

  // Curated offline Scam / Phishing / IP-Logger / Tech-Support Trap domains
  const SCAM_DOMAIN_REASONS = {
    'grabify.link': 'Known IP-grabber / phishing tracking link',
    'iplogger.org': 'Known IP-logger / suspicious redirect trap',
    'iplogger.com': 'Known IP-logger / suspicious redirect trap',
    '2no.co': 'Known IP-logger / disguised tracking link',
    'yip.su': 'Known IP-logger / disguised tracking link',
    'ezstat.ru': 'Known IP-logger / suspicious redirect link',
    'ps3cfw.com': 'Known IP-logger / scam redirect domain',
    'blasze.tk': 'Known IP-logger / credential phishing domain',
    'bmwforum.co': 'Known IP-logger disguised redirect domain',
    'leancoding.co': 'Known IP-logger disguised redirect domain',
    'spottyfly.com': 'Known IP-logger disguised redirect domain',
    'stopify.co': 'Known IP-logger disguised redirect domain',
    'nitro-drop.com': 'Fake Discord Nitro phishing scam domain',
    'steamcommunity-login.com': 'Fake Steam credential phishing domain',
    'free-robux-generator.com': 'Known Roblox scam & credential phishing domain',
    'micros0ft-support.com': 'Fake Microsoft tech support scam domain',
    'windows-defender-alert.com': 'Fake Windows Defender scareware scam domain',
    'apple-support-verify.com': 'Fake Apple support phishing domain',
    'paypal-security-verify.com': 'Fake PayPal credential phishing domain',
    'metamask-restore.com': 'Fake MetaMask wallet seed phishing domain',
    'trustwallet-verify.com': 'Fake TrustWallet phishing domain',
    'airdrop-claim-eth.com': 'Known crypto airdrop drain scam domain',
    'musk-giveaway.com': 'Known cryptocurrency giveaway scam domain',
    'tesla-crypto-drop.com': 'Known cryptocurrency giveaway scam domain',
    'bkash-bonus-bd.com': 'Fake bKash bonus phishing domain',
    'nagad-offer-bd.com': 'Fake Nagad reward phishing domain',
    'secure-login-verify.com': 'Generic credential phishing domain',
    'account-suspended-verify.com': 'Generic account-suspension phishing domain',
    'scam.testing.dueblocker.local': 'DueBlocker Scam Warning simulation test'
  };

  const matchDomainMap = (host, map) => {
    if (!host) return null;
    if (map[host]) return { domain: host, reason: map[host] };
    const parts = host.split('.');
    for (let i = 1; i < parts.length - 1; i++) {
      const parent = parts.slice(i).join('.');
      if (map[parent]) return { domain: parent, reason: map[parent] };
    }
    return null;
  };

  const isSafeBrandHost = (host) => {
    const h = normalizeHost(host);
    if (!h) return false;
    return SAFE_BRAND_DOMAINS.some((d) => h === d || h.endsWith('.' + d)) ||
      /^google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h) ||
      /^amazon\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h);
  };

  // Explicit brand typosquatting & phishing domain impersonation patterns
  const TYPOSQUAT_RE = /(?:^|[.-])(?:paypa1|p[a@]ypa[l1]-(?:login|verify|secure|support)|micros0ft|micr0soft|g00gle|faceb00k|amaz0n|netf1ix|app1e-?id|instagrarn|rnicrosoft|b1nance|c0inbase|metamaks|trustwa1let|disc0rd|stearncornrnunity)(?:[.-]|$)/i;
  const PROTECTED_BRAND_WORDS = [
    'paypal', 'microsoft', 'appleid', 'icloud', 'amazon', 'facebook', 'instagram',
    'netflix', 'binance', 'coinbase', 'metamask', 'trustwallet', 'bkash', 'nagad',
    'dutchbangla', 'chasebank', 'wellsfargo', 'bankofamerica', 'steamcommunit', 'discord'
  ];
  const PHISH_INTENT_RE = /(?:login|signin|verify|secure|security|support|account|suspended|unlock|restore|wallet|airdrop|giveaway|bonus|reward|claim|update-?billing|confirm-?pin|nitro)/i;
  const SUSPICIOUS_TLD_RE = /\.(?:tk|ml|ga|cf|gq|xyz|top|click|work|zip|mov|bid|loan|rest|cam|cfd|sbs)$/i;
  const HIGH_RISK_SCRIPT_EXT_RE = /\.(?:hta|vbs|vbe|ps1|bat|cmd|scr|pif)(?:$|[?#])/i;
  const BINARY_EXEC_EXT_RE = /\.(?:exe|msi|apk|dmg|pkg|hta|vbs|vbe|ps1|bat|cmd|scr|pif)(?:$|[?#])/i;
  const MALWARE_BAIT_RE = /(?:keygen|activator|crack|patcher|loader|browser-?update|flash-?update|codec-?update|player-?update|free-?nitro|eicar)/i;
  const PRIVATE_OR_LOCAL_IP_RE = /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/;
  const PUBLIC_IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

  const inspectUrlThreat = (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== 'string') return null;
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (_) {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

    const host = normalizeHost(parsed.hostname);
    if (!host) return null;
    const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();

    // 1. Explicit simulation markers (local safe testing)
    if (parsed.hash === '#dueblocker-test-malware' || host === 'malware.testing.dueblocker.local') {
      return {
        category: 'malware',
        source: 'Offline Threat Database',
        reason: 'DueBlocker Malware Warning Test — simulated malicious site block.'
      };
    }
    if (parsed.hash === '#dueblocker-test-scam' || host === 'scam.testing.dueblocker.local') {
      return {
        category: 'scam',
        source: 'Offline Threat Database',
        reason: 'DueBlocker Scam Warning Test — simulated phishing / tech-scam site block.'
      };
    }

    // 2. Standard AV & Safe-Browsing verification test URLs (EICAR, AMTSO, Google Safe Browsing test)
    if (
      /(?:^|\/)(?:eicar\.com(?:\.txt)?|eicar_com\.zip|eicarcom2\.zip)(?:$|\?)/i.test(pathAndQuery) ||
      host === 'eicar.org' && /download/i.test(pathAndQuery)
    ) {
      return {
        category: 'malware',
        source: 'Standard Malware Test Shield',
        reason: 'Blocked standard EICAR anti-malware verification test file/URL.'
      };
    }
    if (host === 'testsafebrowsing.appspot.com') {
      if (/\/s\/(?:malware|unwanted|harmful|apk)/i.test(pathAndQuery)) {
        return {
          category: 'malware',
          source: 'Safe Browsing Test Shield',
          reason: 'Google Safe Browsing Malware / Unwanted Software test URL blocked.'
        };
      }
      if (/\/s\/(?:phishing|billing)/i.test(pathAndQuery)) {
        return {
          category: 'scam',
          source: 'Safe Browsing Test Shield',
          reason: 'Google Safe Browsing Phishing / Social Engineering test URL blocked.'
        };
      }
    }
    if (host === 'amtso.org') {
      if (/check-(?:desktop-)?(?:malware|drive-by-download|potentially-unwanted|pua|cloudcar)/i.test(pathAndQuery)) {
        return {
          category: 'malware',
          source: 'AMTSO Security Test Shield',
          reason: 'AMTSO Malware / Drive-by / PUA feature test URL blocked.'
        };
      }
      if (/check-(?:desktop-)?phishing-page/i.test(pathAndQuery)) {
        return {
          category: 'scam',
          source: 'AMTSO Security Test Shield',
          reason: 'AMTSO Phishing protection test URL blocked.'
        };
      }
    }

    // 3. Explicit offline threat databases
    const malHit = matchDomainMap(host, MALWARE_DOMAIN_REASONS);
    if (malHit) {
      return {
        category: 'malware',
        source: 'Offline Threat Database',
        reason: malHit.reason
      };
    }
    const scamHit = matchDomainMap(host, SCAM_DOMAIN_REASONS);
    if (scamHit) {
      return {
        category: 'scam',
        source: 'Offline Threat Database',
        reason: scamHit.reason
      };
    }

    ensureFeedSets();
    const feedMal = matchDomainSet(host, malwareFeedSet);
    if (feedMal) {
      return {
        category: 'malware',
        source: 'URLhaus Offline Feed',
        reason: `Active malware / C2 host listed in offline URLhaus database (${feedMal}).`
      };
    }
    const feedScam = matchDomainSet(host, scamFeedSet);
    if (feedScam) {
      return {
        category: 'scam',
        source: 'Phishing Army Offline Feed',
        reason: `Active phishing / scam domain listed in offline Phishing Army database (${feedScam}).`
      };
    }

    const learnedHit = matchDomainMap(host, learnedThreatMap);
    if (learnedHit && learnedHit.reason) {
      const obj = learnedThreatMap[learnedHit.domain];
      return {
        category: obj && obj.category === 'scam' ? 'scam' : 'malware',
        source: 'Adaptive Self-Learning Shield',
        reason: (obj && obj.reason) || `Auto-blocked by local Adaptive Reputation (${learnedHit.domain}).`
      };
    }

    const syncMal = matchDomainSet(host, syncedMalwareSet);
    if (syncMal) {
      return {
        category: 'malware',
        source: 'Live Synced Threat Report',
        reason: `Recently reported malware / C2 host from synced URLhaus report (${syncMal}).`
      };
    }
    const syncScam = matchDomainSet(host, syncedScamSet);
    if (syncScam) {
      return {
        category: 'scam',
        source: 'Live Synced Threat Report',
        reason: `Recently reported phishing domain from synced Phishing Army report (${syncScam}).`
      };
    }

    if (isSafeBrandHost(host)) return null;

    // 4. High-risk executable script or suspicious binary download on untrusted domains
    if (HIGH_RISK_SCRIPT_EXT_RE.test(pathAndQuery)) {
      return {
        category: 'malware',
        source: 'Real-Time Heuristic Shield',
        reason: `Blocked direct navigation/download of high-risk OS script file (${host}).`
      };
    }
    if (BINARY_EXEC_EXT_RE.test(pathAndQuery) && (SUSPICIOUS_TLD_RE.test(host) || MALWARE_BAIT_RE.test(`${host}${pathAndQuery}`))) {
      return {
        category: 'malware',
        source: 'Real-Time Heuristic Shield',
        reason: `Suspicious executable installer download blocked on untrusted domain (${host}).`
      };
    }

    // 5. Punycode IDN homograph impersonation (xn-- domains mimicking known brands)
    if (host.includes('xn--')) {
      for (const brand of PROTECTED_BRAND_WORDS) {
        if (host.includes(brand)) {
          return {
            category: 'scam',
            source: 'Real-Time Heuristic Shield',
            reason: `Suspicious punycode / lookalike domain impersonating "${brand}".`
          };
        }
      }
    }

    // 6. Direct brand typosquatting
    if (TYPOSQUAT_RE.test(host)) {
      return {
        category: 'scam',
        source: 'Real-Time Heuristic Shield',
        reason: 'Typosquatted domain mimicking a trusted service or payment brand.'
      };
    }

    // 7. Brand name + phishing action keyword or high-abuse TLD
    const hasProtectedBrand = PROTECTED_BRAND_WORDS.some((b) => host.includes(b));
    if (hasProtectedBrand && (PHISH_INTENT_RE.test(host) || SUSPICIOUS_TLD_RE.test(host))) {
      return {
        category: 'scam',
        source: 'Real-Time Heuristic Shield',
        reason: 'Suspicious domain combining a protected brand name with login/verification/giveaway lures.'
      };
    }

    // 8. Public raw-IP phishing or payload trap (private/LAN IPs are untouched)
    if (PUBLIC_IPV4_RE.test(host) && !PRIVATE_OR_LOCAL_IP_RE.test(host)) {
      if (/\/(?:login|signin|verify|wallet|claim|update|paypal|bank|bkash|nagad|microsoft|apple)\b/i.test(pathAndQuery)) {
        return {
          category: 'scam',
          source: 'Real-Time Heuristic Shield',
          reason: 'Direct public IP address serving a suspicious credential or verification path.'
        };
      }
      if (BINARY_EXEC_EXT_RE.test(pathAndQuery)) {
        return {
          category: 'malware',
          source: 'Real-Time Heuristic Shield',
          reason: 'Direct public IP address linking to an unverified executable payload.'
        };
      }
    }

    return null;
  };

  const DOUBLE_EXT_RE = /\.(?:pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|webp|mp[34]|mov|avi|txt|rtf|csv|zip|rar|7z)\.(?:exe|msi|scr|bat|cmd|ps1|vbs|vbe|hta|js|jse|wsf|wsh|pif|lnk|jar)$/i;
  const STRICT_DANGER_SCRIPT_EXT_RE = /\.(?:hta|vbs|vbe|ps1|bat|cmd|scr|pif|jse|wsf|wsh|cpl|reg|lnk|msc)$/i;
  const DISK_MOTW_EXT_RE = /\.(?:iso|img|vhd|vhdx)$/i;
  const INSTALLER_EXT_RE = /\.(?:exe|msi|apk|dmg|pkg|jar)$/i;

  const inspectDownloadThreat = (rawUrl, referrerUrl = '', filename = '') => {
    const urlHit = inspectUrlThreat(rawUrl);
    if (urlHit) {
      return {
        ...urlHit,
        category: 'malware',
        reason: `${urlHit.reason} (Blocked before download)`
      };
    }
    const refHit = referrerUrl ? inspectUrlThreat(referrerUrl) : null;
    if (refHit) {
      return {
        category: 'malware',
        source: refHit.source,
        reason: `Download originated from flagged ${refHit.category} source (${refHit.reason}).`
      };
    }

    const cleanFile = String(filename || '').split(/[\\/]/).pop().split(/[?#]/)[0].trim();
    let urlPathFile = '';
    try {
      const parsed = new URL(rawUrl);
      urlPathFile = parsed.pathname.split('/').pop() || '';
    } catch (_) {}
    const checkName = cleanFile || urlPathFile;
    const effectiveUrl = rawUrl.startsWith('blob:') || rawUrl.startsWith('data:') ? (referrerUrl || rawUrl) : rawUrl;
    const host = normalizeHost(effectiveUrl);
    const trustedPublisher = isSafeBrandHost(host);

    if (checkName && DOUBLE_EXT_RE.test(checkName)) {
      return {
        category: 'malware',
        source: 'Zero-Compromise Download Shield',
        reason: `Blocked double-extension malware masquerade file (${checkName}).`
      };
    }

    if (/^(?:blob|data):/i.test(rawUrl) && checkName && (STRICT_DANGER_SCRIPT_EXT_RE.test(checkName) || INSTALLER_EXT_RE.test(checkName) || DISK_MOTW_EXT_RE.test(checkName))) {
      return {
        category: 'malware',
        source: 'Zero-Compromise Download Shield',
        reason: `Blocked client-side Blob/Data executable dropper (${checkName}).`
      };
    }

    if (checkName && STRICT_DANGER_SCRIPT_EXT_RE.test(checkName) && !trustedPublisher) {
      return {
        category: 'malware',
        source: 'Zero-Compromise Download Shield',
        reason: `Blocked high-risk executable script file (${checkName}) from unverified source (${host || 'unknown'}).`
      };
    }

    if (checkName && DISK_MOTW_EXT_RE.test(checkName) && !trustedPublisher) {
      return {
        category: 'malware',
        source: 'Zero-Compromise Download Shield',
        reason: `Blocked disk image file (${checkName}) that can bypass OS Mark-of-the-Web warnings.`
      };
    }

    if (checkName && INSTALLER_EXT_RE.test(checkName) && !trustedPublisher) {
      return {
        category: 'malware',
        source: 'Zero-Compromise Download Shield',
        reason: `Unverified executable installer (${checkName}) from ${host || 'unknown source'} paused before saving.`
      };
    }

    return null;
  };

  root.WBlockThreatIntel = {
    normalizeHost,
    isSafeBrandHost,
    MALWARE_DOMAIN_REASONS,
    SCAM_DOMAIN_REASONS,
    setDynamicIntelligence,
    inspectUrlThreat,
    inspectDownloadThreat
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
