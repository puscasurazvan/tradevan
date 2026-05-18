# TradeVan — installer + DLL crash fix

## Problem
Onefile `.exe` extracts the Python runtime to `%TEMP%\_MEI…` on every launch.
Interrupted extraction → `Failed to load Python DLL python312.dll`. Recurring.

## Plan
- [x] desktop.spec → onedir build (COLLECT) — runtime as real files, no temp extraction
- [x] installer.iss → Inno Setup, per-user install to %LOCALAPPDATA%\Programs\TradeVan, shortcuts
- [x] CI workflow → build onedir, run ISCC, publish TradeVan-Setup.exe as the release
- [x] updater.py → download + run TradeVan-Setup.exe silently (Inno swaps files & relaunches)

## Review
- Release asset is now `TradeVan-Setup.exe` (installer), not a bare `.exe`.
- Onedir kills the `_MEI…\python312.dll` crash: no per-launch temp extraction.
- Per-user install (`PrivilegesRequired=lowest`) → no UAC prompt on install
  or on silent self-update.
- Updater dropped the `.bat` file-swap; Inno's `/SILENT /CLOSEAPPLICATIONS`
  closes the app, upgrades in place, and `[Run]` relaunches it.
- `sys._MEIPASS` still resolves bundled `dist/` + `polytrader/VERSION` under
  onedir (`_internal/`), so app.py / config.py / updater paths are unchanged.
