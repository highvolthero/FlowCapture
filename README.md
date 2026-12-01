# FlowCapture — Personal Workflow Documentation Chrome Extension

FlowCapture is a private, local-first Chrome Extension (Manifest V3) for recording browser workflows, capturing screenshots, generating step-by-step instructions, annotating/blurring sensitive details, and exporting guides to PDF, HTML, or Markdown.

## Features

- **Recording Engine**: Captures clicks, button/link interactions, text inputs, dropdown selections, checkboxes, radio buttons, form submissions, page navigation, and scrolling.
- **Screenshot Capture**: Uses `chrome.tabs.captureVisibleTab` from the MV3 background service worker with smart deduplication, manual screenshot replacement/retake, and cropping.
- **Privacy & Redaction**: Never captures passwords, payment card inputs, CVVs, SSNs, or auth tokens. Automatically masks detected sensitive fields and provides manual rectangle blur tools. Zero external servers or analytics.
- **Floating Recording Widget**: Shadow DOM corner widget showing live recording status, elapsed time, step count, Pause/Resume, and Stop controls without interfering with page interactions.
- **3-Pane Guide Editor**: Drag-and-drop step reordering, step duplication, manual steps, interactive vector arrows, highlights, text callouts, blur masks, cropping, and Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`).
- **Local Persistence & Backups**: All guides and screenshots are stored locally in IndexedDB and `chrome.storage.local` (surviving service worker suspension and browser restarts), with JSON backup import/export.
- **Exports**: Export complete guides or selected steps as **PDF**, self-contained **HTML**, or **Markdown** (bundled with step images in a `.zip`).

## Development & Building

```bash
# Install dependencies
npm install

# Run the Dashboard & Guide Editor in local web preview (http://localhost:3000)
npm run dev

# Typecheck
npm run lint

# Build the Chrome Extension Manifest V3 package into dist/
npm run build
```

## Loading the Unpacked Extension in Chrome

1. Run `npm run build` to generate the `dist/` directory containing `manifest.json`, `background.js`, `content.js`, `popup.html`, `dashboard.html`, and `icons/`.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `dist/` folder inside this repository.
5. Pin **FlowCapture** from the Chrome toolbar puzzle menu.

## Keyboard Shortcuts

- `Alt+Shift+R`: Start or stop recording on the active tab
- `Alt+Shift+P`: Pause or resume an active recording

Shortcuts can be customized anytime at `chrome://extensions/shortcuts`.
