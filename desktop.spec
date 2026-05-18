# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec — onedir build of TradeVan.

Onedir (not onefile): the Python runtime ships as real files next to the
.exe, so there is NO per-launch extraction to %TEMP%. That eliminates the
intermittent 'Failed to load Python DLL' crash. The onedir folder is then
wrapped into a Windows installer by installer.iss.
"""
import os
from PyInstaller.utils.hooks import collect_all

# the built React app is bundled and served from inside the exe
datas = [('webapp/dist', 'dist')]
if os.path.exists('polytrader/VERSION'):          # build stamp written by CI
    datas.append(('polytrader/VERSION', 'polytrader'))
if os.path.exists('polytrader/UPDATE_TOKEN'):     # update token baked by CI
    datas.append(('polytrader/UPDATE_TOKEN', 'polytrader'))
binaries = []
hiddenimports = ['polytrader', 'webui', 'webui.app']

# pull in data files / submodules for the trickier dependencies
for pkg in [
    'py_clob_client_v2', 'poly_eip712_structs', 'py_order_utils',
    'eth_account', 'eth_abi', 'eth_utils', 'eth_keys', 'eth_hash',
    'eth_keyfile', 'eth_rlp', 'eth_typing', 'hexbytes', 'rlp',
    'pydantic', 'pydantic_core', 'parsimonious', 'Crypto', 'ckzg',
    'cytoolz', 'flask', 'webview', 'dotenv',
]:
    try:
        d, b, h = collect_all(pkg)
        datas += d
        binaries += b
        hiddenimports += h
    except Exception:
        pass

a = Analysis(
    ['desktop_app.py'],
    pathex=['.'],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=['tkinter', 'pytest'],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,          # onedir: binaries go in COLLECT, not the exe
    name='TradeVan',
    icon='tradevan.ico',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name='TradeVan',               # -> dist/TradeVan/TradeVan.exe + dist/TradeVan/_internal/
)
