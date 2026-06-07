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
- Preserves deterministic ordering.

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

### Settings

Cases:

- Loads defaults when no storage exists.
- Merges stored partial settings with defaults.
- Rejects invalid stale threshold.
- Rejects invalid schedule interval hours.
- Converts schedule interval hours to alarm minutes.

## Integration-style tests with mocks

### Archive-before-close

Mock `storage.set` and `tabs.remove`.

Cases:

- If archive save succeeds, close is called with expected tab IDs.
- If archive save fails, close is not called.
- Manual popup cleanup exposes only Archive and close, with no save-only archive action.
- Before closing, tabs are revalidated and protected tabs are not removed.
- If safety revalidation fails, close is not called.
- If close fails, archive record remains saved and result shows failure.

### Archive deletion

Mock `chrome.storage.local`.

Cases:

- Deletes an archive group.
- Deletes one archive item while preserving the group.
- Deletes the group when its final item is removed.

### Extension page navigation

Mock `chrome.tabs` and `chrome.windows`.

Cases:

- Opening the Archive page activates an existing `archive.html` tab when one exists.
- Opening the Archive page creates a new tab only when no matching extension page tab exists.
- Existing tabs in another window trigger a window focus attempt when a window ID is available.
- The manifest keeps `options_page: "options.html"` so Chrome exposes the standard Options entry.

### Scheduled runner

Cases:

- Does nothing when scheduled cleanup is disabled.
- Runs when enabled.
- Uses maxTabsPerRun.
- Uses same candidate selection as manual cleanup.

## Manual test checklist

Use a separate Chrome profile for manual testing.

1. Load unpacked extension.
2. Open several test tabs.
3. Pin one tab.
4. Play audio in one tab if possible.
5. Open a special URL such as `chrome://extensions`.
6. Set threshold very low for testing.
7. Open popup and confirm candidate/skipped lists.
8. Confirm the popup shows only Archive and close for manual cleanup.
9. Run archive and close.
10. Confirm archived tabs closed.
11. Open archive page.
12. Restore one tab.
13. Confirm the archive list stays visible and the restored item shows restored state.
14. Restore a group.
15. Confirm the archive list stays visible and restore status is shown inline.
16. Delete one archive item.
17. Delete one archive group.
18. Add excluded domain and confirm it is skipped.
19. Disable discarded tab inclusion and confirm discarded tabs are skipped.
20. Set a scheduled cleanup interval in hours, enable scheduled cleanup, and confirm alarm setup.
21. Disable scheduled cleanup and confirm alarm is cleared.
22. Open Archive from the popup twice and confirm the existing Archive tab is activated instead of duplicating.
23. Confirm the popup does not show an Options button.
24. Right-click the extension action and choose Options, then confirm `options.html` opens.

## Regression tests

Add tests whenever a bug is found. If Codex repeats a mistake, update AGENTS.md or the relevant docs with a concrete rule.
