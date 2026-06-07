import { describe, expect, it } from 'vitest';
import {
  buildCandidatePreviewItems,
  summarizeSkippedReasons
} from './preview';
import type { SkippedTab, StaleCandidate } from '../../types';

describe('popup preview helpers', () => {
  it('builds readable candidate preview items', () => {
    const candidates: StaleCandidate[] = [
      {
        tab: {
          id: 1,
          windowId: 1,
          index: 0,
          url: 'https://example.com/path',
          title: ' Example page ',
          active: false,
          pinned: false,
          audible: false,
          incognito: false,
          discarded: false,
          lastAccessed: 1_700_000_000_000
        },
        ageMs: 49 * 60 * 60 * 1000,
        lastViewedAt: 1_700_000_000_000
      }
    ];

    expect(buildCandidatePreviewItems(candidates)).toMatchObject([
      {
        id: 1,
        title: 'Example page',
        hostname: 'example.com',
        url: 'https://example.com/path',
        age: '2d 1h'
      }
    ]);
  });

  it('falls back when title or URL metadata is absent', () => {
    const candidates: StaleCandidate[] = [
      {
        tab: {
          id: 1,
          windowId: 1,
          index: 0,
          active: false,
          pinned: false,
          audible: false,
          incognito: false,
          discarded: false,
          lastAccessed: 1_700_000_000_000
        },
        ageMs: 2 * 60 * 60 * 1000,
        lastViewedAt: 1_700_000_000_000
      }
    ];

    expect(buildCandidatePreviewItems(candidates)).toMatchObject([
      {
        title: 'Untitled tab',
        hostname: 'Unknown host',
        url: '',
        age: '2h'
      }
    ]);
  });

  it('summarizes skipped reasons in first-seen order', () => {
    const skipped = [
      skippedTab('active-tab'),
      skippedTab('pinned-tab'),
      skippedTab('active-tab')
    ];

    expect(summarizeSkippedReasons(skipped)).toEqual([
      { reason: 'active-tab', label: 'Active', count: 2 },
      { reason: 'pinned-tab', label: 'Pinned', count: 1 }
    ]);
  });
});

function skippedTab(reason: SkippedTab['reason']): SkippedTab {
  return {
    tab: {
      id: 1,
      windowId: 1,
      index: 0,
      active: false,
      pinned: false,
      audible: false,
      incognito: false,
      discarded: false
    },
    reason
  };
}
