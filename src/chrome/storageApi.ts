import { mergeSettingsWithDefaults } from '../core/settings';
import {
  createArchiveGroupSearchDocument,
  findArchiveSearchMatches,
  normalizeArchiveSearchQuery
} from '../core/archiveSearch';
import {
  STORAGE_KEYS,
  type ArchiveGroupIndex,
  type ArchiveGroupIndexEntry,
  type ArchiveGroupSearchDocument,
  type ArchiveGroupSearchResult,
  type ArchiveGroup,
  type LastRunSummary,
  type Settings
} from '../types';

export interface ExtensionStorageArea {
  get(key: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove?(key: string | string[]): Promise<void>;
}

export interface ArchiveStorageOptions {
  archiveRetentionDays?: number;
  maxArchiveGroups?: number;
  now?: number;
}

interface ArchiveStorageLockManager {
  request<T>(name: string, callback: () => Promise<T> | T): Promise<T>;
}

interface NavigatorWithArchiveLocks {
  locks?: ArchiveStorageLockManager;
}

const ARCHIVE_GROUP_KEY_PREFIX = 'archiveGroup:';
const ARCHIVE_GROUP_SEARCH_KEY_PREFIX = 'archiveGroupSearch:';
const ARCHIVE_STORAGE_LOCK_NAME = 'tab-burrow-archive';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function loadSettings(
  storageArea = getLocalStorageArea()
): Promise<Settings> {
  const storedValues = await storageArea.get(STORAGE_KEYS.settings);

  return mergeSettingsWithDefaults(storedValues[STORAGE_KEYS.settings]);
}

export async function saveSettings(
  settings: unknown,
  storageArea = getLocalStorageArea()
): Promise<Settings> {
  const normalizedSettings = mergeSettingsWithDefaults(settings);

  await storageArea.set({
    [STORAGE_KEYS.settings]: normalizedSettings
  });

  return normalizedSettings;
}

export async function loadArchiveGroups(
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const storageKeys = archiveGroupIndex.groupIds.map(archiveGroupStorageKey);

  if (storageKeys.length === 0) {
    return [];
  }

  const storedValues = await storageArea.get(storageKeys);

  return storageKeys
    .map((storageKey) => storedValues[storageKey])
    .filter(isArchiveGroup);
}

export async function loadArchiveGroupSummaries(
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroupIndexEntry[]> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const entriesById = new Map(
    archiveGroupIndex.entries.map((entry) => [entry.id, entry])
  );

  return archiveGroupIndex.groupIds
    .map((groupId) => entriesById.get(groupId))
    .filter(isArchiveGroupIndexEntry);
}

export async function loadArchiveGroup(
  groupId: string,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup | undefined> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);

  if (!archiveGroupIndex.groupIds.includes(groupId)) {
    return undefined;
  }

  return loadArchiveGroupFromKey(groupId, storageArea);
}

export async function searchArchiveGroups(
  query: string,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroupSearchResult[]> {
  if (normalizeArchiveSearchQuery(query).length === 0) {
    return [];
  }

  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);

  if (archiveGroupIndex.groupIds.length === 0) {
    return [];
  }

  const searchDocuments = await loadArchiveGroupSearchDocuments(
    archiveGroupIndex.groupIds,
    storageArea
  );
  const matches = findArchiveSearchMatches(query, searchDocuments);

  if (matches.length === 0) {
    return [];
  }

  const groupIds = matches.map((match) => match.groupId);
  const groupsById = await loadArchiveGroupsById(groupIds, storageArea);
  const summariesById = new Map(
    archiveGroupIndex.entries.map((entry) => [entry.id, entry])
  );

  return matches
    .map((match): ArchiveGroupSearchResult | undefined => {
      const group = groupsById.get(match.groupId);
      const summary = summariesById.get(match.groupId);

      if (group === undefined || summary === undefined) {
        return undefined;
      }

      return {
        summary,
        group,
        matchingItemIds: match.matchingItemIds
      };
    })
    .filter((result): result is ArchiveGroupSearchResult => result !== undefined);
}

