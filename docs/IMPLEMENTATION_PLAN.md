# Implementation Plan

## Phase 0: Project setup

Goal: Create a maintainable Chrome MV3 extension project.

Tasks:

- Create Vite + Vue 3 + TypeScript project.
- Add Manifest V3 configuration.
- Add popup, options, archive, and background entry points.
- Add Vitest or equivalent unit test setup.
- Add basic lint/typecheck scripts.

Done when:

- Extension can be loaded as an unpacked extension in Chrome.
- Popup opens without errors.
- Typecheck and tests can run.

## Plan update: Distribution readiness metadata

Date: 2026-06-07

Goal: Prepare the project metadata and public privacy documentation required
before Chrome Web Store distribution review.

Tasks:

- Set the manifest/package version to a release value, starting at `1.0.0`.
- Add an MIT `LICENSE` file for OSS distribution.
- Add a GitHub Pages-ready public privacy policy that states archive data is
  stored locally only and never sent to external servers.
- Update requirements, security/privacy notes, and README distribution guidance.

Done when:

- Chrome Web Store upload is not blocked by a `0.0.0` manifest version.
- The repository clearly declares MIT licensing.
- The privacy policy can be published from `docs/PRIVACY_POLICY.md`.

## Plan update: GitHub Pages privacy policy deployment

Date: 2026-06-07

Goal: Publish the public privacy policy automatically from repository content.

Tasks:

- Add a GitHub Actions workflow that builds `docs/` with Jekyll for GitHub
  Pages.
- Deploy the built Pages artifact through the official Pages deployment action.
- Add a docs index page and a stable `/privacy-policy/` permalink.
- Update README distribution guidance with the required GitHub Pages source
  setting.

Done when:

- Pushing docs or workflow changes to `dev` or `main` can deploy GitHub Pages.
- The privacy policy is available at the stable `/privacy-policy/` path after
  Pages is configured to use GitHub Actions.

## Phase 1: Core tab-aging logic

Goal: Implement stale tab detection as pure logic.

Tasks:

- Define `NormalizedTab`, `Settings`, candidate, skip reason types.
- Implement URL scheme and domain helpers.
- Implement `findStaleTabCandidates(tabs, settings, now)`.
- Unit test active/pinned/audible/incognito/scheme/domain/threshold cases.

Done when:

- Candidate selection is fully testable without Chrome APIs.
- No tab closing code exists in this phase.

## Phase 2: Chrome API adapters

Goal: Connect core logic to Chrome tabs and storage APIs safely.

Tasks:

- Implement `getAllTabs()` wrapper around `chrome.tabs.query({})`.
- Normalize raw Chrome tabs.
- Implement settings load/save with defaults.
- Implement archive group load/save.

Done when:

- Popup can show a real candidate count.
- No tabs are closed yet.

## Phase 3: Manual preview UI

Goal: Give the user confidence before closing anything.

Tasks:

- Popup displays candidate tabs.
- Popup displays skipped tab count and optional reasons.
- Popup has clear CTA: "Archive and close".
- Popup links to the archive page.

Done when:

- User can inspect what would be closed.
- Manual cleanup action is visible but can still be disabled until Phase 4.

## Phase 4: Archive and close

Goal: Implement reversible cleanup.

Tasks:

- Create `createArchiveGroupFromCandidates()`.
- Save archive group before tab removal.
- Call `chrome.tabs.remove(tabIds)` only after successful archive write.
- Save close result summary.
- Display success/failure summary in popup.

Done when:

- Old tabs can be archived and closed manually.
- Archive data exists before closing.
- Partial failures are visible.

## Plan update: Remove save-only manual archive action

Date: 2026-06-07

Goal: Keep the manual cleanup flow focused on the destructive action preview by
offering only "Archive and close" from the popup.

Tasks:

- Remove the popup's save-only archive button and status path.
- Keep archive-before-close storage writes inside the Archive and close flow.
- Stop exporting a manual save-only archive action from the Chrome cleanup module.
- Update requirements, test plan, README, and tests.

Done when:

