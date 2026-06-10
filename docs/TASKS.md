# Codex Task Backlog

Use these tasks one at a time. After each task, run tests/typecheck and update docs if behavior changes.

## Task 1: Create project skeleton

Prompt for Codex:

```text
Create a Chrome Manifest V3 extension project using Vite, Vue 3, and TypeScript. Add popup, options, archive page, and background service worker entry points. Do not implement cleanup behavior yet. Add npm scripts for dev, build, typecheck, and test. Keep AGENTS.md and docs unchanged except for adding setup notes to README if needed.
```

Acceptance criteria:

- `npm run build` works.
- `npm run typecheck` works.
- Extension can be loaded unpacked in Chrome.
- Popup shows a placeholder page.

## Task 2: Define types and default settings

Prompt for Codex:

```text
Implement the core TypeScript types described in docs/DATA_MODEL.md. Add DEFAULT_SETTINGS and storage key constants. Add unit tests for default settings shape and basic validation helpers. Do not call Chrome tab closing APIs.
```

Acceptance criteria:

- Settings and archive types compile.
- Defaults match docs.
- Tests pass.

## Task 3: Implement stale candidate selection

Prompt for Codex:

```text
Implement findStaleTabCandidates(tabs, settings, now) as a pure function. It should return candidates and skipped tabs with reasons. Follow docs/ARCHITECTURE.md and docs/DATA_MODEL.md. Add unit tests for threshold, active, pinned, audible, incognito, unsupported scheme, excluded domain, missing lastAccessed, and maxTabsPerRun behavior.
```

Acceptance criteria:

- No Chrome API is used in the core function.
- All listed tests pass.
- The active tab is never a candidate by default.

## Task 4: Implement Chrome tab adapter

Prompt for Codex:

```text
Create a Chrome tabs adapter that calls chrome.tabs.query({}) and maps raw tabs into NormalizedTab. The adapter should not decide which tabs are stale. It should only fetch and normalize data. Add safe handling for missing tab id/url/lastAccessed.
```

Acceptance criteria:

- Adapter is isolated under src/chrome or equivalent.
- Core tests still do not depend on Chrome.
- Popup can display scanned tab count.

## Task 5: Implement settings storage

Prompt for Codex:

```text
Implement settings load/save using chrome.storage.local. Merge stored settings with DEFAULT_SETTINGS so new settings keys are added safely after updates. Add options page UI for staleThresholdHours and excludedDomains first.
```

Acceptance criteria:

- Settings persist.
- Invalid threshold values are rejected or corrected.
- Popup preview uses stored settings.

## Task 6: Build manual preview popup

Prompt for Codex:

```text
Build the popup preview. It should show stale candidate count, skipped count, and a list of candidate tabs with title, hostname, URL, and last viewed age. Add a disabled or guarded Archive and close button if archive/close is not implemented yet.
```

Acceptance criteria:

- Opening popup does not close tabs.
- Candidate list is understandable.
- Skipped reasons can be inspected or summarized.

## Task 7: Implement archive storage

Prompt for Codex:

```text
Implement archive group creation and storage using chrome.storage.local. Store URL, title, favicon URL, lastAccessed, archivedAt, original tab id/window/index. Do not close tabs in this task. Add archive page that lists stored groups.
```

Acceptance criteria:

- Archive groups can be saved and displayed.
- No tab is closed by this task.
- Archive data does not include page content.

## Task 8: Implement archive-before-close manual cleanup

Prompt for Codex:

```text
Implement the manual Archive and close action. It must save the archive group first. Only after storage succeeds, close the corresponding tabs with chrome.tabs.remove(). Capture success/failure summary. If storage fails, do not close any tabs.
```

Acceptance criteria:

- Archive-before-close ordering is clear in code.
- Closing is only triggered by explicit user action.
- Failures are reported.

## Task 9: Implement restore

Prompt for Codex:

```text
Implement restore for individual archive items and whole archive groups using chrome.tabs.create({ url }). Mark restored items with restoredAt but do not delete archive records automatically.
```

Acceptance criteria:

- User can restore one tab.
- User can restore a group.
- Restored state is visible.

## Task 10: Implement scheduled cleanup

Prompt for Codex:

```text
Implement opt-in scheduled cleanup using chrome.alarms. Add settings for scheduledCleanupEnabled and schedulePeriodMinutes. The Options UI should display and edit the schedule interval in hours, then store minute values for chrome.alarms. Scheduled cleanup must use the same candidate selection and archive-before-close flow as manual cleanup, respect maxTabsPerRun, and write a last run summary.
```

Acceptance criteria:

- No alarm runs unless enabled.
- Alarm is created/cleared when settings change.
- Existing enabled alarms are preserved when the configured interval has not
  changed.
- Existing enabled alarms are replaced only when the configured interval
  changes.
- User edits the schedule interval in hours.
- Scheduled cleanup respects all safety exclusions.

## Task 11: Add safety and privacy review

Prompt for Codex:

```text
Review the implementation against docs/SECURITY_PRIVACY.md. Confirm there is no telemetry, no external network transmission, no page content collection, and no broad host permissions. Add or update tests for protected tabs and archive-before-close behavior.
```

Acceptance criteria:

- Security/privacy checklist is updated.
- Permissions are minimal.
- Tests cover protected tabs.

## Task 12: Reuse existing Archive tabs and keep Options manifest-declared

Prompt for Codex:

```text
Update popup navigation so Archive does not open duplicate extension page tabs.
Add a Chrome API wrapper that resolves extension page URLs, queries
for an existing matching tab, activates it and focuses its window when found,
and creates a new tab only when no existing tab is open. Replace popup
target="_blank" Archive links with controls that call this wrapper. Keep
Options available through the manifest-declared Options page instead of a popup
button.
```

Acceptance criteria:

- Popup Archive navigation activates an existing `archive.html` tab when present.
- A new Archive tab is created only when no matching extension page tab exists.
- Existing tabs in other windows request window focus.
- Popup does not show an Options button.
- Manifest declares `options_page: "options.html"` for Chrome's standard Options entry.
- Unit tests cover existing-tab and new-tab behavior.

## Task 13: Keep Archive list visible after restore

Prompt for Codex:

```text
Update the Archive page restore UX so restoring one tab or a whole group shows an inline status message without replacing the saved-tabs list. Refresh restored state in place, keep restored archive records visible, and avoid navigating to a success-only screen after restore.
```

Acceptance criteria:

- Restoring one archive item keeps the archive group list visible.
- Restoring a whole archive group keeps the archive group list visible.
- Restore success or partial failure is shown as an inline status message.
- Restored records remain visible with their restored state.
- TypeScript typecheck and unit tests pass.

## Task 14: Run cleanup from extension action left-click

Prompt for Codex:

```text
Change extension action left-click so it no longer opens the popup UI. Remove
default_popup from the manifest action. Register a service-worker
chrome.action.onClicked listener that loads settings, scans tabs, runs stale
candidate selection, performs Archive and close for candidates, and then opens
or activates archive.html using the duplicate-tab prevention wrapper. Do not
write an empty archive group when no candidates are found. Update docs and
tests for the new behavior.
```

Acceptance criteria:

- With `manualPreviewRequired` off, left-clicking the extension action runs
  Archive and close instead of opening popup UI.
- With `manualPreviewRequired` on, the runtime action popup is `popup.html` and
  left-click opens the preview popup.
- Archive page opens or activates after cleanup finishes or fails.
- No empty archive group is saved when there are no candidates.
- Archive-before-close ordering and close-time revalidation are preserved.
- The manifest action has no `default_popup`.
- TypeScript typecheck and unit tests pass.

## Task 15: Add optional restore-time archive removal

Prompt for Codex:

```text
Add an option that removes archive records after they are successfully restored.
Keep the default behavior unchanged: restored records should remain visible with
restoredAt unless the user enables the option. Add the setting to the Options
page, apply it from the Archive page restore actions, delete only successful
restore records, keep failed restore records stored, and remove an archive group
when its final item is restored and deleted. Update docs and tests.
```

Acceptance criteria:

- `deleteRestoredArchiveRecords` defaults to false.
- Options exposes a checkbox for removing restored records from Archive.
- Restoring one item deletes that item only when the option is enabled.
- Restoring a group deletes only successfully restored items when the option is enabled.
- Failed restore records remain stored.
- Default restore still marks records with `restoredAt`.
- TypeScript typecheck and unit tests pass.

## Task 16: Prepare distribution metadata

Prompt for Codex:

