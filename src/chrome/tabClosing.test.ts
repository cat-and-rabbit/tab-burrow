import { describe, expect, it } from 'vitest';
import { closeArchivedTabs, type TabsRemoveApi } from './tabClosing';
import { DEFAULT_SETTINGS, type ArchiveGroup } from '../types';

describe('closeArchivedTabs', () => {
  it('closes archived tab IDs and reports success', async () => {
    const tabsApi = new FakeTabsRemoveApi();
    const result = await closeArchivedTabs(archiveGroup([1, 2]), { tabsApi });

    expect(tabsApi.removedTabIds).toEqual([1, 2]);
    expect(result).toEqual({
      attemptedTabIds: [1, 2],
      closedTabIds: [1, 2],
      failed: []
    });
  });

  it('captures partial close failures', async () => {
    const tabsApi = new FakeTabsRemoveApi(new Map([[2, new Error('No tab')]]));
    const result = await closeArchivedTabs(archiveGroup([1, 2, 3]), {
      tabsApi
    });

    expect(tabsApi.removedTabIds).toEqual([1, 2, 3]);
    expect(result).toEqual({
      attemptedTabIds: [1, 2, 3],
      closedTabIds: [1, 3],
      failed: [{ tabId: 2, message: 'No tab' }]
    });
  });

  it('does not close tabs when safety revalidation fails', async () => {
    const tabsApi = new FakeTabsRemoveApi();
    const result = await closeArchivedTabs(archiveGroup([1, 2]), {
      tabsApi,
      settings: DEFAULT_SETTINGS,
      getTabs: async () => {
        throw new Error('tabs query failed');
      }
    });

    expect(tabsApi.removedTabIds).toEqual([]);
    expect(result).toEqual({
      attemptedTabIds: [1, 2],
      closedTabIds: [],
      failed: [
        {
          tabId: 1,
          message: 'Unable to verify tab safety before closing: tabs query failed'
        },
        {
          tabId: 2,
          message: 'Unable to verify tab safety before closing: tabs query failed'
        }
      ]
    });
  });
});

class FakeTabsRemoveApi implements TabsRemoveApi {
  removedTabIds: number[] = [];

  constructor(private readonly failures = new Map<number, Error>()) {}

  async remove(tabId: number): Promise<void> {
    this.removedTabIds.push(tabId);

    const failure = this.failures.get(tabId);
    if (failure !== undefined) {
      throw failure;
    }
  }
}

function archiveGroup(tabIds: number[]): ArchiveGroup {
  return {
    id: 'group-1',
    createdAt: 1_700_000_000_000,
    source: 'manual',
    thresholdHours: 72,
    title: `Archived ${tabIds.length} tabs`,
    items: tabIds.map((tabId, index) => ({
      id: `item-${tabId}`,
      originalTabId: tabId,
      url: `https://example.com/${tabId}`,
      title: `Example ${tabId}`,
      lastAccessed: 1_699_900_000_000,
      archivedAt: 1_700_000_000_000,
      originalWindowId: 1,
      originalIndex: index
    }))
  };
}
