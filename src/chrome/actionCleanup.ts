import { createId } from '../core/id';
import { mergeSettingsWithDefaults } from '../core/settings';
import { findStaleTabCandidates } from '../core/staleTabs';
import type {
  ManualArchiveAndCloseInput,
  ManualArchiveAndCloseResult
} from './manualCleanup';
import { runManualArchiveAndClose } from './manualCleanup';
import type { OpenExtensionPageResult } from './extensionPages';
import { openExtensionPage } from './extensionPages';
import { loadSettings, saveLastRunSummary } from './storageApi';
import { getAllTabs, type NormalizedChromeTabsResult } from './tabsApi';
import { STORAGE_KEYS, type LastRunSummary, type Settings } from '../types';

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
  saveRunSummary?: (summary: LastRunSummary) => Promise<unknown>;
}

export interface ExtensionActionApi {
  onClicked: {
    addListener(listener: () => void): void;
  };
}

export interface ExtensionActionPopupApi {
  setPopup(details: { popup: string }): Promise<void> | void;
}

export interface ExtensionRuntimeEventsApi {
  onInstalled: {
    addListener(listener: () => void): void;
  };
  onStartup: {
    addListener(listener: () => void): void;
  };
}

export interface ExtensionStorageEventsApi {
  onChanged: {
    addListener(
      listener: (
        changes: Record<string, { newValue?: unknown }>,
        areaName: string
      ) => void
    ): void;
  };
}

export interface ExtensionActionClickOptions {
  actionApi?: ExtensionActionApi;
  runAction?: () => Promise<unknown>;
  onError?: (error: unknown) => void;
}

export interface ExtensionActionPopupOptions {
  actionApi?: ExtensionActionPopupApi;
  runtimeApi?: ExtensionRuntimeEventsApi;
  storageEventsApi?: ExtensionStorageEventsApi;
  loadSettings?: () => Promise<Settings>;
  onError?: (error: unknown) => void;
}

export async function runActionArchiveAndClose(
  options: ActionArchiveAndCloseOptions = {}
): Promise<ActionArchiveAndCloseResult> {
  const ranAt = options.now ?? Date.now();
  const openArchive =
    options.openArchivePage ?? (() => openExtensionPage('archive'));
  const cleanup = await runCleanupFromAction(options, ranAt);
  await persistActionRunSummary(cleanup, ranAt, options);
  const archivePage = await openArchive();

  return {
    cleanup,
    archivePage
  };
}

// Persist the manual run result so the Archive page can confirm what happened.
// Best-effort: a summary write failure must never block opening the Archive page.
async function persistActionRunSummary(
  cleanup: ActionCleanupSummary,
  ranAt: number,
  options: ActionArchiveAndCloseOptions
): Promise<void> {
  const summary: LastRunSummary = {
    id: createId('manual-run'),
    source: 'manual',
    ranAt,
    status: cleanup.status,
    scannedTabCount: cleanup.scannedTabCount,
    candidateCount: cleanup.candidateCount,
    skippedCount: cleanup.skippedCount,
    archivedTabCount: cleanup.archivedTabCount,
    closedTabCount: cleanup.closedTabCount,
    failedCloseCount: cleanup.failedCloseCount,
    message: cleanup.error
  };

  try {
    await (options.saveRunSummary ?? saveLastRunSummary)(summary);
  } catch {
    // Ignore: the cleanup itself already succeeded or failed independently.
  }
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

export function setupExtensionActionPopup(
  options: ExtensionActionPopupOptions = {}
): void {
  const actionApi = options.actionApi ?? chrome.action;
  const runtimeApi = options.runtimeApi ?? chrome.runtime;
  const storageEventsApi = options.storageEventsApi ?? chrome.storage;
  const onError = options.onError;

  const configureFromStorage = (): void => {
    void configureExtensionActionPopupFromStorage({
      actionApi,
      loadSettings: options.loadSettings
    }).catch((error) => {
      onError?.(error);
    });
  };

  configureFromStorage();

  runtimeApi.onInstalled.addListener(configureFromStorage);
  runtimeApi.onStartup.addListener(configureFromStorage);
  storageEventsApi.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || changes[STORAGE_KEYS.settings] === undefined) {
      return;
    }

    const settings = mergeSettingsWithDefaults(
      changes[STORAGE_KEYS.settings].newValue
    );
    void configureExtensionActionPopup(settings, actionApi).catch((error) => {
      onError?.(error);
    });
  });
}

export async function configureExtensionActionPopupFromStorage(
  options: Pick<ExtensionActionPopupOptions, 'actionApi' | 'loadSettings'> = {}
): Promise<void> {
  const settings = await (options.loadSettings ?? loadSettings)();
  await configureExtensionActionPopup(settings, options.actionApi);
}

export async function configureExtensionActionPopup(
  settings: Settings,
  actionApi: ExtensionActionPopupApi = chrome.action
): Promise<void> {
  await actionApi.setPopup({
    popup: settings.manualPreviewRequired ? 'popup.html' : ''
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
