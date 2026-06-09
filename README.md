# Tab Burrow

A Chrome Manifest V3 extension that archives and closes tabs the user has not viewed for a configured amount of time.

The core idea is:

1. Read all open tabs.
2. Determine which tabs are stale using their last viewed time.
3. On extension action left-click, archive stale tabs into local storage.
4. Close only the archived stale tabs.
5. Open the Archive page.
6. Allow restoring archived tabs later.

This project intentionally implements its own OneTab-like archive. It does not integrate with OneTab's internal data.

In Chrome, last viewed time comes from `tabs.Tab.lastAccessed`: the time a tab
was last active in its window. It is not page edit, scroll, or form activity
time.

The UI is localized via `chrome.i18n` (English and Japanese, following the
browser UI language) and follows the OS light/dark appearance via
`prefers-color-scheme`.

## Documents

- `AGENTS.md` — Codex working rules.
- `docs/REQUIREMENTS.md` — product requirements and scope.
- `docs/ARCHITECTURE.md` — extension architecture.
- `docs/DATA_MODEL.md` — settings and archive data structures.
- `docs/IMPLEMENTATION_PLAN.md` — phased implementation plan.
- `docs/TASKS.md` — Codex task backlog with acceptance criteria.
- `docs/TEST_PLAN.md` — test strategy.
- `docs/SECURITY_PRIVACY.md` — safety, privacy, and permission policy.
- `docs/PRIVACY_POLICY.md` — public privacy policy for GitHub Pages and Chrome Web Store review.
- `docs/API_NOTES.md` — Chrome API notes and references.

## Distribution readiness

- Manifest/package version: `1.0.0`.
- License: MIT, see `LICENSE`.
- Public privacy policy: publish `docs/PRIVACY_POLICY.md` with GitHub Pages and use the `/privacy-policy/` page URL for Chrome Web Store review.
- GitHub Pages deployment: `.github/workflows/pages.yml` builds `docs/` with Jekyll and deploys it through GitHub Actions on `dev` or `main` pushes. In GitHub repository settings, Pages source must be set to "GitHub Actions".

## MVP target

The first milestone is manual cleanup only:

- User left-clicks the extension action.
- The extension saves the selected tabs and closes them.
- User can restore archived tabs from an archive page.

Automatic scheduled cleanup should be added after the manual flow is safe and tested.

Current implementation status:

- The extension action can run manual archive-and-close, saving the archive record before closing tabs.
- The action opens or activates the Archive page after cleanup.
- The archive page lists saved archive groups and can restore one item or a whole group.
- Restoring a large group asks for confirmation before opening the tabs.
- The options page can save `staleThresholdHours`, `excludedDomains`, and scheduled cleanup settings.
- Scheduled cleanup is opt-in and uses the same archive-before-close flow as manual cleanup.
- Archive navigation reuses an existing Archive tab instead of opening duplicates.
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