```text
Prepare Chrome Web Store distribution metadata. Set the manifest/package
version to 1.0.0, add an MIT LICENSE file, add a GitHub Pages-ready privacy
policy under docs/PRIVACY_POLICY.md, and update README plus relevant
requirements/security docs.
```

Acceptance criteria:

- `public/manifest.json`, `package.json`, and `package-lock.json` use version `1.0.0`.
- `LICENSE` contains the MIT license text.
- `docs/PRIVACY_POLICY.md` explains local-only storage and no external transmission.
- README points to the license and public privacy policy.
- TypeScript typecheck, unit tests, and build pass.

## Task 17: Add GitHub Pages deployment workflow

Prompt for Codex:

```text
Add a GitHub Actions workflow that publishes the docs directory to GitHub
Pages. Build Markdown with Jekyll so docs/PRIVACY_POLICY.md is available as a
readable public privacy policy page. Add a stable privacy-policy permalink and
update README deployment notes.
```

Acceptance criteria:

- `.github/workflows/pages.yml` deploys Pages from `docs/` on `dev` or `main` pushes and supports manual dispatch.
- The workflow uses GitHub Pages actions with `pages: write` and `id-token: write` permissions.
- `docs/index.md` links to the privacy policy.
- `docs/PRIVACY_POLICY.md` has a stable `/privacy-policy/` permalink.
- README notes that repository Pages source must be set to GitHub Actions.

## Task 18: Add CI for typecheck and unit tests

Prompt for Codex:

```text
Add a GitHub Actions workflow for continuous integration. It should install
dependencies with npm ci, then run npm run typecheck and npm test. Keep it
separate from the GitHub Pages deployment workflow.
```

Acceptance criteria:

- `.github/workflows/ci.yml` runs on pushes to `dev` and `main`.
- Pull requests run the same CI checks before merge.
- The workflow supports manual dispatch.
- CI runs `npm ci`, `npm run typecheck`, and `npm test`.

## Task 19: Redesign archive storage for long-running use

Prompt for Codex:

```text
Redesign archive storage so the extension no longer keeps every archive group
in one unbounded chrome.storage.local array. Add unlimitedStorage to the
manifest. Store each archive group under a per-group key such as
archiveGroup:<groupId>, maintain a compact archiveGroupIndex for newest-first
ordering and summary metadata, and migrate the legacy archiveGroups array
idempotently. Update save, replace, delete, item delete, restore, and Archive
page loading through the storage adapter. Add conservative retention or
max-group pruning that runs before archive save and before tab closure when a
configured limit is enabled. Preserve archive-before-close fail-closed behavior:
if migration, pruning, quota handling, or archive write fails, do not close any
tabs. Update docs and tests.
```

Acceptance criteria:

- `public/manifest.json` includes `unlimitedStorage` and still has no broad `host_permissions`.
- New archive groups are saved under per-group keys plus `archiveGroupIndex`, not by rewriting all historical groups.
- Legacy `archiveGroups` array data is migrated or read compatibly without losing records.
- Archive list loading preserves newest-first group ordering.
- Replacing, deleting, restoring, and deleting individual items do not rewrite unrelated group records.
- Retention or max-group pruning is configurable from Options, conservative, and runs before any tab closure.
- Storage quota/write/migration/pruning failures prevent tab removal.
- Unit tests cover split-key storage, migration, pruning, quota/write failure, and archive-before-close ordering.
- `npm run typecheck` and `npm test` pass.

## Task 20: Make Archive page loading lazy

Prompt for Codex:

```text
Update Archive page loading so the initial list renders from compact
archiveGroupIndex entries and does not call loadArchiveGroups or read every
archiveGroup:<groupId> body. Add a storage API such as
loadArchiveGroupSummaries() that reads only archiveGroupIndex and returns
newest-first ArchiveGroupIndexEntry values. Update the Archive UI to show
collapsed group summaries first, load a full group body only when that group is
expanded or an action needs item-level data, and refresh summaries cheaply after
restore/delete actions. Keep restore/delete behavior safe and unchanged. Add
tests that prove initial Archive page load is O(1) with respect to group body
reads and that expanding one group reads only that group.
```

Acceptance criteria:

- Initial Archive page load reads `archiveGroupIndex` once and does not read
  every `archiveGroup:<groupId>` key.
- The Archive page can render group title, source, created time, and item count
  from summaries.
- Expanding one group reads only that group's body and shows its items.
- Restore one item, restore a group, delete one item, and delete one group still
  work from the lazy-loaded UI.