- The popup exposes only "Archive and close" for manual cleanup.
- Automated tests still verify archive-before-close ordering and save-failure safety.

## Plan update: Extension action runs cleanup directly

Date: 2026-06-07

Goal: Make left-clicking the extension action run Archive and close directly
and then open the Archive page, instead of opening the popup preview UI.

Tasks:

- Remove `default_popup` from the manifest action.
- Add a service-worker action click listener that scans tabs, runs stale
  candidate selection, archives and closes candidates, and then opens Archive.
- Reuse the existing Archive page duplicate-tab prevention wrapper.
- Do not write an empty archive group when no candidates are found.
- Update requirements, architecture, data model, test plan, README, AGENTS, and
  tests.

Done when:

- Left-clicking the extension action performs cleanup and opens or activates
  `archive.html`.
- Unit tests cover action cleanup, no-candidate, failure, and listener behavior.

## Plan update: Manual preview setting controls action popup

Date: 2026-06-09

Goal: Finish the manual preview setting so the existing popup preview is
reachable without changing the default one-click cleanup behavior.

Tasks:

- Keep the manifest action free of a static `default_popup`.
- Add a runtime action popup configuration path using `chrome.action.setPopup`.
- Set `popup.html` when `manualPreviewRequired` is true, and clear the popup
  when it is false.
- Reconfigure the popup on service worker startup, extension lifecycle events,
  and settings changes.
- Expose `manualPreviewRequired` in the Options page.
- Update requirements, architecture, task planning, and test plan docs.

Done when:

- The default left-click flow still runs Archive and close directly.
- Enabling manual preview makes the extension action open the preview popup.
- Unit tests cover runtime popup configuration and settings-change updates.

## Phase 5: Archive page and restore

Goal: Make cleanup reversible.

Tasks:

- Display archive groups.
- Restore one tab using `chrome.tabs.create({ url })`.
- Restore all tabs in a group.
- Mark restored items with `restoredAt`.
- Delete individual archive groups.

Done when:

- A user can restore tabs after cleanup.

## Phase 6: Options page

Goal: Make behavior configurable.

Tasks:

- Edit stale threshold.
- Edit excluded domains.
- Toggle scheduled cleanup.
- Edit schedule interval in user-visible hours.
- Toggle safety exclusions where appropriate.
- Validate values.

Done when:

- Settings persist and affect popup preview.
- Chrome exposes the Options page through the manifest-declared Options entry rather than a popup button.

## Plan update: Optional restore-time archive removal

Date: 2026-06-07

Goal: Let users choose whether records disappear from Archive after a
successful restore while keeping the default restore history behavior.

Tasks:

- Add `deleteRestoredArchiveRecords` to settings with a default of `false`.
- Add an Options page checkbox for the setting.
- Update restore logic so successful records are deleted when the setting is
  enabled and failed restore records remain stored.
- Remove the whole archive group when every item in the group is restored and
  deleted.
- Update requirements, architecture, data model, test plan, security/privacy
  notes, and tests.

Done when:

- Default restore still marks records with `restoredAt`.
- Enabling the setting removes only successfully restored records from Archive.
- Typecheck and unit tests pass.

## Plan update: Options access through Chrome

Date: 2026-06-07

Goal: Match Chrome extension conventions by opening settings from the standard
Options entry while keeping the popup focused on preview and archive actions.

Tasks:

- Keep `options_page: "options.html"` declared in the manifest.
- Remove the Options button from the popup.
- Keep popup duplicate-tab prevention for Archive only.
- Update requirements, architecture, API notes, test plan, README, and tests.

Done when:

- The extension action right-click menu can open Options through Chrome's standard entry.
- The popup no longer contains an Options button.
- Automated checks preserve the manifest options-page declaration.

## Phase 7: Scheduled cleanup

Goal: Add opt-in automation.

Tasks:

- Use `chrome.alarms` for periodic runs.
- Create/clear alarm based on settings.
- Run the same candidate selection and archive-close flow.
- Limit number of tabs processed per run.
- Store last scheduled run summary.

