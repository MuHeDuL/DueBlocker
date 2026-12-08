(function (root) {
  'use strict';

  const UBO_FILTER_CATALOG = [
    {
      id: 'builtin',
      title: 'Built-in (uBlock filters)',
      open: true,
      lists: [
        {
          id: 'ublock-filters',
          name: 'uBlock filters – Ads',
          url: 'https://ublockorigin.github.io/uAssets/filters/filters.txt',
          defaultOn: true
        },
        {
          id: 'ublock-badware',
          name: 'uBlock filters – Badware risks',
          url: 'https://ublockorigin.github.io/uAssets/filters/badware.txt',
          defaultOn: true
        },
        {
          id: 'ublock-privacy',
          name: 'uBlock filters – Privacy',
          url: 'https://ublockorigin.github.io/uAssets/filters/privacy.txt',
          defaultOn: true
        },
        {
          id: 'ublock-quick-fixes',
          name: 'uBlock filters – Quick fixes',
          url: 'https://ublockorigin.github.io/uAssets/filters/quick-fixes.txt',
          defaultOn: true
        },
        {
          id: 'ublock-unbreak',
          name: 'uBlock filters – Unbreak',
          url: 'https://ublockorigin.github.io/uAssets/filters/unbreak.txt',
          defaultOn: true
        },
        {
          id: 'ublock-resource-abuse',
          name: 'uBlock filters – Resource abuse',
          url: 'https://ublockorigin.github.io/uAssets/filters/resource-abuse.txt',
          defaultOn: true
        }
      ]
    },
    {
      id: 'ads',
      title: 'Ads',
      open: false,
      lists: [
        {
          id: 'easylist',
          name: 'EasyList',
          url: 'https://easylist.to/easylist/easylist.txt',
          defaultOn: true
        },
        {
          id: 'adguard-generic',
          name: 'AdGuard – Ads',
          url: 'https://filters.adtidy.org/extension/ublock/filters/2_without_easylist.txt',
          defaultOn: true
        },
        {
          id: 'adguard-mobile',
          name: 'AdGuard – Mobile Ads',
          url: 'https://filters.adtidy.org/extension/ublock/filters/11.txt',
          defaultOn: true
        }
      ]
    },
    {
      id: 'privacy',
      title: 'Privacy',
      open: false,
      lists: [
        {
          id: 'easyprivacy',
          name: 'EasyPrivacy',
          url: 'https://easylist.to/easylist/easyprivacy.txt',
          defaultOn: true
        },
        {
          id: 'adguard-spyware',
          name: 'AdGuard – Tracking Protection',
          url: 'https://filters.adtidy.org/extension/ublock/filters/3.txt',
          defaultOn: true
        },
        {
          id: 'adguard-spyware-url',
          name: 'AdGuard/uBO – URL Tracking Protection',
          url: 'https://ublockorigin.github.io/uAssets/filters/privacy-removeparam.txt',
          defaultOn: true
        },
        {
          id: 'block-lan',
          name: 'Block Outsider Intrusion into LAN',
          url: 'https://ublockorigin.github.io/uAssets/filters/lan-block.txt',
          defaultOn: false
        }
      ]
    },
    {
      id: 'malware',
      title: 'Malware protect & Security',
      open: false,
      lists: [
        {
          id: 'urlhaus-1',
          name: 'Online Malicious URL Blocklist (URLHaus)',
          url: 'https://malware-filter.gitlab.io/urlhaus-filter/urlhaus-filter-vivaldi-online.txt',
          defaultOn: true
        },
        {
          id: 'curben-phishing',
          name: 'Phishing URL Blocklist',
          url: 'https://malware-filter.gitlab.io/phishing-filter/phishing-filter.txt',
          defaultOn: true
        },
        {
          id: 'curben-pup',
          name: 'PUP Domains Blocklist',
          url: 'https://curben.gitlab.io/malware-filter/pup-filter.txt',
          defaultOn: true
        }
      ]
    },
    {
      id: 'multipurpose',
      title: 'Multipurpose',
      open: false,
      lists: [
        {
          id: 'plowe-0',
          name: "Peter Lowe's Ad and tracking server list",
          url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=1&mimetype=plaintext',
          defaultOn: true
        },
        {
          id: 'hagezi-light',
          name: 'HaGeZi – Light (recommended ads/trackers)',
          url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/light.txt',
          defaultOn: true
        },
        {
          id: 'hagezi-multi',
          name: 'HaGeZi – Multi (pro / heavy list)',
          url: 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/multi.txt',
          defaultOn: false
        }
      ]
    },
    {
      id: 'cookies',
      title: 'Cookie Notices',
      open: false,
      lists: [
        {
          id: 'easylist-cookies',
          name: 'EasyList – Cookie Notices',
          url: 'https://ublockorigin.github.io/uAssetsCDN/thirdparties/easylist-cookies.txt',
          defaultOn: true
        },
        {
          id: 'ublock-cookies',
          name: 'uBlock filters – Cookie Notices',
          url: 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/refs/heads/master/filters/annoyances-cookies.txt',
          defaultOn: true
        },
        {
          id: 'fanboy-cookiemonster',
          name: 'Fanboy – Cookie Monster',
          url: 'https://secure.fanboy.co.nz/fanboy-cookiemonster_ubo.txt',
          defaultOn: true
        }
      ]
    },
    {
      id: 'social',
      title: 'Social Widgets',
      open: false,
      lists: [
        {
          id: 'fanboy-social',
          name: 'EasyList – Social Widgets',
          url: 'https://easylist.to/easylist/fanboy-social.txt',
          defaultOn: true
        },
        {
          id: 'adguard-social',
          name: 'AdGuard – Social Media',
          url: 'https://filters.adtidy.org/extension/ublock/filters/4.txt',
          defaultOn: true
        },
        {
          id: 'fanboy-antifacebook',
          name: 'Fanboy – Anti-Facebook',
          url: 'https://secure.fanboy.co.nz/fanboy-antifacebook.txt',
          defaultOn: false
        }
      ]
    },
    {
      id: 'annoyances',
      title: 'Annoyances',
      open: false,
      lists: [
        {
          id: 'ublock-annoyances',
          name: 'uBlock filters – Annoyances',
          url: 'https://ublockorigin.github.io/uAssets/filters/annoyances.txt',
          defaultOn: true
        },
        {
          id: 'ublock-annoyances-others',
          name: 'uBlock filters – Other Annoyances',
          url: 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/refs/heads/master/filters/annoyances-others.txt',
          defaultOn: true
        },
        {
          id: 'adguard-annoyances',
          name: 'AdGuard – Annoyances',
          url: 'https://filters.adtidy.org/extension/ublock/filters/14.txt',
          defaultOn: true
        },
        {
          id: 'adguard-popup-overlays',
          name: 'AdGuard – Popup Overlays',
          url: 'https://filters.adtidy.org/extension/ublock/filters/19.txt',
          defaultOn: true
        },
        {
          id: 'adguard-mobile-app-banners',
          name: 'AdGuard – Mobile App Banners',
          url: 'https://filters.adtidy.org/extension/ublock/filters/20.txt',
          defaultOn: true
        },
        {
          id: 'adguard-other-annoyances',
          name: 'AdGuard – Other Annoyances',
          url: 'https://filters.adtidy.org/extension/ublock/filters/21.txt',
          defaultOn: true
        },
        {
          id: 'adguard-widgets',
          name: 'AdGuard – Widgets',
          url: 'https://filters.adtidy.org/extension/ublock/filters/22.txt',
          defaultOn: true
        },
        {
          id: 'easylist-notifications',
          name: 'EasyList – Notifications',
          url: 'https://ublockorigin.github.io/uAssetsCDN/thirdparties/easylist-notifications.txt',
          defaultOn: true
        },
        {
          id: 'easylist-newsletters',
          name: 'EasyList – Newsletters',
          url: 'https://ublockorigin.github.io/uAssetsCDN/thirdparties/easylist-newsletters.txt',
          defaultOn: true
        },
        {
          id: 'fanboy-annoyance',
          name: 'Fanboy – Annoyance',
          url: 'https://secure.fanboy.co.nz/fanboy-annoyance.txt',
          defaultOn: true
        }
      ]
    },
    {
      id: 'regions',
      title: 'Regions & Languages',
      open: false,
      lists: [
        {
          id: 'DEU-0',
          name: 'EasyList Germany (de / ch / at)',
          url: 'https://easylist.to/easylistgermany/easylistgermany.txt',
          defaultOn: false
        },
        {
          id: 'CHN-0',
          name: 'AdGuard Chinese (中文)',
          url: 'https://filters.adtidy.org/extension/ublock/filters/224.txt',
          defaultOn: false
        }
      ]
    }
  ];

  root.UBO_FILTER_CATALOG = UBO_FILTER_CATALOG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
