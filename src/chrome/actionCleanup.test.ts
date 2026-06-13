import { describe, expect, it, vi } from 'vitest';
import {
  configureExtensionActionPopup,
  configureExtensionActionPopupFromStorage,
  runActionArchiveAndClose,
  setupExtensionActionClick,
  setupExtensionActionPopup,
  type ExtensionActionApi
} from './actionCleanup';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type ArchiveGroup,
  type LastRunSummary,
  type Settings
} from '../types';
import type { NormalizedChromeTabsResult } from './tabsApi';
import type { ManualArchiveAndCloseInput } from './manualCleanup';

const NOW = 1_700_000_000_000;

describe('runActionArchiveAndClose', () => {
  it('archives and closes stale candidates before opening the archive page', async () => {
    const settings = testSettings();
    const calls: string[] = [];
    const runArchiveAndClose = vi.fn(
      async (input: ManualArchiveAndCloseInput) => {
        calls.push('cleanup');

        return {
          archiveGroup: archiveGroup(input.candidates.length),
          closeResult: {
            attemptedTabIds: input.candidates.map(
              (candidate) => candidate.tab.id
            ),
            closedTabIds: input.candidates.map((candidate) => candidate.tab.id),
            failed: []
          },
          closeResultSaved: true
        };
      }
    );
    const openArchivePage = vi.fn(async () => {
      calls.push('archive-page');

      return {
        action: 'created-new-tab' as const,
        url: 'chrome-extension://extension-id/archive.html'
      };
    });

    const result = await runActionArchiveAndClose({
      now: NOW,
      loadSettings: async () => settings,
      getTabs: async () => tabsResult(),
      runArchiveAndClose,
      openArchivePage
    });

    expect(runArchiveAndClose).toHaveBeenCalledTimes(1);
    expect(runArchiveAndClose.mock.calls[0]?.[0]).toMatchObject({
      settings,
      archivedAt: NOW
    });
    expect(runArchiveAndClose.mock.calls[0]?.[0].candidates).toHaveLength(1);
    expect(calls).toEqual(['cleanup', 'archive-page']);
    expect(result.cleanup).toMatchObject({
      status: 'completed',
      scannedTabCount: 2,
      candidateCount: 1,
      archivedTabCount: 1,
      closedTabCount: 1,
      failedCloseCount: 0
    });
    expect(result.archivePage.action).toBe('created-new-tab');
  });

  it('persists a manual run summary so the Archive page can confirm the run', async () => {
    const savedSummaries: LastRunSummary[] = [];

    await runActionArchiveAndClose({
      now: NOW,
      loadSettings: async () => testSettings(),
      getTabs: async () => tabsResult(),
      runArchiveAndClose: async (input) => ({
        archiveGroup: archiveGroup(input.candidates.length),
        closeResult: {
          attemptedTabIds: input.candidates.map((candidate) => candidate.tab.id),
          closedTabIds: input.candidates.map((candidate) => candidate.tab.id),
          failed: []
        },
        closeResultSaved: true
      }),
      openArchivePage: async () => ({
        action: 'created-new-tab' as const,
        url: 'chrome-extension://extension-id/archive.html'
      }),
      saveRunSummary: async (summary) => {
        savedSummaries.push(summary);
      }
    });

    expect(savedSummaries).toHaveLength(1);
    expect(savedSummaries[0]).toMatchObject({
      source: 'manual',
      status: 'completed',
      candidateCount: 1,
      archivedTabCount: 1,
      closedTabCount: 1
    });
  });

  it('opens the archive page without writing an empty archive group when no tabs are stale', async () => {
    const runArchiveAndClose = vi.fn();
    const openArchivePage = vi.fn(async () => ({
      action: 'activated-existing-tab' as const,
      url: 'chrome-extension://extension-id/archive.html',
      tabId: 10
    }));

    const result = await runActionArchiveAndClose({
      now: NOW,
      loadSettings: async () => testSettings(),
      getTabs: async () =>
        tabsResult({
          lastAccessed: NOW - 30 * 60 * 1000
        }),
      runArchiveAndClose,
      openArchivePage
    });

    expect(runArchiveAndClose).not.toHaveBeenCalled();
    expect(openArchivePage).toHaveBeenCalledTimes(1);
    expect(result.cleanup).toMatchObject({
      status: 'no-candidates',
      candidateCount: 0,
      archivedTabCount: 0,
      closedTabCount: 0
    });
  });

  it('still opens the archive page when cleanup fails before tabs can close', async () => {
    const openArchivePage = vi.fn(async () => ({
      action: 'created-new-tab' as const,
      url: 'chrome-extension://extension-id/archive.html'
    }));

    const result = await runActionArchiveAndClose({
      now: NOW,
      loadSettings: async () => {
        throw new Error('Storage unavailable');
      },
      openArchivePage
    });

    expect(openArchivePage).toHaveBeenCalledTimes(1);
    expect(result.cleanup).toMatchObject({
      status: 'failed',
      error: 'Storage unavailable',
      closedTabCount: 0
    });
  });
});

describe('setupExtensionActionClick', () => {
  it('registers an extension action click listener', async () => {
    let listener: (() => void) | undefined;
    const actionApi: ExtensionActionApi = {
      onClicked: {
        addListener(nextListener) {
          listener = nextListener;
        }
      }
    };
    const runAction = vi.fn(async () => undefined);

    setupExtensionActionClick({ actionApi, runAction });
    listener?.();
    await vi.waitFor(() => {
      expect(runAction).toHaveBeenCalledTimes(1);
    });
  });

  it('reports async listener failures without throwing from the click handler', async () => {
    let listener: (() => void) | undefined;
    const actionApi: ExtensionActionApi = {
      onClicked: {
        addListener(nextListener) {
          listener = nextListener;
        }
      }
    };
    const error = new Error('Unable to open archive');
    const onError = vi.fn();

    setupExtensionActionClick({
      actionApi,
      runAction: async () => {
        throw error;
      },
      onError
    });

    expect(() => listener?.()).not.toThrow();
    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalledWith(error);
    });
  });
});

