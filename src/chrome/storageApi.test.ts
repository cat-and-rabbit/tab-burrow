import { describe, expect, it } from 'vitest';
import {
  loadArchiveGroups,
  loadLastRunSummary,
  loadSettings,
  replaceArchiveGroup,
  saveArchiveGroup,
  saveLastRunSummary,
  saveSettings,
  type ExtensionStorageArea
} from './storageApi';
import { DEFAULT_SETTINGS, STORAGE_KEYS, type ArchiveGroup } from '../types';

describe('settings storage adapter', () => {
  it('loads defaults when storage has no settings', async () => {
    const storage = new FakeStorage();

    await expect(loadSettings(storage)).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it('merges stored partial settings with defaults', async () => {
    const storage = new FakeStorage({
      [STORAGE_KEYS.settings]: {
        staleThresholdHours: 12,
        excludedDomains: [' Example.com ']
      }
    });

    await expect(loadSettings(storage)).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      staleThresholdHours: 12,
      excludedDomains: ['example.com']
    });
  });

  it('normalizes settings before saving', async () => {
    const storage = new FakeStorage();
    const savedSettings = await saveSettings(
      {
        ...DEFAULT_SETTINGS,
        staleThresholdHours: 0,
        excludedDomains: [' Example.com ', 'example.com']
      },
      storage
    );

    expect(savedSettings).toEqual({
      ...DEFAULT_SETTINGS,
      excludedDomains: ['example.com']
    });
    expect(storage.values[STORAGE_KEYS.settings]).toEqual(savedSettings);
  });
});

describe('archive storage adapter', () => {
  it('loads an empty list when archive storage is absent', async () => {
    const storage = new FakeStorage();

    await expect(loadArchiveGroups(storage)).resolves.toEqual([]);
  });

  it('saves new archive groups before existing groups', async () => {
    const existingGroup = archiveGroup('existing-group');
    const newGroup = archiveGroup('new-group');
    const storage = new FakeStorage({
      [STORAGE_KEYS.archiveGroups]: [existingGroup]
    });

    await expect(saveArchiveGroup(newGroup, storage)).resolves.toEqual([
      newGroup,
      existingGroup
    ]);
    expect(storage.values[STORAGE_KEYS.archiveGroups]).toEqual([
      newGroup,
      existingGroup
    ]);
  });

  it('ignores malformed archive group records on load', async () => {
    const validGroup = archiveGroup('valid-group');
    const storage = new FakeStorage({
      [STORAGE_KEYS.archiveGroups]: [{ id: 'broken' }, validGroup]
    });

    await expect(loadArchiveGroups(storage)).resolves.toEqual([validGroup]);
  });

  it('replaces an existing archive group by ID', async () => {
    const existingGroup = archiveGroup('existing-group');
    const otherGroup = archiveGroup('other-group');
    const updatedGroup = {
      ...existingGroup,
      closeResult: {
        attemptedTabIds: [1],
        closedTabIds: [1],
        failed: []
      }
    };
    const storage = new FakeStorage({
      [STORAGE_KEYS.archiveGroups]: [existingGroup, otherGroup]
    });

    await expect(replaceArchiveGroup(updatedGroup, storage)).resolves.toEqual([
      updatedGroup,
      otherGroup
    ]);
  });
});

describe('last run summary storage adapter', () => {
  it('loads undefined when no run summary exists', async () => {
    const storage = new FakeStorage();

    await expect(loadLastRunSummary(storage)).resolves.toBeUndefined();
  });

  it('saves and loads a last run summary', async () => {
    const storage = new FakeStorage();
    const summary = {
      id: 'run-1',
      source: 'scheduled' as const,
      ranAt: 1_700_000_000_000,
      status: 'completed' as const,
      scannedTabCount: 3,
      candidateCount: 2,
      skippedCount: 1,
      archivedTabCount: 2,
      closedTabCount: 2,
      failedCloseCount: 0
    };

    await expect(saveLastRunSummary(summary, storage)).resolves.toEqual(summary);
    await expect(loadLastRunSummary(storage)).resolves.toEqual(summary);
  });
});

class FakeStorage implements ExtensionStorageArea {
  values: Record<string, unknown>;

  constructor(values: Record<string, unknown> = {}) {
    this.values = { ...values };
  }

  async get(key: string): Promise<Record<string, unknown>> {
    return { [key]: this.values[key] };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.values = {
      ...this.values,
      ...items
    };
  }
}

function archiveGroup(id: string): ArchiveGroup {
  return {
    id,
    createdAt: 1_700_000_000_000,
    source: 'manual',
    thresholdHours: 72,
    title: 'Archived 1 tab',
    items: [
      {
        id: `${id}-item`,
        originalTabId: 1,
        url: 'https://example.com/',
        title: 'Example',
        lastAccessed: 1_699_900_000_000,
        archivedAt: 1_700_000_000_000,
        originalWindowId: 1,
        originalIndex: 0
      }
    ]
  };
}
