# Verification notes

## What the reference establishes

The [creator’s post](https://x.com/a1x45h/status/2137856857595330860) shows a pet responding to files and growing. The [product page](https://petmybin.com/) describes a floating desktop companion, appearance changes, system Trash and a way to undo a meal. These observations say nothing about the implementation of file recovery. No paid executable, source, recording or artwork was used to build Nibble.

Nibble uses original pixel characters and a canvas meadow. It accepts regular files only. Each valid drop starts a 10-second countdown with an Undo button. After the move, recovery belongs to the operating system. The browser demo can exercise the interactions without access to a native file API.

## Checks for 0.1.3

- Node tests exercise migrations from all three old profile formats, independent progress, custom Unicode names, notification settings and snoozing across restarts. The release tests use a simulated GitHub endpoint and cover missing installers, invalid versions, unexpected URLs, rate limits and network failures.
- The Electron smoke test exercises the floating update button, manual check, snooze, explicit download and opt-out with a simulated release and browser. It verifies that pending meals still show Undo and block downloads.
- The offline Chromium suite checks eight distinct portraits, naming a pet while another is active, emoji limits, keyboard and touch interaction, and keeping a custom name, color and accessory after reload.
- The Windows release workflow checks the previously published installer against its SHA-256 digest, then upgrades to the release candidate. It checks the original companions and settings, the five new pets, customized progress after restarting, video detection, sign-in and removal while retaining both profile snapshots.

## Checks for 0.1.1

- Node tests cover 20-file and invalid batches, duplicate paths, Unicode, cancellation, mutation during the countdown, failed OS moves and independent pet progress. Versioned profile tests cover migration from 0.1.0, reinstall, interrupted replacement, previous-copy recovery and downgrade protection. Update tests use an injected provider.
- A Linux Electron smoke test uses a fresh profile and a simulated Chromium drop on the floating pet. It checks that no dialog appears, that dark mode and Undo reach both windows, and that a second drop in the meadow completes without a click. It uses a simulated Trash.
- In a separate Linux check, a file dropped from Thunar onto the floating pet stayed in place after Undo. A second drop moved it automatically after 10.028 seconds. The private Trash contained the original bytes and path metadata. The pet gained one meal. The meal and dark mode persisted after restart.
- Chromium tests exercise sample dragging, real-file simulation, touch, wardrobe persistence, reduced motion and seven viewport widths. During a drag-and-feed run the median frame interval was 16.7 ms and the 95th percentile was 16.7 ms. This sample is machine-dependent.
- The Windows installer was cross-built on Linux. The packager’s native NSIS uninstaller reader was used when the bundled Wine runtime could not load. The local test signature does not establish Windows publisher trust. A separate unsigned build installed and launched on a GitHub-hosted Windows runner. The saved profile survived a same-version reinstall. SmartScreen reputation, Windows Recycle Bin, signed release-to-release upgrades and the macOS desktop still need platform testing.
- [GitHub Actions](https://github.com/ayushagarwal-code/nibble/actions/workflows/checks.yml) runs the Node suite on Windows, Linux and macOS. The Windows job builds two unsigned versions using the same source. It prepares a v1 profile with a custom name and meal count and checks its hash before migration. It verifies the sign-in command, launches that command to check pet-only visibility, opens the meadow manually, and checks that uninstall removes the startup entry while retaining both snapshots. This simulates sign-in without rebooting Windows.

## Implementation map

- `ui/model.js` owns validated pet state and growth. `ui/sprites.js` paints the characters. `ui/meadow.js` draws the background only on resize or a change of sky. CSS transforms and the Web Animations API drive movement independently.
- `desktop/preload.cjs` handles trusted native drops. File paths stay out of the page API. `desktop/meals.cjs` handles validation, Undo and delayed calls to [Electron’s system Trash API](https://www.electronjs.org/docs/latest/api/shell#shelltrashitempath).
- `desktop/profile.cjs` maintains snapshots. `desktop/updates.cjs` gates Windows updates. `electron-builder.cjs` separates development and production signing.
