import { findStaleTabCandidates } from '../core/staleTabs';
import type { ArchiveGroup, CloseResult, Settings, SkipReason } from '../types';
import { getAllTabs, type NormalizedChromeTabsResult } from './tabsApi';

export interface TabsRemoveApi {
  remove(tabId: number): Promise<void>;
}

export interface CloseArchivedTabsOptions {
  tabsApi?: TabsRemoveApi;
  settings?: Settings;
  now?: number;
  getTabs?: () => Promise<NormalizedChromeTabsResult>;
}

export async function closeArchivedTabs(
  archiveGroup: ArchiveGroup,
  options: CloseArchivedTabsOptions = {}
): Promise<CloseResult> {
  const attemptedTabIds = archiveGroup.items.map((item) => item.originalTabId);
  const tabsApi = options.tabsApi ?? getTabsRemoveApi();
  const safetyFailures =
    options.settings === undefined
      ? []
      : await findCloseSafetyFailuresFailClosed(attemptedTabIds, {
          ...options,
          settings: options.settings
        });
  const blockedTabIds = new Set(safetyFailures.map((failure) => failure.tabId));
  const closedTabIds: number[] = [];
  const failed: CloseResult['failed'] = [...safetyFailures];

  for (const tabId of attemptedTabIds) {
    if (blockedTabIds.has(tabId)) {
      continue;
    }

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

async function findCloseSafetyFailuresFailClosed(
  attemptedTabIds: readonly number[],
  options: CloseArchivedTabsOptions & { settings: Settings }
): Promise<CloseResult['failed']> {
  try {
    return await findCloseSafetyFailures(attemptedTabIds, options);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Unable to verify tab safety before closing.';

    return attemptedTabIds.map((tabId) => ({
      tabId,
      message: `Unable to verify tab safety before closing: ${message}`
    }));
  }
}

async function findCloseSafetyFailures(
  attemptedTabIds: readonly number[],
  options: CloseArchivedTabsOptions & { settings: Settings }
): Promise<CloseResult['failed']> {
  const tabsResult = await (options.getTabs ?? getAllTabs)();
  const latestTabsById = new Map(tabsResult.tabs.map((tab) => [tab.id, tab]));
  const latestScan = findStaleTabCandidates(
    tabsResult.tabs,
    options.settings,
    options.now ?? Date.now()
  );
  const safeCandidateIds = new Set(
    latestScan.candidates.map((candidate) => candidate.tab.id)
  );
  const skipReasonsByTabId = new Map<number, SkipReason>(
    latestScan.skipped.map((skipped) => [skipped.tab.id, skipped.reason])
  );

  return attemptedTabIds.flatMap((tabId) => {
    if (!latestTabsById.has(tabId)) {
      return [
        {
          tabId,
          message: 'Tab is no longer available.'
        }
      ];
    }

    if (safeCandidateIds.has(tabId)) {
      return [];
    }

    return [
      {
        tabId,
        message: buildSafetyFailureMessage(skipReasonsByTabId.get(tabId))
      }
    ];
  });
}

function buildSafetyFailureMessage(reason: SkipReason | undefined): string {
  return reason === undefined
    ? 'Skipped because the tab is no longer a safe stale candidate.'
    : `Skipped because the tab is no longer a safe stale candidate: ${reason}.`;
}

function getTabsRemoveApi(): TabsRemoveApi {
  return {
    remove: (tabId) => chrome.tabs.remove(tabId)
  };
}
