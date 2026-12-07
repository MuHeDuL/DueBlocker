#!/usr/bin/env python3
import json
import shutil
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
FIREFOX_DIR = ROOT / "firefox"
FIREFOX_STORE_DIR = ROOT / "firefox-store"
CHROMIUM_DIR = ROOT / "chromium"
SAFARI_DIR = ROOT / "safari"
PACKAGES_DIR = ROOT / "packages"

STORE_SKIP_TOP_DIRS = {"bpc"}
STORE_SKIP_REL_FILES = {
    "scripts/bpc-paywall.js",
    "shared/userscript-engine.js",
}


def copy_src_tree(target_dir: Path, *, store_safe: bool = False) -> None:
    if target_dir.exists():
        shutil.rmtree(target_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    for item in SRC.iterdir():
        if item.name == "manifest.base.json":
            continue
        if store_safe and item.is_dir() and item.name in STORE_SKIP_TOP_DIRS:
            continue
        dest = target_dir / item.name
        if item.is_dir():
            def ignore_fn(directory: str, names: list[str]) -> set[str]:
                if not store_safe:
                    return set()
                ignored: set[str] = set()
                rel_dir = Path(directory).relative_to(SRC).as_posix()
                for name in names:
                    rel_file = f"{rel_dir}/{name}" if rel_dir != "." else name
                    if rel_file in STORE_SKIP_REL_FILES:
                        ignored.add(name)
                return ignored

            shutil.copytree(item, dest, ignore=ignore_fn)
        else:
            if store_safe and item.name in STORE_SKIP_REL_FILES:
                continue
            shutil.copy2(item, dest)


def zip_directory(source_dir: Path, archive_path: Path) -> None:
    if archive_path.exists():
        archive_path.unlink()
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(source_dir.rglob("*")):
            if file_path.is_file():
                rel = file_path.relative_to(source_dir).as_posix()
                zf.write(file_path, rel)


def build() -> None:
    PACKAGES_DIR.mkdir(parents=True, exist_ok=True)

    base_manifest = json.loads((SRC / "manifest.base.json").read_text(encoding="utf-8"))

    # 1. Firefox / Gecko unpacked build (firefox/; signed XPI kept as dueblocker-signed.xpi)
    copy_src_tree(FIREFOX_DIR)
    ff_manifest = dict(base_manifest)
    ff_perms = list(base_manifest.get("permissions", []))
    for extra_perm in ("webRequest", "webRequestBlocking"):
        if extra_perm not in ff_perms:
            ff_perms.append(extra_perm)
    ff_manifest["permissions"] = ff_perms
    ff_manifest["background"] = {
        "scripts": [
            "shared/config.js",
            "shared/threat-feeds.js",
            "shared/threat-intel.js",
            "shared/learning-engine.js",
            "shared/filter-engine.js",
            "shared/userscript-engine.js",
            "bpc/sites.js",
            "background.js",
            "bpc/background.js",
        ]
    }
    ff_manifest["browser_specific_settings"] = {
        "gecko": {
            "id": "dueblocker@muhedul.dev",
            "strict_min_version": "140.0",
            "data_collection_permissions": {
                "required": ["none"]
            }
        },
        "gecko_android": {
            "strict_min_version": "142.0"
        }
    }
    (FIREFOX_DIR / "manifest.json").write_text(
        json.dumps(ff_manifest, indent=2) + "\n", encoding="utf-8"
    )
    unsigned_xpi_path = PACKAGES_DIR / "dueblocker.xpi"
    if unsigned_xpi_path.exists():
        unsigned_xpi_path.unlink()

    # 2. Chromium build (chromium/ + packages/dueblocker-chromium.zip)
    copy_src_tree(CHROMIUM_DIR)
    cr_manifest = dict(base_manifest)
    cr_manifest["background"] = {
        "service_worker": "background.js"
    }
    (CHROMIUM_DIR / "manifest.json").write_text(
        json.dumps(cr_manifest, indent=2) + "\n", encoding="utf-8"
    )
    cr_zip_path = PACKAGES_DIR / "dueblocker-chromium.zip"
    zip_directory(CHROMIUM_DIR, cr_zip_path)

    # 3. Safari build (safari/ + packages/dueblocker-safari.zip)
    copy_src_tree(SAFARI_DIR)
    sf_manifest = dict(base_manifest)
    sf_manifest["background"] = {
        "scripts": [
            "shared/config.js",
            "shared/threat-feeds.js",
            "shared/threat-intel.js",
            "shared/learning-engine.js",
            "shared/filter-engine.js",
            "shared/userscript-engine.js",
            "bpc/sites.js",
            "background.js",
            "bpc/background.js",
        ],
        "persistent": False
    }
    (SAFARI_DIR / "manifest.json").write_text(
        json.dumps(sf_manifest, indent=2) + "\n", encoding="utf-8"
    )
    sf_zip_path = PACKAGES_DIR / "dueblocker-safari.zip"
    zip_directory(SAFARI_DIR, sf_zip_path)

    # 4. Firefox AMO Store Edition (firefox-store/ + packages/dueblocker-firefox-store.xpi)
    # Strips BPC paywall module & remote userScripts to comply with Mozilla AMO Listed review policies
    # while keeping full GitHub/self-hosted builds (firefox/, chromium/, safari/) unchanged.
    copy_src_tree(FIREFOX_STORE_DIR, store_safe=True)
    store_options_html = FIREFOX_STORE_DIR / "options" / "options.html"
    if store_options_html.exists():
        html_text = store_options_html.read_text(encoding="utf-8")
        html_text = html_text.replace('  <script src="../shared/userscript-engine.js"></script>\n', '')
        store_options_html.write_text(html_text, encoding="utf-8")

    store_bg_js = FIREFOX_STORE_DIR / "background.js"
    if store_bg_js.exists():
        bg_text = store_bg_js.read_text(encoding="utf-8")
        for strip_line in (
            "    if (!globalThis.WBlockUserscripts) importScripts('shared/userscript-engine.js');\n",
            "    if (!globalThis.defaultSites) importScripts('bpc/sites.js');\n",
            "    importScripts('bpc/background.js');\n",
        ):
            bg_text = bg_text.replace(strip_line, "")
        store_bg_js.write_text(bg_text, encoding="utf-8")

    ff_store_manifest = dict(base_manifest)
    ff_store_manifest["version"] = f"{base_manifest['version']}.100"
    ff_store_manifest["description"] = (
        "Privacy & security shield: 30k offline DNR rules, Search Guard checkmarks, "
        "Live Logger & YouTube/FB/Spotify/Telegram cleaner."
    )
    ff_store_manifest["homepage_url"] = "https://github.com/MuHeDuL/DueBlocker"
    ff_store_manifest.pop("optional_permissions", None)
    ff_store_manifest["permissions"] = ff_perms
    ff_store_manifest["content_scripts"] = [
        cs for cs in base_manifest.get("content_scripts", [])
        if "scripts/bpc-paywall.js" not in cs.get("js", [])
    ]
    ff_store_manifest["background"] = {
        "scripts": [
            "shared/config.js",
            "shared/threat-feeds.js",
            "shared/threat-intel.js",
            "shared/learning-engine.js",
            "shared/filter-engine.js",
            "background.js",
        ]
    }
    ff_store_manifest["browser_specific_settings"] = {
        "gecko": {
            "id": "dueblocker-store@muhedul.dev",
            "strict_min_version": "140.0",
            "data_collection_permissions": {
                "required": ["none"]
            }
        },
        "gecko_android": {
            "strict_min_version": "142.0"
        }
    }
    (FIREFOX_STORE_DIR / "manifest.json").write_text(
        json.dumps(ff_store_manifest, indent=2) + "\n", encoding="utf-8"
    )
    ff_store_xpi_path = PACKAGES_DIR / "dueblocker-firefox-store.xpi"
    zip_directory(FIREFOX_STORE_DIR, ff_store_xpi_path)

    # Clean legacy dist/ folder if present
    legacy_dist = ROOT / "dist"
    if legacy_dist.exists():
        shutil.rmtree(legacy_dist)

    print(f"Built Firefox unpacked:      {FIREFOX_DIR}")
    print(f"Built Firefox Storedir:      {FIREFOX_STORE_DIR}")
    print(f"Built Firefox Store XPI:     {ff_store_xpi_path}")
    print(f"Built Chromium unpacked:     {CHROMIUM_DIR}")
    print(f"Built Chromium ZIP:          {cr_zip_path}")
    print(f"Built Safari unpacked:       {SAFARI_DIR}")
    print(f"Built Safari ZIP:            {sf_zip_path}")


if __name__ == "__main__":
    build()
