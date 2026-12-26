# Builds the Windows setup program with Inno Setup from the unpacked app
# that electron-builder writes to release\win-unpacked (npm run dist runs both).
param(
  [string]$Version = ""
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $Version) {
  $Version = (Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
}

$unpacked = Join-Path $root "release\win-unpacked"
if (-not (Test-Path (Join-Path $unpacked "Signal DX Logbook.exe"))) {
  throw "release\win-unpacked\Signal DX Logbook.exe not found. Run electron-builder --win --dir first."
}

$candidates = @(
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "${env:LocalAppData}\Programs\Inno Setup 6\ISCC.exe",
  "${env:ProgramFiles}\Inno Setup 6\ISCC.exe"
)
$iscc = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
  $cmd = Get-Command ISCC.exe -ErrorAction SilentlyContinue
  if ($cmd) { $iscc = $cmd.Source }
}
if (-not $iscc) {
  throw "Inno Setup compiler (ISCC.exe) not found. Install with: winget install --id JRSoftware.InnoSetup -e"
}

$script = Join-Path $root "installer\SignalDxLogger.iss"
Write-Host "Compiling Signal DX Logbook $Version with $iscc" -ForegroundColor Green
& $iscc "/DMyAppVersion=$Version" "/DSourceDir=$unpacked" $script
if ($LASTEXITCODE -ne 0) { throw "ISCC failed ($LASTEXITCODE)" }

$setup = Join-Path $root "release\SignalDX-Logbook-Setup-$Version.exe"
if (-not (Test-Path $setup)) { throw "Expected installer not found: $setup" }
Copy-Item -LiteralPath $setup -Destination (Join-Path $root "release\SignalDX-Logbook-Setup.exe") -Force
Copy-Item -LiteralPath $setup -Destination (Join-Path $root "release\SignalDX-Logger-Setup.exe") -Force
Write-Host "Built $setup" -ForegroundColor Green