Done when:

- Scheduled cleanup runs only when enabled.
- It follows the same safety rules as manual cleanup.

## Plan update: Schedule interval uses hours in UI

Date: 2026-06-07

Goal: Keep stale threshold and scheduled cleanup interval units consistent in
the Options UI.

Tasks:

- Change the Options page schedule interval label and input to hours.
- Convert the hour value to internal alarm minutes when saving settings.
- Keep `schedulePeriodMinutes` as the stored setting for alarm compatibility.
- Update requirements, data model, task planning, test plan, and tests.

Done when:

- Users edit scheduled cleanup cadence in hours.
- The alarm still receives minute-based `delayInMinutes` and `periodInMinutes`.

## Plan update: Scheduled alarm keeps existing cadence

Date: 2026-06-09

Goal: Prevent Chrome startup, extension lifecycle events, or unchanged Options
saves from postponing the next scheduled cleanup run.

Tasks:

- Check for an existing `scheduled-cleanup` alarm before creating one.
- Preserve the existing alarm when its `periodInMinutes` matches the configured
  `schedulePeriodMinutes`.
- Recreate the alarm only when it is missing or the configured interval changes.
- Keep disabling scheduled cleanup as the path that clears the alarm.
- Add regression tests for unchanged and changed alarm periods.
- Update requirements, architecture, task planning, and test plan docs.

Done when:

- Reconfiguring scheduled cleanup with the same interval does not reset the
  existing alarm.
- Changing the interval still updates the alarm cadence.
- Unit tests cover alarm preservation and replacement behavior.

## Plan update: Options save feedback uses toast

Date: 2026-06-07

Goal: Make Options save feedback recognizable on every save without leaving
persistent inline text below the form.

Tasks:

- Replace persistent inline successful-save text with a temporary bottom-center toast.
- Animate the toast so it slides up from below the viewport and slides back down when dismissed.
- Ensure repeated saves show a fresh notification even when the saved message is unchanged.
- Update requirements and architecture docs for the new Options save feedback behavior.

Done when:

- Each successful Options save displays a temporary bottom-center toast with matching entry and exit motion.
- The form no longer shows persistent success text below the fields.

## Plan update: Options settings are grouped by task

Date: 2026-06-07

Goal: Reduce Options page cognitive load by keeping dependent and related
settings together.

Tasks:

- Split Options controls into stale-candidate criteria, scheduled cleanup
  timing, and Archive behavior sections.
- Keep "Enable scheduled cleanup" adjacent to its interval control.
- Disable the schedule interval control when scheduled cleanup is off.
- Show hour units beside numeric inputs instead of relying only on labels.
- Add helper text for stale threshold, discarded tabs, excluded domain format,
  and restore-time Archive removal.
- Tighten numeric validation so hour fields reject non-whole and out-of-range
  values before saving.
- Keep successful saves confirmed by the existing toast feedback.

Done when:

- The Options page presents the three settings groups in order.
- Disabled scheduled cleanup visibly disables the interval input.
- Typecheck and unit tests pass.

## Plan update: Continuous integration for regression checks

Date: 2026-06-07

Goal: Run the project's existing TypeScript and unit-test checks automatically
on GitHub before changes are merged.

Tasks:

- Add a GitHub Actions workflow dedicated to CI, separate from the GitHub Pages
  deployment workflow.
- Install dependencies with `npm ci`.
- Run `npm run typecheck`.
- Run `npm test`.

Done when:

- Pushes to `dev` or `main` and pull requests run typecheck and unit tests in
  GitHub Actions.
- The workflow can also be started manually from GitHub Actions.

## Plan update: Scalable archive storage

Date: 2026-06-08

Goal: Replace the single-key archive array with a storage design that remains
safe and responsive after months of local archive growth.

Tasks:

- Add `unlimitedStorage` to the manifest as part of the archive storage scaling
  update.
- Replace the legacy `archiveGroups` single-array writes with a split-key
  layout: `archiveGroup:<groupId>` for each group and `archiveGroupIndex` for
  ordering and summary metadata.