describe('configureExtensionActionPopup', () => {
  it('opens the preview popup when manual preview is required', async () => {
    const actionApi = fakeActionPopupApi();

    await configureExtensionActionPopup(
      {
        ...DEFAULT_SETTINGS,
        manualPreviewRequired: true
      },
      actionApi
    );

    expect(actionApi.popups).toEqual(['popup.html']);
  });

  it('clears the preview popup when manual preview is not required', async () => {
    const actionApi = fakeActionPopupApi();

    await configureExtensionActionPopup(
      {
        ...DEFAULT_SETTINGS,
        manualPreviewRequired: false
      },
      actionApi
    );

    expect(actionApi.popups).toEqual(['']);
  });

  it('loads settings before configuring the action popup', async () => {
    const actionApi = fakeActionPopupApi();

    await configureExtensionActionPopupFromStorage({
      actionApi,
      loadSettings: async () => ({
        ...DEFAULT_SETTINGS,
        manualPreviewRequired: true
      })
    });

    expect(actionApi.popups).toEqual(['popup.html']);
  });
});

describe('setupExtensionActionPopup', () => {
  it('configures the popup from storage and updates it when settings change', async () => {
    const actionApi = fakeActionPopupApi();
    const runtimeApi = fakeRuntimeEventsApi();
    const storageEventsApi = fakeStorageEventsApi();

    setupExtensionActionPopup({
      actionApi,
      runtimeApi,
      storageEventsApi,
      loadSettings: async () => ({
        ...DEFAULT_SETTINGS,
        manualPreviewRequired: false
      })
    });

    await vi.waitFor(() => {
      expect(actionApi.popups).toEqual(['']);
    });

    storageEventsApi.emit(
      {
        [STORAGE_KEYS.settings]: {
          newValue: {
            ...DEFAULT_SETTINGS,
            manualPreviewRequired: true
          }
        }
      },
      'local'
    );

    await vi.waitFor(() => {
      expect(actionApi.popups).toEqual(['', 'popup.html']);
    });
    expect(runtimeApi.installedListeners).toHaveLength(1);
    expect(runtimeApi.startupListeners).toHaveLength(1);
  });
});

function testSettings(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    staleThresholdHours: 1,
    keepLastNormalTabInWindow: false
  };
}

function tabsResult(
  staleOverrides: Partial<NormalizedChromeTabsResult['tabs'][number]> = {}
): NormalizedChromeTabsResult {
  return {
    tabs: [
      {
        id: 1,
        windowId: 1,
        index: 0,
        url: 'https://example.com/old',
        title: 'Old tab',
        active: false,
        pinned: false,
        audible: false,
        incognito: false,
        discarded: false,
        lastAccessed: NOW - 2 * 60 * 60 * 1000,
        ...staleOverrides
      },
      {
        id: 2,
        windowId: 1,
        index: 1,
        url: 'https://example.com/current',
        title: 'Current tab',
        active: true,
        pinned: false,
        audible: false,
        incognito: false,
        discarded: false,
        lastAccessed: NOW
      }
    ],
    skipped: [],
    totalTabs: 2
  };
}

function archiveGroup(itemCount: number): ArchiveGroup {
  return {
    id: 'archive-group-1',
    createdAt: NOW,
    source: 'manual',
    thresholdHours: 1,
    title: 'Archived tabs',
    items: Array.from({ length: itemCount }, (_, index) => ({
      id: `archive-item-${index + 1}`,
      originalTabId: index + 1,
      url: `https://example.com/${index + 1}`,
      title: `Tab ${index + 1}`,
      lastAccessed: NOW - 2 * 60 * 60 * 1000,
      archivedAt: NOW,
      originalWindowId: 1,
      originalIndex: index
    }))
  };
}

function fakeActionPopupApi(): {
  popups: string[];
  setPopup(details: { popup: string }): void;
} {
  return {
    popups: [],
    setPopup(details) {
      this.popups.push(details.popup);
    }
  };
}

function fakeRuntimeEventsApi(): {
  installedListeners: Array<() => void>;
  startupListeners: Array<() => void>;
  onInstalled: { addListener(listener: () => void): void };
  onStartup: { addListener(listener: () => void): void };
} {
  const api = {
    installedListeners: [] as Array<() => void>,
    startupListeners: [] as Array<() => void>,
    onInstalled: {
      addListener(listener: () => void) {
        api.installedListeners.push(listener);
      }
    },
    onStartup: {
      addListener(listener: () => void) {
        api.startupListeners.push(listener);
      }
    }
  };

  return api;
}

function fakeStorageEventsApi(): {
  listeners: Array<
    (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string
    ) => void
  >;
  onChanged: {
    addListener(
      listener: (
        changes: Record<string, { newValue?: unknown }>,
        areaName: string
      ) => void
    ): void;
  };
  emit(
    changes: Record<string, { newValue?: unknown }>,
    areaName: string
  ): void;
} {
  const api = {
    listeners: [] as Array<
      (
        changes: Record<string, { newValue?: unknown }>,
        areaName: string
      ) => void
    >,
    onChanged: {
      addListener(
        listener: (
          changes: Record<string, { newValue?: unknown }>,
          areaName: string
        ) => void
      ) {
        api.listeners.push(listener);
      }
    },
    emit(changes: Record<string, { newValue?: unknown }>, areaName: string) {
      for (const listener of api.listeners) {
        listener(changes, areaName);
      }
    }
  };

  return api;
}
