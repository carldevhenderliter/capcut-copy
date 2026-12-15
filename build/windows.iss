[Setup]
AppId=carldevhenderliter.CapCutCopy
AppName=CapCut Copy
AppVersion={#AppVersion}
AppPublisher=carldevhenderliter
AppPublisherURL=https://github.com/carldevhenderliter/capcut-copy
DefaultDirName={localappdata}\Programs\CapCut Copy
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
WizardStyle=modern
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\resources\icon.ico
OutputDir=..\release
OutputBaseFilename=CapCut-Copy-{#AppVersion}-windows-x64-setup
Compression=zip/fast
SolidCompression=no

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\release\unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\CapCut Copy"; Filename: "{app}\CapCut Copy.exe"; IconFilename: "{app}\resources\icon.ico"
Name: "{userdesktop}\CapCut Copy"; Filename: "{app}\CapCut Copy.exe"; IconFilename: "{app}\resources\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\CapCut Copy.exe"; Description: "Launch CapCut Copy"; Flags: nowait postinstall skipifsilent