export async function saveArchiveGroup(
  archiveGroup: ArchiveGroup,
  storageArea = getLocalStorageArea(),
  options: ArchiveStorageOptions = {}
): Promise<ArchiveGroup> {
  return withArchiveStorageLock(() =>
    saveArchiveGroupUnlocked(archiveGroup, storageArea, options)
  );
}

// Load every archive group body. Used only for explicit user-triggered export,
// never for the Archive page initial render, which stays summary-first.
export async function exportAllArchiveGroups(
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  return loadArchiveGroups(storageArea);
}

// Save imported archive groups under a single lock. Groups are written oldest
// first so the newest imported group ends up at the front of the index. No
// retention/max pruning is applied: an import is an explicit restore of data.
export async function importArchiveGroups(
  groups: readonly ArchiveGroup[],
  storageArea = getLocalStorageArea()
): Promise<number> {
  if (groups.length === 0) {
    return 0;
  }

  return withArchiveStorageLock(async () => {
    for (const group of [...groups].reverse()) {
      await saveArchiveGroupUnlocked(group, storageArea, {});
    }

    return groups.length;
  });
}

export async function replaceArchiveGroup(
  archiveGroup: ArchiveGroup,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  return withArchiveStorageLock(async () => {
    await replaceArchiveGroupUnlocked(archiveGroup, storageArea);

    return loadArchiveGroups(storageArea);
  });
}

export async function deleteArchiveGroup(
  groupId: string,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  return withArchiveStorageLock(async () => {
    await deleteArchiveGroupRecordUnlocked(groupId, storageArea);

    return loadArchiveGroups(storageArea);
  });
}

export async function deleteArchiveGroupRecord(
  groupId: string,
  storageArea = getLocalStorageArea()
): Promise<void> {
  await withArchiveStorageLock(() =>
    deleteArchiveGroupRecordUnlocked(groupId, storageArea)
  );
}

export async function deleteArchiveItem(
  groupId: string,
  itemId: string,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  return deleteArchiveItems(groupId, [itemId], storageArea);
}

export async function deleteArchiveItems(
  groupId: string,
  itemIds: readonly string[],
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  return withArchiveStorageLock(async () => {
    await deleteArchiveItemsFromGroupUnlocked(groupId, itemIds, storageArea);

    return loadArchiveGroups(storageArea);
  });
}

export async function deleteArchiveItemsFromGroup(
  groupId: string,
  itemIds: readonly string[],
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup | undefined> {
  return withArchiveStorageLock(() =>
    deleteArchiveItemsFromGroupUnlocked(groupId, itemIds, storageArea)
  );
}

export async function pruneArchiveStorage(
  options: ArchiveStorageOptions = {},
  storageArea = getLocalStorageArea(),
  incomingGroupCount = 0
): Promise<ArchiveGroupIndex> {
  return withArchiveStorageLock(() =>
    pruneArchiveStorageUnlocked(options, storageArea, incomingGroupCount)
  );
}

async function saveArchiveGroupUnlocked(
  archiveGroup: ArchiveGroup,
  storageArea: ExtensionStorageArea,
  options: ArchiveStorageOptions
): Promise<ArchiveGroup> {
  const prunedIndex = await pruneArchiveStorageUnlocked(options, storageArea, 1);
  const nextArchiveGroupIndex = upsertArchiveGroupIndexEntry(
    prunedIndex,
    archiveGroup,
    'front'
  );

  await storageArea.set({
    [archiveGroupStorageKey(archiveGroup.id)]: archiveGroup,
    [archiveGroupSearchStorageKey(archiveGroup.id)]:
      createArchiveGroupSearchDocument(archiveGroup),
    [STORAGE_KEYS.archiveGroupIndex]: nextArchiveGroupIndex
  });

  return archiveGroup;
}

async function replaceArchiveGroupUnlocked(
  archiveGroup: ArchiveGroup,
  storageArea: ExtensionStorageArea
): Promise<void> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const nextArchiveGroupIndex = upsertArchiveGroupIndexEntry(
    archiveGroupIndex,
    archiveGroup,
    'preserve'
  );

  await storageArea.set({
    [archiveGroupStorageKey(archiveGroup.id)]: archiveGroup,
    [archiveGroupSearchStorageKey(archiveGroup.id)]:
      createArchiveGroupSearchDocument(archiveGroup),
    [STORAGE_KEYS.archiveGroupIndex]: nextArchiveGroupIndex
  });
}

