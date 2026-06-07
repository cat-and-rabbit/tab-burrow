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
