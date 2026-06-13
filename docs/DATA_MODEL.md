# Data Model

## Settings

```ts
export interface Settings {
  settingsVersion: number;
  staleThresholdHours: number;
  manualPreviewRequired: boolean;
  scheduledCleanupEnabled: boolean;
  schedulePeriodMinutes: number;
  excludePinned: boolean;
  excludeActive: boolean;
  excludeAudible: boolean;
  excludeIncognito: boolean;
  allowedSchemes: Array<'http:' | 'https:'>;
  excludedDomains: string[];
  keepLastNormalTabInWindow: boolean;
  maxTabsPerRun: number;
  archiveBeforeClose: true;
  includeDiscardedTabs: boolean;
  deleteRestoredArchiveRecords: boolean;
  archiveRetentionDays?: number;
  maxArchiveGroups?: number;
}
```

`schedulePeriodMinutes` is stored in minutes because `chrome.alarms` accepts
minute intervals. User-facing controls should display and edit this value in
whole hours.

`staleThresholdHours` and user-facing schedule interval hours should be whole
positive numbers. The Options UI currently accepts stale thresholds from 1 to
8760 hours and scheduled cleanup intervals from 1 to 720 hours.

`manualPreviewRequired` controls the extension action's runtime popup. When it
is false, the service worker clears the action popup and left-click performs
direct Archive and close. When it is true, the service worker sets the action
popup to `popup.html` so the user sees the preview first.

`settingsVersion` stamps stored settings with the schema version in effect
when they were saved. Version 2 changed the `manualPreviewRequired` default
from `true` to `false`. Stored settings without a `settingsVersion` predate
that change, so `mergeSettingsWithDefaults` treats their
`manualPreviewRequired` value as the old default rather than a user choice and
resolves it to `false`. Settings saved with `settingsVersion >= 2` keep the
stored value. Merged settings are always stamped with the current version.

Recommended default:

```ts
export const DEFAULT_SETTINGS: Settings = {
  settingsVersion: SETTINGS_VERSION, // currently 2
  staleThresholdHours: 72,
  manualPreviewRequired: false,
  scheduledCleanupEnabled: false,
  schedulePeriodMinutes: 1440,
  excludePinned: true,
  excludeActive: true,
  excludeAudible: true,
  excludeIncognito: true,
  allowedSchemes: ['http:', 'https:'],
  excludedDomains: [],
  keepLastNormalTabInWindow: true,
  maxTabsPerRun: 50,
  archiveBeforeClose: true,
  includeDiscardedTabs: true,
  deleteRestoredArchiveRecords: false,
};
```

The default scheduled cleanup interval is stored as `1440` minutes and shown to
users as `24` hours.

`deleteRestoredArchiveRecords` controls Archive restore behavior. When false,
successful restores mark records with `restoredAt` and keep them visible. When
true, successful restores remove those archive records instead. Failed restore
records must remain stored either way.

`archiveRetentionDays` and `maxArchiveGroups` are optional pruning limits. When
they are unset, the extension should not automatically prune archive records.

## Normalized tab

Use this instead of passing raw Chrome tabs into core logic.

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

## Candidate result

```ts
export type SkipReason =
  | 'active-tab'
  | 'pinned-tab'
  | 'audible-tab'
  | 'incognito-tab'
  | 'discarded-tab'
  | 'unsupported-scheme'
  | 'excluded-domain'
  | 'missing-last-accessed'
  | 'last-normal-tab-in-window'
  | 'not-old-enough'
  | 'run-limit-exceeded';

export interface StaleCandidate {
  tab: NormalizedTab;
  ageMs: number;
  lastViewedAt: number;
}

export interface SkippedTab {
  tab: NormalizedTab;
  reason: SkipReason;
}

export interface CandidateScanResult {
  candidates: StaleCandidate[];
  skipped: SkippedTab[];
  scannedAt: number;
}
```

## Archive group

Store one cleanup run as one group. This makes restore and deletion easier.

```ts
export interface ArchiveGroup {
  id: string;
  createdAt: number;
  source: 'manual' | 'scheduled';
  thresholdHours: number;
  title: string;
  items: ArchiveItem[];
  closeResult?: CloseResult;
}

export interface ArchiveItem {
  id: string;
  originalTabId: number;
  url: string;
  title: string;
  favIconUrl?: string;
  lastAccessed: number;
  archivedAt: number;
  originalWindowId: number;
  originalIndex: number;
  restoredAt?: number;
}

export interface CloseResult {
  attemptedTabIds: number[];
  closedTabIds: number[];
  failed: Array<{
    tabId: number;
    message: string;
  }>;
}
```

`failed` includes both Chrome close failures and fail-closed safety decisions
made after archive storage, such as a tab becoming active between preview and
close.

## Storage keys

Archive storage must not rely on one unbounded `archiveGroups` array for
long-running use. Use an index-plus-record layout so saving a new group can write
the group record and update compact metadata without rewriting every historical
group.

```ts
export const STORAGE_KEYS = {
  settings: 'settings',
  archiveGroups: 'archiveGroups',
  archiveGroupIndex: 'archiveGroupIndex',
  lastRunSummary: 'lastRunSummary',
} as const;
```

