import { describe, expect, it } from 'vitest';
import {
  computeStaleTabCount,
  formatStaleTabBadgeText,
  refreshStaleTabBadge,
  type ActionBadgeApi
} from './badge';
import { DEFAULT_SETTINGS, type NormalizedTab, type Settings } from '../types';

const NOW = 1_700_000_000_000;
const OLD_LAST_ACCESSED = NOW - 73 * 60 * 60 * 1000;

describe('formatStaleTabBadgeText', () => {
  it('is empty when nothing is stale', () => {
    expect(formatStaleTabBadgeText(0)).toBe('');
    expect(formatStaleTabBadgeText(-3)).toBe('');
    expect(formatStaleTabBadgeText(Number.NaN)).toBe('');
  });

  it('shows the count up to 999 and caps higher counts', () => {
    expect(formatStaleTabBadgeText(7)).toBe('7');
    expect(formatStaleTabBadgeText(999)).toBe('999');
    expect(formatStaleTabBadgeText(1500)).toBe('999+');
  });
});

describe('computeStaleTabCount', () => {
  it('counts stale candidates and excludes protected tabs', () => {
    const count = computeStaleTabCount(
      [tab({ id: 1 }), tab({ id: 2 }), tab({ id: 3, active: true })],
      settings(),
      NOW
    );

    expect(count).toBe(2);
  });

  it('includes tabs deferred only by the per-run cap', () => {
    const count = computeStaleTabCount(
      [tab({ id: 1 }), tab({ id: 2 }), tab({ id: 3 })],
      settings({ maxTabsPerRun: 2 }),
      NOW
    );

    expect(count).toBe(3);
  });
});

describe('refreshStaleTabBadge', () => {
  it('writes the stale count and a badge background color', async () => {
    const events: Array<[string, string]> = [];
    const actionApi: ActionBadgeApi = {
      setBadgeText: (details) => {
        events.push(['text', details.text]);
      },
      setBadgeBackgroundColor: (details) => {
        events.push(['color', details.color]);
      }
    };

    const count = await refreshStaleTabBadge({
      now: NOW,
      loadSettings: async () => settings(),
      getTabs: async () => ({
        tabs: [tab({ id: 1 }), tab({ id: 2 }), tab({ id: 3, active: true })],
        skipped: [],
        totalTabs: 3
      }),
      actionApi
    });

    expect(count).toBe(2);
    expect(events).toContainEqual(['text', '2']);
    expect(events.some(([type]) => type === 'color')).toBe(true);
  });

  it('clears the badge when nothing is stale', async () => {
    const texts: string[] = [];
    const actionApi: ActionBadgeApi = {
      setBadgeText: (details) => {
        texts.push(details.text);
      }
    };

    const count = await refreshStaleTabBadge({
      now: NOW,
      loadSettings: async () => settings(),
      getTabs: async () => ({
        tabs: [tab({ id: 1, active: true })],
        skipped: [],
        totalTabs: 1
      }),
      actionApi
    });

    expect(count).toBe(0);
    expect(texts).toEqual(['']);
  });
});

function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    keepLastNormalTabInWindow: false,
    ...overrides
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
