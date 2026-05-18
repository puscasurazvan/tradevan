# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec — bundles TradeVan into a single Windows .exe."""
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
    a.binaries,
    a.datas,
    [],
    name='TradeVan',
    icon='tradevan.ico',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
