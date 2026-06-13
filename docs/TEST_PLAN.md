# Test Plan

## Testing principle

Do not test tab closing by closing real user tabs in automated tests. Extract business logic into pure functions and mock Chrome API adapters.

## Unit tests

### Candidate selection

Test `findStaleTabCandidates()`.

Cases:

- Returns old inactive normal HTTP tab as candidate.
- Returns old inactive normal HTTPS tab as candidate.
- Skips active tab when `excludeActive` is true.
- Skips pinned tab when `excludePinned` is true.
- Skips audible tab when `excludeAudible` is true.
- Skips incognito tab when `excludeIncognito` is true.
- Skips discarded tab when `includeDiscardedTabs` is false.
- Skips `chrome://`, `chrome-extension://`, `about:`, `file:`, and unsupported URLs by default.
- Skips excluded domain.
- Skips missing `lastAccessed`.
- Skips not-old-enough tab.
- Applies `maxTabsPerRun`.
- Counts a pinned tab in the keep-last-tab pool when `excludePinned` is off so
  the guard does not wrongly protect every tab in the window.
- Preserves deterministic ordering.

### Toolbar badge

Test `src/chrome/badge.ts`.

Cases:

- `formatStaleTabBadgeText` is empty for zero/negative/NaN, shows the count up to
  999, and caps higher counts as `999+`.
- `computeStaleTabCount` counts stale candidates, excludes protected tabs, and
  includes tabs deferred only by the per-run cap.
- `refreshStaleTabBadge` writes the stale count and a badge background color, and
  clears the badge when nothing is stale.

### Archive export/import

Test `src/core/archiveTransfer.ts`.

Cases:

- `buildArchiveExport` wraps groups with the app marker, schema version, and a
  deep clone of the groups.
- `parseArchiveExport` round-trips built exports and returns an empty array for a
  valid-but-empty export.
- `parseArchiveExport` throws for non-objects, wrong app marker, unsupported
  schema version, a non-array groups field, and malformed groups.
- `withFreshGroupIds` assigns new group ids, preserves items and item ids, and
  does not mutate the input.

### Domain rules

Cases:

- Exact hostname match.
- Case-insensitive matching.
- Leading/trailing spaces are normalized.
- Invalid domain patterns do not crash.

### Archive creation

Cases:

- Creates group with stable shape.
- Includes URL/title/favicon/lastAccessed/archivedAt/window/index.
- Does not include page content.
- Handles missing title by falling back to URL.

### Archive search matching

Test pure query normalization and matching helpers.

Cases:

- Trims extra whitespace and treats case differences as equivalent.
- Matches archive group title.
- Matches archived tab title.
- Matches full URL tokens.
- Matches hostname tokens.
- Requires every query token to match the same group or item.
- Ignores empty queries.
- Does not require Chrome APIs.

### Settings

Cases:

- Loads defaults when no storage exists.
- Merges stored partial settings with defaults.
- Rejects invalid stale threshold values, including 0, negatives, and decimals.
- Rejects invalid schedule interval hours, including 0, negatives, and decimals.
- Converts schedule interval hours to alarm minutes.
- Merges `deleteRestoredArchiveRecords` and defaults it to false.
- Merges archive retention or max-group limits when those settings are added.
- Clears archive retention or max-group limits when Options saves blank values.
- Resolves `manualPreviewRequired` to false for stored settings without a
  `settingsVersion` stamp (legacy default migration).
- Honors stored `manualPreviewRequired` when `settingsVersion` is 2 or later.
- Stamps merged settings with the current `settingsVersion`.

### Localization

Cases:

- `t()` falls back to the bundled English catalog when `chrome.i18n` is
  unavailable.
- Positional `$1..$9` substitution works and unmatched placeholders stay
  literal.
- English and Japanese catalogs define identical key sets.
- Each key uses the same placeholder set in every locale.

### ID generation

Test `createId()`.

Cases:

- Uses `crypto.randomUUID()` when available.
- Falls back to timestamp plus random suffix when `crypto.randomUUID()` is not
  available.
- Preserves the caller-provided prefix.

## Integration-style tests with mocks

### Archive storage

Mock `chrome.storage.local`.

Cases:

- Saves a new archive group by writing a per-group key and compact index instead of rewriting every archive group.
- Loads archive group summaries with one index read and no per-group body reads.
- Loads archive groups from the split-key layout in newest-first order.
- Loads one archive group body by ID only when requested.
- Migrates the legacy single-key `archiveGroups` array into per-group keys and an index idempotently.
- Replaces a group by updating only that group key plus index metadata.
- Deletes a group by removing that group key and updating the index.
- Deletes an item inside one group without reading or rewriting unrelated group records.
- Runs configured retention/pruning before archive save and before any tab close.
- Serializes concurrent archive index writes through `navigator.locks` when the
  Locks API is available.
