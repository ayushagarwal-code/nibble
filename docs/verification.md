# Verification notes

## What the reference establishes

The [creator’s post](https://x.com/a1x45h/status/2137856857595330860) shows a pet responding to files and growing. The [product page](https://petmybin.com/) describes a floating desktop companion, appearance changes, system Trash and a way to undo a meal. These observations say nothing about the implementation of file recovery. No paid executable, source, recording or artwork was used to build Nibble.

Nibble uses original pixel characters and a canvas meadow. It accepts regular files only. Each valid drop starts a 10-second countdown with an Undo button. After the move, recovery belongs to the operating system. The browser demo can exercise the interactions without access to a native file API.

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

## Candidate v0.1.2 safety changes

- Real-file drops optionally ask before starting the existing 10-second Undo countdown, without exposing paths to the interface. Practice meals remain non-destructive.
- File validation checks the directory chain and rejects symbolic-link or junction ancestors and ambiguous path aliases. Conventional macOS system aliases are resolved to their expected /private locations before checking. The path-based system Trash call is still not atomic with the checks.
- New tests use disposable files and simulated Trash. Native CI exercises both windows; the optional walkthrough captures the actual interface, not a real system Trash operation.
