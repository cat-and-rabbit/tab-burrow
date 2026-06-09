# AGENTS.md

## Project

This repository is for a Chrome Manifest V3 extension named **Tab Burrow**.

The extension finds tabs that have not been viewed for a user-specified amount of time, archives their URL/title metadata into the extension's own local storage, and then closes only those old tabs.

This project must not depend on or write into OneTab's internal data. The feature may be described as "OneTab-like", but it must be implemented as this extension's own archive and restore flow.

## Primary product decision

Use **last viewed time** as the aging criterion.

In Chrome this should primarily use `tabs.Tab.lastAccessed`, which represents the last time the tab became active in its window. Do not treat it as "last clicked", "last scrolled", or "last edited" time.

## Technical baseline

- Target browser: Google Chrome, Manifest V3.
- Language: TypeScript.
- UI: Vue 3 + Vite is preferred for options/archive pages and any auxiliary
  preview pages.
- Background: Manifest V3 service worker written in TypeScript.
- Tests: Put core decision logic into pure functions and cover them with unit tests.
- Required Chrome permissions for the planned MVP: `tabs`, `storage`, `alarms`.
- Avoid broad host permissions unless a later task explicitly requires content inspection.

## Safety rules

Tab closing is destructive from the user's point of view. Always preserve a restorable archive record before calling `chrome.tabs.remove()`.

Default behavior must be conservative:

- Never close the currently active tab.
- Never close pinned tabs.
- Never close audible tabs.
- Do not process incognito tabs by default.
- Only process `http:` and `https:` URLs by default.
- Do not close the final remaining normal tab in a window by default.
- Extension action left-click is an explicit manual cleanup command: archive
  and close stale tabs, then open the Archive page.
- The action preview popup is strictly opt-in via `manualPreviewRequired`
  (default false). Never reintroduce a popup as the default click behavior;
  stored settings without a `settingsVersion` stamp migrate
  `manualPreviewRequired` to false because the old default was true.
- Automatic cleanup must be opt-in.
- Respect user-defined excluded domains.

## Data/privacy rules

- Store only what is needed to restore a tab: URL, title, favicon URL, lastAccessed, archivedAt, window/index metadata when useful.
- Do not collect page content.
- Do not send tab data to any external server.
- Do not add analytics, telemetry, or remote logging unless the user explicitly requests it.
- Keep all archive data in `chrome.storage.local` for the MVP.

## Coding rules

- Prefer small modules with explicit types.
- Keep Chrome API wrappers separate from pure business logic.
- Candidate selection must be deterministic and testable without Chrome.
- Use clear names such as `findStaleTabCandidates`, `archiveTabs`, `closeArchivedTabs`, `restoreArchiveGroup`.
- Do not mix UI code and tab cleanup logic.
- If adding a dependency, explain why it is needed and prefer not to add it for simple utility functions.

## Documentation rules

Keep this AGENTS.md concise. Project details belong in the `docs/` directory:

- `docs/REQUIREMENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/DATA_MODEL.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/TASKS.md`
- `docs/TEST_PLAN.md`
- `docs/SECURITY_PRIVACY.md`
- `docs/API_NOTES.md`

When behavior changes, update the relevant document in the same task.

## Completion checklist for implementation tasks

Before finishing a task, verify:

- TypeScript type check passes.
- Unit tests pass where applicable.
- Manual Chrome extension load steps still work.
- No real tab is closed in automated tests.
- Archive-before-close ordering is preserved.
- Any new user-visible behavior is reflected in docs.
