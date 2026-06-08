import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadArchiveGroup,
  loadArchiveGroups,
  loadArchiveGroupSummaries,
  loadLastRunSummary,
  loadSettings,
  deleteArchiveGroup,
  deleteArchiveGroupRecord,
  deleteArchiveItem,
  deleteArchiveItems,
  deleteArchiveItemsFromGroup,
  pruneArchiveStorage,
  replaceArchiveGroup,
  saveArchiveGroup,
  saveLastRunSummary,
  saveSettings,
  searchArchiveGroups,
  type ExtensionStorageArea
} from './storageApi';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type ArchiveGroup,
  type ArchiveGroupIndex,
  type ArchiveGroupSearchDocument
} from '../types';

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('omits unset archive pruning limits when saving settings', async () => {
    const storage = new FakeStorage();
    const savedSettings = await saveSettings(
      {
        ...DEFAULT_SETTINGS,
        archiveRetentionDays: undefined,
        maxArchiveGroups: undefined
      },
      storage
    );

    expect(savedSettings).not.toHaveProperty('archiveRetentionDays');
    expect(savedSettings).not.toHaveProperty('maxArchiveGroups');
    expect(storage.values[STORAGE_KEYS.settings]).toEqual(savedSettings);
  });
});

describe('archive storage adapter', () => {
  it('loads an empty list when archive storage is absent', async () => {
    const storage = new FakeStorage();

    await expect(loadArchiveGroups(storage)).resolves.toEqual([]);
  });

  it('saves new archive groups with a per-group key and compact index', async () => {
    const existingGroup = archiveGroup('existing-group');
    const newGroup = archiveGroup('new-group');
    const storage = new FakeStorage({
      [archiveGroupKey(existingGroup.id)]: existingGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([existingGroup])
    });

    await expect(saveArchiveGroup(newGroup, storage)).resolves.toEqual(newGroup);
    await expect(loadArchiveGroups(storage)).resolves.toEqual([
      newGroup,
      existingGroup
    ]);
    expect(storage.values[archiveGroupKey(newGroup.id)]).toEqual(newGroup);
    expect(storage.values[archiveGroupSearchKey(newGroup.id)]).toMatchObject({
      schemaVersion: 1,
      groupId: newGroup.id,
      items: [{ itemId: `${newGroup.id}-item` }]
    });
    expect(storage.values[STORAGE_KEYS.archiveGroupIndex]).toMatchObject({
      groupIds: ['new-group', 'existing-group'],
      entries: [
        { id: 'new-group', itemCount: 1 },
        { id: 'existing-group', itemCount: 1 }
      ]
    });
    expect(storage.values[STORAGE_KEYS.archiveGroups]).toBeUndefined();
  });

  it('does not read existing group records when saving a new group', async () => {
    const existingGroup = archiveGroup('existing-group');
    const newGroup = archiveGroup('new-group');
    const storage = new FakeStorage({
      [archiveGroupKey(existingGroup.id)]: existingGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([existingGroup])
    });

    await saveArchiveGroup(newGroup, storage);

    expect(storage.getKeys).toEqual([STORAGE_KEYS.archiveGroupIndex]);
    expect(storage.setCalls.at(-1)?.keys).toEqual([
      archiveGroupKey(newGroup.id),
      archiveGroupSearchKey(newGroup.id),
      STORAGE_KEYS.archiveGroupIndex
    ]);
  });

  it('serializes concurrent archive index writes through navigator.locks', async () => {
    const lockManager = new FakeLockManager();
    const firstGroup = archiveGroup('first-group');
    const secondGroup = archiveGroup('second-group');
    const storage = new FakeStorage();
    vi.stubGlobal('navigator', { locks: lockManager });

    await Promise.all([
      saveArchiveGroup(firstGroup, storage),
      saveArchiveGroup(secondGroup, storage)
    ]);

    expect(lockManager.names).toEqual([
      'tab-burrow-archive',
      'tab-burrow-archive'
    ]);
    expect(storage.values[STORAGE_KEYS.archiveGroupIndex]).toMatchObject({
      groupIds: ['second-group', 'first-group']
    });
    await expect(loadArchiveGroups(storage)).resolves.toEqual([
      secondGroup,
      firstGroup
    ]);
  });

  it('loads archive group summaries without reading group bodies', async () => {
    const newestGroup = archiveGroup('newest-group');
    const olderGroup = archiveGroup('older-group');
    const storage = new FakeStorage({
      [archiveGroupKey(newestGroup.id)]: newestGroup,
      [archiveGroupKey(olderGroup.id)]: olderGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        newestGroup,
        olderGroup
      ])
    });

    await expect(loadArchiveGroupSummaries(storage)).resolves.toEqual([
      {
        id: 'newest-group',
        createdAt: newestGroup.createdAt,
        source: 'manual',
        title: 'Archived 1 tabs',
        itemCount: 1
      },
      {
        id: 'older-group',
        createdAt: olderGroup.createdAt,
        source: 'manual',
        title: 'Archived 1 tabs',
        itemCount: 1
      }
    ]);
    expect(storage.getKeys).toEqual([STORAGE_KEYS.archiveGroupIndex]);
    expect(storage.getCalls).toEqual([[STORAGE_KEYS.archiveGroupIndex]]);
  });

  it('loads all archive groups with one batched body read', async () => {
    const newestGroup = archiveGroup('newest-group');
    const olderGroup = archiveGroup('older-group');
    const storage = new FakeStorage({
      [archiveGroupKey(newestGroup.id)]: newestGroup,
      [archiveGroupKey(olderGroup.id)]: olderGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        newestGroup,
        olderGroup
      ])
    });

    await expect(loadArchiveGroups(storage)).resolves.toEqual([
      newestGroup,
      olderGroup
    ]);
    expect(storage.getCalls).toEqual([
      [STORAGE_KEYS.archiveGroupIndex],
      [archiveGroupKey(newestGroup.id), archiveGroupKey(olderGroup.id)]
    ]);
  });

  it('ignores malformed archive group records on load', async () => {
    const validGroup = archiveGroup('valid-group');
    const storage = new FakeStorage({
      [STORAGE_KEYS.archiveGroups]: [{ id: 'broken' }, validGroup]
    });

    await expect(loadArchiveGroups(storage)).resolves.toEqual([validGroup]);
  });

  it('migrates legacy archive groups into split-key storage idempotently', async () => {
    const existingGroup = archiveGroup('existing-group');
    const storage = new FakeStorage({
      [STORAGE_KEYS.archiveGroups]: [{ id: 'broken' }, existingGroup]
    });

    await expect(loadArchiveGroups(storage)).resolves.toEqual([existingGroup]);
    expect(storage.values[archiveGroupKey(existingGroup.id)]).toEqual(existingGroup);
    expect(storage.values[archiveGroupSearchKey(existingGroup.id)]).toMatchObject({
      groupId: existingGroup.id,
      items: [{ itemId: `${existingGroup.id}-item` }]
    });
    expect(storage.values[STORAGE_KEYS.archiveGroupIndex]).toMatchObject({
      groupIds: ['existing-group']
    });

    storage.setCalls = [];
    await expect(loadArchiveGroups(storage)).resolves.toEqual([existingGroup]);
    expect(storage.setCalls).toEqual([]);
  });

  it('loads one archive group by ID without loading unrelated group records', async () => {
    const groupToLoad = archiveGroup('load-me');
    const otherGroup = archiveGroup('other-group');
    const storage = new FakeStorage({
      [archiveGroupKey(groupToLoad.id)]: groupToLoad,
      [archiveGroupKey(otherGroup.id)]: otherGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        groupToLoad,
        otherGroup
      ])
    });

    await expect(loadArchiveGroup('load-me', storage)).resolves.toEqual(
      groupToLoad
    );
    expect(storage.getKeys).toEqual([
      STORAGE_KEYS.archiveGroupIndex,
      archiveGroupKey(groupToLoad.id)
    ]);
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
      [archiveGroupKey(existingGroup.id)]: existingGroup,
      [archiveGroupKey(otherGroup.id)]: otherGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        existingGroup,
        otherGroup
      ])
    });

    await expect(replaceArchiveGroup(updatedGroup, storage)).resolves.toEqual([
      updatedGroup,
      otherGroup
    ]);
    expect(storage.setCalls[0]?.keys).toEqual([
      archiveGroupKey(updatedGroup.id),
      archiveGroupSearchKey(updatedGroup.id),
      STORAGE_KEYS.archiveGroupIndex
    ]);
    expect(storage.values[archiveGroupSearchKey(updatedGroup.id)]).toMatchObject({
      groupId: updatedGroup.id,
      items: [{ itemId: `${updatedGroup.id}-item` }]
    });
    expect(storage.values[archiveGroupKey(otherGroup.id)]).toEqual(otherGroup);
  });

  it('deletes an archive group by ID', async () => {
    const groupToDelete = archiveGroup('delete-me');
    const groupToKeep = archiveGroup('keep-me');
    const storage = new FakeStorage({
      [archiveGroupKey(groupToDelete.id)]: groupToDelete,
      [archiveGroupKey(groupToKeep.id)]: groupToKeep,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        groupToDelete,
        groupToKeep
      ])
    });

    await expect(deleteArchiveGroup('delete-me', storage)).resolves.toEqual([
      groupToKeep
    ]);
    expect(storage.values[archiveGroupKey(groupToDelete.id)]).toBeUndefined();
    expect(storage.values[archiveGroupSearchKey(groupToDelete.id)]).toBeUndefined();
    expect(storage.values[archiveGroupKey(groupToKeep.id)]).toEqual(groupToKeep);
    expect(storage.removeCalls).toEqual([
      [archiveGroupKey(groupToDelete.id), archiveGroupSearchKey(groupToDelete.id)]
    ]);
  });

  it('deletes an archive group record without loading remaining group bodies', async () => {
    const groupToDelete = archiveGroup('delete-me');
    const groupToKeep = archiveGroup('keep-me');
    const storage = new FakeStorage({
      [archiveGroupKey(groupToDelete.id)]: groupToDelete,
      [archiveGroupKey(groupToKeep.id)]: groupToKeep,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        groupToDelete,
        groupToKeep
      ])
    });

    await expect(
      deleteArchiveGroupRecord('delete-me', storage)
    ).resolves.toBeUndefined();
    expect(storage.getCalls).toEqual([[STORAGE_KEYS.archiveGroupIndex]]);
    expect(storage.values[archiveGroupKey(groupToDelete.id)]).toBeUndefined();
    expect(storage.values[archiveGroupSearchKey(groupToDelete.id)]).toBeUndefined();
    expect(storage.values[archiveGroupKey(groupToKeep.id)]).toEqual(groupToKeep);
  });

  it('deletes an archive item and keeps the rest of the group', async () => {
    const group = archiveGroup('group-1', ['item-1', 'item-2']);
    const otherGroup = archiveGroup('other-group');
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [archiveGroupKey(otherGroup.id)]: otherGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group, otherGroup])
    });

    const result = await deleteArchiveItem('group-1', 'item-1', storage);

    expect(result).toMatchObject([
      {
        id: 'group-1',
        items: [{ id: 'item-2' }]
      },
      {
        id: 'other-group'
      }
    ]);
    expect(storage.values[archiveGroupKey('group-1')]).toMatchObject({
      id: 'group-1',
      items: [{ id: 'item-2' }]
    });
    expect(storage.values[archiveGroupKey(otherGroup.id)]).toEqual(otherGroup);
  });

  it('removes an archive group when its final item is deleted', async () => {
    const group = archiveGroup('group-1', ['item-1']);
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group])
    });

    await expect(
      deleteArchiveItem('group-1', 'item-1', storage)
    ).resolves.toEqual([]);
    expect(storage.values[archiveGroupKey(group.id)]).toBeUndefined();
    expect(storage.values[STORAGE_KEYS.archiveGroupIndex]).toMatchObject({
      groupIds: []
    });
  });

  it('deletes multiple archive items and keeps failed/remaining items', async () => {
    const group = archiveGroup('group-1', ['item-1', 'item-2', 'item-3']);
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group])
    });

    const result = await deleteArchiveItems(
      'group-1',
      ['item-1', 'item-3'],
      storage
    );

    expect(result).toMatchObject([
      {
        id: 'group-1',
        items: [{ id: 'item-2' }]
      }
    ]);
    expect(storage.values[archiveGroupKey(group.id)]).toMatchObject(result[0]);
  });

  it('deletes items from one group without loading unrelated group bodies', async () => {
    const group = archiveGroup('group-1', ['item-1', 'item-2']);
    const otherGroup = archiveGroup('other-group');
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [archiveGroupKey(otherGroup.id)]: otherGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group, otherGroup])
    });

    await expect(
      deleteArchiveItemsFromGroup('group-1', ['item-1'], storage)
    ).resolves.toMatchObject({
      id: 'group-1',
      items: [{ id: 'item-2' }]
    });
    expect(storage.getCalls).toEqual([
      [STORAGE_KEYS.archiveGroupIndex],
      [archiveGroupKey(group.id)],
      [STORAGE_KEYS.archiveGroupIndex]
    ]);
    expect(storage.getKeys).not.toContain(archiveGroupKey(otherGroup.id));
  });

  it('prunes expired and over-limit archive groups before saving', async () => {
    const oldGroup = archiveGroup('old-group', ['old-item'], 1_000);
    const recentGroup = archiveGroup('recent-group', ['recent-item'], 10_000);
    const newGroup = archiveGroup('new-group', ['new-item'], 20_000);
    const storage = new FakeStorage({
      [archiveGroupKey(oldGroup.id)]: oldGroup,
      [archiveGroupKey(recentGroup.id)]: recentGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        recentGroup,
        oldGroup
      ])
    });

    await saveArchiveGroup(newGroup, storage, {
      archiveRetentionDays: 1,
      maxArchiveGroups: 2,
      now: 20_000 + 2 * 24 * 60 * 60 * 1000
    });

    await expect(loadArchiveGroups(storage)).resolves.toEqual([newGroup]);
    expect(storage.values[archiveGroupKey(oldGroup.id)]).toBeUndefined();
    expect(storage.values[archiveGroupKey(recentGroup.id)]).toBeUndefined();
  });

  it('treats pruning failures as archive save failures', async () => {
    const existingGroup = archiveGroup('existing-group');
    const newGroup = archiveGroup('new-group');
    const storage = new FakeStorage({
      [archiveGroupKey(existingGroup.id)]: existingGroup,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([existingGroup])
    });
    storage.failNextRemove = new Error('remove failed');

    await expect(
      saveArchiveGroup(newGroup, storage, {
        maxArchiveGroups: 1
      })
    ).rejects.toThrow('remove failed');
    expect(storage.values[archiveGroupKey(newGroup.id)]).toBeUndefined();
  });

  it('can prune archive storage directly', async () => {
    const groupToPrune = archiveGroup('prune-me');
    const groupToKeep = archiveGroup('keep-me');
    const storage = new FakeStorage({
      [archiveGroupKey(groupToPrune.id)]: groupToPrune,
      [archiveGroupKey(groupToKeep.id)]: groupToKeep,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        groupToKeep,
        groupToPrune
      ])
    });

    await expect(
      pruneArchiveStorage({ maxArchiveGroups: 1 }, storage)
    ).resolves.toMatchObject({
      groupIds: ['keep-me']
    });
    expect(storage.values[archiveGroupKey(groupToPrune.id)]).toBeUndefined();
    expect(storage.values[archiveGroupSearchKey(groupToPrune.id)]).toBeUndefined();
  });

  it('searches archive documents and loads only matching group bodies', async () => {
    const matchingGroup = archiveGroup('matching-group', ['planning-doc']);
    const otherGroup = archiveGroup('other-group', ['release-notes']);
    const storage = new FakeStorage({
      [archiveGroupKey(matchingGroup.id)]: matchingGroup,
      [archiveGroupKey(otherGroup.id)]: otherGroup,
      [archiveGroupSearchKey(matchingGroup.id)]: archiveGroupSearchDocument(
        matchingGroup
      ),
      [archiveGroupSearchKey(otherGroup.id)]: archiveGroupSearchDocument(
        otherGroup
      ),
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([
        matchingGroup,
        otherGroup
      ])
    });

    await expect(searchArchiveGroups('planning', storage)).resolves.toEqual([
      {
        summary: {
          id: matchingGroup.id,
          createdAt: matchingGroup.createdAt,
          source: matchingGroup.source,
          title: matchingGroup.title,
          itemCount: matchingGroup.items.length
        },
        group: matchingGroup,
        matchingItemIds: ['planning-doc']
      }
    ]);
    expect(storage.getCalls).toEqual([
      [STORAGE_KEYS.archiveGroupIndex],
      [
        archiveGroupSearchKey(matchingGroup.id),
        archiveGroupSearchKey(otherGroup.id)
      ],
      [archiveGroupKey(matchingGroup.id)]
    ]);
  });

  it('does not load group bodies when search documents do not match', async () => {
    const group = archiveGroup('group-1', ['release-notes']);
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [archiveGroupSearchKey(group.id)]: archiveGroupSearchDocument(group),
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group])
    });

    await expect(searchArchiveGroups('missing', storage)).resolves.toEqual([]);
    expect(storage.getCalls).toEqual([
      [STORAGE_KEYS.archiveGroupIndex],
      [archiveGroupSearchKey(group.id)]
    ]);
  });

  it('backfills missing search documents from existing group bodies', async () => {
    const group = archiveGroup('group-1', ['planning-doc']);
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group])
    });

    await expect(searchArchiveGroups('planning', storage)).resolves.toMatchObject([
      {
        group,
        matchingItemIds: ['planning-doc']
      }
    ]);
    expect(storage.values[archiveGroupSearchKey(group.id)]).toMatchObject({
      groupId: group.id,
      items: [{ itemId: 'planning-doc' }]
    });
    expect(storage.getCalls).toEqual([
      [STORAGE_KEYS.archiveGroupIndex],
      [archiveGroupSearchKey(group.id)],
      [archiveGroupKey(group.id)],
      [archiveGroupKey(group.id)]
    ]);
  });

  it('updates search documents when deleting archive items', async () => {
    const group = archiveGroup('group-1', ['planning-doc', 'release-notes']);
    const storage = new FakeStorage({
      [archiveGroupKey(group.id)]: group,
      [archiveGroupSearchKey(group.id)]: archiveGroupSearchDocument(group),
      [STORAGE_KEYS.archiveGroupIndex]: archiveGroupIndex([group])
    });

    await deleteArchiveItemsFromGroup(group.id, ['planning-doc'], storage);

    const searchDocument = storage.values[
      archiveGroupSearchKey(group.id)
    ] as ArchiveGroupSearchDocument;
    expect(searchDocument.items.map((item) => item.itemId)).toEqual([
      'release-notes'
    ]);
    await expect(searchArchiveGroups('planning', storage)).resolves.toEqual([]);
  });

  it('treats search document write failures as archive save failures', async () => {
    const newGroup = archiveGroup('new-group');
    const storage = new FakeStorage();
    storage.failSetForKeyPrefix = 'archiveGroupSearch:';

    await expect(saveArchiveGroup(newGroup, storage)).rejects.toThrow(
      'set failed'
    );
    expect(storage.values[archiveGroupKey(newGroup.id)]).toBeUndefined();
    expect(storage.values[archiveGroupSearchKey(newGroup.id)]).toBeUndefined();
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

class FakeLockManager {
  names: string[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  request<T>(name: string, callback: () => Promise<T> | T): Promise<T> {
    this.names.push(name);
    const result = this.queue.then(callback);
    this.queue = result.then(
      () => undefined,
      () => undefined
    );

    return result;
  }
}

class FakeStorage implements ExtensionStorageArea {
  values: Record<string, unknown>;
  getKeys: string[] = [];
  getCalls: string[][] = [];
  setCalls: Array<{ keys: string[] }> = [];
  removeCalls: string[][] = [];
  failSetForKeyPrefix?: string;
  failNextRemove?: Error;

  constructor(values: Record<string, unknown> = {}) {
    this.values = { ...values };
  }

  async get(key: string | string[]): Promise<Record<string, unknown>> {
    const keys = Array.isArray(key) ? key : [key];
    this.getCalls.push(keys);
    this.getKeys.push(...keys);

    return Object.fromEntries(
      keys.map((storageKey) => [storageKey, this.values[storageKey]])
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    const keys = Object.keys(items);
    this.setCalls.push({ keys });

    if (
      this.failSetForKeyPrefix !== undefined &&
      keys.some((storageKey) =>
        storageKey.startsWith(this.failSetForKeyPrefix ?? '')
      )
    ) {
      throw new Error('set failed');
    }

    this.values = {
      ...this.values,
      ...items
    };
  }

  async remove(key: string | string[]): Promise<void> {
    if (this.failNextRemove !== undefined) {
      throw this.failNextRemove;
    }

    const keys = Array.isArray(key) ? key : [key];
    this.removeCalls.push(keys);

    for (const storageKey of keys) {
      delete this.values[storageKey];
    }
  }
}

function archiveGroup(
  id: string,
  itemIds = [`${id}-item`],
  createdAt = 1_700_000_000_000
): ArchiveGroup {
  return {
    id,
    createdAt,
    source: 'manual',
    thresholdHours: 72,
    title: `Archived ${itemIds.length} tabs`,
    items: itemIds.map((itemId, index) => ({
      id: itemId,
      originalTabId: index + 1,
      url: `https://example.com/${itemId}`,
      title: itemId,
      lastAccessed: 1_699_900_000_000,
      archivedAt: 1_700_000_000_000,
      originalWindowId: 1,
      originalIndex: index
    }))
  };
}

function archiveGroupKey(groupId: string): string {
  return `archiveGroup:${groupId}`;
}

function archiveGroupSearchKey(groupId: string): string {
  return `archiveGroupSearch:${groupId}`;
}

function archiveGroupSearchDocument(
  group: ArchiveGroup
): ArchiveGroupSearchDocument {
  return {
    schemaVersion: 1,
    groupId: group.id,
    updatedAt: group.createdAt,
    groupTokens: [group.title.toLowerCase()],
    items: group.items.map((item) => ({
      itemId: item.id,
      tokens: [item.title.toLowerCase(), item.url.toLowerCase()]
    }))
  };
}

function archiveGroupIndex(groups: readonly ArchiveGroup[]): ArchiveGroupIndex {
  return {
    schemaVersion: 1,
    groupIds: groups.map((group) => group.id),
    entries: groups.map((group) => ({
      id: group.id,
      createdAt: group.createdAt,
      source: group.source,
      title: group.title,
      itemCount: group.items.length
    }))
  };
}
