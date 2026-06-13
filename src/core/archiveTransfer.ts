import type { ArchiveGroup, ArchiveItem } from '../types';
import { createId } from './id';

export const ARCHIVE_EXPORT_SCHEMA_VERSION = 1;
export const ARCHIVE_EXPORT_APP = 'tab-burrow';

export interface ArchiveExport {
  app: typeof ARCHIVE_EXPORT_APP;
  schemaVersion: typeof ARCHIVE_EXPORT_SCHEMA_VERSION;
  exportedAt: number;
  groups: ArchiveGroup[];
}

/**
 * Build the JSON-serializable export payload from archive groups. The groups
 * are stored as-is so a round-trip preserves titles, timestamps, and items.
 */
export function buildArchiveExport(
  groups: readonly ArchiveGroup[],
  exportedAt: number
): ArchiveExport {
  return {
    app: ARCHIVE_EXPORT_APP,
    schemaVersion: ARCHIVE_EXPORT_SCHEMA_VERSION,
    exportedAt,
    groups: groups.map(cloneArchiveGroup)
  };
}

/**
 * Validate and extract archive groups from a parsed export object. Throws when
 * the structure is not a recognizable Tab Burrow export so the caller can show
 * an "invalid file" message; returns an empty array for a valid-but-empty file.
 */
export function parseArchiveExport(raw: unknown): ArchiveGroup[] {
  if (!isRecord(raw)) {
    throw new ArchiveImportError('Archive export is not an object.');
  }

  if (raw.app !== ARCHIVE_EXPORT_APP) {
    throw new ArchiveImportError('Archive export app marker is missing.');
  }

  if (raw.schemaVersion !== ARCHIVE_EXPORT_SCHEMA_VERSION) {
    throw new ArchiveImportError(
      `Unsupported archive export schema version: ${String(raw.schemaVersion)}.`
    );
  }

  if (!Array.isArray(raw.groups)) {
    throw new ArchiveImportError('Archive export has no groups array.');
  }

  const groups: ArchiveGroup[] = [];

  for (const group of raw.groups) {
    if (!isArchiveGroup(group)) {
      throw new ArchiveImportError('Archive export contains an invalid group.');
    }

    groups.push(cloneArchiveGroup(group));
  }

  return groups;
}

/**
 * Assign fresh group ids to imported groups so they never collide with existing
 * archive records (re-importing the same file produces new, separate groups).
 * Item ids stay as-is because they only need to be unique within a group.
 */
export function withFreshGroupIds(
  groups: readonly ArchiveGroup[],
  makeGroupId: () => string = () => createId('archive-group')
): ArchiveGroup[] {
  return groups.map((group) => ({
    ...cloneArchiveGroup(group),
    id: makeGroupId()
  }));
}

export class ArchiveImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveImportError';
  }
}

function cloneArchiveGroup(group: ArchiveGroup): ArchiveGroup {
  return {
    ...group,
    items: group.items.map((item) => ({ ...item })),
    closeResult: group.closeResult
      ? {
          attemptedTabIds: [...group.closeResult.attemptedTabIds],
          closedTabIds: [...group.closeResult.closedTabIds],
          failed: group.closeResult.failed.map((failure) => ({ ...failure }))
        }
      : undefined
  };
}

function isArchiveGroup(value: unknown): value is ArchiveGroup {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.createdAt === 'number' &&
    (value.source === 'manual' || value.source === 'scheduled') &&
    typeof value.thresholdHours === 'number' &&
    typeof value.title === 'string' &&
    Array.isArray(value.items) &&
    value.items.every(isArchiveItem)
  );
}

function isArchiveItem(value: unknown): value is ArchiveItem {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.id === 'string' &&
    typeof value.originalTabId === 'number' &&
    typeof value.url === 'string' &&
    typeof value.title === 'string' &&
    typeof value.lastAccessed === 'number' &&
    typeof value.archivedAt === 'number' &&
    typeof value.originalWindowId === 'number' &&
    typeof value.originalIndex === 'number'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
