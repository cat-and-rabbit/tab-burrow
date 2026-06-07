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
- Register or clear alarms based on settings.
- Listen for extension action clicks.
- Run action cleanup and open the Archive page after the run.
- Run scheduled cleanup when alarms fire.
- Provide message handlers for UI pages.

The service worker should not contain UI-specific rendering code.

### Extension action

Responsibilities:

- Load current settings.
- Query current tabs.
- Run stale candidate selection.
- Run "Archive and close" when stale candidates exist.
- Open the archive page through a Chrome API wrapper that reuses an existing Archive tab when one is already open.

### Options page

Responsibilities:

- Edit stale threshold.
- Toggle scheduled cleanup.
- Set schedule interval in user-visible hours.
- Edit excluded domains.
- Choose whether restored records are removed from Archive after successful restore.
- Configure safety options.
- Group controls by the user's decision: what counts as old, when cleanup runs,
  and Archive behavior.
- Disable the schedule interval control whenever scheduled cleanup is off.
- Pair hour inputs with visible unit suffixes and helper text for specialized
  concepts such as discarded tabs and restore-time Archive removal.
- Show successful saves as temporary bottom-center toast notifications that slide up on entry and slide down on exit.
- Be declared as the manifest `options_page` so Chrome exposes it from standard extension Options entry points, including the extension action right-click menu.

### Archive page

Responsibilities:

- Display archive groups.
- Search/filter archive records later.
- Restore a single tab.
- Restore all tabs in a group.
- Keep the archive list visible after restore actions while showing an inline status message.
- Remove successfully restored records from Archive when the user setting is enabled.
- Delete archive records.

## Extension page navigation

Bundled extension page navigation should avoid creating duplicate tabs. When
opening `archive.html`, the action flow or UI should call a Chrome API wrapper
rather than using a plain `target="_blank"` link.

The Options page is not opened from the action click. It is declared as
`options_page` in the manifest so Chrome provides the standard Options entry.

The wrapper should:

- Resolve the bundled page URL with `chrome.runtime.getURL()`.
- Query existing tabs for that URL.
- Activate the first matching tab with `chrome.tabs.update(tabId, { active: true })`.
- Focus the matching tab's window with `chrome.windows.update(windowId, { focused: true })` when a window ID is available.
- Create a new tab only when no matching tab exists.

Keep this wrapper separate from stale tab selection and archive/close logic.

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
Write ArchiveGroup to chrome.storage.local
  ↓
Re-query tabs and re-run candidate selection for archived tab IDs
  ↓
Close only still-safe archived tab IDs with chrome.tabs.remove()
  ↓
Open or activate Archive page
```

## Core flow: scheduled cleanup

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
- After archive write succeeds, re-query tabs before closing and close only tabs that still pass candidate selection.
- If safety revalidation fails, do not close tabs and record the attempted tab IDs as failures.
- If tab close partly fails, preserve archive records and show a partial failure summary.
- If restore fails for a tab, show the failed URL and keep the record.
- After a restore succeeds or partly fails, refresh archive records in place and keep the Archive page on the list view.
- By default, successful restores mark records with `restoredAt`. When `deleteRestoredArchiveRecords` is enabled, delete only the successfully restored records. Keep failed restore records in Archive.

## Archive deletion

Archive records are user-owned local data. The archive UI should support
deleting a whole group or a single item. Deleting the final item in a group
removes the group. Deletion does not close or restore tabs.

## Browser compatibility note

The MVP targets Chrome. Do not claim full Firefox/Edge support until tested. The code may be organized so browser-specific adapters can be added later.
