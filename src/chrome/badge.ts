import { findStaleTabCandidates } from '../core/staleTabs';
import type { NormalizedTab, Settings } from '../types';
import { STORAGE_KEYS } from '../types';
import { loadSettings } from './storageApi';
import { getAllTabs, type NormalizedChromeTabsResult } from './tabsApi';

export const STALE_TAB_BADGE_ALARM_NAME = 'stale-tab-badge-refresh';
export const STALE_TAB_BADGE_REFRESH_PERIOD_MINUTES = 15;
const STALE_TAB_BADGE_BACKGROUND_COLOR = '#6a7785';
const MAX_BADGE_COUNT = 999;

export interface ActionBadgeApi {
  setBadgeText(details: { text: string }): Promise<void> | void;
  setBadgeBackgroundColor?(details: { color: string }): Promise<void> | void;
}

export interface RefreshStaleTabBadgeOptions {
  now?: number;
  loadSettings?: () => Promise<Settings>;
  getTabs?: () => Promise<NormalizedChromeTabsResult>;
  actionApi?: ActionBadgeApi;
}

/**
 * Badge text for the toolbar action: empty when nothing is stale, the count up
 * to 999, then "999+" so it never overflows the badge.
 */
export function formatStaleTabBadgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) {
    return '';
  }

  if (count > MAX_BADGE_COUNT) {
    return `${MAX_BADGE_COUNT}+`;
  }

  return String(Math.floor(count));
}

/**
 * How many tabs are currently stale and eligible for archiving. Includes
 * candidates plus tabs that are stale but deferred only by the per-run cap, so
 * the badge reflects the real backlog rather than a single run's slice.
 */
export function computeStaleTabCount(
  tabs: readonly NormalizedTab[],
  settings: Settings,
  now: number
): number {
  const scanResult = findStaleTabCandidates([...tabs], settings, now);
  const runLimitedCount = scanResult.skipped.filter(
    (skipped) => skipped.reason === 'run-limit-exceeded'
  ).length;

  return scanResult.candidates.length + runLimitedCount;
}

export async function refreshStaleTabBadge(
  options: RefreshStaleTabBadgeOptions = {}
): Promise<number> {
  const settings = await (options.loadSettings ?? loadSettings)();
  const tabsResult = await (options.getTabs ?? getAllTabs)();
  const count = computeStaleTabCount(
    tabsResult.tabs,
    settings,
    options.now ?? Date.now()
  );
  const actionApi = options.actionApi ?? chrome.action;

  await actionApi.setBadgeText({ text: formatStaleTabBadgeText(count) });
  await actionApi.setBadgeBackgroundColor?.({
    color: STALE_TAB_BADGE_BACKGROUND_COLOR
  });

  return count;
}

export function setupStaleTabBadge(): void {
  const refresh = (): void => {
    void refreshStaleTabBadge().catch((error) => {
      console.error('Tab Burrow badge refresh failed', error);
    });
  };

  // Periodic refresh so the count grows as tabs age past the threshold even
  // while the user does nothing.
  void chrome.alarms.create(STALE_TAB_BADGE_ALARM_NAME, {
    delayInMinutes: STALE_TAB_BADGE_REFRESH_PERIOD_MINUTES,
    periodInMinutes: STALE_TAB_BADGE_REFRESH_PERIOD_MINUTES
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === STALE_TAB_BADGE_ALARM_NAME) {
      refresh();
    }
  });

  chrome.runtime.onStartup.addListener(refresh);
  chrome.runtime.onInstalled.addListener(refresh);

  // The stale threshold and exclusion settings change which tabs count.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEYS.settings] !== undefined) {
      refresh();
    }
  });

  // Closing tabs (including cleanup runs) immediately changes the backlog.
  chrome.tabs.onRemoved.addListener(refresh);

  // Reflect the current state as soon as the service worker spins up.
  refresh();
}
