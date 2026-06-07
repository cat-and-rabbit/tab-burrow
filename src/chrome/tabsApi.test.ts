import { describe, expect, it } from 'vitest';
import { normalizeChromeTab, normalizeChromeTabs } from './tabsApi';

describe('normalizeChromeTab', () => {
  it('maps Chrome tab metadata into NormalizedTab', () => {
    const result = normalizeChromeTab({
      id: 10,
      windowId: 2,
      index: 3,
      url: 'https://example.com/',
      title: 'Example',
      favIconUrl: 'https://example.com/favicon.ico',
      active: true,
      pinned: false,
      audible: true,
      incognito: false,
      discarded: true,
      lastAccessed: 1_700_000_000_000
    });

    expect(result).toEqual({
      ok: true,
      tab: {
        id: 10,
        windowId: 2,
        index: 3,
        url: 'https://example.com/',
        title: 'Example',
        favIconUrl: 'https://example.com/favicon.ico',
        active: true,
        pinned: false,
        audible: true,
        incognito: false,
        discarded: true,
        lastAccessed: 1_700_000_000_000
      }
    });
  });

  it('keeps optional url and lastAccessed absent for later core decisions', () => {
    const result = normalizeChromeTab({
      id: 10,
      windowId: 2,
      index: 3
    });

    expect(result).toEqual({
      ok: true,
      tab: {
        id: 10,
        windowId: 2,
        index: 3,
        url: undefined,
        title: undefined,
        favIconUrl: undefined,
        active: false,
        pinned: false,
        audible: false,
        incognito: false,
        discarded: false,
        lastAccessed: undefined
      }
    });
  });

  it('skips tabs that cannot be safely identified', () => {
    expect(normalizeChromeTab({ windowId: 1, index: 0 })).toEqual({
      ok: false,
      reason: 'missing-tab-id'
    });
    expect(normalizeChromeTab({ id: 1, index: 0 })).toEqual({
      ok: false,
      reason: 'missing-window-id'
    });
    expect(normalizeChromeTab({ id: 1, windowId: 1 })).toEqual({
      ok: false,
      reason: 'missing-index'
    });
  });
});

describe('normalizeChromeTabs', () => {
  it('returns normalized tabs with skipped tab metadata and total count', () => {
    const result = normalizeChromeTabs([
      { id: 1, windowId: 1, index: 0 },
      { windowId: 1, index: 1 }
    ]);

    expect(result.totalTabs).toBe(2);
    expect(result.tabs.map((tab) => tab.id)).toEqual([1]);
    expect(result.skipped).toEqual([
      {
        tab: { windowId: 1, index: 1 },
        reason: 'missing-tab-id'
      }
    ]);
  });
});
