; Inno Setup script — wraps the PyInstaller onedir build into a Windows
; installer. Per-user install (no admin / UAC prompt). The CI passes the
; build number via:  ISCC /DAppVersion=<n> installer.iss
#ifndef AppVersion
  #define AppVersion "dev"
#endif

[Setup]
AppId={{A7E4C9F2-3B6D-4E81-9C2A-1F5D8B0E7A34}
AppName=TradeVan
AppVersion={#AppVersion}
AppPublisher=TradeVan
DefaultDirName={localappdata}\Programs\TradeVan
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir=installer_out
OutputBaseFilename=TradeVan-Setup
SetupIconFile=tradevan.ico
UninstallDisplayIcon={app}\TradeVan.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
; on update, close the running app so its files can be replaced
CloseApplications=yes
RestartApplications=no

[Files]
Source: "dist\TradeVan\*"; DestDir: "{app}"; \
  Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{autoprograms}\TradeVan"; Filename: "{app}\TradeVan.exe"
Name: "{autodesktop}\TradeVan"; Filename: "{app}\TradeVan.exe"

[Run]
; runs after install — relaunches the app (incl. after a silent self-update)
Filename: "{app}\TradeVan.exe"; Description: "Launch TradeVan"; \
  Flags: nowait postinstall
