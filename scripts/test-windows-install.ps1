# Run on a clean Windows runner. Branch checks use a synthetic baseline.
# Release checks supply the historical version and the exact candidate EXE.
param(
    [ValidatePattern('^\d+\.\d+\.\d+$')]
    [string]$PreviousVersion = '0.0.1',
    [string]$InstallerPath
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Run the installer checks on Windows.' }

$root = Split-Path $PSScriptRoot
$package = Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json
$baseline = Join-Path $root "release/Nibble-Setup-$PreviousVersion-x64-unsigned.exe"
if (-not $InstallerPath) {
    $InstallerPath = Join-Path $root "release/Nibble-Setup-$($package.version)-x64-unsigned.exe"
}
foreach ($installer in $baseline, $InstallerPath) {
    if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { throw "Missing installer $installer" }
}
$profileDir = Join-Path $env:APPDATA 'Nibble'
$profilePath = Join-Path $profileDir 'profile.json'
$backup = Join-Path $profileDir 'profile.previous.json'
$programs = Join-Path $env:LOCALAPPDATA 'Programs'
$installDirs = @((Join-Path $programs $package.name), (Join-Path $programs $package.productName))

function Get-NibbleLoginCommand {
    [Microsoft.Win32.Registry]::GetValue(
        'HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run', 'Nibble', $null)
}

if ((Test-Path $profileDir) -or (Test-Path $installDirs) -contains $true -or
    $null -ne (Get-NibbleLoginCommand)) {
    throw 'This check needs a clean Windows user without a Nibble installation or profile.'
}

# Both Electron windows have the same title. Inspect visible top-level windows
# of this process in logical pixels so the test also works on scaled desktops.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class NibbleWindows {
    private delegate bool Visit(IntPtr hwnd, IntPtr arg);
    private struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit callback, IntPtr arg);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int id);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);

    public bool Pet, Meadow;
    public string Details = "";
    public NibbleWindows(int processId) {
        EnumWindows((hwnd, arg) => {
            GetWindowThreadProcessId(hwnd, out int owner);
            if (owner != processId || !GetClientRect(hwnd, out Rect r)) return true;
            bool visible = IsWindowVisible(hwnd);
            Details += $" {r.Right}x{r.Bottom}@{GetDpiForWindow(hwnd)}dpi visible={visible}";
            if (!visible) return true;
            double scale = GetDpiForWindow(hwnd) / 96.0;
            if (scale <= 0) return true;
            double width = r.Right / scale, height = r.Bottom / scale;
            if (Math.Abs(width - 204) <= 4 && Math.Abs(height - 214) <= 4) Pet = true;
            if (width >= 400 && height >= 500) Meadow = true;
            return true;
        }, IntPtr.Zero);
    }
}
'@

function Wait-NibbleWindow([Diagnostics.Process]$App, [switch]$Startup) {
    # Wait for a stable view, not just the first window that happens to load.
    $samples = 0
    for ($i = 0; $i -lt 200; $i++) {
        if ($App.HasExited) { throw 'Nibble quit unexpectedly.' }
        $visible = [NibbleWindows]::new($App.Id)
        if ($Startup -and $visible.Meadow) { throw 'Sign-in opened the meadow.' }
        $ready = if ($Startup) { $visible.Pet } else { $visible.Meadow }
        if ($ready -and (Test-Path $profilePath)) { $samples++ } else { $samples = 0 }
        if ($samples -ge 10) { return }
        Start-Sleep -Milliseconds 100
    }
    throw "Timed out waiting for Nibble windows (startup=$Startup).$($visible.Details)"
}

function Invoke-NibbleSetup([string]$Path) {
    $process = Start-Process -FilePath $Path -ArgumentList '/S' -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Setup failed: $Path ($($process.ExitCode))" }
}

