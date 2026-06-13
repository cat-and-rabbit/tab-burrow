import { findStaleTabCandidates } from '../core/staleTabs';
import { createId } from '../core/id';
import type { ExtensionStorageArea } from './storageApi';
import { loadSettings, saveLastRunSummary } from './storageApi';
import { getAllTabs, type NormalizedChromeTabsResult } from './tabsApi';
import { runManualArchiveAndClose } from './manualCleanup';
import type { LastRunSummary } from '../types';
import type { TabsRemoveApi } from './tabClosing';

export interface ScheduledCleanupResult {
  status: 'disabled' | 'completed' | 'no-candidates' | 'failed';
  summary?: LastRunSummary;
  error?: string;
}

export interface ScheduledCleanupOptions {
  now?: number;
  storageArea?: ExtensionStorageArea;
  tabsApi?: TabsRemoveApi;
  getTabs?: () => Promise<NormalizedChromeTabsResult>;
}

export async function runScheduledCleanup(
  options: ScheduledCleanupOptions = {}
): Promise<ScheduledCleanupResult> {
  const ranAt = options.now ?? Date.now();

  try {
    // loadSettings runs inside the try so a storage failure here is recorded as
    // a failed run instead of escaping as an unhandled rejection in the alarm.
    const settings = await loadSettings(options.storageArea);

    if (!settings.scheduledCleanupEnabled) {
      return { status: 'disabled' };
    }

    const tabsResult = await (options.getTabs ?? getAllTabs)();
    const scanResult = findStaleTabCandidates(
      tabsResult.tabs,
      settings,
      ranAt
    );

    if (scanResult.candidates.length === 0) {
      const summary = buildLastRunSummary({
        ranAt,
        status: 'no-candidates',
        scannedTabCount: tabsResult.tabs.length,
        candidateCount: 0,
        skippedCount: scanResult.skipped.length + tabsResult.skipped.length,
        archivedTabCount: 0,
        closedTabCount: 0,
        failedCloseCount: 0
      });

      await saveLastRunSummary(summary, options.storageArea);
      return { status: 'no-candidates', summary };
    }

    const cleanupResult = await runManualArchiveAndClose({
      candidates: scanResult.candidates,
      settings,
      source: 'scheduled',
      archivedAt: ranAt,
      storageArea: options.storageArea,
      tabsApi: options.tabsApi,
      getTabs: options.getTabs
    });
    const summary = buildLastRunSummary({
      ranAt,
      status: 'completed',
      scannedTabCount: tabsResult.tabs.length,
      candidateCount: scanResult.candidates.length,
      skippedCount: scanResult.skipped.length + tabsResult.skipped.length,
      archivedTabCount: cleanupResult.archiveGroup.items.length,
      closedTabCount: cleanupResult.closeResult.closedTabIds.length,
      failedCloseCount: cleanupResult.closeResult.failed.length,
      message: cleanupResult.closeResultSaved
        ? undefined
        : cleanupResult.closeResultSaveError
    });

    await saveLastRunSummary(summary, options.storageArea);
    return { status: 'completed', summary };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Scheduled cleanup failed.';
    const summary = buildLastRunSummary({
      ranAt,
      status: 'failed',
      scannedTabCount: 0,
      candidateCount: 0,
      skippedCount: 0,
      archivedTabCount: 0,
      closedTabCount: 0,
      failedCloseCount: 0,
      message
    });

    // Persisting the failure summary is best-effort: if storage itself is the
    // failure, swallow the secondary error so it does not escape the alarm.
    try {
      await saveLastRunSummary(summary, options.storageArea);
    } catch {
      // Ignore: the run already failed and the summary is non-critical.
    }

    return { status: 'failed', summary, error: message };
  }
}

function buildLastRunSummary(input: Omit<LastRunSummary, 'id' | 'source'>): LastRunSummary {
  return {
    id: createId('scheduled-run'),
    source: 'scheduled',
    ...input
  };
}
