param(
    [Parameter(Mandatory)] [string] $Version,
    [Parameter(Mandatory)] [string] $AppExe,
    [Parameter(Mandatory)] [string] $Destination,
    [switch] $TestInstall
)

$ErrorActionPreference = 'Stop'
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
    throw "Invalid MSI version: $Version"
}

$wixBin = if ($env:WIX) {
    Join-Path $env:WIX 'bin'
} else {
    Split-Path -Parent (Get-Command candle.exe -ErrorAction Stop).Source
}

$source = Join-Path $PSScriptRoot 'game-setup.wxs'
$icon = (Resolve-Path (Join-Path $PSScriptRoot '../apps/studio/src-tauri/icons/icon.ico')).Path
$exe = (Resolve-Path $AppExe).Path
$output = New-Item -ItemType Directory -Force -Path $Destination
$work = Join-Path ([IO.Path]::GetTempPath()) ('gamesetup-msi-' + [Guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null

function Run-Msi([string] $Action, [string] $Package) {
    $log = Join-Path $work ('msiexec-' + [Guid]::NewGuid() + '.log')
    $arguments = "$Action `"$Package`" /qn /norestart /L*v `"$log`""
    $proc = Start-Process -FilePath "$env:SystemRoot/System32/msiexec.exe" -ArgumentList $arguments -Wait -PassThru
    if ($proc.ExitCode -ne 0) {
        if (Test-Path $log) { Get-Content $log -Tail 120 }
        throw "msiexec $Action failed with exit code $($proc.ExitCode)"
    }
}

try {
    $msiPath = Join-Path $output.FullName "Game-Setup-$Version-Windows-x64.msi"
    $wixObj = Join-Path $work "game-setup-$Version.wixobj"
    $defines = @("-dProductVersion=$Version", "-dAppExe=$exe", "-dAppIcon=$icon")

    & (Join-Path $wixBin 'candle.exe') -nologo -arch x64 @defines -out $wixObj $source
    if ($LASTEXITCODE -ne 0) { throw "candle.exe failed: $LASTEXITCODE" }

    & (Join-Path $wixBin 'light.exe') -nologo -spdb -ext WixUIExtension -out $msiPath $wixObj
    if ($LASTEXITCODE -ne 0) { throw "light.exe failed: $LASTEXITCODE" }

    Write-Host "Built per-user MSI: $msiPath"

    if ($TestInstall) {
        Run-Msi '/i' $msiPath
        $installedExe = Join-Path $env:LOCALAPPDATA 'GameSetupApp/Game-Setup.exe'
        $shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'Game Setup.lnk'
        if (!(Test-Path $installedExe)) { throw "MSI install succeeded but executable missing at $installedExe" }
        if (!(Test-Path $shortcut)) { throw "MSI install succeeded but Start Menu shortcut missing at $shortcut" }
        Write-Host "Verified per-user MSI install & Start Menu shortcut cleanly!"
        Run-Msi '/x' $msiPath
        if (Test-Path $installedExe) { throw "MSI uninstall left executable behind at $installedExe" }
        Write-Host "Verified per-user MSI uninstall cleanly!"
    }
} finally {
    if (Test-Path $work) { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
}