function Assert-NibbleProgress($Before, $After) {
    foreach ($key in 'active', 'sunset', 'sound', 'pin', 'corner', 'checkOnLaunch') {
        if ($After.$key -cne $Before.$key) { throw "Upgrade changed the $key preference." }
    }
    for ($i = 0; $i -lt $Before.herd.Count; $i++) {
        $old = $Before.herd[$i]
        $new = $After.herd[$i]
        foreach ($key in 'name', 'files', 'belly', 'wear', 'coat') {
            if ($new.$key -cne $old.$key) { throw "Upgrade changed $key for pet $i." }
        }
        if ($new.seconds -lt $old.seconds) { throw "Upgrade lost time for pet $i." }
    }
}

foreach ($target in $PreviousVersion, $package.version) {
    $upgrade = $target -eq $package.version
    $schema = switch ($target) {
        '0.1.0' { 1 }
        '0.1.1' { 2 }
        '0.1.2' { 3 }
        default { 4 }
    }
    $setup = if ($upgrade) { $InstallerPath } else { $baseline }
    Invoke-NibbleSetup $setup
    $installed = @($installDirs | ForEach-Object { Join-Path $_ 'Nibble.exe' } | Where-Object { Test-Path $_ })
    if ($installed.Count -ne 1) { throw 'Missing or ambiguous Nibble executable.' }
    $exe = $installed[0]
    $actual = (Get-Item $exe).VersionInfo.ProductVersion
    if (([version]$actual).ToString(3) -ne $target) { throw "Unexpected installed version $actual" }
    $command = Get-NibbleLoginCommand
    if ($schema -eq 1) {
        if ($null -ne $command) { throw 'Unexpected sign-in item in v0.1.0.' }
    } elseif ($command -cne ('"{0}" --startup' -f $exe)) {
        throw "Incorrect sign-in command: $command"
    }

    if ($upgrade) {
        if ((Get-FileHash $profilePath).Hash -ne $saved -or (Get-FileHash $backup).Hash -ne $savedBackup) {
            throw 'Upgrade changed user data before launch.'
        }
        $app = Start-Process -FilePath $exe -ArgumentList '--startup' -PassThru
    } else {
        $app = Start-Process -FilePath $exe -PassThru
    }
    try {
        Wait-NibbleWindow $app -Startup:$upgrade
        $state = Get-Content -Raw $profilePath | ConvertFrom-Json
        $expectedPets = if ($schema -lt 4) { 3 } else { 8 }
        if ($state.data.herd.Count -ne $expectedPets) { throw "Expected $expectedPets pets." }
        if ($schema -eq 4) {
            if ($state.data.updateNotices -isnot [bool] -or -not $state.data.updateNotices -or $state.data.remindAfter -ne 0) {
                throw 'Expected automatic update notifications and no active reminder.'
            }
            if (($state.data.herd[3..7].name -join ',') -cne 'Biscuit,Ember,Bao,Pebble,Pip') {
                throw 'Missing new pets.'
            }
        }
        if ($state.version -ne $schema) { throw "Expected a v$schema profile for $target." }
        if ($schema -eq 1) {
            if ($state.data.PSObject.Properties['dark']) { throw 'Unexpected dark mode in v1.' }
        } else {
            $expectedDark = $upgrade -and $PreviousVersion -in @('0.1.1', '0.1.2')
            if ($state.data.dark -isnot [bool] -or $state.data.dark -ne $expectedDark) {
                throw 'Unexpected dark mode setting.'
            }
        }
        if ($schema -lt 3) {
            if ($state.data.PSObject.Properties['autoHideVideo']) { throw 'Unexpected legacy auto-hide setting.' }
        } elseif ($state.data.autoHideVideo -isnot [bool] -or -not $state.data.autoHideVideo) {
            throw 'Expected video auto-hide enabled by default.'
        }
        if ($upgrade) {
            Assert-NibbleProgress $original $state.data
            & (Join-Path $PSScriptRoot 'test-media.ps1') -PetProcessId $app.Id
            # The installed app must reopen the meadow in the running instance.
            $second = Start-Process -FilePath $exe -PassThru
            try {
                Wait-NibbleWindow $app
                if (-not $second.WaitForExit(10000)) { throw 'A second instance stayed open.' }
            } finally {
                if (-not $second.HasExited) { $second.Kill($true) }
            }
        }
    } finally {
        if (-not $app.HasExited) { $app.Kill($true); $app.WaitForExit() }
    }
    if (-not $upgrade) {
        # Only the synthetic baseline needs its profile converted to v1.
        if ($target -eq '0.0.1') {
            $state.version = 1
            $state.data.herd = @($state.data.herd[0..2])
            $state.data.PSObject.Properties.Remove('updateNotices')
            $state.data.PSObject.Properties.Remove('remindAfter')
            $state.data.PSObject.Properties.Remove('dark')
            $state.data.PSObject.Properties.Remove('autoHideVideo')
        } elseif ($schema -ge 2) {
            $state.data.dark = $true
        }
        $original = $state.data
        $original.active = 1
        $original.sunset = $true
        $original.sound = $true
        $original.pin = $false
        $original.corner = 'top-left'
        for ($i = 0; $i -lt 3; $i++) {
            $pet = $original.herd[$i]
            $pet.name = @('Pip', 'Luna', 'Miso')[$i]
            $pet.files = @(17, 8, 31)[$i]
            $pet.seconds = @(1234, 555, 4200)[$i]
            $pet.belly = $i
            $pet.wear = @('Bow', 'Crown', 'Bell')[$i]
            $pet.coat = @('Storm', 'Lilac', 'Honey')[$i]
        }
        $state | ConvertTo-Json -Depth 8 | Set-Content $profilePath -Encoding utf8NoBOM
        $saved = (Get-FileHash $profilePath).Hash
        $savedBackup = (Get-FileHash $backup).Hash
    }
}

