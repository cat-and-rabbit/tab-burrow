# Architecture

## Overview

The extension has four main areas:

1. Background service worker
2. Extension action click flow
3. Options UI
4. Archive UI

The business logic should be shared and testable. Chrome API calls should be isolated behind adapter modules.

```text
Chrome tabs API
  ↓
Tab adapter
  ↓
Pure stale-candidate logic
  ↓
Action click flow / scheduled runner
  ↓
Archive storage
  ↓
Tabs close API
```

## Manifest V3 components

### Background service worker

Responsibilities:

- Handle extension installation.
- Initialize default settings.
- Configure the runtime action popup from `manualPreviewRequired`.
- Register, preserve, replace, or clear alarms based on settings.
- Listen for extension action clicks.
- Run action cleanup and open the Archive page after the run.
- Run scheduled cleanup when alarms fire.
- Keep the toolbar action badge showing the current stale, archive-eligible tab
  count (`src/chrome/badge.ts`), refreshed on a periodic alarm, on
  startup/install, on settings changes, and on tab removal.
- Provide message handlers for UI pages.

The service worker should not contain UI-specific rendering code.

### Extension action

Product intent: left-click is a one-gesture cleanup command. It must archive
and close stale tabs immediately and open the Archive page. The preview popup
exists only as an explicit user opt-in (`manualPreviewRequired`); nothing may
reintroduce a popup as the default click behavior.

Responsibilities:

- Keep the manifest action free of a static `default_popup`.
- Set the runtime action popup to `popup.html` when `manualPreviewRequired` is
  true, and clear it when `manualPreviewRequired` is false.
- Guard the intent above across updates: the initial MVP both declared
  `default_popup` and defaulted `manualPreviewRequired` to true, so settings
  saved by those builds persist `manualPreviewRequired: true` as a stale
  default, not a user choice. `mergeSettingsWithDefaults()` resolves stored
  settings without a `settingsVersion` stamp to `manualPreviewRequired: false`
  (see `docs/DATA_MODEL.md`), so updated installs keep one-click cleanup.
- In the direct-click path, load current settings, query current tabs, run stale
  candidate selection, and run "Archive and close" when stale candidates exist.
- Open the archive page through a Chrome API wrapper that reuses an existing
  Archive tab when one is already open.

### Options page

Responsibilities:

- Edit stale threshold.
- Toggle whether manual cleanup opens a preview popup before Archive and close.
- Toggle scheduled cleanup.
- Set schedule interval in user-visible hours.
- Edit excluded domains.
- Choose whether tabs playing audio are excluded (`excludeAudible`).
- Choose whether restored records are removed from Archive after successful restore.
- Configure optional archive retention days and maximum archive group count.
- Configure safety options.
- Group controls by the user's decision: what counts as old, when cleanup runs,
  and Archive behavior.
- Disable the schedule interval control whenever scheduled cleanup is off.
- Pair hour inputs with visible unit suffixes and helper text for specialized
  concepts such as Chrome last-viewed semantics, discarded tabs, and
  restore-time Archive removal.
- Show successful saves as temporary bottom-center toast notifications that slide up on entry and slide down on exit.
- Be declared as the manifest `options_page` so Chrome exposes it from standard extension Options entry points, including the extension action right-click menu.

### Archive page

Responsibilities:

- Display archive group summaries from the compact index on initial load.
- Lazily load a group body only when the user expands that group or invokes an
  item-level action.
- Search archived tab records without making the empty-query initial page load
  read every group body.
- Restore a single tab.
- Restore all tabs in a group, into the current window or a new window.
- Confirm large whole-group restores before opening tabs; the confirmation
  includes the full tab count, names the target window (current or new), and
  warns search users that Restore group opens the whole archived group.
- Keep the archive list visible after restore actions while showing an inline status message.
- Remove successfully restored records from Archive when the user setting is enabled.
- Delete archive records.
- Show the most recent cleanup run (counts archived/closed) as a status line and
  a fresh-run toast, read from `lastRunSummary`.
- Export the whole archive to JSON and import an archive JSON file back.
- Link to the Options page via `chrome.runtime.openOptionsPage`.

## Extension page navigation

Bundled extension page navigation should avoid creating duplicate tabs. When
opening `archive.html`, the action flow or UI should call a Chrome API wrapper
rather than using a plain `target="_blank"` link.

The Options page is not opened from the action click itself. It is declared as
`options_page` in the manifest so Chrome provides the standard Options entry, and
the popup and Archive page additionally offer a "Settings" link that calls
`chrome.runtime.openOptionsPage()` for discoverability.

The wrapper should:

