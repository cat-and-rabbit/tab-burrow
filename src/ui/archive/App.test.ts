import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const ARCHIVE_APP_URL = new URL('./App.vue', import.meta.url);

describe('Archive page loading', () => {
  it('uses summary-first loading instead of loading every archive group initially', async () => {
    const source = await readFile(ARCHIVE_APP_URL, 'utf8');

    expect(source).toContain('loadArchiveGroupSummaries');
    expect(source).toContain('loadArchiveGroup(groupId)');
    expect(source).toContain('searchArchiveGroups');
    expect(source).not.toContain('loadArchiveGroups');
  });

  it('keeps search results separate from manual group expansion', async () => {
    const source = await readFile(ARCHIVE_APP_URL, 'utf8');

    expect(source).toContain('v-model="searchQuery"');
    expect(source).toContain('isSearchMode');
    expect(source).toContain('archiveSearchResults');
    expect(source).toContain('getSearchResultItems(searchResult)');
    expect(source).toContain('!isSearchMode');
  });

  it('confirms large group restore with the full group count', async () => {
    const source = await readFile(ARCHIVE_APP_URL, 'utf8');

    expect(source).toContain('confirmGroupRestore');
    expect(source).toContain('searchResult.group.items.length');
    expect(source).toContain('searchResult.matchingItemIds.length');
    expect(source).toContain('group.itemCount');
  });
});
