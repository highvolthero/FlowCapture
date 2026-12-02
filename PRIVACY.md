# FlowCapture Privacy Policy

FlowCapture is designed as a 100% local, privacy-first workflow documentation Chrome extension.

## Data Collection & Storage

- **No external servers or telemetry**: FlowCapture does not send any browsing history, screenshots, workflow guides, usage analytics, or crash reports to any remote server.
- **Optional anonymous feedback**: Only if you explicitly click **Send Anonymous Feedback** and submit the form, your written feedback (and optional browser/app version if checked) is sent anonymously—never your identity, email, guides, or screenshots.
- **Local browser storage only**: Recorded workflow steps, screenshots, and guide edits are stored exclusively inside your browser's local IndexedDB (`flowcapture_db`). Recording state and preferences are stored in `chrome.storage.local`.
- **Automatic redaction**: Input values from password fields, credit card inputs, CVVs, SSNs, one-time codes, API keys, and JWT tokens are automatically stripped and never stored in step instructions. Optionally, detected sensitive inputs are masked with an editable blur box.
- **Incognito exclusion**: `incognito: "not_allowed"` is configured in `manifest.json` so FlowCapture never runs in Incognito windows.

## Chrome Permissions Justification

- `activeTab` & `tabs`: Capture the visible tab screenshot upon user interaction during an active recording session and track page URL/title transitions.
- `scripting`: Inject the content script and floating recording widget cleanly on pages opened or focused after recording starts.
- `storage` & `unlimitedStorage`: Persist user settings, active recording session state, and local guide screenshots without artificial 5 MB caps.
- `<all_urls>` host permission: Allow users to record multi-site workflows seamlessly across tabs and navigations.

## Data Deletion & Portability

Users have full control over their local data at all times:

- Export individual guides as PDF, self-contained HTML, or Markdown.
- Export or import a full JSON workspace backup from **Settings → Local Backups & Storage**.
- Permanently erase all stored guides and screenshots from **Settings → Delete All Data**, or by uninstalling the extension.
