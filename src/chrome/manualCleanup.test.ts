import { describe, expect, it } from 'vitest';
import { runManualArchiveAndClose } from './manualCleanup';
import type { ExtensionStorageArea } from './storageApi';
import type { TabsRemoveApi } from './tabClosing';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type NormalizedTab,
  type StaleCandidate
} from '../types';

const ARCHIVED_AT = 1_700_000_000_000;
const LAST_VIEWED_AT = ARCHIVED_AT - 73 * 60 * 60 * 1000;

describe('runManualArchiveAndClose', () => {
  it('saves the archive before closing tabs and stores the close result', async () => {
    const events: string[] = [];
    const storage = new FakeStorage(events);
    const tabsApi = new FakeTabsRemoveApi(events);
    const result = await runManualArchiveAndClose({
      candidates: [candidate(1), candidate(2)],
      settings: {
        ...DEFAULT_SETTINGS,
        keepLastNormalTabInWindow: false
      },
      archivedAt: ARCHIVED_AT,
      storageArea: storage,
      tabsApi,
      getTabs: async () => tabsResult([tab(1), tab(2)])
    });

    expect(events).toEqual([
      'storage.set',
      'tabs.remove:1',
      'tabs.remove:2',
      'storage.set'
    ]);
    expect(tabsApi.removedTabIds).toEqual([1, 2]);
    expect(result.closeResult).toEqual({
      attemptedTabIds: [1, 2],
      closedTabIds: [1, 2],
      failed: []
    });
    expect(result.closeResultSaved).toBe(true);
    expect(savedArchiveGroups(storage)[0]?.closeResult).toEqual(result.closeResult);
  });

  it('does not close tabs when archive save fails', async () => {
    const storage = new FakeStorage([], new Error('storage unavailable'));
    const tabsApi = new FakeTabsRemoveApi();

    await expect(
      runManualArchiveAndClose({
        candidates: [candidate(1)],
        settings: DEFAULT_SETTINGS,
        archivedAt: ARCHIVED_AT,
        storageArea: storage,
        tabsApi,
        getTabs: async () => tabsResult([tab(1)])
      })
    ).rejects.toThrow('storage unavailable');

    expect(tabsApi.removedTabIds).toEqual([]);
  });

  it('does not close tabs when archive search document save fails', async () => {
    const storage = new FakeStorage();
    const tabsApi = new FakeTabsRemoveApi();
    storage.failSetForKeyPrefix = 'archiveGroupSearch:';

    await expect(
      runManualArchiveAndClose({
        candidates: [candidate(1)],
        settings: DEFAULT_SETTINGS,
        archivedAt: ARCHIVED_AT,
        storageArea: storage,
        tabsApi,
        getTabs: async () => tabsResult([tab(1)])
      })
    ).rejects.toThrow('storage unavailable');

    expect(tabsApi.removedTabIds).toEqual([]);
  });

  it('preserves archive records and reports partial close failures', async () => {
    const storage = new FakeStorage();
    const tabsApi = new FakeTabsRemoveApi(
      [],
      new Map([[2, new Error('Tab already closed')]])
    );
    const result = await runManualArchiveAndClose({
      candidates: [candidate(1), candidate(2)],
      settings: {
        ...DEFAULT_SETTINGS,
        keepLastNormalTabInWindow: false
      },
      archivedAt: ARCHIVED_AT,
      storageArea: storage,
      tabsApi,
      getTabs: async () => tabsResult([tab(1), tab(2)])
    });

    expect(result.closeResult).toEqual({
      attemptedTabIds: [1, 2],
      closedTabIds: [1],
      failed: [{ tabId: 2, message: 'Tab already closed' }]
    });
    expect(savedArchiveGroups(storage)[0]?.items.map((item) => item.originalTabId)).toEqual([
      1,
      2
    ]);
    expect(savedArchiveGroups(storage)[0]?.closeResult).toEqual(result.closeResult);
  });

  it('revalidates protected tabs after archiving and before closing', async () => {
    const events: string[] = [];
    const storage = new FakeStorage(events);
    const tabsApi = new FakeTabsRemoveApi(events);
    const result = await runManualArchiveAndClose({
      candidates: [candidate(1), candidate(2)],
      settings: {
        ...DEFAULT_SETTINGS,
        keepLastNormalTabInWindow: false
      },
      archivedAt: ARCHIVED_AT,
      storageArea: storage,
      tabsApi,
      getTabs: async () => {
        events.push('tabs.query');
        return tabsResult([tab(1, { active: true }), tab(2)]);
      }
    });

    expect(events).toEqual([
      'storage.set',
      'tabs.query',
      'tabs.remove:2',
      'storage.set'
    ]);
    expect(tabsApi.removedTabIds).toEqual([2]);
    expect(result.closeResult).toEqual({
      attemptedTabIds: [1, 2],
      closedTabIds: [2],
      failed: [
        {
          tabId: 1,
          message:
            'Skipped because the tab is no longer a safe stale candidate: active-tab.'
        }
      ]
    });
  });
});

