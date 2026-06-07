import { createArchiveGroupFromCandidates } from '../core/archive';
import type { ExtensionStorageArea } from './storageApi';
import { replaceArchiveGroup, saveArchiveGroup } from './storageApi';
import { closeArchivedTabs, type TabsRemoveApi } from './tabClosing';
import type { ArchiveGroup, CloseResult, Settings, StaleCandidate } from '../types';
import type { NormalizedChromeTabsResult } from './tabsApi';

interface SaveCleanupArchiveInput {
  candidates: readonly StaleCandidate[];
  settings: Settings;
  source?: ArchiveGroup['source'];
  archivedAt?: number;
  storageArea?: ExtensionStorageArea;
}

export interface ManualArchiveAndCloseInput extends SaveCleanupArchiveInput {
  tabsApi?: TabsRemoveApi;
  getTabs?: () => Promise<NormalizedChromeTabsResult>;
}

export interface ManualArchiveAndCloseResult {
  archiveGroup: ArchiveGroup;
  closeResult: CloseResult;
  closeResultSaved: boolean;
  closeResultSaveError?: string;
}

async function saveCleanupArchiveGroup(
  input: SaveCleanupArchiveInput
): Promise<ArchiveGroup> {
  const archiveGroup = createArchiveGroupFromCandidates({
    candidates: input.candidates,
    source: input.source ?? 'manual',
    thresholdHours: input.settings.staleThresholdHours,
    archivedAt: input.archivedAt ?? Date.now()
  });

  await saveArchiveGroup(archiveGroup, input.storageArea, {
    archiveRetentionDays: input.settings.archiveRetentionDays,
    maxArchiveGroups: input.settings.maxArchiveGroups,
    now: input.archivedAt
  });

  return archiveGroup;
}

export async function runManualArchiveAndClose(
  input: ManualArchiveAndCloseInput
): Promise<ManualArchiveAndCloseResult> {
  const archiveGroup = await saveCleanupArchiveGroup(input);
  const closeResult = await closeArchivedTabs(archiveGroup, {
    tabsApi: input.tabsApi,
    settings: input.settings,
    now: input.archivedAt,
    getTabs: input.getTabs
  });
  const archiveGroupWithCloseResult: ArchiveGroup = {
    ...archiveGroup,
    closeResult
  };

  try {
    await replaceArchiveGroup(archiveGroupWithCloseResult, input.storageArea);

    return {
      archiveGroup: archiveGroupWithCloseResult,
      closeResult,
      closeResultSaved: true
    };
  } catch (error) {
    return {
      archiveGroup,
      closeResult,
      closeResultSaved: false,
      closeResultSaveError:
        error instanceof Error
          ? error.message
          : 'Unable to save close result.'
    };
  }
}
