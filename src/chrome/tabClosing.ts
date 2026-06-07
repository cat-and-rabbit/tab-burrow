import type { ArchiveGroup, CloseResult } from '../types';

export interface TabsRemoveApi {
  remove(tabId: number): Promise<void>;
}

export async function closeArchivedTabs(
  archiveGroup: ArchiveGroup,
  tabsApi = getTabsRemoveApi()
): Promise<CloseResult> {
  const attemptedTabIds = archiveGroup.items.map((item) => item.originalTabId);
  const closedTabIds: number[] = [];
  const failed: CloseResult['failed'] = [];

  for (const tabId of attemptedTabIds) {
    try {
      await tabsApi.remove(tabId);
      closedTabIds.push(tabId);
    } catch (error) {
      failed.push({
        tabId,
        message: error instanceof Error ? error.message : 'Unable to close tab.'
      });
    }
  }

  return {
    attemptedTabIds,
    closedTabIds,
    failed
  };
}

function getTabsRemoveApi(): TabsRemoveApi {
  return {
    remove: (tabId) => chrome.tabs.remove(tabId)
  };
}
