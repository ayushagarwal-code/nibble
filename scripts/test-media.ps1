# Exercise the real foreground-window check on a disposable Windows desktop.
# No media service, network connection or video decoder is required.
param([int]$PetProcessId = 0)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Run the media checks on Windows.' }
$helper = Join-Path (Split-Path $PSScriptRoot) 'dist/native/NibbleMedia.exe'
if (-not (Test-Path -LiteralPath $helper -PathType Leaf)) { throw "Missing $helper" }
Add-Type -AssemblyName System.Windows.Forms

function Get-NibbleMediaState([switch]$Stream) {
    $probe = [Diagnostics.Process]::new()
    try {
        $probe.StartInfo.FileName = $helper
        if (-not $Stream) { $probe.StartInfo.Arguments = '--once' }
        # Opening a console would take focus away from the test window.
        $probe.StartInfo.UseShellExecute = $false
        $probe.StartInfo.CreateNoWindow = $true
        $probe.StartInfo.RedirectStandardInput = $Stream.IsPresent
        $probe.StartInfo.RedirectStandardOutput = $true
        if (-not $probe.Start()) { throw 'Could not start the media helper.' }
        try {
            if ($Stream) {
                # Electron closes this pipe when the setting is turned off or the app quits.
                $first = $probe.StandardOutput.ReadLineAsync()
                if (-not $first.Wait(5000)) { throw 'Media helper never sent a state.' }
                if ($probe.HasExited) { throw 'Media helper did not keep polling.' }
                $probe.StandardInput.Close()
            }
            if (-not $probe.WaitForExit(5000)) { throw 'Media helper timed out.' }
            if ($probe.ExitCode -ne 0) { throw "Media helper exited with $($probe.ExitCode)." }
            if ($Stream) { return $first.Result }
            return $probe.StandardOutput.ReadToEnd().Trim()
        } finally {
            if (-not $probe.HasExited) { $probe.Kill() }
        }
    } finally {
        $probe.Dispose()
    }
}

function Assert-NibbleMediaState([string]$Expected) {
    # Allow time for Windows to update activation and the DWM frame bounds.
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        $form.Activate()
        [Windows.Forms.Application]::DoEvents()
        Start-Sleep -Milliseconds 100
        $state = Get-NibbleMediaState
        if ($state -ceq $Expected) {
            Write-Host "Media helper reported $state at $($form.Bounds)."
            return
        }
    }
    throw "Expected $Expected, got '$state' at $($form.Bounds). Focused=$($form.ContainsFocus)"
}

function Assert-PetVisibility([bool]$Expected) {
    if (-not $PetProcessId) { return }
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        [Windows.Forms.Application]::DoEvents()
        $windows = [NibbleWindows]::new($PetProcessId)
        if ($windows.Meadow) { throw 'Playback unexpectedly opened the meadow.' }
        if ($windows.Pet -eq $Expected) {
            Write-Host "Installed floating pet visible=$Expected."
            return
        }
        Start-Sleep -Milliseconds 100
    }
    throw "Expected floating pet visible=$Expected.$($windows.Details)"
}

$screen = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$small = [Drawing.Rectangle]::new($screen.Left + 24, $screen.Top + 24, 320, 180)
$form = [Windows.Forms.Form]::new()
try {
    $form.Text = 'Nibble fullscreen test'
    $form.StartPosition = 'Manual'
    $form.FormBorderStyle = 'None'
    $form.BackColor = [Drawing.Color]::MidnightBlue
    $form.TopMost = $true
    $form.Bounds = $small
    $form.Show()
    Assert-NibbleMediaState 'idle'
    $form.Bounds = $screen
    Assert-NibbleMediaState 'fullscreen'
    Assert-PetVisibility $false
    $form.Bounds = $small
    Assert-NibbleMediaState 'idle'
    Assert-PetVisibility $true
    if ((Get-NibbleMediaState -Stream) -cne 'idle') { throw 'Incorrect streamed state.' }
    Write-Host 'Media helper started polling and stopped when the input pipe closed.'
} finally {
    $form.Dispose()
}
