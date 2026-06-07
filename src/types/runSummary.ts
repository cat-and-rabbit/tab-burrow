export interface LastRunSummary {
  id: string;
  source: 'manual' | 'scheduled';
  ranAt: number;
  status: 'completed' | 'no-candidates' | 'failed';
  scannedTabCount: number;
  candidateCount: number;
  skippedCount: number;
  archivedTabCount: number;
  closedTabCount: number;
  failedCloseCount: number;
  message?: string;
}
