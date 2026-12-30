# Windows builds and upgrades

Nibble uses an x64 Electron payload and a per-user NSIS installer. Keep the product name `Nibble`, package name `nibble-desktop`, application ID `io.github.ayushagarwal-code.nibble`, install scope and user data path stable. Review changes to any of them as migrations.

## Verify the download

Download `Nibble-windows.exe` and `Nibble-windows.exe.sha256` from [GitHub Releases](https://github.com/ayushagarwal-code/nibble/releases/latest). Compare the hash against the checksum and check the signed build record with a recent [GitHub CLI](https://cli.github.com/).

```powershell
Get-FileHash .\Nibble-windows.exe -Algorithm SHA256
Get-Content .\Nibble-windows.exe.sha256
gh attestation verify .\Nibble-windows.exe --repo ayushagarwal-code/nibble --signer-workflow ayushagarwal-code/nibble/.github/workflows/release.yml
```

The attestation ties the file to its repository, workflow and source commit. Windows uses a separate Authenticode certificate to identify publishers. The current installer has no such certificate and may show **Unknown Publisher**. Download and install upgrades manually under the same Windows account.

## Update notifications

Starting with 0.1.3, the Windows app checks the public GitHub Releases API at startup and every 24 hours. An unsuccessful check retries after an hour. A button appears in the meadow and on the floating pet only when a newer stable version has a Windows installer. The badge yields to Undo during a pending meal. **Remind me tomorrow** hides it for 24 hours, including across restarts.

In **Settings** you can disable automatic checks, see your installed version or select **Check now**. Automatic checks send no pet information, file names or device ID. GitHub receives standard HTTP connection data. The browser demo and unpackaged development builds do not check for releases.

**Download for Windows** opens the matching installer on this repository in your browser. Quit Nibble before running the download. The current public app cannot silently run a downloaded executable. Installation and restart remain manual until a trusted Windows signing certificate is available.

## Starting with Windows

The installer enables **Start with Windows** for the current user. At sign-in Nibble starts with just the floating pet. Click it or open Nibble from Start to see the meadow. This runs in your interactive desktop session with your regular permissions. No administrator access is required.

You can switch this off under **Settings → Start with Windows** or in Windows **Settings → Apps → Startup**. An in-place upgrade keeps that choice. Uninstalling removes the sign-in command without deleting pet progress. Development runs never register a login item.

## Automatic hiding

In the installed Windows app, **Settings → Hide during videos and full screen** controls the floating pet. You can always open the meadow from the Start menu. Turning the switch off stops the local helper and brings the pet back. The setting is on by default. A pending file drop keeps Undo accessible.

Once a second, Nibble checks whether the active window covers its monitor or Windows reports an active video session. Pausing or stopping playback brings the pet back after a brief delay if you have also left full screen. A full-screen game or presentation hides the pet too. A player that does not register with Windows can only be detected in full screen. Some browsers classify video as music, so browser audio can trigger the same behavior.

The helper uses playback state, media type, the source app identifier when needed, and window geometry. It never reads URLs or titles, captures the screen, or sends playback data anywhere. If detection fails, the pet returns automatically.

## Local builds

Use a Windows x64 build machine with Node.js 24, Visual Studio Build Tools (Desktop development with C++ and a recent Windows SDK), and a clean checkout. Run `npm ci`, `npm test` and `npm run dist:win`. The default output is `release/Nibble-Setup-<version>-x64-unsigned.exe`. The build command never uploads artifacts. For Linux cross-builds, run `./scripts/build-media.ps1` on Windows first, copy `dist/native/NibbleMedia.exe` to the same relative path, and install NSIS and Wine on Linux.

For development signing, set `NIBBLE_SIGNING=test` and point `NIBBLE_TEST_KEYS` to an absolute directory **outside the checkout** containing a disposable code signing certificate (`test.crt`) and key (`test.key`). Use `OSSLSIGNCODE` to select a local osslsigncode executable if needed. Run the same build command. The hook signs each binary with SHA-256 and verifies it against that test certificate. Windows may block this build. Never ask users to install a test root, disable SmartScreen or trust the test key. Keep the installer out of public releases.

## Publish a GitHub-verified installer

Bump the version in `package.json` and the lockfile. Run **Actions → Windows release → Run workflow** on `main`. On Windows the workflow tests the current installer, including an upgrade from the published 0.1.2 installer after checking its SHA-256 hash. A separate job verifies the checksum, signs and verifies the build record, then prepares a draft with the EXE and its checksum. Review the assets and release notes and publish the draft as the latest release. Keep the asset names stable for the README links. The workflow creates no updater feed.

## Prepare a trusted release

1. On a Windows signing host, provision a publicly trusted code-signing certificate through your provider in the current user's Personal certificate store. Keep its private key in the provider's protected device or service. The release script expects a Windows-compatible key provider. See [Microsoft’s signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options).
2. Use a clean release directory. Bump the package version and lockfile together. Run `npm ci` and the application checks. List available certificates with `Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert`.
3. In PowerShell, run `./scripts/release-windows.ps1 -Thumbprint '<certificate thumbprint>'`. The thumbprint selects the certificate. Executables use SHA-256 and an RFC 3161 timestamp. The script requires a trusted certificate, checks the signed files, and leaves the assets on disk. It does not publish anything.
4. Inspect `release/win-unpacked/resources/app-update.yml`. The provider must be GitHub, the repository must be `ayushagarwal-code/nibble`, and the publisher list must contain the full expected certificate subject. Ensure the installer filename and SHA-512 digest match `release/latest.yml`. Rehearse the upgrade below.
5. Prepare a GitHub release tagged `v<version>` using the same source commit. Attach the **production** installer, its matching `.exe.blockmap`, and `latest.yml` from the same build. Publish that release only after reviewing the files. Never replace an existing release with different bits at the same version.

Only Windows publisher-signed production builds enable the in-app installer. In Settings, choose **Check for updates** or enable checking on launch. The app checks the configured repository and expected publisher. Electron Updater verifies the downloaded package hash and Windows signature. A new version needs explicit download and restart approval. Pending file moves or failed profile saves block the install. There is no silent install on exit.

A test build requires a manual install of the first trusted release. A publisher subject change also requires a migration plan. Rehearse certificate renewal before expiration.

## Upgrade rehearsal and recovery

1. Use a disposable Windows account. Install the previous version, customize each existing pet, feed sample files, change the active pet and position, then quit. Copy the entire `%APPDATA%\Nibble` directory to an independent backup.
2. Install the next version over the old version. Verify each name, color, accessory, meal count and time, plus settings, desktop placement and launch behavior. Verify that no test file moved. Use Undo on one disposable file. Drop it again and verify it reaches the Recycle Bin after 10 seconds.
3. Rehearse a signed update, decline both prompts separately, interrupt a download, then complete one upgrade. Confirm that a mismatched publisher is refused. Do this on a controlled release channel with a dedicated test build and repository.
4. If startup reports a damaged profile, quit before investigating. Copy the data directory first. The app can fall back from `profile.json` to `profile.previous.json`. Both contain a format version. Keep both files when backing up. If both are unreadable or from a newer version, use the matching app version or restore a known-good copy while the app is closed.

Nibble 0.1.3 migrates profile versions 1–3 to version 4 on save. Both snapshots gain five pets and the update preferences. The existing pets retain their original positions in the list. Keep a copy of the old snapshots if you plan to downgrade. Older versions cannot read version 4.

Each save writes a temporary file in the same directory, flushes it and renames it. The last valid snapshot is kept separately. Time is saved periodically, so a crash can lose recent seconds. No storage scheme guarantees zero loss. Profile backups do not contain files sent to the Recycle Bin.
