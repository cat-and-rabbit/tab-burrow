# Requirements

## Product name

Product name: **Tab Burrow**

Avoid naming the product "OneTab" or implying official compatibility. The extension may provide a OneTab-like archive flow, but it should be independent.

## Purpose

Users often leave many tabs open. Some tabs are still useful, while others have not been viewed for days or weeks. This extension helps reduce tab clutter by archiving and closing tabs that have not been viewed for a user-defined period.

## Core decision

Use **last viewed time** as the aging criterion.

For Chrome, this should primarily use `tabs.Tab.lastAccessed` when available. This value means the last time the tab became active in its window. It is not page interaction time.

## MVP scope

### Must have

- Manifest and package version must be set to a Chrome Web Store uploadable
  release value, starting with `1.0.0` for the first distribution build.
- The repository must include an MIT `LICENSE` file for OSS distribution.
- A public privacy policy must be available for Chrome Web Store review and
  must state that tab URL/title metadata is stored locally only and not sent to
  external servers.
- User can configure the stale threshold, initially in hours or days.
- User can run cleanup manually by left-clicking the extension action.
- After extension action cleanup, the Archive page opens.
- Extension archives tab metadata before closing tabs.
- Extension closes selected stale tabs after archiving succeeds.
- User can view archived groups.
- User can restore individual archived tabs.
- User can restore an entire archive group.
- Restoring a large archive group, currently 10 or more tabs, asks for
  confirmation with the number of tabs before opening them.
- User can delete archived records.
- User can choose whether successfully restored records are removed from Archive.
- Archive storage scales for long-running use without rewriting every archived
  group on each save.
- Archive list loading scales for long-running use without reading every
  archived group body on initial page load.
- Archive storage has a conservative retention or pruning path so saved tab
  metadata cannot grow forever without user control.
- User can configure optional archive retention days and maximum archive group
  count from Options.
- User can enable scheduled cleanup with a visible interval.
- Pinned, active, audible, special-scheme, and incognito tabs are excluded by default.
- Opening the Archive page after action cleanup should reuse an already-open Archive tab and activate it instead of creating duplicate tabs.
- The Options page should be declared in the manifest so Chrome exposes it from the extension Options entry, including the extension action right-click menu.
- The Options page should confirm successful saves with a temporary toast notification that slides in from the bottom center, not persistent inline text below the form.
- The Options page should group related settings into clear sections:
  stale-candidate criteria, scheduled cleanup timing, and Archive behavior.
- The scheduled cleanup interval field should be disabled when scheduled cleanup is off.
- User-facing hour inputs should show the unit beside the input, validate whole positive hours, and reject out-of-range values before saving.
- User-facing Archive retention inputs should allow blank values for no limit,
  validate whole positive values when filled, and explain that pruning happens
  before cleanup closes tabs.
- Options controls that use Chrome or Archive-specific terms should include
  short explanatory helper text, including that "last viewed" means last active
  in a Chrome window and does not track page edits, scrolling, or form activity.

### Should have

- User can exclude domains.
- User can choose whether to include discarded tabs.
- User can choose whether to keep the last normal tab in each window.
- User can set a maximum number of tabs processed in one run.
- User can see why each candidate was selected.
- User can see why excluded tabs were skipped.
- User can search archived tabs by title, URL, hostname, and archive group
  title from the Archive page.
- Archive search can reveal matching tab records even though normal Archive
  browsing keeps group details collapsed by default.
- User-facing extension text is localized through `chrome.i18n` with English
  and Japanese message catalogs. English is the `default_locale` fallback.
- Extension pages (popup, Options, Archive) follow the OS/browser appearance
  via `prefers-color-scheme` and support both light and dark mode.
- The toolbar action icon shows a badge with the number of stale,
  archive-eligible tabs so the time-based backlog is visible without opening any
  page. The badge needs no extra permission.
- After a manual or scheduled cleanup run, the Archive page shows the most recent
  run result (counts of tabs archived and closed), both as a persistent line and
  as a transient toast when a run just finished. The manual action path stores a
  `manual`-source last-run summary so this works on the default one-click flow.