- Make legacy `archiveGroups` migration idempotent and fail-closed, so a failed
  migration never leads to tab closure.
- Update archive save, replace, delete, item delete, restore, and Archive page
  loading to use the storage adapter rather than assuming all groups are loaded
  from one array.
- Add retention or max-group pruning that runs before archive save and before
  any tab close when a configured limit is enabled.
- Expose the retention and max-group limits in the Options Archive behavior
  section with blank values meaning no limit.
- Treat storage quota/write failures as archive-save failures and preserve the
  current archive-before-close guarantee.
- Update requirements, data model, architecture, API notes, security/privacy
  notes, test plan, and unit tests.

Done when:

- Saving a new archive group does not read and rewrite every existing archive
  group.
- Existing legacy archives still load after migration.
- Retention/pruning behavior is covered by tests and does not close tabs when
  archive storage fails.
- The manifest includes `unlimitedStorage` and still has no broad host
  permissions.
- TypeScript typecheck and unit tests pass.

## Plan update: Archive index writes are serialized

Date: 2026-06-09

Goal: Prevent concurrent archive writes from overwriting each other's compact
index updates.

Tasks:

- Wrap archive index write operations in
  `navigator.locks.request("tab-burrow-archive", ...)` when the Locks API is
  available.
- Keep the existing behavior as a fallback when the Locks API is unavailable.
- Split storage adapter write flows into locked public functions and unlocked
  internal helpers to avoid nested lock requests.
- Add a regression test that starts concurrent archive saves and verifies both
  groups remain indexed.
- Update architecture, task planning, and test plan docs.

Done when:

- Concurrent archive saves are serialized through the archive lock.
- The split-key archive index still preserves newest-first ordering.
- Existing archive-before-close failure behavior remains covered by tests.

## Plan update: Lazy archive page loading

Date: 2026-06-08

Goal: Keep Archive page initial load responsive by rendering the list from
compact index entries instead of sequentially reading every archive group body.

Tasks:

- Add an archive summary loading API that reads `archiveGroupIndex` once and
  returns newest-first `ArchiveGroupIndexEntry` values.
- Update the Archive page to render collapsed group summaries from that API on
  initial load.
- Add per-group expansion state and load `archiveGroup:<groupId>` only when a
  group is expanded or an action needs item-level data.
- Update restore and delete refresh behavior so summaries reload cheaply and
  only still-expanded groups reload their bodies.
- Keep `loadArchiveGroups()` out of the Archive page initial render path; if it
  remains for compatibility or export workflows, do not use it for normal list
  loading.
- Add unit tests for summary loading, lazy group loading, expansion, restore,
  deletion, and no `1 + N` initial storage reads.

Done when:

- Opening the Archive page requires one archive index read regardless of group
  count.
- Expanding one group reads only that group's body.
- Restore and delete flows still preserve archive-before-close and restore
  safety behavior.
- TypeScript typecheck and unit tests pass.

## Phase 8: Polish and release preparation

Goal: Make the extension understandable and safe enough to use daily.

Tasks:

- Add onboarding copy.
- Add empty states.
- Add error messages.
- Keep archive restore feedback inline so the Archive page remains on the saved-tabs list after restore.
- Add import/export JSON if needed.
- Add README usage guide.
- Prepare Chrome Web Store privacy disclosure draft if publishing.

Done when:

- A non-developer user can understand what the extension will do before enabling it.

## Plan update: Archive search

Date: 2026-06-08

Goal: Add Archive page search without undoing the summary-first, lazy-loaded
Archive browsing design.

Investigation:

- Current `ArchiveItem` records already store the searchable restore metadata:
  URL, title, favicon URL, last viewed time, archived time, and restore state.
- Current `ArchiveGroupIndexEntry` is intentionally compact and does not include
  item-level URLs or titles, so it is good for initial list rendering but not
  sufficient for full archived-tab search.
- Loading every `ArchiveGroup` body on each search would work functionally but
  would conflict with the long-running-use storage design.

Tasks:

