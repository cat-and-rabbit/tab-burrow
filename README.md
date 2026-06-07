# Tab Burrow

A Chrome Manifest V3 extension that archives and closes tabs the user has not viewed for a configured amount of time.

The core idea is:

1. Read all open tabs.
2. Determine which tabs are stale using their last viewed time.
3. Show the user a preview.
4. Save stale tabs into the extension's own archive.
5. Close only the archived stale tabs.
6. Allow restoring archived tabs later.

This project intentionally implements its own OneTab-like archive. It does not integrate with OneTab's internal data.

## Documents

- `AGENTS.md` — Codex working rules.
- `docs/REQUIREMENTS.md` — product requirements and scope.
- `docs/ARCHITECTURE.md` — extension architecture.
- `docs/DATA_MODEL.md` — settings and archive data structures.
- `docs/IMPLEMENTATION_PLAN.md` — phased implementation plan.
- `docs/TASKS.md` — Codex task backlog with acceptance criteria.
- `docs/TEST_PLAN.md` — test strategy.
- `docs/SECURITY_PRIVACY.md` — safety, privacy, and permission policy.
- `docs/API_NOTES.md` — Chrome API notes and references.

## MVP target

The first milestone is manual cleanup only:

- User opens the popup.
- User sees stale tab candidates.
- User clicks "Archive and close".
- The extension saves the selected tabs and closes them.
- User can restore archived tabs from an archive page.

Automatic scheduled cleanup should be added after the manual flow is safe and tested.

Current implementation status:

- The popup can scan open Chrome tabs and show stale candidates with skip summaries.
- The popup loads stored settings before running the preview.
- The popup can save stale candidates into local archive storage without closing tabs.
- The popup can run manual archive-and-close, saving the archive record before closing tabs.
- The archive page lists saved archive groups and can restore one item or a whole group.
- The options page can save `staleThresholdHours`, `excludedDomains`, and scheduled cleanup settings.
- Scheduled cleanup is opt-in and uses the same archive-before-close flow as manual cleanup.
- Popup navigation reuses an existing Archive tab instead of opening duplicates.
- The Options page is declared in the manifest and is opened through Chrome's extension Options entry, including the extension action right-click menu.

## Development

Install dependencies:

```sh
npm install
```

Run local checks:

```sh
npm run typecheck
npm run test
npm run build
```

Load the extension in Chrome:

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable Developer mode.
4. Choose "Load unpacked".
5. Select the generated `dist/` directory.
