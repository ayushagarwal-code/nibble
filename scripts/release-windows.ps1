# Run on a Windows signing host, from a clean checkout with npm ci completed.
# The private key stays with the Windows certificate provider.
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9a-fA-F]{40}$')]
    [string]$Thumbprint
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$oldMode = $env:NIBBLE_SIGNING
$oldPublisher = $env:NIBBLE_PUBLISHER
$oldId = $env:NIBBLE_CERT_SHA1
Push-Location (Join-Path $PSScriptRoot '..')
try {
    $cert = Get-Item -LiteralPath "Cert:\CurrentUser\My\$Thumbprint"
    if (-not $cert.HasPrivateKey -or -not $cert.Verify() -or $cert.Subject -notlike 'CN=*') {
        throw 'A trusted code signing certificate with its key provider is required.'
    }
    if ($cert.Subject -eq $cert.Issuer) { throw 'Self-signed certificates are for tests only.' }
    $env:NIBBLE_SIGNING = 'release'
    $env:NIBBLE_CERT_SHA1 = $cert.Thumbprint
    $env:NIBBLE_PUBLISHER = $cert.Subject
    $version = (Get-Content -Raw package.json | ConvertFrom-Json).version
    $installer = "release/Nibble-Setup-$version-x64.exe"
    foreach ($artifact in @($installer, "$installer.blockmap", 'release/latest.yml')) {
        if (Test-Path -LiteralPath $artifact) { throw "Use a clean release directory. Found $artifact" }
    }
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
    npm.cmd run dist:win
    if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
    foreach ($file in @($installer, 'release/win-unpacked/Nibble.exe', 'release/win-unpacked/resources/elevate.exe', 'release/win-unpacked/resources/NibbleMedia.exe')) {
        $sig = Get-AuthenticodeSignature -LiteralPath $file
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Thumbprint -ne $Thumbprint -or -not $sig.TimeStamperCertificate) {
            throw "Trusted, timestamped Authenticode signature required for $file"
        }
    }
    foreach ($file in @("$installer.blockmap", 'release/latest.yml', 'release/win-unpacked/resources/app-update.yml')) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing update asset $file" }
    }
    Get-FileHash -Algorithm SHA256 -LiteralPath $installer
    Write-Output 'Verified local build. Run the upgrade rehearsal before publishing a release.'
} finally {
    $env:NIBBLE_SIGNING = $oldMode
    $env:NIBBLE_CERT_SHA1 = $oldId
    $env:NIBBLE_PUBLISHER = $oldPublisher
    Pop-Location
}
