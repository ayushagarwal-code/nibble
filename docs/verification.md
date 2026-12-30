# Verification notes

## What the reference establishes

The [creator’s post](https://x.com/a1x45h/status/2137856857595330860) shows a pet responding to files and growing. The [product page](https://petmybin.com/) describes a floating desktop companion, appearance changes, system Trash and a way to undo a meal. These observations say nothing about the implementation of file recovery. No paid executable, source, recording or artwork was used to build Nibble.

Nibble uses original pixel characters and a canvas meadow. It accepts regular files only, requires confirmation and delays the move for 10 seconds. After the move, recovery belongs to the operating system. The browser demo can exercise the interactions without access to a native file API.

## Checks for 0.1.0

- Node tests cover 20-file and invalid batches, duplicate paths, Unicode, cancellation, mutation after confirmation, failed OS moves and independent pet progress. Versioned profile tests cover reinstall, interrupted replacement, previous-copy recovery and downgrade protection. Update tests use an injected provider.
- A Linux Electron smoke test uses a fresh profile and a simulated Chromium drop on the floating pet. It verifies the modal defaults, shared state, Undo, settings dismissal and the disabled development updater. Its dialog and Trash are test doubles.
- In a separate Linux check, a 28-byte fixture stayed in place after Cancel and Undo. After approval it moved into a private system Trash with matching bytes and original-path metadata. A copy was recovered manually. The desktop restore command was unavailable on this host.
- Chromium tests exercise sample dragging, real-file simulation, touch, wardrobe persistence, reduced motion and seven viewport widths. During a drag-and-feed run the median frame interval was 16.7 ms and the 95th percentile was 16.8 ms. This sample is machine-dependent.
- The Windows installer was cross-built on Linux. The packager’s native NSIS uninstaller reader was used when the bundled Wine runtime could not load. The local test signature does not establish Windows publisher trust. A separate unsigned build installed and launched on a GitHub-hosted Windows runner. The saved profile survived a same-version reinstall. SmartScreen reputation, Windows Recycle Bin, signed release-to-release upgrades and the macOS desktop still need platform testing.
- [GitHub Actions](https://github.com/ayushagarwal-code/nibble/actions/workflows/checks.yml) runs the Node suite on Windows, Linux and macOS. The Windows upgrade check builds the same source under two different versions, installs the lower one, changes a pet’s name, then verifies both the file hash and the saved name after installing the current version. It exercises the installer path independently of the release feed.

## Implementation map

- `ui/model.js` owns validated pet state and growth. `ui/sprites.js` paints the characters. `ui/meadow.js` draws the background only on resize or a change of sky. CSS transforms and the Web Animations API drive movement independently.
- `desktop/preload.cjs` handles trusted native drops. File paths stay out of the page API. `desktop/meals.cjs` handles validation, confirmation and delayed calls to [Electron’s system Trash API](https://www.electronjs.org/docs/latest/api/shell#shelltrashitempath).
- `desktop/profile.cjs` maintains snapshots. `desktop/updates.cjs` gates Windows updates. `electron-builder.cjs` separates development and production signing.
