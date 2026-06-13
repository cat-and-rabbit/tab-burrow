import { describe, expect, it } from 'vitest';
import {
  ARCHIVE_EXPORT_APP,
  ARCHIVE_EXPORT_SCHEMA_VERSION,
  ArchiveImportError,
  buildArchiveExport,
  parseArchiveExport,
  withFreshGroupIds
} from './archiveTransfer';
import type { ArchiveGroup } from '../types';

const EXPORTED_AT = 1_700_200_000_000;

describe('buildArchiveExport', () => {
  it('wraps groups with the app marker and schema version', () => {
    const groups = [group('group-1', ['item-1', 'item-2'])];
    const result = buildArchiveExport(groups, EXPORTED_AT);

    expect(result.app).toBe(ARCHIVE_EXPORT_APP);
    expect(result.schemaVersion).toBe(ARCHIVE_EXPORT_SCHEMA_VERSION);
    expect(result.exportedAt).toBe(EXPORTED_AT);
    expect(result.groups).toEqual(groups);
    // Groups are cloned so later mutation cannot corrupt the export.
    expect(result.groups[0]).not.toBe(groups[0]);
    expect(result.groups[0]?.items[0]).not.toBe(groups[0]?.items[0]);
  });
});

describe('parseArchiveExport', () => {
  it('round-trips groups built by buildArchiveExport', () => {
    const groups = [
      group('group-1', ['item-1']),
      group('group-2', ['item-2', 'item-3'])
    ];

    expect(parseArchiveExport(buildArchiveExport(groups, EXPORTED_AT))).toEqual(
      groups
    );
  });

  it('returns an empty array for a valid but empty export', () => {
    expect(parseArchiveExport(buildArchiveExport([], EXPORTED_AT))).toEqual([]);
  });

  it('rejects values that are not a recognizable export', () => {
    expect(() => parseArchiveExport(null)).toThrow(ArchiveImportError);
    expect(() => parseArchiveExport({ app: 'other', schemaVersion: 1, groups: [] }))
      .toThrow(ArchiveImportError);
    expect(() =>
      parseArchiveExport({
        app: ARCHIVE_EXPORT_APP,
        schemaVersion: 999,
        groups: []
      })
    ).toThrow(ArchiveImportError);
    expect(() =>
      parseArchiveExport({
        app: ARCHIVE_EXPORT_APP,
        schemaVersion: ARCHIVE_EXPORT_SCHEMA_VERSION,
        groups: {}
      })
    ).toThrow(ArchiveImportError);
  });

  it('rejects an export containing a malformed group', () => {
    const valid = buildArchiveExport([group('group-1', ['item-1'])], EXPORTED_AT);
    const corrupted = {
      ...valid,
      groups: [{ ...valid.groups[0], items: [{ id: 'x' }] }]
    };

    expect(() => parseArchiveExport(corrupted)).toThrow(ArchiveImportError);
  });
});

describe('withFreshGroupIds', () => {
  it('assigns new group ids while preserving items and item ids', () => {
    const groups = [group('group-1', ['item-1']), group('group-2', ['item-2'])];
    let counter = 0;
    const result = withFreshGroupIds(groups, () => `imported-${++counter}`);

    expect(result.map((group) => group.id)).toEqual([
      'imported-1',
      'imported-2'
    ]);
    expect(result[0]?.items).toEqual(groups[0]?.items);
    // The original groups are not mutated.
    expect(groups[0]?.id).toBe('group-1');
  });
});

function group(groupId: string, itemIds: string[]): ArchiveGroup {
  return {
    id: groupId,
    createdAt: 1_700_000_000_000,
    source: 'manual',
    thresholdHours: 72,
    title: `Archived ${itemIds.length} tabs`,
    items: itemIds.map((itemId, index) => ({
      id: itemId,
      originalTabId: index + 1,
      url: `https://example.com/${itemId}`,
      title: itemId,
      lastAccessed: 1_699_900_000_000,
      archivedAt: 1_700_000_000_000,
      originalWindowId: 1,
      originalIndex: index
    }))
  };
}
