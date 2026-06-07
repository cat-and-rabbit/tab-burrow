import type { ArchiveGroup, ArchiveItem, StaleCandidate } from '../types';

export interface CreateArchiveGroupInput {
  candidates: readonly StaleCandidate[];
  source: ArchiveGroup['source'];
  thresholdHours: number;
  archivedAt: number;
  groupId?: string;
  title?: string;
  makeItemId?: (candidate: StaleCandidate, index: number) => string;
}

export function createArchiveGroupFromCandidates(
  input: CreateArchiveGroupInput
): ArchiveGroup {
  const items = input.candidates.map((candidate, index) =>
    createArchiveItem(candidate, input.archivedAt, input.makeItemId, index)
  );

  return {
    id: input.groupId ?? createId('archive-group'),
    createdAt: input.archivedAt,
    source: input.source,
    thresholdHours: input.thresholdHours,
    title: input.title ?? buildArchiveGroupTitle(items.length),
    items
  };
}

function createArchiveItem(
  candidate: StaleCandidate,
  archivedAt: number,
  makeItemId: CreateArchiveGroupInput['makeItemId'],
  index: number
): ArchiveItem {
  const { tab } = candidate;
  const url = getArchivableUrl(candidate);

  return {
    id: makeItemId?.(candidate, index) ?? createId('archive-item'),
    originalTabId: tab.id,
    url,
    title: tab.title?.trim() || url,
    favIconUrl: tab.favIconUrl,
    lastAccessed: candidate.lastViewedAt,
    archivedAt,
    originalWindowId: tab.windowId,
    originalIndex: tab.index
  };
}

function getArchivableUrl(candidate: StaleCandidate): string {
  if (candidate.tab.url === undefined || candidate.tab.url.trim() === '') {
    throw new Error(`Cannot archive tab ${candidate.tab.id} without a URL.`);
  }

  return candidate.tab.url;
}

function buildArchiveGroupTitle(count: number): string {
  return count === 1 ? 'Archived 1 tab' : `Archived ${count} tabs`;
}

function createId(prefix: string): string {
  if (globalThis.crypto?.randomUUID !== undefined) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