- If migration, pruning, or archive save fails, no tab removal is attempted.
- Handles `chrome.storage.local` quota or write errors as archive-save failures.

### Archive search storage

Mock `chrome.storage.local`.

Cases:

- Saves a per-group search document when saving a new archive group.
- Builds search tokens only from group title, item title, URL, and hostname.
- Does not store page content in search documents.
- Updates the search document when replacing a group or deleting archive items.
- Removes the search document when deleting or pruning a group.
- Updates or removes search entries when restore-time archive removal deletes
  records.
- Migrates or backfills missing search documents from existing stored group
  bodies.
- If a search-document write fails while saving a new archive group, no tab
  removal is attempted.
- Searches use batched search-document reads and do not load full group bodies
  until matching groups need display or actions.

### Extension action cleanup

Mock `storage.set` and `tabs.remove`.

Cases:

- Left-click action cleanup archives and closes stale candidates before opening Archive.
- Left-click action cleanup opens Archive without writing an empty archive group when no candidates are found.
- Left-click action cleanup still opens Archive when cleanup fails before closing.
- Left-click action cleanup persists a `manual`-source last-run summary so the
  Archive page can confirm the run.
- The manifest action does not declare `default_popup`.
- `manualPreviewRequired: true` configures the runtime action popup as
  `popup.html`.
- `manualPreviewRequired: false` clears the runtime action popup so direct
  action cleanup handles left-click.
- Settings changes update the runtime action popup without requiring a reload.
- The preview popup rescans tabs after an Archive and close attempt and does
  not reuse the finished run's candidate list.
- A failed popup rescan clears held candidates so the action cannot resubmit
  stale candidates.
- If archive save succeeds, close is called with expected tab IDs.
- If archive save fails, close is not called.
- Before closing, tabs are revalidated and protected tabs are not removed.
- If safety revalidation fails, close is not called.
- If close fails, archive record remains saved and result shows failure.

### Archive deletion

Mock `chrome.storage.local`.

Cases:

- Deletes an archive group.
- Deletes one archive item while preserving the group.
- Deletes the group when its final item is removed.

### Restore

Mock `chrome.tabs.create` and `chrome.storage.local`.

Cases:

- Restores one item and marks it with `restoredAt` by default.
- Restores a group and marks successful items with `restoredAt` by default.
- Restores a group into a new window via a single `chrome.windows.create` call
  and marks the items restored.
- Marks every item failed when the new window cannot be created, leaving the
  archive record unchanged.
- Requires confirmation before restoring a large group, currently 10 or more
  tabs, and cancels before opening tabs when the user declines.
- Large restore confirmation text includes the full group count and, in search
  mode, warns that Restore group opens the whole group.
- Deletes successfully restored item records when `deleteRestoredArchiveRecords` is enabled.
- Deletes only successful records when a group restore partly fails.
- Removes a group when every item in it is restored and deleted.
- Keeps failed restore records stored.

### Archive page lazy loading

Mock `chrome.storage.local` and restore/delete adapters.

Cases:

- Initial Archive page load renders group summaries from `archiveGroupIndex`
  without reading each `archiveGroup:<id>` key.
- Expanding one group reads only that group's body.
- Restore one item, restore a group, and delete one item load the target group
  body before acting.
- Refresh after restore updates the summary list and only reloads expanded group
  bodies that remain visible.

### Archive page search

Mock `chrome.storage.local` and restore/delete adapters.

Cases:

- Empty-query initial load renders the same collapsed summary list as the lazy
  loading path.
- Typing a search query shows matching groups only.
- Matching tab rows are revealed in search mode without manually expanding each
  group.
- Clearing the search returns to the collapsed summary list.
- Restore one item, restore a group, delete one item, and delete one group still
  work from search results.
- Large group restore from search results uses the full group item count for
  confirmation instead of the matching-row count.
- Search errors are reported without deleting archive data or closing tabs.

### Extension page navigation

Mock `chrome.tabs` and `chrome.windows`.

Cases:

- Opening the Archive page activates an existing `archive.html` tab when one exists.
- Opening the Archive page creates a new tab only when no matching extension page tab exists.
- Existing tabs in another window trigger a window focus attempt when a window ID is available.
- The manifest keeps `options_page: "options.html"` so Chrome exposes the standard Options entry.

### Scheduled alarm configuration