# Reopen a personalized new pet and verify the notification opt-out survives.
$state = Get-Content -Raw $profilePath | ConvertFrom-Json
$state.data.active = 7
$state.data.herd[7].name = 'Chai 🐸'
$state.data.herd[7].files = 27
$state.data.herd[7].wear = 'Beanie'
$state.data.herd[7].coat = 'Rose'
$state.data.updateNotices = $false
$state | ConvertTo-Json -Depth 8 | Set-Content $profilePath -Encoding utf8NoBOM
$app = Start-Process -FilePath $exe -ArgumentList '--startup' -PassThru
try {
    Wait-NibbleWindow $app -Startup
    $reopened = Get-Content -Raw $profilePath | ConvertFrom-Json
    Assert-NibbleProgress $state.data $reopened.data
    if ($reopened.data.updateNotices) { throw 'Automatic checks were re-enabled after restart.' }
    Write-Host 'Passed eight-pet upgrade, custom name, new outfit and notification preference checks.'
} finally {
    if (-not $app.HasExited) { $app.Kill($true); $app.WaitForExit() }
}

if ((Get-NibbleLoginCommand) -cne $command) { throw 'Launching Nibble changed the sign-in command.' }
if ($env:GITHUB_ACTIONS -eq 'true') {
    $electron = Join-Path $root 'node_modules/.bin/electron.cmd'
    & $electron (Join-Path $PSScriptRoot 'check-windows-startup.cjs') $exe
    if ($LASTEXITCODE -ne 0) { throw 'Windows startup switch check failed.' }
}

$primaryHash = (Get-FileHash $profilePath).Hash
$backupHash = (Get-FileHash $backup).Hash
Invoke-NibbleSetup (Join-Path (Split-Path $exe) 'Uninstall Nibble.exe')
if ((Test-Path $exe) -or $null -ne (Get-NibbleLoginCommand)) {
    throw 'Uninstall left the executable or sign-in command behind.'
}
if ((Get-FileHash $profilePath).Hash -ne $primaryHash -or (Get-FileHash $backup).Hash -ne $backupHash) {
    throw 'Uninstall changed the saved profile or backup.'
}
Write-Host 'Passed Windows upgrade, profile migration, sign-in, manual launch and uninstall checks.'
