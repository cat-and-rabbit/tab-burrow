import { mergeSettingsWithDefaults } from '../core/settings';
import {
  STORAGE_KEYS,
  type ArchiveGroup,
  type LastRunSummary,
  type Settings
} from '../types';

export interface ExtensionStorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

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
  const storedValues = await storageArea.get(STORAGE_KEYS.archiveGroups);
  const archiveGroups = storedValues[STORAGE_KEYS.archiveGroups];

  return Array.isArray(archiveGroups)
    ? archiveGroups.filter(isArchiveGroup)
    : [];
}

export async function saveArchiveGroup(
  archiveGroup: ArchiveGroup,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  const archiveGroups = await loadArchiveGroups(storageArea);
  const nextArchiveGroups = [archiveGroup, ...archiveGroups];

  await storageArea.set({
    [STORAGE_KEYS.archiveGroups]: nextArchiveGroups
  });

  return nextArchiveGroups;
}

export async function replaceArchiveGroup(
  archiveGroup: ArchiveGroup,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  const archiveGroups = await loadArchiveGroups(storageArea);
  const existingIndex = archiveGroups.findIndex(
    (storedGroup) => storedGroup.id === archiveGroup.id
  );
  const nextArchiveGroups =
    existingIndex === -1
      ? [archiveGroup, ...archiveGroups]
      : archiveGroups.map((storedGroup) =>
          storedGroup.id === archiveGroup.id ? archiveGroup : storedGroup
        );

  await storageArea.set({
    [STORAGE_KEYS.archiveGroups]: nextArchiveGroups
  });

  return nextArchiveGroups;
}

export async function deleteArchiveGroup(
  groupId: string,
  storageArea = getLocalStorageArea()
): Promise<ArchiveGroup[]> {
  const archiveGroups = await loadArchiveGroups(storageArea);
  const nextArchiveGroups = archiveGroups.filter(
    (archiveGroup) => archiveGroup.id !== groupId
  );

  await storageArea.set({
    [STORAGE_KEYS.archiveGroups]: nextArchiveGroups
  });

  return nextArchiveGroups;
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
  const archiveGroups = await loadArchiveGroups(storageArea);
  const itemIdSet = new Set(itemIds);
  const nextArchiveGroups = archiveGroups
    .map((archiveGroup) =>
      archiveGroup.id === groupId
        ? {
            ...archiveGroup,
            items: archiveGroup.items.filter((item) => !itemIdSet.has(item.id))
          }
        : archiveGroup
    )
    .filter((archiveGroup) => archiveGroup.items.length > 0);

  await storageArea.set({
    [STORAGE_KEYS.archiveGroups]: nextArchiveGroups
  });

  return nextArchiveGroups;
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