- Add a pure archive search module that normalizes query text and matches tokens
  against archived tab title, URL, hostname, and archive group title.
- Add per-group search documents, such as `archiveGroupSearch:<groupId>`, built
  from already-stored archive metadata.
- Update archive save, replace, item deletion, group deletion, restore-time
  deletion, and legacy/pre-search migration paths so search documents stay in
  sync with group records.
- Treat search-document write failure during archive save as an archive-save
  failure, preserving the archive-before-close guarantee.
- Add an Archive page search field with debounced input.
- Keep the empty-query Archive page on the existing collapsed summary list.
- In non-empty search mode, show only matching groups and automatically reveal
  matching tab rows so users do not need to expand every group manually.
- Load full `ArchiveGroup` bodies only for matching groups that need display or
  restore/delete actions.
- Update requirements, data model, architecture, security/privacy notes, test
  plan, and unit tests.

Done when:

- Empty-query Archive initial load still reads only compact summaries.
- Search matches title, URL, hostname, and group title case-insensitively.
- Search results reveal matching archived tab records with restore/delete
  actions.
- Search metadata is local-only and derived only from stored archive metadata.
- Missing search documents for older archives are migrated or safely backfilled.
- TypeScript typecheck and unit tests pass.

## Plan update: Low-priority polish findings

Date: 2026-06-09

Goal: Triage small implementation and future-scalability findings without
expanding MVP behavior prematurely.

Investigation:

- Archive search currently keeps the empty-query Archive load summary-first, but
  each non-empty query reads every `archiveGroupSearch:<groupId>` document in a
  batched storage call before matching.
- Group restore currently restores every item in the group by issuing one
  `chrome.tabs.create({ url })` call per archive item.
- ID generation was duplicated between archive group/item creation and
  scheduled cleanup summaries.
- User-facing UI text is currently English-only.

Tasks:

- Move shared prefixed ID generation into a core helper and use it from archive
  creation and scheduled cleanup summaries.
- Add unit tests for the shared ID helper's `crypto.randomUUID` and fallback
  paths.
- Record future search-index work for large archives where all search
  documents per query becomes too expensive.
- Record future bulk-restore controls, such as batching, rate limiting, or
  restoring a large group into a new window.
- Record i18n/localization as non-MVP future polish.

Done when:

- ID generation no longer has duplicate implementations.
- Search, large restore, and i18n follow-up work is tracked in requirements and
  tasks without changing current MVP behavior.
- TypeScript typecheck and unit tests pass.

## Plan update: Controlled group restore and wording cleanup

Date: 2026-06-09

Goal: Reduce distribution-time surprise from restoring large archive groups,
surface the `lastAccessed` limitation in user-facing settings text, and align
the current product name across entrypoint docs.

Investigation:

- `restoreArchiveGroup()` still delegates to `restoreArchiveItems()`, which
  opens every item in the archive group with `chrome.tabs.create({ url })`.
- Archive search mode passes the group ID to whole-group restore, so Restore
  group opens the entire group even when only a subset of matching rows is
  visible.
- Requirements and API notes already define `lastAccessed` as "last active in
  a Chrome window", but Options did not expose the limitation to users.
- The manifest, README, public docs, and package use "Tab Burrow", while
  current contributor/start docs still included the previous working-name text.

Tasks:

- Add an Archive UI confirmation gate for large whole-group restore, currently
  10 or more tabs, with the full tab count before any tabs are opened.
- Include search-mode wording that makes clear Restore group opens the full
  archived group, not only matching search rows.
- Keep individual restore and small group restore as a simple direct action.
- Add unit coverage for the large-group confirmation helper and source-level
  coverage that Archive group restore passes the full group count.
- Update Options helper text to explain that Chrome last viewed time is not
  page edit, scroll, or form activity time.
- Rename current product references in entrypoint docs to "Tab Burrow".

Done when:

- Large group restore cancellation happens before `restoreArchiveGroup()` can
  call `chrome.tabs.create`.
- Partial restore failures and restore-time archive record deletion behavior
  remain unchanged.
