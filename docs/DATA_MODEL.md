# Data Model

## Settings

```ts
export interface Settings {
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
}
```

`schedulePeriodMinutes` is stored in minutes because `chrome.alarms` accepts
minute intervals. User-facing controls should display and edit this value in
whole hours.

`staleThresholdHours` and user-facing schedule interval hours should be whole
positive numbers. The Options UI currently accepts stale thresholds from 1 to
8760 hours and scheduled cleanup intervals from 1 to 720 hours.

Recommended default:

```ts
export const DEFAULT_SETTINGS: Settings = {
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

```ts
export const STORAGE_KEYS = {
  settings: 'settings',
  archiveGroups: 'archiveGroups',
  lastRunSummary: 'lastRunSummary',
} as const;
```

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

## Storage strategy

For the MVP, use `chrome.storage.local`.

Notes:

- Keep archive data compact.
- Consider retention cleanup later.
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
