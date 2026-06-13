import { describe, expect, it } from 'vitest';
import { findStaleTabCandidates } from './staleTabs';
import { DEFAULT_SETTINGS, type NormalizedTab, type Settings } from '../types';

const NOW = Date.UTC(2026, 5, 7, 12);
const OLD_LAST_ACCESSED = NOW - 73 * 60 * 60 * 1000;
const RECENT_LAST_ACCESSED = NOW - 2 * 60 * 60 * 1000;

describe('findStaleTabCandidates', () => {
  it('returns old inactive HTTP and HTTPS tabs as candidates', () => {
    const result = scan([
      makeTab({ id: 1, url: 'http://example.com/a' }),
      makeTab({ id: 2, url: 'https://example.com/b' }),
      makeTab({ id: 3, active: true })
    ]);

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1, 2]);
    expect(result.candidates[0]?.ageMs).toBe(NOW - OLD_LAST_ACCESSED);
    expect(result.candidates[0]?.lastViewedAt).toBe(OLD_LAST_ACCESSED);
  });

  it('skips active tabs when excludeActive is enabled', () => {
    const result = scan([makeTab({ active: true })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('active-tab');
  });

  it('skips pinned tabs when excludePinned is enabled', () => {
    const result = scan([makeTab({ pinned: true })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('pinned-tab');
  });

  it('skips audible tabs when excludeAudible is enabled', () => {
    const result = scan([makeTab({ audible: true })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('audible-tab');
  });

  it('skips incognito tabs when excludeIncognito is enabled', () => {
    const result = scan([makeTab({ incognito: true })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('incognito-tab');
  });

  it('skips discarded tabs when includeDiscardedTabs is disabled', () => {
    const result = scan([makeTab({ discarded: true })], {
      includeDiscardedTabs: false
    });

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('discarded-tab');
  });

  it('includes discarded tabs by default', () => {
    const result = scan([makeTab({ discarded: true })]);

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1]);
  });

  it('protects active, pinned, audible, and incognito tabs with default settings', () => {
    const result = findStaleTabCandidates(
      [
        makeTab({ id: 1, active: true }),
        makeTab({ id: 2, pinned: true }),
        makeTab({ id: 3, audible: true }),
        makeTab({ id: 4, incognito: true })
      ],
      {
        ...DEFAULT_SETTINGS,
        keepLastNormalTabInWindow: false
      },
      NOW
    );

    expect(result.candidates).toEqual([]);
    expect(result.skipped.map(({ reason }) => reason)).toEqual([
      'active-tab',
      'pinned-tab',
      'audible-tab',
      'incognito-tab'
    ]);
  });

  it('skips unsupported URL schemes by default', () => {
    const unsupportedUrls = [
      'chrome://extensions',
      'chrome-extension://extension-id/options.html',
      'about:blank',
      'file:///Users/example/report.html',
      'not a url'
    ];
    const result = scan(
      unsupportedUrls.map((url, index) => makeTab({ id: index + 1, url }))
    );

    expect(result.candidates).toEqual([]);
    expect(result.skipped.map(({ reason }) => reason)).toEqual([
      'unsupported-scheme',
      'unsupported-scheme',
      'unsupported-scheme',
      'unsupported-scheme',
      'unsupported-scheme'
    ]);
  });

  it('skips excluded domains case-insensitively', () => {
    const result = scan(
      [
        makeTab({ id: 1, url: 'https://news.example.com/story' }),
        makeTab({ id: 2, url: 'https://example.org/story' })
      ],
      { excludedDomains: [' NEWS.EXAMPLE.COM '] }
    );

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([2]);
    expect(result.skipped).toMatchObject([
      { tab: { id: 1 }, reason: 'excluded-domain' }
    ]);
  });

  it('supports wildcard excluded domains for subdomains', () => {
    const result = scan(
      [
        makeTab({ id: 1, url: 'https://mail.example.com/' }),
        makeTab({ id: 2, url: 'https://example.com/' })
      ],
      { excludedDomains: ['*.example.com'] }
    );

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([2]);
    expect(result.skipped[0]?.reason).toBe('excluded-domain');
  });

  it('skips tabs with missing lastAccessed', () => {
    const result = scan([makeTab({ lastAccessed: undefined })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('missing-last-accessed');
  });

  it('skips tabs that are not old enough', () => {
    const result = scan([makeTab({ lastAccessed: RECENT_LAST_ACCESSED })]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped[0]?.reason).toBe('not-old-enough');
  });

  it('applies maxTabsPerRun in deterministic input order', () => {
    const result = scan(
      [
        makeTab({ id: 1 }),
        makeTab({ id: 2 }),
        makeTab({ id: 3 }),
        makeTab({ id: 4 })
      ],
      { maxTabsPerRun: 2 }
    );

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1, 2]);
    expect(result.skipped.map(({ tab, reason }) => [tab.id, reason])).toEqual([
      [3, 'run-limit-exceeded'],
      [4, 'run-limit-exceeded']
    ]);
  });

  it('keeps the last normal tab in each window when enabled', () => {
    const result = scan(
      [
        makeTab({ id: 1, windowId: 1 }),
        makeTab({ id: 2, windowId: 1 }),
        makeTab({ id: 3, windowId: 2 })
      ],
      { keepLastNormalTabInWindow: true }
    );

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1]);
    expect(result.skipped.map(({ tab, reason }) => [tab.id, reason])).toEqual([
      [2, 'last-normal-tab-in-window'],
      [3, 'last-normal-tab-in-window']
    ]);
  });

  it('counts a pinned tab in the keep-last pool when excludePinned is off', () => {
    // With excludePinned off, a pinned stale tab is a real candidate, so it must
    // also count toward the window pool. Otherwise both tabs would be wrongly
    // protected as the last normal tab and nothing would be archived.
    const result = scan(
      [
        makeTab({ id: 1, windowId: 1, pinned: true }),
        makeTab({ id: 2, windowId: 1 })
      ],
      { excludePinned: false, keepLastNormalTabInWindow: true }
    );

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1]);
    expect(result.skipped.map(({ tab, reason }) => [tab.id, reason])).toEqual([
      [2, 'last-normal-tab-in-window']
    ]);
  });

  it('counts protected normal tabs as remaining tabs in a window', () => {
    const result = scan([
      makeTab({ id: 1, windowId: 1 }),
      makeTab({ id: 2, windowId: 1, active: true })
    ]);

    expect(result.candidates.map(({ tab }) => tab.id)).toEqual([1]);
    expect(result.skipped[0]?.reason).toBe('active-tab');
  });

  it('uses the provided scannedAt timestamp', () => {
    const result = scan([makeTab()]);

    expect(result.scannedAt).toBe(NOW);
  });
});

function scan(
  tabs: NormalizedTab[],
  settings: Partial<Settings> = {}
): ReturnType<typeof findStaleTabCandidates> {
  return findStaleTabCandidates(
    tabs,
    {
      ...DEFAULT_SETTINGS,
      keepLastNormalTabInWindow: false,
      ...settings
    },
    NOW
  );
}

function makeTab(overrides: Partial<NormalizedTab> = {}): NormalizedTab {
  return {
    id: 1,
    windowId: 1,
    index: 0,
    url: 'https://example.com/',
    title: 'Example',
    favIconUrl: 'https://example.com/favicon.ico',
    active: false,
    pinned: false,
    audible: false,
    incognito: false,
    discarded: false,
    lastAccessed: OLD_LAST_ACCESSED,
    ...overrides
  };
}