async function deleteArchiveGroupRecordUnlocked(
  groupId: string,
  storageArea: ExtensionStorageArea
): Promise<void> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const nextArchiveGroupIndex = removeArchiveGroupIdsFromIndex(
    archiveGroupIndex,
    [groupId]
  );

  await storageArea.set({
    [STORAGE_KEYS.archiveGroupIndex]: nextArchiveGroupIndex
  });
  await removeArchiveGroupKeys([groupId], storageArea);
}

async function deleteArchiveItemsFromGroupUnlocked(
  groupId: string,
  itemIds: readonly string[],
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroup | undefined> {
  const itemIdSet = new Set(itemIds);
  const archiveGroup = await loadArchiveGroup(groupId, storageArea);

  if (archiveGroup === undefined) {
    return undefined;
  }

  const nextArchiveGroup: ArchiveGroup = {
    ...archiveGroup,
    items: archiveGroup.items.filter((item) => !itemIdSet.has(item.id))
  };

  if (nextArchiveGroup.items.length === 0) {
    await deleteArchiveGroupRecordUnlocked(groupId, storageArea);
    return undefined;
  }

  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const nextArchiveGroupIndex = upsertArchiveGroupIndexEntry(
    archiveGroupIndex,
    nextArchiveGroup,
    'preserve'
  );

  await storageArea.set({
    [archiveGroupStorageKey(groupId)]: nextArchiveGroup,
    [archiveGroupSearchStorageKey(groupId)]:
      createArchiveGroupSearchDocument(nextArchiveGroup),
    [STORAGE_KEYS.archiveGroupIndex]: nextArchiveGroupIndex
  });

  return nextArchiveGroup;
}

async function pruneArchiveStorageUnlocked(
  options: ArchiveStorageOptions = {},
  storageArea: ExtensionStorageArea,
  incomingGroupCount = 0
): Promise<ArchiveGroupIndex> {
  const archiveGroupIndex = await loadArchiveGroupIndex(storageArea);
  const groupIdsToPrune = findArchiveGroupIdsToPrune(
    archiveGroupIndex,
    options,
    incomingGroupCount
  );

  if (groupIdsToPrune.length === 0) {
    return archiveGroupIndex;
  }

  const nextArchiveGroupIndex = removeArchiveGroupIdsFromIndex(
    archiveGroupIndex,
    groupIdsToPrune
  );

  await storageArea.set({
    [STORAGE_KEYS.archiveGroupIndex]: nextArchiveGroupIndex
  });
  await removeArchiveGroupKeys(groupIdsToPrune, storageArea);

  return nextArchiveGroupIndex;
}

async function withArchiveStorageLock<T>(
  operation: () => Promise<T> | T
): Promise<T> {
  const lockManager = getArchiveStorageLockManager();

  if (lockManager === undefined) {
    return operation();
  }

  return lockManager.request(ARCHIVE_STORAGE_LOCK_NAME, operation);
}

export async function loadLastRunSummary(
  storageArea = getLocalStorageArea()
): Promise<LastRunSummary | undefined> {
  const storedValues = await storageArea.get(STORAGE_KEYS.lastRunSummary);
  const summary = storedValues[STORAGE_KEYS.lastRunSummary];

  return isLastRunSummary(summary) ? summary : undefined;
}

export async function saveLastRunSummary(
  summary: LastRunSummary,
  storageArea = getLocalStorageArea()
): Promise<LastRunSummary> {
  await storageArea.set({
    [STORAGE_KEYS.lastRunSummary]: summary
  });

  return summary;
}

function getLocalStorageArea(): ExtensionStorageArea {
  return chrome.storage.local as ExtensionStorageArea;
}

function getArchiveStorageLockManager(): ArchiveStorageLockManager | undefined {
  const navigatorWithLocks = globalThis.navigator as
    | NavigatorWithArchiveLocks
    | undefined;

  return navigatorWithLocks?.locks;
}

function archiveGroupStorageKey(groupId: string): string {
  return `${ARCHIVE_GROUP_KEY_PREFIX}${groupId}`;
}

function archiveGroupSearchStorageKey(groupId: string): string {
  return `${ARCHIVE_GROUP_SEARCH_KEY_PREFIX}${groupId}`;
}

async function loadArchiveGroupIndex(
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroupIndex> {
  const storedValues = await storageArea.get(STORAGE_KEYS.archiveGroupIndex);
  const archiveGroupIndex = storedValues[STORAGE_KEYS.archiveGroupIndex];

  return isArchiveGroupIndex(archiveGroupIndex)
    ? archiveGroupIndex
    : migrateLegacyArchiveGroups(storageArea);
}

async function migrateLegacyArchiveGroups(
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroupIndex> {
  const storedValues = await storageArea.get(STORAGE_KEYS.archiveGroups);
  const legacyArchiveGroups = storedValues[STORAGE_KEYS.archiveGroups];
  const validArchiveGroups = Array.isArray(legacyArchiveGroups)
    ? legacyArchiveGroups.filter(isArchiveGroup)
    : [];

  if (validArchiveGroups.length === 0) {
    return emptyArchiveGroupIndex();
  }

  const archiveGroupIndex = createArchiveGroupIndex(validArchiveGroups);
  const splitArchiveGroups = Object.fromEntries(
    validArchiveGroups.map((archiveGroup) => [
      archiveGroupStorageKey(archiveGroup.id),
      archiveGroup
    ])
  );
  const splitArchiveSearchDocuments = Object.fromEntries(
    validArchiveGroups.map((archiveGroup) => [
      archiveGroupSearchStorageKey(archiveGroup.id),
      createArchiveGroupSearchDocument(archiveGroup)
    ])
  );

  await storageArea.set({
    ...splitArchiveGroups,
    ...splitArchiveSearchDocuments,
    [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex
  });

  return archiveGroupIndex;
}

async function loadArchiveGroupFromKey(
  groupId: string,
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroup | undefined> {
  const storageKey = archiveGroupStorageKey(groupId);
  const storedValues = await storageArea.get(storageKey);
  const archiveGroup = storedValues[storageKey];

  return isArchiveGroup(archiveGroup) ? archiveGroup : undefined;
}

async function loadArchiveGroupsById(
  groupIds: readonly string[],
  storageArea: ExtensionStorageArea
): Promise<Map<string, ArchiveGroup>> {
  if (groupIds.length === 0) {
    return new Map();
  }

  const storageKeys = groupIds.map(archiveGroupStorageKey);
  const storedValues = await storageArea.get(storageKeys);
  const groupsById = new Map<string, ArchiveGroup>();

  for (const storageKey of storageKeys) {
    const archiveGroup = storedValues[storageKey];

    if (isArchiveGroup(archiveGroup)) {
      groupsById.set(archiveGroup.id, archiveGroup);
    }
  }

  return groupsById;
}

async function loadArchiveGroupSearchDocuments(
  groupIds: readonly string[],
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroupSearchDocument[]> {
  const storageKeys = groupIds.map(archiveGroupSearchStorageKey);
  const storedValues = await storageArea.get(storageKeys);
  const documentsByGroupId = new Map<string, ArchiveGroupSearchDocument>();
  const missingGroupIds: string[] = [];

  for (const groupId of groupIds) {
    const storageKey = archiveGroupSearchStorageKey(groupId);
    const searchDocument = storedValues[storageKey];

    if (
      isArchiveGroupSearchDocument(searchDocument) &&
      searchDocument.groupId === groupId
    ) {
      documentsByGroupId.set(groupId, searchDocument);
      continue;
    }

    missingGroupIds.push(groupId);
  }

  const backfilledDocuments = await backfillArchiveGroupSearchDocuments(
    missingGroupIds,
    storageArea
  );

  for (const searchDocument of backfilledDocuments) {
    documentsByGroupId.set(searchDocument.groupId, searchDocument);
  }

  return groupIds
    .map((groupId) => documentsByGroupId.get(groupId))
    .filter(
      (searchDocument): searchDocument is ArchiveGroupSearchDocument =>
        searchDocument !== undefined
    );
}

async function backfillArchiveGroupSearchDocuments(
  groupIds: readonly string[],
  storageArea: ExtensionStorageArea
): Promise<ArchiveGroupSearchDocument[]> {
  const groupsById = await loadArchiveGroupsById(groupIds, storageArea);
  const searchDocuments = groupIds
    .map((groupId) => groupsById.get(groupId))
    .filter(isArchiveGroup)
    .map((archiveGroup) => createArchiveGroupSearchDocument(archiveGroup));

  if (searchDocuments.length > 0) {
    await storageArea.set(
      Object.fromEntries(
        searchDocuments.map((searchDocument) => [
          archiveGroupSearchStorageKey(searchDocument.groupId),
          searchDocument
        ])
      )
    );
  }

  return searchDocuments;
}

function emptyArchiveGroupIndex(): ArchiveGroupIndex {
  return {
    schemaVersion: 1,
    groupIds: [],
    entries: []
  };
}

function createArchiveGroupIndex(
  archiveGroups: readonly ArchiveGroup[]
): ArchiveGroupIndex {
  const seenGroupIds = new Set<string>();
  const entries: ArchiveGroupIndexEntry[] = [];
  const groupIds: string[] = [];

  for (const archiveGroup of archiveGroups) {
    if (seenGroupIds.has(archiveGroup.id)) {
      continue;
    }

    seenGroupIds.add(archiveGroup.id);
    groupIds.push(archiveGroup.id);
    entries.push(createArchiveGroupIndexEntry(archiveGroup));
  }

  return {
    schemaVersion: 1,
    groupIds,
    entries
  };
}

function createArchiveGroupIndexEntry(
  archiveGroup: ArchiveGroup
): ArchiveGroupIndexEntry {
  return {
    id: archiveGroup.id,
    createdAt: archiveGroup.createdAt,
    source: archiveGroup.source,
    title: archiveGroup.title,
    itemCount: archiveGroup.items.length
  };
}

function upsertArchiveGroupIndexEntry(
  archiveGroupIndex: ArchiveGroupIndex,
  archiveGroup: ArchiveGroup,
  placement: 'front' | 'preserve'
): ArchiveGroupIndex {
  const entry = createArchiveGroupIndexEntry(archiveGroup);
  const existingGroupIds = archiveGroupIndex.groupIds.filter(
    (groupId) => groupId !== archiveGroup.id
  );
  const groupIds =
    placement === 'front' || !archiveGroupIndex.groupIds.includes(archiveGroup.id)
      ? [archiveGroup.id, ...existingGroupIds]
      : archiveGroupIndex.groupIds;
  const entriesById = new Map(
    archiveGroupIndex.entries.map((indexEntry) => [indexEntry.id, indexEntry])
  );
  entriesById.set(archiveGroup.id, entry);

  return {
    schemaVersion: 1,
    groupIds,
    entries: groupIds
      .map((groupId) => entriesById.get(groupId))
      .filter(isArchiveGroupIndexEntry)
  };
}

function removeArchiveGroupIdsFromIndex(
  archiveGroupIndex: ArchiveGroupIndex,
  groupIdsToRemove: readonly string[]
): ArchiveGroupIndex {
  const groupIdSet = new Set(groupIdsToRemove);
  const groupIds = archiveGroupIndex.groupIds.filter(
    (groupId) => !groupIdSet.has(groupId)
  );
  const entries = archiveGroupIndex.entries.filter(
    (entry) => !groupIdSet.has(entry.id)
  );

  return {
    schemaVersion: 1,
    groupIds,
    entries
  };
}

async function removeArchiveGroupKeys(
  groupIds: readonly string[],
  storageArea: ExtensionStorageArea
): Promise<void> {
  if (groupIds.length === 0) {
    return;
  }

  const storageKeys = groupIds.flatMap((groupId) => [
    archiveGroupStorageKey(groupId),
    archiveGroupSearchStorageKey(groupId)
  ]);

  if (storageArea.remove !== undefined) {
    await storageArea.remove(storageKeys);
    return;
  }

  await storageArea.set(
    Object.fromEntries(storageKeys.map((storageKey) => [storageKey, undefined]))
  );
}

function findArchiveGroupIdsToPrune(
  archiveGroupIndex: ArchiveGroupIndex,
  options: ArchiveStorageOptions,
  incomingGroupCount: number
): string[] {
  const groupIdsToPrune = new Set<string>();
  const now = options.now ?? Date.now();

  if (options.archiveRetentionDays !== undefined) {
    const cutoff = now - options.archiveRetentionDays * MS_PER_DAY;

    for (const entry of archiveGroupIndex.entries) {
      if (entry.createdAt < cutoff) {
        groupIdsToPrune.add(entry.id);
      }
    }
  }

  if (options.maxArchiveGroups !== undefined) {
    const maxExistingGroups = Math.max(
      options.maxArchiveGroups - incomingGroupCount,
      0
    );
    const remainingGroupIds = archiveGroupIndex.groupIds.filter(
      (groupId) => !groupIdsToPrune.has(groupId)
    );

    for (const groupId of remainingGroupIds.slice(maxExistingGroups)) {
      groupIdsToPrune.add(groupId);
    }
  }

  return archiveGroupIndex.groupIds.filter((groupId) =>
    groupIdsToPrune.has(groupId)
  );
}

function isArchiveGroup(value: unknown): value is ArchiveGroup {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.createdAt === 'number' &&
    (value.source === 'manual' || value.source === 'scheduled') &&
    typeof value.thresholdHours === 'number' &&
    typeof value.title === 'string' &&
    Array.isArray(value.items)
  );
}

function isArchiveGroupIndex(value: unknown): value is ArchiveGroupIndex {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.schemaVersion === 1 &&
    Array.isArray(value.groupIds) &&
    value.groupIds.every((groupId) => typeof groupId === 'string') &&
    Array.isArray(value.entries) &&
    value.entries.every(isArchiveGroupIndexEntry)
  );
}

function isArchiveGroupIndexEntry(
  value: unknown
): value is ArchiveGroupIndexEntry {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.createdAt === 'number' &&
    (value.source === 'manual' || value.source === 'scheduled') &&
    typeof value.title === 'string' &&
    typeof value.itemCount === 'number'
  );
}

function isArchiveGroupSearchDocument(
  value: unknown
): value is ArchiveGroupSearchDocument {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.schemaVersion === 1 &&
    typeof value.groupId === 'string' &&
    typeof value.updatedAt === 'number' &&
    Array.isArray(value.groupTokens) &&
    value.groupTokens.every((token) => typeof token === 'string') &&
    Array.isArray(value.items) &&
    value.items.every(isArchiveItemSearchEntry)
  );
}

function isArchiveItemSearchEntry(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.itemId === 'string' &&
    Array.isArray(value.tokens) &&
    value.tokens.every((token) => typeof token === 'string')
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLastRunSummary(value: unknown): value is LastRunSummary {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    (value.source === 'manual' || value.source === 'scheduled') &&
    typeof value.ranAt === 'number' &&
    (value.status === 'completed' ||
      value.status === 'no-candidates' ||
      value.status === 'failed') &&
    typeof value.scannedTabCount === 'number' &&
    typeof value.candidateCount === 'number' &&
    typeof value.skippedCount === 'number' &&
    typeof value.archivedTabCount === 'number' &&
    typeof value.closedTabCount === 'number' &&
    typeof value.failedCloseCount === 'number'
  );
}
