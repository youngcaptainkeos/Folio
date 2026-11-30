#ifndef FolioVersion
  #define FolioVersion "1.3.44"
#endif

[Setup]
AppId=io.folioreader.Folio
AppName=Folio
AppVersion={#FolioVersion}
DefaultDirName={localappdata}\Programs\Folio
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
UninstallDisplayIcon={app}\Folio.exe
OutputDir=..\dist
OutputBaseFilename=Folio_{#FolioVersion}_Windows_Setup

[Files]
Source: "..\dist\Folio\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Folio"; Filename: "{app}\Folio.exe"; WorkingDir: "{app}"

[Run]
Filename: "{app}\Folio.exe"; Description: "Launch Folio"; Flags: nowait postinstall skipifsilent
