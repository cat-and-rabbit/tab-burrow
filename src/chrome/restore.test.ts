import { describe, expect, it } from 'vitest';
import {
  restoreArchiveGroup,
  restoreArchiveItem,
  type TabsCreateApi
} from './restore';
import type { ExtensionStorageArea } from './storageApi';
import { STORAGE_KEYS, type ArchiveGroup } from '../types';

const RESTORED_AT = 1_700_100_000_000;

describe('restoreArchiveItem', () => {
  it('restores one tab and marks only that item restored', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1', 'item-2'])]);
    const tabsApi = new FakeTabsCreateApi();
    const result = await restoreArchiveItem('group-1', 'item-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi
    });

    expect(tabsApi.createdTabs).toEqual([{ url: 'https://example.com/item-1' }]);
    expect(result.restoredItemIds).toEqual(['item-1']);
    expect(result.failed).toEqual([]);
    const items = savedGroups(storage)[0]?.items;
    expect(items?.[0]).toMatchObject({ id: 'item-1', restoredAt: RESTORED_AT });
    expect(items?.[1]).toMatchObject({ id: 'item-2' });
    expect(items?.[1]).not.toHaveProperty('restoredAt');
  });

  it('keeps the archive record unchanged when restore fails', async () => {
    const group = archiveGroup('group-1', ['item-1']);
    const storage = new FakeStorage([group]);
    const tabsApi = new FakeTabsCreateApi(
      new Map([['https://example.com/item-1', new Error('Cannot open URL')]])
    );
    const result = await restoreArchiveItem('group-1', 'item-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi
    });

    expect(result.restoredItemIds).toEqual([]);
    expect(result.failed).toEqual([
      {
        itemId: 'item-1',
        url: 'https://example.com/item-1',
        message: 'Cannot open URL'
      }
    ]);
    expect(savedGroups(storage)).toEqual([group]);
  });

  it('deletes a restored item when requested', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1', 'item-2'])]);
    const tabsApi = new FakeTabsCreateApi();
    const result = await restoreArchiveItem('group-1', 'item-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi,
      deleteRestoredArchiveRecords: true
    });

    expect(result.restoredItemIds).toEqual(['item-1']);
    expect(savedGroups(storage)).toMatchObject([
      {
        id: 'group-1',
        items: [{ id: 'item-2' }]
      }
    ]);
    expect(savedGroups(storage)[0]?.items[0]).not.toHaveProperty('restoredAt');
  });

  it('removes the archive group when its final restored item is deleted', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1'])]);
    const tabsApi = new FakeTabsCreateApi();
    const result = await restoreArchiveItem('group-1', 'item-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi,
      deleteRestoredArchiveRecords: true
    });

    expect(result.restoredItemIds).toEqual(['item-1']);
    expect(savedGroups(storage)).toEqual([]);
  });
});

describe('restoreArchiveGroup', () => {
  it('restores every item in a group and marks successful items restored', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1', 'item-2'])]);
    const tabsApi = new FakeTabsCreateApi();
    const result = await restoreArchiveGroup('group-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi
    });

    expect(tabsApi.createdTabs).toEqual([
      { url: 'https://example.com/item-1' },
      { url: 'https://example.com/item-2' }
    ]);
    expect(result.restoredItemIds).toEqual(['item-1', 'item-2']);
    expect(savedGroups(storage)[0]?.items).toMatchObject([
      { id: 'item-1', restoredAt: RESTORED_AT },
      { id: 'item-2', restoredAt: RESTORED_AT }
    ]);
  });

  it('marks only successful items when a group restore partially fails', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1', 'item-2'])]);
    const tabsApi = new FakeTabsCreateApi(
      new Map([['https://example.com/item-2', new Error('Cannot open URL')]])
    );
    const result = await restoreArchiveGroup('group-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi
    });

    expect(result.restoredItemIds).toEqual(['item-1']);
    expect(result.failed).toEqual([
      {
        itemId: 'item-2',
        url: 'https://example.com/item-2',
        message: 'Cannot open URL'
      }
    ]);
    const items = savedGroups(storage)[0]?.items;
    expect(items?.[0]).toMatchObject({ id: 'item-1', restoredAt: RESTORED_AT });
    expect(items?.[1]).toMatchObject({ id: 'item-2' });
    expect(items?.[1]).not.toHaveProperty('restoredAt');
  });

  it('deletes only successfully restored group items when requested', async () => {
    const storage = new FakeStorage([archiveGroup('group-1', ['item-1', 'item-2'])]);
    const tabsApi = new FakeTabsCreateApi(
      new Map([['https://example.com/item-2', new Error('Cannot open URL')]])
    );
    const result = await restoreArchiveGroup('group-1', {
      restoredAt: RESTORED_AT,
      storageArea: storage,
      tabsApi,
      deleteRestoredArchiveRecords: true
    });

    expect(result.restoredItemIds).toEqual(['item-1']);
    expect(result.failed).toEqual([
      {
        itemId: 'item-2',
        url: 'https://example.com/item-2',
        message: 'Cannot open URL'
      }
    ]);
    expect(savedGroups(storage)).toMatchObject([
      {
        id: 'group-1',
        items: [{ id: 'item-2' }]
      }
    ]);
    expect(savedGroups(storage)[0]?.items[0]).not.toHaveProperty('restoredAt');
  });
});

class FakeTabsCreateApi implements TabsCreateApi {
  createdTabs: Array<{ url: string }> = [];

  constructor(private readonly failures = new Map<string, Error>()) {}

  async create(createProperties: { url: string }): Promise<unknown> {
    this.createdTabs.push(createProperties);

    const failure = this.failures.get(createProperties.url);
    if (failure !== undefined) {
      throw failure;
    }

    return { id: this.createdTabs.length };
  }
}

class FakeStorage implements ExtensionStorageArea {
  values: Record<string, unknown>;

  constructor(groups: ArchiveGroup[]) {
    this.values = {
      [STORAGE_KEYS.archiveGroups]: groups
    };
  }

  async get(key: string | string[]): Promise<Record<string, unknown>> {
    const keys = Array.isArray(key) ? key : [key];

    return Object.fromEntries(
      keys.map((storageKey) => [storageKey, this.values[storageKey]])
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.values = {
      ...this.values,
      ...items
    };
  }
}

function savedGroups(storage: FakeStorage): ArchiveGroup[] {
  const index = storage.values[STORAGE_KEYS.archiveGroupIndex] as
    | { groupIds: string[] }
    | undefined;

  if (index === undefined) {
    return storage.values[STORAGE_KEYS.archiveGroups] as ArchiveGroup[];
  }

  return index.groupIds
    .map((groupId) => storage.values[`archiveGroup:${groupId}`])
    .filter((group): group is ArchiveGroup => group !== undefined);
}

function archiveGroup(groupId: string, itemIds: string[]): ArchiveGroup {
  return {
    id: groupId,
    createdAt: 1_700_000_000_000,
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