- Resolve the bundled page URL with `chrome.runtime.getURL()`.
- Query existing tabs for that URL.
- Activate the first matching tab with `chrome.tabs.update(tabId, { active: true })`.
- Focus the matching tab's window with `chrome.windows.update(windowId, { focused: true })` when a window ID is available.
- Create a new tab only when no matching tab exists.

Keep this wrapper separate from stale tab selection and archive/close logic.

## Archive page loading

The Archive page should use two loading paths:

- `loadArchiveGroupSummaries()` or equivalent: one storage read for
  `archiveGroupIndex`, returning newest-first `ArchiveGroupIndexEntry` values.
- `loadArchiveGroup(groupId)`: one group-body read for expansion, restore,
  per-item deletion, or full-group restore.

The existing `loadArchiveGroups()` style full-body load should not be used for
initial Archive page rendering. It can remain as a compatibility helper for
tests, migration checks, export flows, or other workflows that explicitly need
all group bodies. If a future workflow does need all bodies, prefer a batched
multi-key storage read over sequential per-group reads.

## Archive search

The Archive page should keep collapsed group summaries as the default browsing
state. A search query changes the page into a result view: matching groups stay
grouped, but matching tab rows are revealed automatically so the user does not
need to expand every group to inspect results.

Search should use storage and pure matching helpers rather than Chrome tabs
APIs. The preferred flow is:

```text
User types query
  ↓ debounce and normalize query tokens
Read archiveGroupIndex for group order and summaries
  ↓
Read per-group search documents such as archiveGroupSearch:<groupId>
  ↓
Match query tokens against group and item tokens
  ↓
Load authoritative ArchiveGroup bodies only for matching groups that need
display or restore/delete actions
```

The empty-query initial load must remain summary-first and should not read every
group body or every search document. Search-specific reads are acceptable after
the user enters a query, but they should use batched storage reads and avoid
sequential `1 + N` calls. The current search design may still read every
per-group search document for each non-empty query; that is acceptable for the
MVP, but a much larger archive, such as 10,000 groups, should move toward a
prefix or inverted search index so each debounced keystroke does not load every
search document.

Search matching should be deterministic and covered by unit tests. The matching
scope is archived tab title, URL, hostname, and archive group title. Search
tokens are derived from already-stored local archive metadata only; the feature
must not add content scripts, page-content collection, telemetry, external
search services, or broad host permissions.

## Suggested source layout

```text
src/
  background/
    serviceWorker.ts
    alarms.ts
    messageHandlers.ts
  chrome/
    tabsApi.ts
    storageApi.ts
  core/
    staleTabs.ts
    archive.ts
    domainRules.ts
    time.ts
  types/
    settings.ts
    archive.ts
    tab.ts
  ui/
    popup/
      main.ts
      App.vue
    options/
      main.ts
      App.vue
    archive/
      main.ts
      App.vue
  test/
    fixtures.ts
```

## Core flow: manual cleanup

```text
User left-clicks extension action
  ↓
Load settings
  ↓
Query all tabs
  ↓
Map Chrome tabs into internal NormalizedTab objects
  ↓
Run findStaleTabCandidates(tabs, settings, now)
  ↓
If no candidates, skip archive write and jump to Archive page
  ↓ candidates exist
Create ArchiveGroup from candidates
  ↓
Prune archive storage if a configured limit requires it
  ↓
Write ArchiveGroup to chrome.storage.local
  ↓
Re-query tabs and re-run candidate selection for archived tab IDs
  ↓
Close only still-safe archived tab IDs with chrome.tabs.remove()
  ↓
Open or activate Archive page
```

## Core flow: scheduled cleanup

### Scheduled alarm configuration

The scheduled cleanup alarm is named `scheduled-cleanup`. Alarm configuration
should preserve an existing alarm when scheduled cleanup is enabled and the
stored `schedulePeriodMinutes` matches the alarm's `periodInMinutes`. This
keeps Chrome startup, extension installation/update, service worker
re-initialization, and unchanged Options saves from resetting the next run time.

Configuration should create the alarm when it is missing, replace it when the
configured interval changes, and clear it when scheduled cleanup is disabled.

```text
Alarm fires
  ↓
Load settings
  ↓
If scheduled cleanup disabled, exit
  ↓
Query all tabs
  ↓
Run stale candidate selection
  ↓
Apply maxTabsPerRun
  ↓
Archive candidates
  ↓
Close archived candidates
  ↓
Save run summary
```

Scheduled cleanup must be opt-in and conservative. It should use the same candidate selection function as manual cleanup.

If scheduled cleanup is disabled, the alarm runner exits before querying tabs or writing archive records.

## Archive storage architecture

Archive storage must be append-friendly. Do not keep all archive groups in a
single unbounded array that is read and rewritten for every cleanup run.

Use a Chrome storage adapter with these responsibilities:

- Store each archive group under a stable per-group key, such as
  `archiveGroup:<groupId>`.
