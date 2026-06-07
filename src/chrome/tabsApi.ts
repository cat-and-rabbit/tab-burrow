import type { NormalizedTab } from '../types';

export type ChromeTabNormalizationSkipReason =
  | 'missing-tab-id'
  | 'missing-window-id'
  | 'missing-index';

export interface ChromeTabSnapshot {
  id?: number;
  windowId?: number;
  index?: number;
  url?: string;
  title?: string;
  favIconUrl?: string;
  active?: boolean;
  pinned?: boolean;
  audible?: boolean;
  incognito?: boolean;
  discarded?: boolean;
  lastAccessed?: number;
}

export interface SkippedChromeTab {
  tab: ChromeTabSnapshot;
  reason: ChromeTabNormalizationSkipReason;
}

export interface NormalizedChromeTabsResult {
  tabs: NormalizedTab[];
  skipped: SkippedChromeTab[];
  totalTabs: number;
}

export async function getAllTabs(): Promise<NormalizedChromeTabsResult> {
  const tabs = await chrome.tabs.query({});

  return normalizeChromeTabs(tabs);
}

export function normalizeChromeTabs(
  tabs: readonly ChromeTabSnapshot[]
): NormalizedChromeTabsResult {
  const normalizedTabs: NormalizedTab[] = [];
  const skipped: SkippedChromeTab[] = [];

  for (const tab of tabs) {
    const normalizedTab = normalizeChromeTab(tab);
    if (normalizedTab.ok) {
      normalizedTabs.push(normalizedTab.tab);
    } else {
      skipped.push({ tab, reason: normalizedTab.reason });
    }
  }

  return {
    tabs: normalizedTabs,
    skipped,
    totalTabs: tabs.length
  };
}

export function normalizeChromeTab(
  tab: ChromeTabSnapshot
): { ok: true; tab: NormalizedTab } | {
  ok: false;
  reason: ChromeTabNormalizationSkipReason;
} {
  if (!isFiniteNumber(tab.id)) {
    return { ok: false, reason: 'missing-tab-id' };
  }

  if (!isFiniteNumber(tab.windowId)) {
    return { ok: false, reason: 'missing-window-id' };
  }

  if (!isFiniteNumber(tab.index)) {
    return { ok: false, reason: 'missing-index' };
  }

  return {
    ok: true,
    tab: {
      id: tab.id,
      windowId: tab.windowId,
      index: tab.index,
      url: tab.url,
      title: tab.title,
      favIconUrl: tab.favIconUrl,
      active: tab.active ?? false,
      pinned: tab.pinned ?? false,
      audible: tab.audible ?? false,
      incognito: tab.incognito ?? false,
      discarded: tab.discarded ?? false,
      lastAccessed: isFiniteNumber(tab.lastAccessed)
        ? tab.lastAccessed
        : undefined
    }
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
