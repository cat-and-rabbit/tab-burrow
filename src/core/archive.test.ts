import { describe, expect, it } from 'vitest';
import { createArchiveGroupFromCandidates } from './archive';
import type { StaleCandidate } from '../types';

const ARCHIVED_AT = 1_700_000_000_000;
const LAST_VIEWED_AT = 1_699_900_000_000;

describe('createArchiveGroupFromCandidates', () => {
  it('creates an archive group with stable documented shape', () => {
    const group = createArchiveGroupFromCandidates({
      candidates: [
        candidate({
          tab: {
            id: 42,
            windowId: 7,
            index: 3,
            url: 'https://example.com/story',
            title: ' Example Story ',
            favIconUrl: 'https://example.com/favicon.ico'
          }
        })
      ],
      source: 'manual',
      thresholdHours: 72,
      archivedAt: ARCHIVED_AT,
      groupId: 'group-1',
      makeItemId: () => 'item-1'
    });

    expect(group).toEqual({
      id: 'group-1',
      createdAt: ARCHIVED_AT,
      source: 'manual',
      thresholdHours: 72,
      title: 'Archived 1 tab',
      items: [
        {
          id: 'item-1',
          originalTabId: 42,
          url: 'https://example.com/story',
          title: 'Example Story',
          favIconUrl: 'https://example.com/favicon.ico',
          lastAccessed: LAST_VIEWED_AT,
          archivedAt: ARCHIVED_AT,
          originalWindowId: 7,
          originalIndex: 3
        }
      ]
    });
  });

  it('falls back to URL when title is missing', () => {
    const group = createArchiveGroupFromCandidates({
      candidates: [
        candidate({
          tab: {
            title: undefined,
            url: 'https://example.com/'
          }
        })
      ],
      source: 'manual',
      thresholdHours: 24,
      archivedAt: ARCHIVED_AT,
      groupId: 'group-1',
      makeItemId: () => 'item-1'
    });

    expect(group.items[0]?.title).toBe('https://example.com/');
  });

  it('does not include page content in archived items', () => {
    const group = createArchiveGroupFromCandidates({
      candidates: [candidate()],
      source: 'manual',
      thresholdHours: 72,
      archivedAt: ARCHIVED_AT,
      groupId: 'group-1',
      makeItemId: () => 'item-1'
    });

    expect(Object.keys(group.items[0] ?? {})).toEqual([
      'id',
      'originalTabId',
      'url',
      'title',
      'favIconUrl',
      'lastAccessed',
      'archivedAt',
      'originalWindowId',
      'originalIndex'
    ]);
  });

  it('rejects candidates without a URL', () => {
    expect(() =>
      createArchiveGroupFromCandidates({
        candidates: [
          candidate({
            tab: {
              url: undefined
            }
          })
        ],
        source: 'manual',
        thresholdHours: 72,
        archivedAt: ARCHIVED_AT
      })
    ).toThrow('without a URL');
  });
});

function candidate(
  overrides: Omit<Partial<StaleCandidate>, 'tab'> & {
    tab?: Partial<StaleCandidate['tab']>;
  } = {}
): StaleCandidate {
  const { tab: tabOverrides, ...candidateOverrides } = overrides;
  const tab = {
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
    lastAccessed: LAST_VIEWED_AT,
    ...tabOverrides
  } as StaleCandidate['tab'];

  return {
    tab,
    ageMs: ARCHIVED_AT - LAST_VIEWED_AT,
    lastViewedAt: LAST_VIEWED_AT,
    ...candidateOverrides
  };
}
