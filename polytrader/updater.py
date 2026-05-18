"""In-app updater — checks GitHub for a newer TradeVan build and installs it.

The repo is private, so the updater needs a GitHub token to read releases.
CI bakes a token into the build (the UPDATER_TOKEN secret); this MUST be a
fine-grained, READ-ONLY token scoped to this repo — it is extractable from
the distributed .exe, and a read-only token cannot tamper with a release.
A user can also paste their own token (stored in STATE_DIR/settings.json),
which takes precedence over the baked one.

Self-install works only in the frozen .exe: it downloads the new installer,
verifies it against the release's published SHA-256, then runs it. Inno Setup
closes this app, upgrades the files in place, and relaunches TradeVan.
"""
import hashlib
import os
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from urllib.parse import urlparse

import httpx

from . import config
from .state import read_json, write_json

REPO = "puscasurazvan/tradevan"
SETTINGS_PATH = config.STATE_DIR / "settings.json"
_LATEST = f"https://api.github.com/repos/{REPO}/releases/latest"
# only these hosts may serve an update asset — the GitHub release API
_ASSET_HOSTS = {"api.github.com"}


# --- settings (the GitHub token) ------------------------------------------

def load_settings() -> dict:
    data = read_json(SETTINGS_PATH, {})
    return data if isinstance(data, dict) else {}


def get_token() -> str:
    """The GitHub token, in priority order:
    1. a token the user saved in the app (settings.json)
    2. the TRADEVAN_TOKEN environment variable
    3. a token baked into the build by CI (from the UPDATER_TOKEN secret)
    """
    saved = (load_settings().get("github_token") or "").strip()
    if saved:
        return saved
    env = (os.environ.get("TRADEVAN_TOKEN") or "").strip()
    if env:
        return env
    try:
        return (Path(__file__).resolve().parent / "UPDATE_TOKEN").read_text().strip()
    except Exception:
        return ""


def set_token(token: str) -> None:
    settings = load_settings()
    settings["github_token"] = (token or "").strip()
    write_json(SETTINGS_PATH, settings)


# --- helpers ---------------------------------------------------------------

def _version_tuple(text) -> tuple[int, int] | None:
    """(major, minor) from a label like 'v0.8' or '0.8'; None if unparseable.

    Comparing these tuples is the whole update test: 1.0 > 0.99, 0.10 > 0.9.
    """
    m = re.search(r"(\d+)\.(\d+)", str(text or ""))
    return (int(m.group(1)), int(m.group(2))) if m else None


def _version_label(text) -> str | None:
    """The bare version label, e.g. 'v0.8', pulled out of a release title."""
    m = re.search(r"v?\d+\.\d+", str(text or ""))
    return m.group(0) if m else None


def _client(token: str) -> httpx.Client:
    # httpx strips the Authorization header on cross-origin redirects,
    # so the GitHub -> S3 asset redirect downloads cleanly.
    return httpx.Client(
        timeout=60.0,
        follow_redirects=True,
        headers={
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "TradeVan-Updater",
        },
    )


# --- public API ------------------------------------------------------------

def check() -> dict:
    """Compare the running version to the latest release."""
    current = _version_tuple(config.VERSION)
    info = {
        "current_label": config.VERSION,
        "latest_label": None,
        "update_available": False,
        "has_token": bool(get_token()),
        "frozen": bool(getattr(sys, "frozen", False)),
        "error": None,
    }
    token = get_token()
    if not token:
        return info
    try:
        with _client(token) as client:
            resp = client.get(_LATEST)
            resp.raise_for_status()
            name = resp.json().get("name")
        info["latest_label"] = _version_label(name)
        latest = _version_tuple(name)
        info["update_available"] = bool(current and latest and latest > current)
    except Exception as e:
        info["error"] = str(e)
    return info


def _sha256(path) -> str:
    """SHA-256 of a file, streamed so a large installer isn't held in memory."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            digest.update(chunk)
    return digest.hexdigest()


def install() -> dict:
    """Download the latest installer, verify it, and run it. Frozen build only.

    Integrity: the release ships a `.sha256` checksum asset; the download is
    hashed and compared before anything is executed. install() refuses to run
    a binary it could not verify — a release with no checksum, or a checksum
    mismatch, aborts the update instead of silently executing.

    The Inno Setup installer then closes this app, upgrades the files in
    place, and relaunches TradeVan via its [Run] section.
    """
    if not getattr(sys, "frozen", False):
        raise RuntimeError("Updates apply to the installed app, not the dev server.")
    token = get_token()
    if not token:
        raise RuntimeError("No GitHub token set — add one first.")

    with _client(token) as client:
        release = client.get(_LATEST)
        release.raise_for_status()
        assets = release.json().get("assets", [])
        installer = next((a for a in assets
                          if a["name"].lower().endswith(".exe")), None)
        checksum = next((a for a in assets
                         if a["name"].lower().endswith(".sha256")), None)
        if not installer:
            raise RuntimeError("The latest release has no installer asset.")
        if not checksum:
            raise RuntimeError("This release has no checksum to verify against "
                               "— update manually from the releases page.")
        # the API hands us asset URLs; never follow one off GitHub
        for asset in (installer, checksum):
            if urlparse(asset["url"]).hostname not in _ASSET_HOSTS:
                raise RuntimeError("Refusing an update asset from an "
                                   "unexpected host.")
        binary = client.get(installer["url"],
                            headers={"Accept": "application/octet-stream"})
        binary.raise_for_status()
        sums = client.get(checksum["url"],
                          headers={"Accept": "application/octet-stream"})
        sums.raise_for_status()

    expected = sums.text.strip().split()[0].lower()

    # write into a private, unpredictable directory (mkdtemp → 0700) so no
    # other local process can swap the file between writing it and running it
    workdir = tempfile.mkdtemp(prefix="tradevan-update-")
    setup = os.path.join(workdir, "TradeVan-Setup.exe")
    with open(setup, "wb") as f:
        f.write(binary.content)

    actual = _sha256(setup)
    if actual != expected:
        try:
            os.remove(setup)
        except OSError:
            pass
        raise RuntimeError("Update failed its integrity check — the download "
                            "did not match the published checksum.")

    # run the installer with NO visible UI — /VERYSILENT hides even the
    # progress window, so an update just looks like the app restarting.
    # It closes this app (CloseApplications), swaps the files, and
    # relaunches TradeVan from its [Run] postinstall entry.
    subprocess.Popen(
        [setup, "/VERYSILENT", "/SUPPRESSMSGBOXES", "/CLOSEAPPLICATIONS", "/NORESTART"],
        creationflags=0x08000000,
    )

    # exit shortly so the HTTP response flushes and the files unlock
    threading.Timer(1.2, lambda: os._exit(0)).start()
    return {"ok": True}