Mock `chrome.alarms`.

Cases:

- Creates the scheduled cleanup alarm when scheduled cleanup is enabled and no
  existing alarm is present.
- Keeps the existing scheduled cleanup alarm when its `periodInMinutes` matches
  the configured `schedulePeriodMinutes`.
- Replaces the scheduled cleanup alarm when the configured interval changes.
- Clears the scheduled cleanup alarm when scheduled cleanup is disabled.

### Scheduled runner

Cases:

- Does nothing when scheduled cleanup is disabled.
- Runs when enabled.
- Uses maxTabsPerRun.
- Uses same candidate selection as manual cleanup.
- Records a failed run summary without throwing when settings cannot be loaded.

## Manual test checklist

Use a separate Chrome profile for manual testing.

1. Load unpacked extension.
2. Open several test tabs.
3. Pin one tab.
4. Play audio in one tab if possible.
5. Open a special URL such as `chrome://extensions`.
6. Set threshold very low for testing.
7. Confirm "Preview before manual cleanup" is off, then left-click the extension action.
8. Confirm the Archive page opens or activates.
9. Confirm stale tabs were archived and closed.
10. Confirm archived tabs closed.
11. Open archive page.
12. Restore one tab.
13. Confirm the archive list stays visible and the restored item shows restored state.
14. Restore a group.
15. Confirm the archive list stays visible and restore status is shown inline.
16. Enable "Remove restored records from Archive" in Options.
17. Restore one tab and confirm the restored record is removed from Archive.
18. Restore a group and confirm successful records are removed from Archive.
19. Delete one archive item.
20. Delete one archive group.
21. Add excluded domain and confirm it is skipped.
22. Disable discarded tab inclusion and confirm discarded tabs are skipped.
23. Set a scheduled cleanup interval in hours, enable scheduled cleanup, and confirm alarm setup.
24. Disable scheduled cleanup and confirm alarm is cleared.
25. Left-click the extension action twice while preview is off and confirm the existing Archive tab is activated instead of duplicating.
26. Enable "Preview before manual cleanup", left-click the extension action, and confirm the popup preview opens instead of immediately closing tabs.
27. Right-click the extension action and choose Options, then confirm `options.html` opens.
28. Confirm the manifest includes `unlimitedStorage` after the archive storage scaling update is implemented.
29. In Options, set Archive retention and Maximum archive groups, then confirm the values save.
30. Clear those Options fields and confirm the archive limits are removed.
31. Create enough archive groups to verify that saving one more group does not rewrite every historical group.
32. Enable any configured archive retention or max-group limit and confirm pruning happens before stale tabs are closed.
33. Search Archive by part of an archived tab title and confirm matching tab rows are shown.
34. Search Archive by hostname or URL text and confirm matching groups are shown.
35. Clear Archive search and confirm the normal collapsed group list returns.
36. Restore and delete matching records from search results and confirm the results refresh correctly.
37. Set the Chrome UI language to Japanese, reload the extension, and confirm popup, Options, and Archive text plus the action tooltip are Japanese; switch back to English and confirm English text returns.
38. Toggle the OS appearance between light and dark and confirm all three extension pages switch palettes and stay readable.
39. With settings saved by a pre-`settingsVersion` build (no `settingsVersion` in stored settings), reload the updated extension and confirm left-click runs cleanup immediately without the preview popup, while other saved settings such as the stale threshold are preserved.
40. With preview enabled, run "Archive and close" from the popup and keep the popup open: confirm the result message stays visible, the candidate list refreshes (normally to zero candidates) and the button disables, and the Archive page contains only one new group for that run.
41. With several stale tabs present, confirm the toolbar action shows a badge count, and that the badge drops after a cleanup run closes those tabs.
42. After a one-click (preview off) cleanup, confirm the Archive page shows a "Last cleanup" line and a toast confirming how many tabs were archived and closed.
43. From the popup and from the Archive page, click "Settings" and confirm `options.html` opens.
44. In Options, toggle "Skip tabs that are playing audio" off, then confirm an old audible tab becomes an archive candidate.
45. On the Archive page, click Export and confirm a JSON file downloads; then Import that file and confirm the groups reappear (with new ids) and no network request is made.
46. Restore a group with "Restore in new window" and confirm the group's tabs open in a new Chrome window with the large-group confirmation naming a new window.
47. Tab through the popup, Options, and Archive controls with the keyboard and confirm a visible focus outline appears on each control.

## Regression tests

Add tests whenever a bug is found. If Codex repeats a mistake, update AGENTS.md or the relevant docs with a concrete rule.
