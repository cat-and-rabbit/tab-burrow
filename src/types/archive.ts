export interface ArchiveGroup {
  id: string;
  createdAt: number;
  source: 'manual' | 'scheduled';
  thresholdHours: number;
  title: string;
  items: ArchiveItem[];
  closeResult?: CloseResult;
}

export interface ArchiveItem {
  id: string;
  originalTabId: number;
  url: string;
  title: string;
  favIconUrl?: string;
  lastAccessed: number;
  archivedAt: number;
  originalWindowId: number;
  originalIndex: number;
  restoredAt?: number;
}

export interface CloseResult {
  attemptedTabIds: number[];
  closedTabIds: number[];
  failed: Array<{
    tabId: number;
    message: string;
  }>;
}

export interface ArchiveGroupIndexEntry {
  id: string;
  createdAt: number;
  source: ArchiveGroup['source'];
  title: string;
  itemCount: number;
}

export interface ArchiveGroupIndex {
  schemaVersion: 1;
  groupIds: string[];
  entries: ArchiveGroupIndexEntry[];
}

export interface ArchiveGroupSearchDocument {
  schemaVersion: 1;
  groupId: string;
  updatedAt: number;
  groupTokens: string[];
  items: ArchiveItemSearchEntry[];
}

export interface ArchiveItemSearchEntry {
  itemId: string;
  tokens: string[];
}

export interface ArchiveGroupSearchResult {
  summary: ArchiveGroupIndexEntry;
  group: ArchiveGroup;
  matchingItemIds: string[];
}
