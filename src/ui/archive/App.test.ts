import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const ARCHIVE_APP_URL = new URL('./App.vue', import.meta.url);

describe('Archive page loading', () => {
  it('uses summary-first loading instead of loading every archive group initially', async () => {
    const source = await readFile(ARCHIVE_APP_URL, 'utf8');

    expect(source).toContain('loadArchiveGroupSummaries');
    expect(source).toContain('loadArchiveGroup(groupId)');
    expect(source).not.toContain('loadArchiveGroups');
  });
});
