# Contributing to FlowCapture

Thank you for helping improve FlowCapture!

## Local Setup

```bash
git clone https://github.com/highvolthero/FlowCapture.git
cd FlowCapture
npm install
```

## Useful Commands

- `npm run dev` — Start the dashboard & editor preview at `http://localhost:3000`
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm test` — Run unit and build-integrity tests
- `npm run build` — Compile the Chrome Manifest V3 extension into `dist/` and package `dist/flowcapture-extension.zip`

## Loading Your Build in Chrome

1. Run `npm run build`.
2. Visit `chrome://extensions` in Google Chrome or Chromium.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and choose the `dist/` directory.
5. After code changes, rebuild with `npm run build` and click the **Reload** icon on the FlowCapture card in `chrome://extensions`.

## Project Structure

- `manifest.json` — Chrome Extension Manifest V3 configuration
- `src/background/` — MV3 service worker (recording lifecycle, screenshot capture, navigation tracking)
- `src/content/` — DOM event capture and Shadow DOM floating recording widget
- `src/popup/` — Toolbar popup UI (`popup.html`)
- `src/dashboard/` — Full-page guide library & settings (`dashboard.html` / `index.html`)
- `src/editor/` — 3-pane step editor, screenshot annotation canvas, and export modal
- `src/storage/` — IndexedDB (`flowcapture_db`) and `chrome.storage.local` persistence layers
- `src/services/` — PDF, HTML, Markdown, and JSON backup exporters
- `src/utils/` — Sensitive data redaction, selector extraction, instruction generation, and canvas rendering

## Pull Request Checklist

- Ensure `npm run lint`, `npm test`, and `npm run build` all succeed without errors.
- Keep all user data strictly local (no analytics, tracking, or network calls).
- Do not log or store sensitive field values (passwords, cards, tokens).
- Test recording, pause/resume, stop, editing, and PDF/HTML/Markdown exports manually in Chrome when touching extension scripts.
