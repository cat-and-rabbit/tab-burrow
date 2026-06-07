import { findStaleTabCandidates } from '../core/staleTabs';
import type {
  ManualArchiveAndCloseInput,
  ManualArchiveAndCloseResult
} from './manualCleanup';
import { runManualArchiveAndClose } from './manualCleanup';
import type { OpenExtensionPageResult } from './extensionPages';
import { openExtensionPage } from './extensionPages';
import { loadSettings } from './storageApi';
import { getAllTabs, type NormalizedChromeTabsResult } from './tabsApi';
import type { Settings } from '../types';

export interface ActionCleanupSummary {
  status: 'completed' | 'no-candidates' | 'failed';
  scannedTabCount: number;
  candidateCount: number;
  skippedCount: number;
  archivedTabCount: number;
  closedTabCount: number;
  failedCloseCount: number;
  error?: string;
}

export interface ActionArchiveAndCloseResult {
  cleanup: ActionCleanupSummary;
  archivePage: OpenExtensionPageResult;
}

export interface ActionArchiveAndCloseOptions {
  now?: number;
  loadSettings?: () => Promise<Settings>;
  getTabs?: () => Promise<NormalizedChromeTabsResult>;
  runArchiveAndClose?: (
    input: ManualArchiveAndCloseInput
  ) => Promise<ManualArchiveAndCloseResult>;
  openArchivePage?: () => Promise<OpenExtensionPageResult>;
}

export interface ExtensionActionApi {
  onClicked: {
    addListener(listener: () => void): void;
  };
}

export interface ExtensionActionClickOptions {
  actionApi?: ExtensionActionApi;
  runAction?: () => Promise<unknown>;
  onError?: (error: unknown) => void;
}

export async function runActionArchiveAndClose(
  options: ActionArchiveAndCloseOptions = {}
): Promise<ActionArchiveAndCloseResult> {
  const ranAt = options.now ?? Date.now();
  const openArchive =
    options.openArchivePage ?? (() => openExtensionPage('archive'));
  const cleanup = await runCleanupFromAction(options, ranAt);
  const archivePage = await openArchive();

  return {
    cleanup,
    archivePage
  };
}

export function setupExtensionActionClick(
  options: ExtensionActionClickOptions = {}
): void {
  const actionApi = options.actionApi ?? chrome.action;
  const runAction = options.runAction ?? runActionArchiveAndClose;
  const onError = options.onError;

  actionApi.onClicked.addListener(() => {
    void runAction().catch((error) => {
      onError?.(error);
    });
  });
}

async function runCleanupFromAction(
  options: ActionArchiveAndCloseOptions,
  ranAt: number
): Promise<ActionCleanupSummary> {
  try {
    const settings = await (options.loadSettings ?? loadSettings)();
    const tabsResult = await (options.getTabs ?? getAllTabs)();
    const scanResult = findStaleTabCandidates(
      tabsResult.tabs,
      settings,
      ranAt
    );
    const skippedCount = scanResult.skipped.length + tabsResult.skipped.length;

    if (scanResult.candidates.length === 0) {
      return {
        status: 'no-candidates',
        scannedTabCount: tabsResult.tabs.length,
        candidateCount: 0,
        skippedCount,
        archivedTabCount: 0,
        closedTabCount: 0,
        failedCloseCount: 0
      };
    }

    const archiveAndClose =
      options.runArchiveAndClose ?? runManualArchiveAndClose;
    const cleanupResult = await archiveAndClose({
      candidates: scanResult.candidates,
      settings,
      archivedAt: ranAt
    });

    return {
      status: 'completed',
      scannedTabCount: tabsResult.tabs.length,
      candidateCount: scanResult.candidates.length,
      skippedCount,
      archivedTabCount: cleanupResult.archiveGroup.items.length,
      closedTabCount: cleanupResult.closeResult.closedTabIds.length,
      failedCloseCount: cleanupResult.closeResult.failed.length,
      error: cleanupResult.closeResultSaved
        ? undefined
        : cleanupResult.closeResultSaveError
    };
  } catch (error) {
    return {
      status: 'failed',
      scannedTabCount: 0,
      candidateCount: 0,
      skippedCount: 0,
      archivedTabCount: 0,
      closedTabCount: 0,
      failedCloseCount: 0,
      error:
        error instanceof Error
          ? error.message
          : 'Action archive and close failed.'
    };
  }
}