class FakeStorage implements ExtensionStorageArea {
  values: Record<string, unknown> = {};
  private setCalls = 0;
  failSetForKeyPrefix?: string;

  constructor(
    private readonly events: string[] = [],
    private readonly failFirstSet?: Error
  ) {}

  async get(key: string | string[]): Promise<Record<string, unknown>> {
    const keys = Array.isArray(key) ? key : [key];

    return Object.fromEntries(
      keys.map((storageKey) => [storageKey, this.values[storageKey]])
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.events.push('storage.set');
    this.setCalls += 1;

    if (this.failFirstSet !== undefined && this.setCalls === 1) {
      throw this.failFirstSet;
    }

    if (
      this.failSetForKeyPrefix !== undefined &&
      Object.keys(items).some((storageKey) =>
        storageKey.startsWith(this.failSetForKeyPrefix ?? '')
      )
    ) {
      throw new Error('storage unavailable');
    }

    this.values = {
      ...this.values,
      ...items
    };
  }
}

class FakeTabsRemoveApi implements TabsRemoveApi {
  removedTabIds: number[] = [];

  constructor(
    private readonly events: string[] = [],
    private readonly failures = new Map<number, Error>()
  ) {}

  async remove(tabId: number): Promise<void> {
    this.events.push(`tabs.remove:${tabId}`);
    this.removedTabIds.push(tabId);

    const failure = this.failures.get(tabId);
    if (failure !== undefined) {
      throw failure;
    }
  }
}

function savedArchiveGroups(storage: FakeStorage): Array<{
  items: Array<{ originalTabId: number }>;
  closeResult?: unknown;
}> {
  const index = storage.values[STORAGE_KEYS.archiveGroupIndex] as
    | { groupIds: string[] }
    | undefined;

  return (index?.groupIds ?? []).map((groupId) => storage.values[`archiveGroup:${groupId}`]) as Array<{
    items: Array<{ originalTabId: number }>;
    closeResult?: unknown;
  }>;
}

function candidate(tabId: number): StaleCandidate {
  return {
    tab: {
      id: tabId,
      windowId: 1,
      index: tabId,
      url: `https://example.com/${tabId}`,
      title: `Example ${tabId}`,
      active: false,
      pinned: false,
      audible: false,
      incognito: false,
      discarded: false,
      lastAccessed: LAST_VIEWED_AT
    },
    ageMs: ARCHIVED_AT - LAST_VIEWED_AT,
    lastViewedAt: LAST_VIEWED_AT
  };
}

function tabsResult(tabs: NormalizedTab[]) {
  return {
    tabs,
    skipped: [],
    totalTabs: tabs.length
  };
}

function tab(tabId: number, overrides: Partial<NormalizedTab> = {}): NormalizedTab {
  return {
    id: tabId,
    windowId: 1,
    index: tabId,
    url: `https://example.com/${tabId}`,
    title: `Example ${tabId}`,
    active: false,
    pinned: false,
    audible: false,
    incognito: false,
    discarded: false,
    lastAccessed: LAST_VIEWED_AT,
    ...overrides
  };
}
