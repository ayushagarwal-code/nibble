# Nibble

🐾 Three tiny desktop pets with an appetite for clutter. Feed unwanted files to Mochi, Clover, or Maple and watch them grow. Changed your mind? You’ve got 10 seconds to **Undo**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/nibble-dark.png">
  <img src="docs/nibble.png" alt="Mochi, a ginger cat, waiting for a snack in a pixel meadow">
</picture>

## Try it without moving files

[Download the source](https://github.com/ayushagarwal-code/nibble/archive/refs/heads/main.zip), unzip it and open `ui/index.html` in a modern browser. Drag a sample icon to the pet, tap it, or use **Give snack**. Real drops in the browser only count files. The page never reads the contents or changes the files.

For a single offline HTML file, run `npm run demo` with Node.js 22.12 or newer. Open `dist/Nibble.html`. No dependency install is needed for this command.

## Run the desktop app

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
- Closing the meadow keeps the pet running. Use Settings → Quit Nibble to exit.

## Before feeding a real file

Try a disposable copy first. Drop 1–20 ordinary local files on the pet or meadow. By default dropping starts a countdown immediately. Turn on **Ask before moving files** in Settings to require an explicit **Feed** or **Cancel** choice before that countdown begins. This works in both the meadow and floating pet. Recovering from an unreadable or missing primary profile using its previous snapshot automatically turns this protection on. **Choose Undo within 10 seconds** to keep the whole batch in place. Otherwise Nibble moves the files to your system Trash or Recycle Bin. Wait for a batch to finish or undo it before dropping more files. Once moving begins, use the operating system’s Trash or Recycle Bin to recover a file. Recovery depends on the volume, OS settings and retention policy. Keep your usual backups.

Folders, symbolic links, linked or junction folders, special files and unsupported paths are rejected. Nibble checks the parent folders and each file again before the OS call, skips changes and reports partial failures. Standard macOS system aliases such as /tmp are accepted only when they resolve to their expected /private path. The OS takes a path, so the check and move cannot be atomic. Avoid network drives, removable media and folders that other programs are changing. There is no permanent-delete fallback.

## Privacy and updates

Nibble stores pet progress and preferences in the current user’s app data folder. It keeps a separate previous snapshot and refuses to overwrite unknown newer formats. It never saves a meal history of file names, paths or contents. The operating system maintains its own Trash records.

The browser demo and development builds work offline after setup. Trusted Windows releases can check GitHub Releases manually or on launch if you opt in. They ask before downloading and restarting. The test build uses a local development signature and cannot receive production updates. See the [Windows guide](docs/windows.md) for signing, upgrades and recovery.

## Build and test

| Command | What it checks or produces |
| --- | --- |
| `npm test` | State, profile migration, file handling, Windows startup, asset access and update policy |
| `npm run test:demo` | Builds the standalone page and runs Chromium interactions, touch, reduced motion and layout checks |
| `npm run smoke` | Runs both Electron windows on headless Linux and checks dark mode, prompt-free drops and Undo with an isolated profile and simulated Trash |
| `npm run package` | Unpacked desktop application for the current system |
| `npm run dist:win` | Windows x64 per-user NSIS installer, unsigned by default |

The browser test defaults to `/usr/bin/chromium`. Set `CHROME_BIN` to another installed Chromium or Chrome executable. The CJS tests use disposable fixtures. No automated test in the repository moves your files to the system Trash.

This is an early Electron implementation. The desktop interaction and native Trash have been exercised on Linux. X11 or XWayland provides the most reliable placement and pinning. Check the [verification notes](docs/verification.md) for platform limitations.

## Origins and licensing

An independent project inspired by the public [PetMyBin demo](https://x.com/a1x45h/status/2137856857595330860) and [product description](https://petmybin.com/). All pet sprites, scenery, sounds and application code here were created independently. No affiliation with the original product.

The original code and artwork use the [MIT license](LICENSE). The bundled [Fredoka](ui/assets/fredoka-OFL.txt) and [Nunito](ui/assets/nunito-OFL.txt) fonts use the SIL Open Font License. Dependencies keep their respective licenses.
