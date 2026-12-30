# Build the x64 media probe with the Windows SDK and a static C++ runtime.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path -LiteralPath $vswhere)) {
    throw 'Install Visual Studio Build Tools with Desktop development with C++ and the Windows SDK.'
}
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'The Visual Studio x64 C++ toolchain was not found.' }
$output = Join-Path $PSScriptRoot '..\dist\native'
New-Item -ItemType Directory -Force -Path $output | Out-Null
$previous = $env:NIBBLE_VCVARS
Push-Location $output
try {
    $env:NIBBLE_VCVARS = Join-Path $vs 'VC\Auxiliary\Build\vcvars64.bat'
    $compile = 'cl.exe /nologo /std:c++20 /EHsc /O2 /MT /W4 /utf-8 /DUNICODE /D_UNICODE /FoNibbleMedia.obj /FeNibbleMedia.exe ..\..\native\windows-media.cpp /link /MACHINE:X64 windowsapp.lib user32.lib dwmapi.lib'
    & $env:ComSpec /d /c ('call "%NIBBLE_VCVARS%" >nul && ' + $compile)
    if ($LASTEXITCODE -ne 0) { throw 'NibbleMedia.exe build failed.' }
} finally {
    $env:NIBBLE_VCVARS = $previous
    Pop-Location
}
