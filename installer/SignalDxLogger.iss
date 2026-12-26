; Signal DX Logbook — Inno Setup script
; Built by scripts\build-installer.ps1 from release\win-unpacked (electron-builder --win --dir).

#ifndef MyAppVersion
  #define MyAppVersion "1.2.7"
#endif
#ifndef SourceDir
  #define SourceDir "..\release\win-unpacked"
#endif

#define MyAppName "Signal DX Logbook"
#define MyAppPublisher "SchmitForge Digital"
#define MyAppURL "https://schmitforge.com"
#define MyAppExeName "Signal DX Logger.exe"
#define MyAppUserModelId "com.signaldx.logger"
; Stable uninstall identity — do not change once released.
#define MyAppId "{{7D1F4A92-6B3E-4C85-9A07-2E5B8C1D4F60}"

[Setup]
AppId={#MyAppId}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={code:DefaultLoggerDir}
DefaultGroupName={#MyAppName}
AllowNoIcons=yes
OutputDir=..\release
OutputBaseFilename=SignalDX-Logbook-Setup-{#MyAppVersion}
SetupIconFile=..\electron\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
DisableProgramGroupPage=yes
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: checkedonce

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; AppUserModelID: "{#MyAppUserModelId}"
Name: "{group}\Uninstall {#MyAppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; AppUserModelID: "{#MyAppUserModelId}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent

[Code]
const
  // The uninstall key written by this installer. Never treat it as an old install.
  OwnUninstallKey = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{7D1F4A92-6B3E-4C85-9A07-2E5B8C1D4F60}_is1';
  UninstallRoot = 'Software\Microsoft\Windows\CurrentVersion\Uninstall';

var
  // An earlier NSIS-built copy of the logger, if one is installed.
  OldFound: Boolean;
  OldRoot: Integer;
  OldKey: String;
  OldDir: String;

function FolderOf(Command: String): String;
var
  Path: String;
  Quote: Integer;
begin
  Path := Trim(Command);
  if (Length(Path) > 0) and (Path[1] = '"') then
  begin
    Path := Copy(Path, 2, Length(Path) - 1);
    Quote := Pos('"', Path);
    if Quote > 0 then Path := Copy(Path, 1, Quote - 1);
  end;
  Result := RemoveBackslashUnlessRoot(ExtractFilePath(Path));
end;

procedure FindOldInstall(Root: Integer);
var
  Keys: TArrayOfString;
  I: Integer;
  Name, Command, KeyPath: String;
begin
  if OldFound then Exit;
  if not RegGetSubkeyNames(Root, UninstallRoot, Keys) then Exit;
  for I := 0 to GetArrayLength(Keys) - 1 do
  begin
    KeyPath := UninstallRoot + '\' + Keys[I];
    if (UninstallRoot + '\' + Keys[I]) = OwnUninstallKey then Continue;
    if RegQueryStringValue(Root, KeyPath, 'DisplayName', Name) and ((Pos('Signal DX Logger', Name) = 1) or (Pos('Signal DX Logbook', Name) = 1)) then
    begin
      if RegQueryStringValue(Root, KeyPath, 'UninstallString', Command) then
      begin
        OldFound := True;
        OldRoot := Root;
        OldKey := KeyPath;
        OldDir := FolderOf(Command);
        Exit;
      end;
    end;
  end;
end;

function InitializeSetup(): Boolean;
begin
  FindOldInstall(HKLM);
  FindOldInstall(HKCU);
  Result := True;
end;

procedure InitializeWizard();
begin
  if WizardSilent then Exit;
  if OldFound and (OldRoot = HKLM) then
    MsgBox('This computer already has Signal DX Logbook installed for all users. On the next page, choose "Install for anyone who uses this computer" so the update replaces that copy.', mbInformation, MB_OK);
end;

function DefaultLoggerDir(Param: String): String;
begin
  if OldFound and (OldDir <> '') then
    Result := OldDir
  else
    Result := ExpandConstant('{autopf}\Signal DX Logbook');
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  // Upgrading the earlier copy in place: remove its old uninstall entry and
  // uninstaller so Add/Remove Programs shows one logger. The taskbar pin
  // belongs to the same folder and exe path, so it stays.
  if (CurStep = ssPostInstall) and OldFound and SameText(ExpandConstant('{app}'), OldDir) then
  begin
    RegDeleteKeyIncludingSubkeys(OldRoot, OldKey);
    DeleteFile(OldDir + '\Uninstall Signal DX Logger.exe');
  end;
end;
