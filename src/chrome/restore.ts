import type { ArchiveGroup, ArchiveItem } from '../types';
import type { ExtensionStorageArea } from './storageApi';
import {
  deleteArchiveItems,
  loadArchiveGroups,
  replaceArchiveGroup
} from './storageApi';

export interface TabsCreateApi {
  create(createProperties: { url: string }): Promise<unknown>;
}

export interface RestoreAttemptFailure {
  itemId: string;
  url: string;
  message: string;
}

export interface RestoreResult {
  group: ArchiveGroup;
  restoredItemIds: string[];
  failed: RestoreAttemptFailure[];
}

export interface RestoreArchiveOptions {
  restoredAt?: number;
  storageArea?: ExtensionStorageArea;
  tabsApi?: TabsCreateApi;
  deleteRestoredArchiveRecords?: boolean;
}

export async function restoreArchiveItem(
  groupId: string,
  itemId: string,
  options: RestoreArchiveOptions = {}
): Promise<RestoreResult> {
  return restoreArchiveItems(groupId, [itemId], options);
}

export async function restoreArchiveGroup(
  groupId: string,
  options: RestoreArchiveOptions = {}
): Promise<RestoreResult> {
  const group = await findArchiveGroup(groupId, options.storageArea);

  return restoreArchiveItems(
    groupId,
    group.items.map((item) => item.id),
    options
  );
}

export async function restoreArchiveItems(
  groupId: string,
  itemIds: readonly string[],
  options: RestoreArchiveOptions = {}
): Promise<RestoreResult> {
  const group = await findArchiveGroup(groupId, options.storageArea);
  const itemIdSet = new Set(itemIds);
  const tabsApi = options.tabsApi ?? getTabsCreateApi();
  const restoredAt = options.restoredAt ?? Date.now();
  const restoredItemIds: string[] = [];
  const failed: RestoreAttemptFailure[] = [];

  for (const item of group.items) {
    if (!itemIdSet.has(item.id)) {
      continue;
    }

    try {
      await restoreItem(item, tabsApi);
      restoredItemIds.push(item.id);
    } catch (error) {
      failed.push({
        itemId: item.id,
        url: item.url,
        message:
          error instanceof Error ? error.message : 'Unable to restore tab.'
      });
    }
  }

  if (restoredItemIds.length > 0) {
    if (options.deleteRestoredArchiveRecords === true) {
      const archiveGroups = await deleteArchiveItems(
        groupId,
        restoredItemIds,
        options.storageArea
      );
      const remainingGroup = archiveGroups.find(
        (archiveGroup) => archiveGroup.id === groupId
      );

      return {
        group:
          remainingGroup ??
          removeArchiveItemsFromGroup(group, restoredItemIds),
        restoredItemIds,
        failed
      };
    }

    const updatedGroup = markArchiveItemsRestored(
      group,
      restoredItemIds,
      restoredAt
    );

    await replaceArchiveGroup(updatedGroup, options.storageArea);

    return {
      group: updatedGroup,
      restoredItemIds,
      failed
    };
  }

  return {
    group,
    restoredItemIds,
    failed
  };
}

function markArchiveItemsRestored(
  group: ArchiveGroup,
  restoredItemIds: readonly string[],
  restoredAt: number
): ArchiveGroup {
  const restoredItemIdSet = new Set(restoredItemIds);

  return {
    ...group,
    items: group.items.map((item) =>
      restoredItemIdSet.has(item.id) ? { ...item, restoredAt } : item
    )
  };
}

function removeArchiveItemsFromGroup(
  group: ArchiveGroup,
  restoredItemIds: readonly string[]
): ArchiveGroup {
  const restoredItemIdSet = new Set(restoredItemIds);

  return {
    ...group,
    items: group.items.filter((item) => !restoredItemIdSet.has(item.id))
  };
}

async function findArchiveGroup(
  groupId: string,
  storageArea: ExtensionStorageArea | undefined
): Promise<ArchiveGroup> {
  const archiveGroups = await loadArchiveGroups(storageArea);
  const group = archiveGroups.find((archiveGroup) => archiveGroup.id === groupId);

  if (group === undefined) {
    throw new Error(`Archive group ${groupId} was not found.`);
  }

  return group;
}

async function restoreItem(
  item: ArchiveItem,
  tabsApi: TabsCreateApi
): Promise<void> {
  await tabsApi.create({ url: item.url });
}

function getTabsCreateApi(): TabsCreateApi {
  return {
    create: (createProperties) => chrome.tabs.create(createProperties)
  };
}