`archiveGroups` is the legacy single-key array layout. New storage code should
read it only for migration and backward compatibility.

Group records should be stored under generated keys:

```ts
type ArchiveGroupStorageKey = `archiveGroup:${string}`;
```

Search support should not force the Archive page's empty-query initial load to
read every `ArchiveGroup` body. Keep `ArchiveGroup` as the authoritative
restore record and store search-specific metadata separately:

```ts
type ArchiveGroupSearchStorageKey = `archiveGroupSearch:${string}`;
```

The compact index should store group IDs newest-first and enough summary
metadata to render the Archive list without reading every group body when
possible.

```ts
export interface ArchiveGroupIndexEntry {
  id: string;
  createdAt: number;
  source: 'manual' | 'scheduled';
  title: string;
  itemCount: number;
}

export interface ArchiveGroupIndex {
  schemaVersion: 1;
  groupIds: string[];
  entries: ArchiveGroupIndexEntry[];
}
```

`ArchiveGroupIndexEntry` is the Archive page's initial list model. It should
contain only compact group-level metadata. It must not duplicate tab item URLs or
titles, because those belong in the per-group `ArchiveGroup` record and should be
loaded lazily when a group is expanded or an action needs item-level data.

The current split-key storage is suitable for restoration and lazy group
loading, but it is not by itself ideal for full Archive search because
item-level URL/title data lives only in `ArchiveGroup.items`. Searching all
archived tab records by repeatedly loading every group body would undermine the
lazy-loading design. Prefer separate per-group search documents:

```ts
export interface ArchiveGroupSearchDocument {
  schemaVersion: 1;
  groupId: string;
  updatedAt: number;
  groupTokens: string[];
  items: ArchiveItemSearchEntry[];
}

export interface ArchiveItemSearchEntry {
  itemId: string;
  tokens: string[];
}
```

Search tokens should be derived only from already-stored archive metadata:
archive group title, archived tab title, URL, and hostname. Do not tokenize or
store page content. Search result display should still load the authoritative
`ArchiveGroup` body for matching groups before showing item titles, URLs,
restore state, or delete/restore actions.

Search documents must be maintained with the group record:

- Saving a new archive group writes `archiveGroup:<id>`,
  `archiveGroupSearch:<id>`, and the compact `archiveGroupIndex`.
- Replacing a group or deleting archive items updates the matching search
  document.
- Deleting a group removes both the group body and search document.
- Restore actions that keep records visible can leave searchable entries in
  place; restore actions that remove records must update or delete the search
  document.
- If writing the group search document fails during archive save, treat it as
  an archive-save failure and do not close tabs.
- Legacy or pre-search archives can build missing search documents from the
  stored `ArchiveGroup` body during migration or a conservative search backfill.

Migration from the legacy `archiveGroups` array should be idempotent:

- Read the legacy array once.
- Write each valid group to `archiveGroup:<id>`.
- Write `archiveGroupIndex`.
- Keep archive-before-close behavior fail-closed while migrating.
- Remove or ignore the legacy key only after the split-key layout is verified.

Archive write paths that read and update `archiveGroupIndex` should be
serialized with the `tab-burrow-archive` Locks API lock when available. This
prevents overlapping save, replace, delete, restore, and prune operations from
dropping compact index updates.

## Last run summary

Store the most recent cleanup run summary for extension page status.

```ts
export interface LastRunSummary {
  id: string;
  source: 'manual' | 'scheduled';
  ranAt: number;
  status: 'completed' | 'no-candidates' | 'failed';
  scannedTabCount: number;
  candidateCount: number;
  skippedCount: number;
  archivedTabCount: number;
  closedTabCount: number;
  failedCloseCount: number;
  message?: string;
}
```

Both the manual extension-action path and scheduled cleanup write this record
(`source` is `manual` or `scheduled`). The Archive page reads it on load and on
`chrome.storage.onChanged` to show the most recent run as a status line and a
fresh-run toast. The record holds counts only — no tab URLs or titles.

## Archive export and import

Export serializes every archive group into a single JSON document the user
downloads; import validates such a document and saves its groups back with fresh
group ids (so re-importing never collides with existing records). Both are
local-only file operations.

```ts
export interface ArchiveExport {
  app: 'tab-burrow';
  schemaVersion: 1;
  exportedAt: number;
  groups: ArchiveGroup[];
}
```

The `app` marker and `schemaVersion` let import reject unrelated or unsupported
files. Import applies no retention/max-group pruning; it is an explicit restore
of user data.

## Storage strategy

For the MVP, use `chrome.storage.local`.

Notes:

- Keep archive data compact.
- Request `unlimitedStorage` because the product is intended for long-running
  local archive retention.
- Add retention or pruning before archive data can grow without bound.
- Prefer conservative defaults: no automatic deletion unless the behavior is
  visible and documented, or use an explicit high-water mark with user control.
- Consider export/import before deleting old archive data automatically.
- Do not store page content.

## Domain matching

Store excluded domains as user-entered strings, then normalize them.

Examples:

```text
example.com
*.example.com
mail.google.com
```

MVP may support exact hostname matching first. Wildcards can be a later task if needed.