- The popup and the Archive page expose a "Settings" link that opens the Options
  page through `chrome.runtime.openOptionsPage`.
- Users can export the whole archive to a JSON file and import an archive JSON
  file back. Imported groups receive fresh ids and import applies no retention
  pruning. Export/import use only local archive data and trigger no network.
- Users can restore an archive group into a new browser window in addition to
  the current window; the large-group confirmation states which window opens.
- Users can choose in Options whether tabs that are playing audio are excluded
  from archiving (`excludeAudible`).

### Later

- Auto-clean mode with conservative limits.
- Open all tabs from an archive group.
- Add batch or rate-limit controls beyond the MVP large-group confirmation gate.
- Add a prefix or inverted index for archive search if archive counts grow large
  enough that loading every search document per query becomes too expensive.
- Add more locales beyond English and Japanese.
- Tab group-aware restore.

## Explicit non-goals for MVP

- Do not integrate directly with OneTab storage.
- Do not inspect page content.
- Do not detect unsaved form input with content scripts.
- Do not require broad host permissions.
- Do not sync tab archives to an external server.
- Do not run analytics or telemetry.

## User stories

### Extension action cleanup

As a user, I want to choose whether left-clicking the extension icon archives
and closes stale tabs immediately or opens a preview first, so that I can balance
one-gesture cleanup with confirmation before a destructive action.

Acceptance criteria:

- The manifest action does not declare `default_popup`.
- `manualPreviewRequired` defaults to false.
- When `manualPreviewRequired` is false, the service worker clears the runtime
  action popup, left-click runs Archive and close immediately, and the Archive
  page opens or activates after cleanup finishes or fails.
- When `manualPreviewRequired` is true, the service worker sets the runtime
  action popup to `popup.html`, and left-click opens the preview before the user
  chooses Archive and close.
- After a preview-initiated Archive and close attempt finishes (success,
  partial failure, or error), the popup rescans open tabs and rebuilds the
  candidate list from the current state while keeping the run's result message
  visible. The finished run's candidate list is discarded, so repeating the
  action cannot write a duplicate archive group for tabs that run already
  archived.
- If a popup rescan fails, the held candidates are cleared and the Archive and
  close action is disabled instead of leaving a stale list actionable.
- The direct action handler loads settings, scans tabs, runs candidate
  selection, and calls the same archive-before-close flow used by other cleanup
  paths.
- If no stale candidates are found during direct action cleanup, no empty
  archive group is written and the Archive page still opens.
- Updating the extension never silently re-enables the preview popup. Builds
  before `settingsVersion` 2 defaulted `manualPreviewRequired` to true and
  persisted that default into stored settings; settings loaded without a
  `settingsVersion` stamp therefore resolve `manualPreviewRequired` to false.
  Only a preview opt-in saved with `settingsVersion` 2 or later is honored.
- Before closing, tabs are checked again and protected tabs are skipped if their state changed after the action click.

### Archive and close

As a user, I want old tabs to be saved before closing, so that I can restore them later if I need them.

Acceptance criteria:

- Archive record is written before `chrome.tabs.remove()` is called.
- If archive write fails, no tabs are closed.
- If closing fails for some tabs, the archive record still marks what happened.
- If the extension cannot re-check tab safety before closing, no tabs are closed.
- The action cleanup flow does not offer a save-only archive action.

### Restore

As a user, I want to restore archived tabs, so that the cleanup is reversible.

Acceptance criteria:

- User can restore one tab.
- User can restore all tabs in a group.
- Restoring a group with 10 or more tabs requires confirmation that includes the
  tab count and explains that the tabs open in the current Chrome window.
- In archive search results, restoring a large group makes clear that the action
  opens the whole group, not only the matching search rows.
- Restored records remain visible unless the user deletes them or enables the setting to remove restored records from Archive.
- When the remove-restored-records setting is enabled, only successfully restored records are removed; failed restore records remain in Archive.
- After a restore action, the Archive page keeps showing the archive list and reports the restore result inline.

### Archive deletion

As a user, I want to delete archived records, so that I control the local data
kept by the extension.

Acceptance criteria:

- User can delete a single archived tab record.
- User can delete an entire archive group.
- Deleting archive records does not close or restore tabs.

### Archive storage scalability

As a user, I want the extension to keep working after months of archive use, so
that scheduled cleanup and manual cleanup do not become slow or fail because the
archive history grew.

Acceptance criteria:

- The extension does not store all archive groups as one unbounded array under a
  single storage key.
- A new archive group can be saved without reading and rewriting every existing
  archive group.
- Archive list ordering is maintained through a compact index or equivalent
  metadata structure.
- The Archive page initial list is rendered from compact index entries and does
  not fetch every group's `items` array.
- A group's full record is loaded lazily only when the user expands it or starts
  an action that needs item-level data, such as restore or item deletion.
- The manifest requests `unlimitedStorage` for long-running local archive
  retention.
- Storage pruning runs before closing tabs when limits are enabled, and archive
  save failure still prevents tab closure.
- Users retain explicit control of archive deletion, and any automatic pruning
  behavior is documented and conservative.

### Archive search

As a user, I want to search saved tabs from the Archive page, so that I can
find a specific archived page without expanding every archive group.

Acceptance criteria:

- A search field is available on the Archive page.
- Search matches archived tab title, URL, hostname, and archive group title.
- Search is case-insensitive and trims extra whitespace.
- An empty search query shows the normal newest-first grouped Archive list with
  group details collapsed by default.
- A non-empty search query shows only matching archive groups and reveals the
  matching tab records without requiring the user to manually expand every
  group.
- Search results preserve restore and delete actions for matching items and
  groups.
- Search does not collect page content and does not send archive data outside
  `chrome.storage.local`.
- Search should not make the Archive page's initial empty-query load read every
  archived group body.

### Extension page navigation

As a user, I want action cleanup to take me to the existing Archive page when it
is already open, and I want settings to open from Chrome's standard extension
Options entry.

Acceptance criteria:

- If the Archive page is already open, action cleanup activates that tab instead of creating a new one.
- If the existing tab is in another normal window, the extension should focus that window when Chrome allows it.
- If the Archive page is not already open, the extension opens one new Archive tab.
- With manual preview disabled, the extension action does not open a popup UI
  on left-click.
- With manual preview enabled, the extension action opens the preview popup.
- The manifest declares `options_page: "options.html"` so Chrome exposes the Options page from extension management surfaces and the extension action right-click menu.

### Scheduled cleanup

As a user, I want the extension to periodically clean old tabs, so that I do not need to remember to do it.

Acceptance criteria:

- Scheduled cleanup is disabled by default.
- User explicitly enables it.
- Schedule uses a user-visible interval in hours, matching the stale threshold unit.
- The schedule interval control is only editable when scheduled cleanup is enabled.
- Re-initializing the service worker, starting Chrome, installing/updating the
  extension, or saving unchanged settings should not reset the next scheduled
  run when an existing alarm already uses the configured interval.
- Changing the schedule interval should replace the existing scheduled cleanup
  alarm with the new interval.
- Scheduled run should not close tabs without archiving first.
- Scheduled run should respect the same exclusions as manual cleanup.

### Options save feedback

As a user, I want each settings save to show a temporary toast from the bottom center of the page, so that repeated saves are easy to recognize without adding persistent content below the form.

Acceptance criteria:

- A successful save shows a temporary toast notification at the bottom center of the page.
- The toast enters by sliding up from below the viewport and exits by sliding back down.
- Repeated saves should show a fresh notification even when the message text is the same.
- Successful save feedback should not remain as persistent inline text below the form controls.

## Default settings

Recommended initial defaults:

- staleThresholdHours: 72
- manualPreviewRequired: false
- scheduledCleanupEnabled: false
- schedulePeriodMinutes: 1440
- user-visible schedule interval: 24 hours
- excludePinned: true
- excludeActive: true
- excludeAudible: true
- excludeIncognito: true
- allowedSchemes: `http:`, `https:`
- keepLastNormalTabInWindow: true
- maxTabsPerRun: 50
- archiveBeforeClose: true
- includeDiscardedTabs: true
- deleteRestoredArchiveRecords: false
