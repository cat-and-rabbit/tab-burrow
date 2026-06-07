# API Notes

Verified target date: 2026-06-05.

## Chrome tabs API

Reference:

- https://developer.chrome.com/docs/extensions/reference/api/tabs

Important points:

- `chrome.tabs.query({})` can retrieve all tabs.
- `chrome.tabs.query({ url })` can locate existing bundled extension page tabs when the fully-qualified extension URL is known.
- `tabs.Tab.lastAccessed` is available in Chrome 121+.
- `lastAccessed` is the epoch-millisecond time when the tab was last active in its window.
- `chrome.tabs.update(tabId, { active: true })` activates a tab, but does not focus its window.
- `chrome.tabs.create({ url })` opens a bundled extension page when no matching tab exists.
- `chrome.tabs.remove(tabIds)` closes one or more tabs.
- Manifest V3 supports Promise-based Chrome APIs for many methods.

Design implication:

- Use `lastAccessed` as the primary stale-tab timestamp.
- If `lastAccessed` is missing, skip the tab in the MVP or use a clearly documented fallback in a later task.
- Use tab query/update/create for action-triggered Archive navigation to avoid duplicate Archive page tabs.

## Chrome runtime API

Reference:

- https://developer.chrome.com/docs/extensions/reference/api/runtime

Important points:

- `chrome.runtime.getURL(path)` resolves a bundled extension resource path to a fully-qualified `chrome-extension://...` URL.
- `chrome.runtime.openOptionsPage()` can open or focus the declared options page, but its exact behavior depends on the manifest options configuration and Chrome support.
- A manifest-declared `options_page` lets Chrome expose the extension's Options page through standard extension Options entry points, including the extension action right-click menu.

Design implication:

- Use `chrome.runtime.getURL()` with the tabs API for Archive duplicate-tab prevention.
- Rely on `options_page` for Options access instead of adding a popup Options button.

## Chrome windows API

Reference:

- https://developer.chrome.com/docs/extensions/reference/api/windows

Important points:

- `chrome.windows.update(windowId, { focused: true })` can request focus for a browser window.
- A tab can be active in an unfocused window, so window focus is separate from tab activation.

Design implication:

- When reusing an existing Archive tab in another window, activate the tab and then request window focus.

## Chrome storage API

Reference:

- https://developer.chrome.com/docs/extensions/reference/api/storage

Important points:

- `chrome.storage.local` persists extension data locally.
- `storage.local` is cleared when the extension is removed.
- The documented storage limit is 10 MB unless `unlimitedStorage` is requested.
- `unlimitedStorage` is a Chrome extension permission that raises the practical
  local storage limit for extensions that need durable local data.

Design implication:

- Store compact archive metadata only.
- Do not store page content.
- Request `unlimitedStorage` because the product is expected to accumulate
  local archive history over months of use.
- Do not use `unlimitedStorage` as the only scaling control; split archive
  records by group key and add retention/pruning controls so writes remain
  bounded.

## Chrome alarms API

Reference:

- https://developer.chrome.com/docs/extensions/reference/api/alarms

Important points:

- `chrome.alarms` schedules code to run in the future or periodically.
- The `alarms` permission must be declared.
- Chrome may not wake a sleeping device for an alarm; missed alarms run when the device wakes.
- Chrome 120+ allows a minimum interval of 30 seconds, but this project should use longer intervals such as daily or hourly.

Design implication:

- Scheduled cleanup is possible.
- Scheduled cleanup should be opt-in and conservative.
- Do not rely on alarms as exact real-time timers.

## Codex AGENTS.md

Reference:

- https://developers.openai.com/codex/guides/agents-md
- https://developers.openai.com/codex/learn/best-practices

Important points:

- Codex reads AGENTS.md files before doing work.
- Project-level instructions can be layered with more specific directory instructions.
- Keep AGENTS.md concise and place detailed planning/design docs in separate Markdown files when needed.

Design implication:

- Keep repository rules in AGENTS.md.
- Keep product requirements and task planning under docs/.