- Summary and expanded-group state refresh correctly after restore/delete.
- `loadArchiveGroups()` is not used by the Archive page initial render path.
- Unit tests cover summary loading, expansion, restore/delete refresh, and no
  sequential `1 + N` reads on initial load.
- `npm run typecheck` and `npm test` pass.

## Task 21: Add Archive search

Prompt for Codex:

```text
Add search to the Archive page. Search should match archived tab title, URL,
hostname, and archive group title. Keep the normal empty-query Archive view
summary-first and collapsed, without reading every archiveGroup:<id> body on
initial load. Add per-group search metadata such as archiveGroupSearch:<id>
derived only from stored archive metadata, keep it synchronized when archive
groups are saved, replaced, deleted, pruned, restored-and-deleted, or migrated,
and treat search-document write failure during archive save as an archive-save
failure so tabs are not closed. In search mode, show matching groups and reveal
matching tab rows automatically. Update docs and tests.
```

Acceptance criteria:

- Empty-query Archive load still uses `loadArchiveGroupSummaries()` and does
  not read every group body.
- Search query normalization is deterministic, case-insensitive, and trims
  extra whitespace.
- Search matches group title, archived tab title, URL, and hostname.
- Search results are grouped by archive group and reveal matching tab rows
  without requiring manual group expansion.
- Restore and delete actions still work from search results.
- New archive saves write the group body, search document, and compact index in
  the same archive-save path.
- Search documents are updated or removed when groups/items are deleted,
  pruned, or removed after restore.
- Existing archives without search documents are migrated or conservatively
  backfilled from stored group bodies.
- Search metadata does not include page content and does not leave
  `chrome.storage.local`.
- Unit tests cover search matching, search storage synchronization, missing
  search-document migration/backfill, Archive search UI behavior, and
  archive-before-close failure handling for search-document write failures.
- `npm run typecheck` and `npm test` pass.

## Task 22: Wire manual preview setting to action popup

Prompt for Codex:

```text
Finish the manualPreviewRequired setting. Keep the manifest action without a
static default_popup, but use chrome.action.setPopup at runtime: popup.html when
manualPreviewRequired is true, and no popup when false. Expose the setting in
Options. Update settings-change handling so saving Options immediately switches
between preview and direct Archive-and-close behavior. Update docs and tests.
```

Acceptance criteria:

- `manualPreviewRequired` remains false by default.
- Options exposes "Preview before manual cleanup".
- Runtime action popup is set to `popup.html` when manual preview is enabled.
- Runtime action popup is cleared when manual preview is disabled.
- Direct left-click Archive-and-close remains the default behavior.
- Unit tests cover popup configuration and settings-change updates.
- `npm run typecheck` and `npm test` pass.

## Task 23: Serialize archive index writes

Prompt for Codex:

```text
Use navigator.locks to serialize archive storage write paths that read and
update archiveGroupIndex, including save, replace, delete, item delete, and
prune operations. Keep a fallback for environments without the Locks API. Add a
regression test for concurrent archive saves so compact index entries are not
lost.
```

Acceptance criteria:

- Archive index write paths request the `tab-burrow-archive` lock when
  `navigator.locks` is available.
- Concurrent archive saves preserve both group records and index entries.
- The fallback path still works when the Locks API is unavailable.
- Existing archive-before-close failure behavior remains intact.
- Unit tests cover the concurrent save regression.
- `npm run typecheck` and `npm test` pass.

## Task 24: Share prefixed ID generation

Prompt for Codex:

```text
Remove duplicated createId implementations by introducing a shared core helper
for prefixed IDs. Use it from archive group/item creation and scheduled cleanup
summary creation. Add focused unit tests for the crypto.randomUUID path and the
fallback path.
```

Acceptance criteria:

- Archive group IDs, archive item IDs, and scheduled run IDs use the shared
  helper.
- The generated ID format remains `<prefix>-<unique suffix>`.
- Unit tests cover the crypto and fallback branches.
- `npm run typecheck` and `npm test` pass.

## Task 25: Add scalable Archive search index

Prompt for Codex:

```text
Improve Archive search for very large archives. The current search path reads
every per-group search document for each non-empty query. Add a prefix or
inverted index so common typing interactions do not load all search documents
for archives with thousands of groups. Preserve local-only metadata and keep the
empty-query Archive view summary-first.
```

