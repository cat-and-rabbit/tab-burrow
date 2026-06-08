import { describe, expect, it } from 'vitest';
import {
  createArchiveGroupSearchDocument,
  findArchiveSearchMatches,
  normalizeArchiveSearchQuery
} from './archiveSearch';
import type { ArchiveGroup } from '../types';

describe('normalizeArchiveSearchQuery', () => {
  it('trims whitespace and treats case differences as equivalent', () => {
    expect(normalizeArchiveSearchQuery('  Example   COM  ')).toEqual([
      'example',
      'com'
    ]);
  });

  it('ignores empty queries', () => {
    expect(normalizeArchiveSearchQuery('   ')).toEqual([]);
  });
});

describe('createArchiveGroupSearchDocument', () => {
  it('builds tokens from group title, item title, URL, and hostname only', () => {
    const document = createArchiveGroupSearchDocument(
      archiveGroup('group-1', [
        {
          id: 'item-1',
          title: 'OpenAI Docs',
          url: 'https://platform.openai.com/docs'
        }
      ]),
      123
    );

    expect(document).toEqual({
      schemaVersion: 1,
      groupId: 'group-1',
      updatedAt: 123,
      groupTokens: ['research tabs'],
      items: [
        {
          itemId: 'item-1',
          tokens: [
            'openai docs',
            'https://platform.openai.com/docs',
            'platform.openai.com'
          ]
        }
      ]
    });
  });
});

describe('findArchiveSearchMatches', () => {
  it('matches archive group title and returns every item in that group', () => {
    const document = createArchiveGroupSearchDocument(
      archiveGroup('group-1', [
        { id: 'item-1', title: 'First', url: 'https://one.example.com' },
        { id: 'item-2', title: 'Second', url: 'https://two.example.com' }
      ])
    );

    expect(findArchiveSearchMatches('research', [document])).toEqual([
      {
        groupId: 'group-1',
        matchingItemIds: ['item-1', 'item-2']
      }
    ]);
  });

  it('matches archived tab title, URL, and hostname', () => {
    const document = createArchiveGroupSearchDocument(
      archiveGroup('group-1', [
        {
          id: 'item-1',
          title: 'Quarterly Plan',
          url: 'https://docs.example.com/plan'
        },
        {
          id: 'item-2',
          title: 'Release Notes',
          url: 'https://example.net/releases'
        }
      ])
    );

    expect(findArchiveSearchMatches('quarterly', [document])).toEqual([
      {
        groupId: 'group-1',
        matchingItemIds: ['item-1']
      }
    ]);
    expect(findArchiveSearchMatches('example.net', [document])).toEqual([
      {
        groupId: 'group-1',
        matchingItemIds: ['item-2']
      }
    ]);
    expect(findArchiveSearchMatches('docs example plan', [document])).toEqual([
      {
        groupId: 'group-1',
        matchingItemIds: ['item-1']
      }
    ]);
  });

  it('requires every query token to match the same group or item', () => {
    const document = createArchiveGroupSearchDocument(
      archiveGroup('group-1', [
        {
          id: 'item-1',
          title: 'Quarterly Plan',
          url: 'https://docs.example.com/plan'
        },
        {
          id: 'item-2',
          title: 'Release Notes',
          url: 'https://example.net/releases'
        }
      ])
    );

    expect(findArchiveSearchMatches('quarterly release', [document])).toEqual([]);
  });

  it('ignores empty queries', () => {
    const document = createArchiveGroupSearchDocument(
      archiveGroup('group-1', [
        {
          id: 'item-1',
          title: 'Quarterly Plan',
          url: 'https://docs.example.com/plan'
        }
      ])
    );

    expect(findArchiveSearchMatches(' ', [document])).toEqual([]);
  });
});

function archiveGroup(
  id: string,
  items: Array<{ id: string; title: string; url: string }>
): ArchiveGroup {
  return {
    id,
    createdAt: 1_700_000_000_000,
    source: 'manual',
    thresholdHours: 72,
    title: 'Research Tabs',
    items: items.map((item, index) => ({
      id: item.id,
      originalTabId: index + 1,
      url: item.url,
      title: item.title,
      lastAccessed: 1_699_900_000_000,
      archivedAt: 1_700_000_000_000,
      originalWindowId: 1,
      originalIndex: index
    }))
  };
}
