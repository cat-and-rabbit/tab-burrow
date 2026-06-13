import { describe, expect, it } from 'vitest';
import { runScheduledCleanup } from './scheduledCleanup';
import type { ExtensionStorageArea } from './storageApi';
import type { TabsRemoveApi } from './tabClosing';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type LastRunSummary,
  type NormalizedTab,
  type Settings
} from '../types';

const NOW = 1_700_000_000_000;
const OLD_LAST_ACCESSED = NOW - 73 * 60 * 60 * 1000;

describe('runScheduledCleanup', () => {
  it('does nothing when scheduled cleanup is disabled', async () => {
    const storage = new FakeStorage({
      ...DEFAULT_SETTINGS,
      scheduledCleanupEnabled: false
    });
    const tabsApi = new FakeTabsRemoveApi();
    let queriedTabs = false;

    const result = await runScheduledCleanup({
      now: NOW,
      storageArea: storage,
      tabsApi,
      getTabs: async () => {
        queriedTabs = true;
        return tabsResult([]);
      }
    });

    expect(result).toEqual({ status: 'disabled' });
    expect(queriedTabs).toBe(false);
    expect(tabsApi.removedTabIds).toEqual([]);
    expect(storage.values[STORAGE_KEYS.lastRunSummary]).toBeUndefined();
  });

  it('archives and closes scheduled candidates with the same selection rules', async () => {
    const storage = new FakeStorage({
      ...DEFAULT_SETTINGS,
      scheduledCleanupEnabled: true,
      keepLastNormalTabInWindow: false
    });
    const tabsApi = new FakeTabsRemoveApi();
    const result = await runScheduledCleanup({
      now: NOW,
      storageArea: storage,
      tabsApi,
      getTabs: async () =>
        tabsResult([
          tab({ id: 1 }),
          tab({ id: 2, active: true }),
          tab({ id: 3, pinned: true })
        ])
    });

    expect(result.status).toBe('completed');
    expect(tabsApi.removedTabIds).toEqual([1]);
    expect(savedArchiveGroups(storage)[0]).toMatchObject({
      source: 'scheduled',
      thresholdHours: 72,
      closeResult: {
        attemptedTabIds: [1],
        closedTabIds: [1],
        failed: []
      }
    });
    expect(savedSummary(storage)).toMatchObject({
      source: 'scheduled',
      status: 'completed',
      scannedTabCount: 3,
      candidateCount: 1,
      skippedCount: 2,
      archivedTabCount: 1,
      closedTabCount: 1,
      failedCloseCount: 0
    });
  });

  it('respects maxTabsPerRun', async () => {
    const storage = new FakeStorage({
      ...DEFAULT_SETTINGS,
      scheduledCleanupEnabled: true,
      keepLastNormalTabInWindow: false,
      maxTabsPerRun: 2
    });
    const tabsApi = new FakeTabsRemoveApi();

    await runScheduledCleanup({
      now: NOW,
      storageArea: storage,
      tabsApi,
      getTabs: async () => tabsResult([tab({ id: 1 }), tab({ id: 2 }), tab({ id: 3 })])
    });

    expect(tabsApi.removedTabIds).toEqual([1, 2]);
    expect(savedSummary(storage)).toMatchObject({
      candidateCount: 2,
      skippedCount: 1,
      archivedTabCount: 2
    });
  });

  it('writes a no-candidates summary without archiving or closing', async () => {
    const storage = new FakeStorage({
      ...DEFAULT_SETTINGS,
      scheduledCleanupEnabled: true
    });
    const tabsApi = new FakeTabsRemoveApi();
    const result = await runScheduledCleanup({
      now: NOW,
      storageArea: storage,
      tabsApi,
      getTabs: async () => tabsResult([tab({ id: 1, active: true })])
    });

    expect(result.status).toBe('no-candidates');
    expect(tabsApi.removedTabIds).toEqual([]);
    expect(savedArchiveGroups(storage)).toEqual([]);
    expect(savedSummary(storage)).toMatchObject({
      status: 'no-candidates',
      scannedTabCount: 1,
      candidateCount: 0,
      archivedTabCount: 0,
      closedTabCount: 0
    });
  });

  it('records a failed run without throwing when settings cannot be loaded', async () => {
    const storage: ExtensionStorageArea = {
      get: async () => {
        throw new Error('Storage unavailable');
      },
      set: async () => {
        throw new Error('Storage unavailable');
      }
    };

    const result = await runScheduledCleanup({ now: NOW, storageArea: storage });

    expect(result.status).toBe('failed');
    expect(result.error).toBe('Storage unavailable');
    expect(result.summary).toMatchObject({
      source: 'scheduled',
      status: 'failed'
    });
  });
});

class FakeStorage implements ExtensionStorageArea {
  values: Record<string, unknown>;

  constructor(settings: Settings) {
    this.values = {
      [STORAGE_KEYS.settings]: settings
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

class FakeTabsRemoveApi implements TabsRemoveApi {
  removedTabIds: number[] = [];

  async remove(tabId: number): Promise<void> {
    this.removedTabIds.push(tabId);
  }
}

function tabsResult(tabs: NormalizedTab[]) {
  return {
    tabs,
    skipped: [],
    totalTabs: tabs.length
  };
}

function tab(overrides: Partial<NormalizedTab>): NormalizedTab {
  return {
    id: 1,
    windowId: 1,
    index: 0,
    url: 'https://example.com/',
    title: 'Example',
    active: false,
    pinned: false,
    audible: false,
    incognito: false,
    discarded: false,
    lastAccessed: OLD_LAST_ACCESSED,
    ...overrides
  };
}

function savedArchiveGroups(storage: FakeStorage): unknown[] {
  const index = storage.values[STORAGE_KEYS.archiveGroupIndex] as
    | { groupIds: string[] }
    | undefined;

  return (index?.groupIds ?? []).map(
    (groupId) => storage.values[`archiveGroup:${groupId}`]
  );
}

function savedSummary(storage: FakeStorage): LastRunSummary | undefined {
  return storage.values[STORAGE_KEYS.lastRunSummary] as LastRunSummary | undefined;
}