- Requirements, architecture, test plan, task history, README, and entrypoint
  docs reflect the controlled restore and product-name behavior.
- TypeScript typecheck, unit tests, and build pass.

## Plan update: Localization and dark mode

Date: 2026-06-10

Goal: Localize all user-facing extension text through `chrome.i18n` with
English and Japanese catalogs, and make every extension page follow the OS
light/dark appearance.

Tasks:

- Keep `src/i18n/en.json` and `src/i18n/ja.json` as the single source of truth
  in Chrome `messages.json` format.
- Generate `public/_locales/<locale>/messages.json` with
  `scripts/generate-locales.mjs` (`npm run locales`, wired into `npm run
  build`) and fail the build when locale key sets drift.
- Switch the manifest name, description, and action title to `__MSG_*__`
  placeholders with `default_locale: "en"`.
- Add a `t(key, substitutions)` helper (`src/ui/shared/i18n.ts`) that wraps
  `chrome.i18n.getMessage` and falls back to the bundled English catalog when
  `chrome.i18n` is unavailable (unit tests) or a key is missing.
- Replace hard-coded strings in popup, Options, and Archive UIs, confirm
  dialogs, and status/error fallbacks. Stored archive data such as group
  titles is not re-localized.
- Rebuild `src/ui/shared/base.css` on semantic CSS custom properties, override
  them under `@media (prefers-color-scheme: dark)`, and set
  `color-scheme: light dark` for native controls.
- Add unit tests for fallback substitution, locale key parity, and per-key
  placeholder parity.

Done when:

- Chrome set to Japanese shows Japanese UI text; any other language falls back
  to English.
- All three extension pages render correctly in OS light and dark mode.
- Locale key drift fails `npm run build`.
- TypeScript typecheck, unit tests, and build pass.

## Plan update: Settings version migration keeps one-click cleanup

Date: 2026-06-10

Goal: Restore the intended default left-click behavior (immediate Archive and
close, no popup) for installs that stored settings under old builds.

Investigation:

- The initial MVP declared `default_popup` in the manifest and defaulted
  `manualPreviewRequired` to true, so left-click always opened the preview
  popup.
- "Extension action runs cleanup directly" (2026-06-07) and "Manual preview
  setting controls action popup" (2026-06-09) intentionally changed the
  default to one-click cleanup with the popup as an explicit opt-in.
- Installs that saved settings while the old default was true persisted
  `manualPreviewRequired: true` into `chrome.storage.local`. Because stored
  values win over defaults, updated builds kept opening the popup even though
  the default had changed — the stored true was a stale default, not a user
  choice.

Tasks:

- Add `settingsVersion` (currently 2) to `Settings` and stamp it on every
  merge and save.
- In `mergeSettingsWithDefaults()`, resolve `manualPreviewRequired` to false
  for stored settings without a `settingsVersion` stamp; honor the stored
  value only when `settingsVersion >= 2`. Other stored settings are kept.
- Record the one-click intent in requirements, architecture, data model, and
  AGENTS so a future change does not reintroduce a default popup.
- Add unit tests for legacy migration, versioned opt-in, and version stamping.

Done when:

- After updating from a pre-`settingsVersion` build, left-click runs Archive
  and close immediately without a popup.
- Enabling "Preview before manual cleanup" in the new Options UI persists and
  is honored across reloads.
- TypeScript typecheck, unit tests, and build pass.

## Plan update: Popup preview rescans after cleanup

Date: 2026-06-11

Goal: Prevent the preview popup from writing duplicate archive groups when the
user clicks "Archive and close" again after a finished run.

Investigation:

- The preview popup scanned tabs once on mount and kept that candidate list in
  component state.
- After a successful Archive and close the list was not rebuilt, so the button
  stayed enabled with candidates that referred to already-closed tabs.
- Because the cleanup flow saves the archive group before closing, a second
  click stored a duplicate archive group whose close attempts all failed
  against the safety re-check.
- Similar products refresh instead of freezing: OneTab transitions to its
  result page after sending tabs, and Tab Wrangler re-renders its popup list
  from live tab state. The non-preview action flow in this extension already
  follows that pattern by opening the Archive page after cleanup.

