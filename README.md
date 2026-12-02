# FlowCapture — Free Open-Source Workflow Documentation Chrome Extension

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)

Created and maintained by **[highvolthero](https://github.com/highvolthero)**.

FlowCapture is a free, open-source, privacy-first Chrome Extension (Manifest V3) for recording browser workflows, automatically capturing screenshots, generating step-by-step instructions, annotating or blurring sensitive information, and exporting guides to PDF, HTML, or Markdown—all locally with zero accounts or cloud servers.

## Features

- **Recording Engine**: Captures clicks, button/link interactions, text & `contenteditable` inputs, dropdown selections, checkboxes, radio buttons, form submissions, SPA route transitions, page loads, scrolling, and manual `+ Step` snapshots.
- **Screenshot Capture**: Captures visible tabs cleanly via `chrome.tabs.captureVisibleTab` (hiding the floating widget automatically during capture) with configurable JPEG quality and smart deduplication.
- **Privacy & Redaction**: Automatically skips Incognito windows, strips passwords, payment cards, CVVs, SSNs, and API/JWT tokens, and auto-blurs sensitive fields—plus manual rectangle blur tools. Read [PRIVACY.md](./PRIVACY.md) for details.
- **Floating Recording Widget**: Shadow DOM corner widget with live timer, step counter, `+ Step` snapshot, Pause/Resume, and Stop controls.
- **3-Pane Guide Editor**: Step reordering (drag-and-drop or up/down buttons), duplication, manual steps, draggable vector arrows/highlights/callouts/blurs, cropping, `Delete`/`Backspace` mark removal, and Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`).
- **Local Storage & Backups**: Stored exclusively in local IndexedDB (`flowcapture_db`) and `chrome.storage.local`, with one-click JSON workspace backup export/import.
- **Exports**: Export complete guides or selected steps as **PDF**, self-contained **HTML**, or **Markdown** (with bundled image ZIP or one-click clipboard copy).

## Quick Start for Users (Install from ZIP)

1. Download `flowcapture-extension.zip` from the latest [GitHub Release](https://github.com/highvolthero/FlowCapture/releases) (or build it locally with `npm run build`).
2. Extract the ZIP archive into a folder.
3. Open `chrome://extensions` in Chrome and toggle **Developer mode** on (top-right).
4. Click **Load unpacked** and select the extracted folder.
5. Pin **FlowCapture** from the Chrome extensions puzzle icon.

## Development, Testing & Building

```bash
# Install dependencies
npm install

# Run the Dashboard & Guide Editor web preview (http://localhost:3000)
npm run dev

# Typecheck
npm run lint

# Build the Chrome Extension MV3 package (dist/ + dist/flowcapture-extension.zip)
npm run build

# Run automated tests (verifies redaction, instructions, exports, and dist/ bundle)
npm test
```

## Keyboard Shortcuts

- `Alt+Shift+R`: Start or stop recording on the active tab
- `Alt+Shift+P`: Pause or resume an active recording

Customize shortcuts anytime at `chrome://extensions/shortcuts`.

## Contributing & License

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) and our [issue templates](https://github.com/highvolthero/FlowCapture/issues).

Created by **[highvolthero](https://github.com/highvolthero)** · Released under the [MIT License](./LICENSE).
