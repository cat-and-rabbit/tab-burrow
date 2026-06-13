import type { ArchiveGroup, ArchiveItem } from '../types';
import type { ExtensionStorageArea } from './storageApi';
import {
  deleteArchiveItemsFromGroup,
  loadArchiveGroup,
  replaceArchiveGroup
} from './storageApi';

export interface TabsCreateApi {
  create(createProperties: { url: string }): Promise<unknown>;
}

export interface WindowsCreateApi {
  create(createProperties: {
    url: string[];
    focused?: boolean;
  }): Promise<unknown>;
}

export type RestoreTarget = 'current-window' | 'new-window';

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
  windowsApi?: WindowsCreateApi;
  restoreTarget?: RestoreTarget;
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
  const restoreTarget = options.restoreTarget ?? 'current-window';
  const restoredAt = options.restoredAt ?? Date.now();
  const itemsToRestore = group.items.filter((item) => itemIdSet.has(item.id));
  const restoredItemIds: string[] = [];
  const failed: RestoreAttemptFailure[] = [];

  if (restoreTarget === 'new-window' && itemsToRestore.length > 0) {
    // Open the whole group in one new window so restored context stays separate
    // from the user's current work.
    const windowsApi = options.windowsApi ?? getWindowsCreateApi();

    try {
      await windowsApi.create({
        url: itemsToRestore.map((item) => item.url),
        focused: true
      });
      restoredItemIds.push(...itemsToRestore.map((item) => item.id));
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to restore tabs in a new window.';

      for (const item of itemsToRestore) {
        failed.push({ itemId: item.id, url: item.url, message });
      }
    }
  } else {
    const tabsApi = options.tabsApi ?? getTabsCreateApi();

    for (const item of itemsToRestore) {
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
  }

  if (restoredItemIds.length > 0) {
    if (options.deleteRestoredArchiveRecords === true) {
      const remainingGroup = await deleteArchiveItemsFromGroup(
        groupId,
        restoredItemIds,
        options.storageArea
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
  const group = await loadArchiveGroup(groupId, storageArea);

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

function getWindowsCreateApi(): WindowsCreateApi {
  return {
    create: (createProperties) => chrome.windows.create(createProperties)
  };
}