- Store compact ordering and summary metadata under `archiveGroupIndex`.
- Serialize write operations that read and update `archiveGroupIndex` through
  `navigator.locks.request("tab-burrow-archive", ...)` when the Locks API is
  available.
- Load the Archive page's initial list by reading `archiveGroupIndex` only.
- Fetch a full group record only when display or action handling needs its
  `items` array.
- Avoid `1 + N` sequential storage reads for the initial Archive page render.
- Save a new archive group by writing the group record and updating the compact
  index, not by rewriting every archived group.
- Replace or delete a group by touching only that group key plus the index.
- Migrate the legacy `archiveGroups` array layout idempotently before relying on
  split-key reads.
- Keep all Chrome storage calls behind `src/chrome/storageApi.ts` or a sibling
  adapter so UI and cleanup flows do not depend on storage key details.

The manifest should request `unlimitedStorage` with this storage redesign. That
permission does not replace retention: the extension should still support
explicit deletion and a conservative pruning policy for users who do not want an
unbounded local archive.

## Important implementation boundary

Do not call Chrome APIs directly from pure business logic. Use normalized inputs.

Example:

```ts
export interface NormalizedTab {
  id: number;
  windowId: number;
  index: number;
  url?: string;
  title?: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  incognito: boolean;
  discarded: boolean;
  lastAccessed?: number;
}
```

Then test `findStaleTabCandidates()` with ordinary objects.

## Candidate selection rules

A tab is a stale candidate when all of the following are true:

- It has a valid tab ID.
- It has a URL.
- The URL scheme is allowed.
- It is not protected by user settings.
- It is not discarded when `includeDiscardedTabs` is false.
- It has `lastAccessed` or a reliable fallback timestamp.
- Its last viewed time is older than the threshold.
- The current run limit has not been exceeded.

A tab is skipped when it is protected or unsupported. Store a skip reason for preview/debugging.

Recommended skip reasons:

- `active-tab`
- `pinned-tab`
- `audible-tab`
- `incognito-tab`
- `discarded-tab`
- `unsupported-scheme`
- `excluded-domain`
- `missing-last-accessed`
- `last-normal-tab-in-window`
- `not-old-enough`

## Error handling

Archive-first behavior is mandatory.

- If archive write fails, do not close tabs.
- If required migration or pruning fails before archive write, do not close tabs.
- After archive write succeeds, re-query tabs before closing and close only tabs that still pass candidate selection.
- If safety revalidation fails, do not close tabs and record the attempted tab IDs as failures.
- If tab close partly fails, preserve archive records and show a partial failure summary.
- If restore fails for a tab, show the failed URL and keep the record.
- After a restore succeeds or partly fails, refresh archive records in place and keep the Archive page on the list view.
- Large group restore confirmation is handled in the Archive UI before
  `restoreArchiveGroup()` opens any tabs. Restoring into the current window
  issues one `chrome.tabs.create({ url })` per item; restoring into a new window
  issues a single `chrome.windows.create({ url: [...] })` for the whole group.
  Deeper rate limiting remains future UX work.
- By default, successful restores mark records with `restoredAt`. When `deleteRestoredArchiveRecords` is enabled, delete only the successfully restored records. Keep failed restore records in Archive.

## Archive deletion

Archive records are user-owned local data. The archive UI should support
deleting a whole group or a single item. Deleting the final item in a group
removes the group. Deletion does not close or restore tabs.

## Localization and appearance

User-facing text resolves through `chrome.i18n` so Chrome picks the catalog
matching the browser UI language:

- `src/i18n/en.json` and `src/i18n/ja.json` are the single source of truth in
  Chrome `messages.json` format. `npm run locales`
  (`scripts/generate-locales.mjs`) copies them to
  `public/_locales/<locale>/messages.json` and fails the build when locale key
  sets drift apart. `npm run build` runs this step automatically.
- The manifest uses `__MSG_*__` placeholders for name, description, and action
  title, with `default_locale: "en"`.
- UI code calls `t(key, substitutions)` from `src/ui/shared/i18n.ts`. The
  helper delegates to `chrome.i18n.getMessage` and falls back to the bundled
  English catalog when `chrome.i18n` is unavailable (unit tests) or a key is
  missing. Positional placeholders use `$1`..`$9`.
- Stored archive data (group titles recorded at archive time) is not
  re-localized; only live UI text is.

Extension pages support light and dark mode. `src/ui/shared/base.css` defines
semantic color custom properties on `:root`, overrides them under
`@media (prefers-color-scheme: dark)`, and sets `color-scheme: light dark` so
native form controls follow the active theme.

## Browser compatibility note

The MVP targets Chrome. Do not claim full Firefox/Edge support until tested. The code may be organized so browser-specific adapters can be added later.
