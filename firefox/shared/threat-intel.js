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

  // Legitimate verified domains that must never trigger brand-impersonation heuristics
  const SAFE_BRAND_DOMAINS = [
    'google.com', 'youtube.com', 'youtu.be', 'gmail.com', 'googleusercontent.com',
    'facebook.com', 'fb.com', 'instagram.com', 'whatsapp.com', 'messenger.com',
    'microsoft.com', 'live.com', 'office.com', 'outlook.com', 'azure.com', 'bing.com',
    'apple.com', 'icloud.com', 'amazon.com', 'aws.amazon.com', 'paypal.com', 'stripe.com',
    'netflix.com', 'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com',
    'cloudflare.com', 'binance.com', 'coinbase.com', 'kraken.com', 'metamask.io',
    'trustwallet.com', 'wikipedia.org', 'mozilla.org', 'firefox.com', 'reddit.com',
    'x.com', 'twitter.com', 'linkedin.com', 'discord.com', 'telegram.org', 't.me',
    'wordpress.org', 'shopify.com', 'myshopify.com', 'bkash.com', 'nagad.com.bd',
    'dutchbanglabank.com', 'steam.com', 'steampowered.com', 'steamcommunity.com',
    'adobe.com', 'dropbox.com', 'zoom.us', 'yahoo.com', 'nytimes.com', 'variety.com',
    'news.com.au', 'theaustralian.com.au', 'prothomalo.com'
  ];

  // Curated offline Malware / Cryptojacking / Dropper / Malware-Test domains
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
    'browser-update.org': 'Deceptive fake browser-update malware domain',
    'update-browser.net': 'Deceptive fake browser-update malware domain',
    'flash-player-update.com': 'Deceptive fake Flash update malware trap',
    'mackeeper.com': 'Known unwanted software / scareware bundle',
    'installmac.com': 'Known adware / PUP installer distribution domain',
    'downloadadmin.com': 'Known PUP / bundleware installer host',
    'malware.wicar.org': 'Known malware exploit testing domain (WICAR)',
    'iptest.malwarebytes.com': 'Malwarebytes protection verification test host',
    'testsafebrowsing.appspot.com': 'Browser malware & phishing safety test host',
    'malware.testing.dueblocker.local': 'DueBlocker Malware Warning simulation test'
  };

  // Curated offline Scam / Phishing / IP-Logger / Tech-Support Trap domains
  const SCAM_DOMAIN_REASONS = {
    'grabify.link': 'Known IP-grabber / phishing tracking link',
    'iplogger.org': 'Known IP-logger / suspicious redirect trap',
    'iplogger.com': 'Known IP-logger / suspicious redirect trap',
    'yip.su': 'Known IP-logger / disguised tracking link',
    'ezstat.ru': 'Known IP-logger / suspicious redirect link',
    'ps3cfw.com': 'Known IP-logger / scam redirect domain',
    'blasze.tk': 'Known IP-logger / credential phishing domain',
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
  const TYPOSQUAT_RE = /(?:^|[.-])(?:paypa1|p[a@]ypa[l1]-(?:login|verify|secure|support)|micros0ft|micr0soft|g00gle|faceb00k|amaz0n|netf1ix|app1e-?id|instagrarn|rnicrosoft|b1nance|c0inbase|metamaks|trustwa1let)(?:[.-]|$)/i;
  const PROTECTED_BRAND_WORDS = [
    'paypal', 'microsoft', 'appleid', 'icloud', 'amazon', 'facebook', 'instagram',
    'netflix', 'binance', 'coinbase', 'metamask', 'trustwallet', 'bkash', 'nagad',
    'dutchbangla', 'chasebank', 'wellsfargo', 'bankofamerica', 'steamcommunit'
  ];
  const PHISH_INTENT_RE = /(?:login|signin|verify|secure|security|support|account|suspended|unlock|restore|wallet|airdrop|giveaway|bonus|reward|claim|update-?billing|confirm-?pin)/i;
  const SUSPICIOUS_TLD_RE = /\.(?:tk|ml|ga|cf|gq|xyz|top|click|work|zip|mov|bid|loan|rest|cam)$/i;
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

    // 2. Explicit offline threat databases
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

    // Standard phishing test page URL (AMTSO)
    if (host === 'amtso.org' && /check-desktop-phishing-page/i.test(parsed.pathname)) {
      return {
        category: 'scam',
        source: 'Offline Threat Database',
        reason: 'AMTSO phishing protection test page.'
      };
    }

    if (isSafeBrandHost(host)) return null;

    // 3. Punycode IDN homograph impersonation (xn-- domains mimicking known brands)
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

    // 4. Direct brand typosquatting
    if (TYPOSQUAT_RE.test(host)) {
      return {
        category: 'scam',
        source: 'Real-Time Heuristic Shield',
        reason: 'Typosquatted domain mimicking a trusted service or payment brand.'
      };
    }

    // 5. Brand name + phishing action keyword or high-abuse TLD
    const hasProtectedBrand = PROTECTED_BRAND_WORDS.some((b) => host.includes(b));
    if (hasProtectedBrand && (PHISH_INTENT_RE.test(host) || SUSPICIOUS_TLD_RE.test(host))) {
      return {
        category: 'scam',
        source: 'Real-Time Heuristic Shield',
        reason: 'Suspicious domain combining a protected brand name with login/verification/giveaway lures.'
      };
    }

    // 6. Public raw-IP phishing or payload trap (private/LAN IPs are untouched)
    if (PUBLIC_IPV4_RE.test(host) && !PRIVATE_OR_LOCAL_IP_RE.test(host)) {
      const pathAndQuery = `${parsed.pathname}${parsed.search}`.toLowerCase();
      if (/\/(?:login|signin|verify|wallet|claim|update|paypal|bank|bkash|nagad|microsoft|apple)\b/i.test(pathAndQuery)) {
        return {
          category: 'scam',
          source: 'Real-Time Heuristic Shield',
          reason: 'Direct public IP address serving a suspicious credential or verification path.'
        };
      }
      if (/\.(?:hta|vbs|vbe|ps1|bat|cmd|scr|pif)(?:$|\?)/i.test(pathAndQuery)) {
        return {
          category: 'malware',
          source: 'Real-Time Heuristic Shield',
          reason: 'Direct public IP address linking to a high-risk executable script.'
        };
      }
    }

    return null;
  };

  root.WBlockThreatIntel = {
    normalizeHost,
    isSafeBrandHost,
    MALWARE_DOMAIN_REASONS,
    SCAM_DOMAIN_REASONS,
    inspectUrlThreat
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