Tasks:

- Extract the popup's mount-time scan into a reusable `refreshScan()` routine.
- Re-run the scan after every Archive and close attempt (success, partial
  failure, and error) while keeping the run's status message visible.
- Clear held candidates when a scan fails so the action button cannot submit
  stale candidates.
- Add popup source tests and record the behavior in requirements and the test
  plan.

Done when:

- After a preview cleanup run, the popup shows a rescanned candidate list and
  the previous run's candidates cannot be resubmitted.
- A scan failure disables the Archive and close action instead of leaving the
  stale list actionable.
- TypeScript typecheck, unit tests, and build pass.

## Plan update: Pre-publication review follow-ups

Date: 2026-06-13

Goal: Act on the pre-publication review by making the time-based value visible,
adding archive data portability, and tightening robustness/polish — without
adding permissions or changing the one-click default behavior. The store
listing copy and submission package are tracked separately in
`docs/STORE_LISTING.md`.

Investigation:

- The stale-tab count was only ever shown inside the preview popup, which the
  default user never sees, so the core "time-stale tabs accumulating" signal was
  invisible.
- The manual action computed a rich run summary and discarded it; the Archive
  page opened with no confirmation of what was archived. `LastRunSummary` was
  written only by scheduled cleanup and never read by any surface.
- No in-extension UI linked to Options, so scheduled cleanup (the automation
  differentiator) was hard to discover.
- There was no way to export or import the archive (data lock-in vs OneTab), and
  group restore always opened tabs in the current window.
- `runScheduledCleanup` loaded settings outside its try/catch and the alarm
  handler had no `.catch()`, so a storage failure became an unhandled rejection.
  `countNormalTabsByWindow` hard-coded the pinned/incognito exclusion regardless
  of settings. `excludeAudible` had no Options control and there was no visible
  keyboard focus style.

Tasks:

- Add a toolbar badge (`src/chrome/badge.ts`) showing the count of stale,
  archive-eligible tabs. Refresh it on a periodic alarm, on startup/install, on
  settings changes, and on tab removal. No new permission (action badge is free).
- Persist a `manual`-source `LastRunSummary` from the action cleanup path and
  surface the last run on the Archive page as a persistent line plus a toast on
  a fresh run (reads `loadLastRunSummary` and `chrome.storage.onChanged`).
- Add a "Settings" link from the popup and the Archive page via
  `chrome.runtime.openOptionsPage` (`openOptionsPage` in `extensionPages.ts`).
- Add archive Export/Import as JSON (`src/core/archiveTransfer.ts` pure
  build/parse/validate plus `exportAllArchiveGroups` / `importArchiveGroups` in
  the storage adapter). Imported groups receive fresh group ids; import applies
  no retention pruning.
- Add "Restore in new window" for archive groups via `chrome.windows.create`
  with the group's URLs; the large-group confirmation wording adapts to the
  target window.
- Expose `excludeAudible` in the Options stale-candidate section.
- Move `loadSettings` inside `runScheduledCleanup`'s try/catch, wrap the
  failure-summary write, and add a `.catch()` to the scheduled alarm handler.
- Make `countNormalTabsByWindow` honor `excludePinned` / `excludeIncognito` so
  the keep-last-tab guard stays accurate when those exclusions are off.
- Add a `:focus-visible` outline in `base.css`.
- Rewrite the manifest `extensionDescription` (EN/JA) to lead with one-click,
  time-based archiving and optional scheduled cleanup.
- Update requirements, data model, security/privacy notes, test plan, and tests.

Done when:

- The default user sees a stale-tab count on the toolbar and a run confirmation
  on the Archive page without enabling the preview popup.
- Options is reachable from the popup and Archive page.
- Archive can be exported to and imported from JSON, and a group can be restored
  into a new window.
- Scheduled cleanup storage failures are recorded, not thrown.
- The one-click default, local-only storage, and permission set are unchanged.
- TypeScript typecheck, unit tests (152), and build pass.
