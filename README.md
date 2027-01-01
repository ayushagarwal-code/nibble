# Nibble

[![Release](https://img.shields.io/github/v/release/ayushagarwal-code/nibble)](https://github.com/ayushagarwal-code/nibble/releases/latest)
[![Windows release](https://github.com/ayushagarwal-code/nibble/actions/workflows/release.yml/badge.svg)](https://github.com/ayushagarwal-code/nibble/actions/workflows/release.yml)
[![MIT license](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

🐾 Eight tiny desktop pets with an appetite for clutter. Pick a buddy, give them a name and feed them unwanted files to help them grow. Changed your mind? You’ve got 10 seconds to **Undo**.

![nibble Demo](1798805432560.gif)

**[Download Nibble for Windows x64 (.exe)](https://github.com/ayushagarwal-code/nibble/releases/latest/download/Nibble-windows.exe)** · [SHA-256 checksum](https://github.com/ayushagarwal-code/nibble/releases/latest/download/Nibble-windows.exe.sha256) · [All releases](https://github.com/ayushagarwal-code/nibble/releases)

Run `Nibble-windows.exe`, then open **Nibble** from the Start menu. Windows may show **Unknown Publisher**. GitHub signs the [build record](docs/windows.md#verify-the-download) so you can verify the download. Nibble checks for new releases automatically. You choose when to download and install them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/nibble-dark.png">
  <img src="docs/nibble.png" alt="Mochi, a ginger cat, waiting for a snack in a pixel meadow">
</picture>

## Meet the pets

![Mochi the cat, Clover the bunny, Maple the bear, Biscuit the puppy, Ember the fox, Bao the panda, Pebble the penguin and Pip the frog](docs/pets.png)

Open **My pets** to choose a companion. Tap the pencil on any pet to give them a name up to 20 characters long, including emoji. **Surprise me** suggests names. Customizing one pet leaves the others’ names, outfits and progress alone.

## Try it without moving files

[Download the source](https://github.com/ayushagarwal-code/nibble/archive/refs/heads/main.zip), unzip it and open `ui/index.html` in a modern browser. Drag a sample icon to the pet, tap it, or use **Give snack**. Real drops in the browser only count files. The page never reads the contents or changes the files.

For a single offline HTML file, run `npm run demo` with Node.js 22.12 or newer. Open `dist/Nibble.html`. No dependency install is needed for this command.

## Run the desktop app from source

Use Node.js 24 LTS and npm. The first launch downloads Electron.

```sh
git clone https://github.com/ayushagarwal-code/nibble.git
cd nibble
npm ci
npm start
```

- **Float on desktop** hides the meadow. Click the floating pet to return, or right-click for Undo and Quit. Drag the small grip to move it. Settings includes corner placement and always-on-top controls.
- **My pets** switches companions. Each has its own name, coat, accessory, meals and time together. Tap the age badge for growth milestones. Resetting belly size keeps all progress.
- **Dress up** previews a look before saving it. Sound is optional and off by default. Nibble respects reduced motion.
- **Settings → Dark mode** brings out the crescent moon and fireflies. Turn on **Sunset meadow** for twilight. Your theme stays the same when you reopen Nibble.
- **Settings → Start with Windows** is on by default in the Windows installer. When you sign in, just the floating pet appears. Turn it off here or in Windows Startup Apps.
- **Settings → Hide during videos and full screen** is on by default in the Windows installer. Your floating pet steps away while a video plays or a window fills the screen. It comes back a second or two after both end. Undo stays available during a countdown. Some browsers report music and video the same way, so browser audio can also hide the pet. [How detection works](docs/windows.md#automatic-hiding).
- Closing the meadow keeps the pet running. Use Settings → Quit Nibble to exit.

## Before feeding a real file

Try a disposable copy first. Drop 1–20 ordinary local files on the pet or meadow. Dropping starts a countdown immediately. **Choose Undo within 10 seconds** to keep the whole batch in place. Otherwise Nibble moves the files to your system Trash or Recycle Bin. Wait for a batch to finish or undo it before dropping more files. Once moving begins, use the operating system’s Trash or Recycle Bin to recover a file. Recovery depends on the volume, OS settings and retention policy. Keep your usual backups.

Folders, symbolic links, special files and unsupported paths are rejected. Nibble checks each file again before the OS call, skips changes and reports partial failures. The OS takes a path, so the check and move cannot be atomic. Avoid network drives, removable media and folders that other programs are changing. There is no permanent-delete fallback.

## Privacy and updates

Nibble stores pet progress and preferences in the current user’s app data folder. It keeps a separate previous snapshot and refuses to overwrite unknown newer formats. It never saves a meal history of file names, paths or contents. The operating system maintains its own Trash records.

On Windows, an **Update** button appears by your pet when a newer stable installer is available. Click it to download from GitHub or choose **Remind me tomorrow**. Nibble checks GitHub on startup and daily. To turn that off or check manually, open **Settings**. The request includes no pet details, file information or device identifier. GitHub receives standard connection information, including your IP address.

If you have 0.1.2 or earlier, install this version manually once to receive notifications. To upgrade, choose **Settings → Quit Nibble** and run the new installer under the same Windows account. You can install over the old version. Your pets and settings live in `%APPDATA%\Nibble`. Back up this folder while Nibble is closed before upgrading. See the [Windows guide](docs/windows.md) for signing, upgrades and recovery.

## Build and test

| Command | What it checks or produces |
| --- | --- |
| `npm test` | State, profile migration, file handling, Windows startup, automatic hiding, asset access, release checks and update policy |
| `npm run test:demo` | Builds the standalone page and runs Chromium interactions, touch, reduced motion and layout checks |
| `npm run smoke` | Runs both Electron windows on headless Linux and checks update notifications, dark mode, prompt-free drops and Undo with an isolated profile and simulated Trash |
| `npm run package` | Unpacked desktop application for the current system |
| `npm run dist:win` | Windows x64 per-user NSIS installer, unsigned by default. Requires [Windows build tools](docs/windows.md#local-builds) |

The browser test defaults to `/usr/bin/chromium`. Set `CHROME_BIN` to another installed Chromium or Chrome executable. The CJS tests use disposable fixtures. No automated test in the repository moves your files to the system Trash.

This is an early Electron implementation. The desktop interaction and native Trash have been exercised on Linux. X11 or XWayland provides the most reliable placement and pinning. Check the [verification notes](docs/verification.md) for platform limitations.

## Origins and licensing

An independent project inspired by the public [PetMyBin demo](https://x.com/a1x45h/status/2137856857595330860) and [product description](https://petmybin.com/). All pet sprites, scenery, sounds and application code here were created independently. No affiliation with the original product.

The original code and artwork use the [MIT license](LICENSE). The bundled [Fredoka](ui/assets/fredoka-OFL.txt) and [Nunito](ui/assets/nunito-OFL.txt) fonts use the SIL Open Font License. Dependencies keep their respective licenses.