Acceptance criteria:

- Non-empty search queries no longer need to read every
  `archiveGroupSearch:<groupId>` document for every query.
- Search remains local-only and derived only from archived tab metadata.
- Search still matches group title, tab title, URL, and hostname.
- Missing or legacy search metadata is migrated or backfilled safely.
- Unit tests cover index creation, update/delete synchronization, migration, and
  query behavior.
- `npm run typecheck` and `npm test` pass.

## Task 26: Add controlled large-group restore

Status: Completed on 2026-06-09 with a large-group confirmation gate in the
Archive UI.

Prompt for Codex:

```text
Improve whole-group restore for large archive groups. Add controls such as
batching, rate limiting, user confirmation for large groups, or restoring the
group into a new window so a large restore does not open an unbounded number of
tabs in one burst. Preserve partial-failure reporting and restore-time archive
record behavior.
```

Acceptance criteria:

- Large group restore has an explicit control path instead of issuing unbounded
  tab creation in one burst.
- Restore one item and normal small-group restore behavior remain simple.
- Restoring 10 or more tabs from a group asks for confirmation with the full
  tab count before any tabs are opened.
- Large group restore from search results warns that Restore group opens the
  whole archived group, not only matching search rows.
- Partial failures are still reported and failed records remain stored.
- `deleteRestoredArchiveRecords` still deletes only successful restores.
- Unit tests cover large-group restore behavior and partial failures.
- `npm run typecheck` and `npm test` pass.

## Task 27: Add localization support

Prompt for Codex:

```text
Add a localization/i18n strategy for user-facing extension text. Keep the MVP's
current English strings as the default locale, then introduce a maintainable
message catalog and update popup, Options, Archive, and extension metadata to
read from it.
```

Acceptance criteria:

- English remains the default locale.
- User-facing strings are moved into a message catalog or Chrome i18n messages
  where appropriate.
- Popup, Options, Archive, and manifest-visible extension text use the chosen
  localization path.
- Tests or build checks cover missing message keys where practical.
- `npm run typecheck` and `npm test` pass.

## Task 28: Add dark mode support

Prompt for Codex:

```text
Make the popup, Options, and Archive pages follow the OS/browser appearance.
Refactor the shared stylesheet onto semantic CSS custom properties, add a dark
palette under prefers-color-scheme: dark, and set color-scheme so native form
controls match the active theme.
```

Acceptance criteria:

- All colors in `src/ui/shared/base.css` come from CSS custom properties.
- A `@media (prefers-color-scheme: dark)` block overrides the palette.
- `color-scheme: light dark` is declared so native controls follow the theme.
- All three extension pages remain readable in both light and dark mode.
- `npm run typecheck` and `npm test` pass.

## Task 29: Migrate legacy manual preview setting

Prompt for Codex:

```text
Settings saved by builds where manualPreviewRequired defaulted to true keep
forcing the action popup after updates, defeating the intended one-click
cleanup. Add a settingsVersion stamp and migrate unversioned stored settings
so manualPreviewRequired resolves to false unless the user opted in under the
current default.
```

Acceptance criteria:

- `Settings` carries `settingsVersion` (currently 2) and every merge/save
  stamps the current version.
- Stored settings without `settingsVersion` resolve `manualPreviewRequired`
  to false; stored settings with `settingsVersion >= 2` keep their value.
- All other stored settings survive the migration unchanged.
- Unit tests cover legacy migration, versioned opt-in, and version stamping.
- Requirements, architecture, and data model docs record the one-click intent
  so a default popup is not reintroduced.
- `npm run typecheck` and `npm test` pass.

## Task 30: Refresh popup preview after cleanup

Prompt for Codex:

```text
The preview popup keeps its mount-time candidate list after Archive and close
finishes, so clicking the button again writes a duplicate archive group whose
close attempts all fail. Extract the popup scan into a reusable refreshScan
routine, re-run it after every Archive and close attempt while keeping the
result message visible, and clear held candidates when a scan fails.
```

Acceptance criteria:

- The popup rebuilds its candidate list after each Archive and close attempt.
- A finished run's candidates cannot be submitted a second time.
- A failed scan clears held candidates and disables the action button.
- The run's status message stays visible after the refresh.
- Requirements and the test plan document the refresh behavior.
- `npm run typecheck` and `npm test` pass.
