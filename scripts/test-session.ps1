# Windows PowerShell 5.1 provides the .NET Framework Windows Runtime projection.
# Run on a clean Windows desktop, with no other playback or full-screen windows.
param([string]$Helper = (Join-Path $PSScriptRoot '..\release\win-unpacked\resources\NibbleMedia.exe'))
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -ne 'Desktop') { throw 'Run with powershell.exe (Windows PowerShell 5.1).' }

function Assert-ProbeState([string]$Expected) {
    # Allow for a previous sample in the pipe and for Windows to publish the change.
    for ($i = 0; $i -lt 8; $i++) {
        $line = $probe.StandardOutput.ReadLineAsync()
        if (-not $line.Wait(4000)) { throw 'Timed out waiting for a media sample.' }
        if ($null -eq $line.Result) { throw 'The media helper stopped unexpectedly.' }
        if ($line.Result -ceq $Expected) {
            Write-Host "Windows video session $($controls.PlaybackStatus) -> $Expected"
            return
        }
    }
    throw "Expected $Expected during $($controls.PlaybackStatus), got '$($line.Result)'."
}

# Publish a synthetic video through the system transport controls. No source,
# codec, sound device, video file, browser, or network connection is needed.
$player = [Windows.Media.Playback.MediaPlayer, Windows.Media.Playback, ContentType=WindowsRuntime]::new()
try {
    $player.CommandManager.IsEnabled = $false
    $controls = $player.SystemMediaTransportControls
    $controls.IsPlayEnabled = $true
    $controls.IsPauseEnabled = $true
    $controls.IsStopEnabled = $true
    $controls.IsEnabled = $true
    $controls.DisplayUpdater.Type = [Windows.Media.MediaPlaybackType, Windows.Media, ContentType=WindowsRuntime]::Video
    $controls.DisplayUpdater.VideoProperties.Title = 'Nibble playback test'
    $controls.DisplayUpdater.Update()
    $controls.PlaybackStatus = [Windows.Media.MediaPlaybackStatus, Windows.Media, ContentType=WindowsRuntime]::Stopped

    # Keep a single instance running to exercise changes to an existing session.
    $probe = [Diagnostics.Process]::new()
    try {
        $probe.StartInfo.FileName = (Resolve-Path -LiteralPath $Helper).Path
        $probe.StartInfo.UseShellExecute = $false
        $probe.StartInfo.CreateNoWindow = $true
        $probe.StartInfo.RedirectStandardInput = $true
        $probe.StartInfo.RedirectStandardOutput = $true
        if (-not $probe.Start()) { throw 'Could not start the media helper.' }
        try {
            Assert-ProbeState 'idle'
            $controls.PlaybackStatus = 'Playing'
            Assert-ProbeState 'playing'
            $controls.PlaybackStatus = 'Paused'
            Assert-ProbeState 'idle'
            $controls.PlaybackStatus = 'Playing'
            Assert-ProbeState 'playing'
            $controls.PlaybackStatus = 'Stopped'
            Assert-ProbeState 'idle'
        } finally {
            $probe.StandardInput.Close()
            if (-not $probe.WaitForExit(5000)) { $probe.Kill() }
        }
    } finally {
        $probe.Dispose()
    }
} finally {
    $player.Dispose()
}
