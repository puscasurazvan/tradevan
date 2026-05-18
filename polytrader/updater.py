"""In-app updater — checks GitHub for a newer TradeVan build and installs it.

The repo is private, so this uses a read-only GitHub token the user pastes
once. It is stored locally in STATE_DIR/settings.json and is NEVER baked into
the distributed .exe.

Self-install works only in the frozen .exe: it downloads the new build, then
a tiny batch script swaps the running file and relaunches.
"""
import json
import os
import re
import subprocess
import sys
import threading
from pathlib import Path

import httpx

from . import config

REPO = "puscasurazvan/tradevan"
SETTINGS_PATH = config.STATE_DIR / "settings.json"
_LATEST = f"https://api.github.com/repos/{REPO}/releases/latest"


# --- settings (the GitHub token) ------------------------------------------

def load_settings() -> dict:
    if SETTINGS_PATH.exists():
        try:
            return json.loads(SETTINGS_PATH.read_text())
        except (json.JSONDecodeError, OSError):
            pass
    return {}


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
    SETTINGS_PATH.write_text(json.dumps(settings, indent=2))


# --- helpers ---------------------------------------------------------------

def _build_number(text) -> int | None:
    """Extract the integer build number from a label like 'build #123'."""
    m = re.search(r"#(\d+)", str(text or ""))
    return int(m.group(1)) if m else None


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
    """Compare the running build to the latest release."""
    current = _build_number(config.VERSION)
    info = {
        "current_build": current,
        "current_label": config.VERSION,
        "latest_build": None,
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
            latest = _build_number(resp.json().get("name"))
        info["latest_build"] = latest
        info["update_available"] = bool(current and latest and latest > current)
    except Exception as e:
        info["error"] = str(e)
    return info


def install() -> dict:
    """Download the latest .exe, swap it in, and relaunch. Frozen build only."""
    if not getattr(sys, "frozen", False):
        raise RuntimeError("Updates apply to the installed app, not the dev server.")
    token = get_token()
    if not token:
        raise RuntimeError("No GitHub token set — add one first.")

    with _client(token) as client:
        release = client.get(_LATEST)
        release.raise_for_status()
        assets = release.json().get("assets", [])
        asset = next((a for a in assets if a["name"].lower().endswith(".exe")), None)
        if not asset:
            raise RuntimeError("The latest release has no .exe asset.")
        binary = client.get(asset["url"], headers={"Accept": "application/octet-stream"})
        binary.raise_for_status()

    exe = os.path.abspath(sys.executable)
    folder = os.path.dirname(exe)
    new_exe = os.path.join(folder, "TradeVan.new.exe")
    with open(new_exe, "wb") as f:
        f.write(binary.content)

    # a batch script that waits for this process to exit, swaps the file,
    # relaunches, then deletes itself.
    bat = os.path.join(folder, "_tradevan_update.bat")
    with open(bat, "w") as f:
        f.write(
            "@echo off\r\n"
            ":retry\r\n"
            'move /y "TradeVan.new.exe" "TradeVan.exe" >nul 2>&1\r\n'
            'if exist "TradeVan.new.exe" (\r\n'
            "  timeout /t 1 /nobreak >nul\r\n"
            "  goto retry\r\n"
            ")\r\n"
            'start "" "TradeVan.exe"\r\n'
            'del "%~f0"\r\n'
        )
    subprocess.Popen(["cmd", "/c", bat], cwd=folder, creationflags=0x08000000)

    # exit shortly so the HTTP response flushes and the .exe file unlocks
    threading.Timer(1.2, lambda: os._exit(0)).start()
    return {"ok": True}
