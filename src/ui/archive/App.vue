<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  deleteArchiveGroupRecord,
  deleteArchiveItemsFromGroup,
  exportAllArchiveGroups,
  importArchiveGroups,
  loadArchiveGroup,
  loadArchiveGroupSummaries,
  loadLastRunSummary,
  loadSettings,
  searchArchiveGroups
} from '../../chrome/storageApi';
import {
  restoreArchiveGroup,
  restoreArchiveItem,
  type RestoreTarget
} from '../../chrome/restore';
import { openOptionsPage } from '../../chrome/extensionPages';
import {
  ArchiveImportError,
  buildArchiveExport,
  parseArchiveExport,
  withFreshGroupIds
} from '../../core/archiveTransfer';
import type {
  ArchiveGroup,
  ArchiveGroupIndexEntry,
  ArchiveGroupSearchResult,
  ArchiveItem,
  LastRunSummary,
  Settings
} from '../../types';
import { STORAGE_KEYS } from '../../types';
import { confirmGroupRestore } from './restoreConfirmation';
import { t } from '../shared/i18n';

const isLoading = ref(true);
const isRestoring = ref(false);
const isSearchLoading = ref(false);
const archiveGroupSummaries = ref<ArchiveGroupIndexEntry[]>([]);
const archiveSearchResults = ref<ArchiveGroupSearchResult[]>([]);
const expandedGroupIds = ref<Set<string>>(new Set());
const loadingGroupIds = ref<Set<string>>(new Set());
const loadedArchiveGroups = ref<Record<string, ArchiveGroup>>({});
const settings = ref<Settings | undefined>();
const searchQuery = ref('');
const errorMessage = ref<string | undefined>();
const searchErrorMessage = ref<string | undefined>();
const statusMessage = ref<string | undefined>();
const lastRunSummary = ref<LastRunSummary | undefined>();
const isExporting = ref(false);
const isImporting = ref(false);
const importInput = ref<HTMLInputElement | null>(null);
const toastMessage = ref<string | undefined>();
const toastId = ref(0);
const isSearchMode = computed(() => getNormalizedSearchQuery() !== '');
const lastRunLine = computed(() => {
  const summary = lastRunSummary.value;

  if (summary === undefined) {
    return undefined;
  }

  return `${t('archiveLastRunLabel')}: ${formatDateTime(summary.ranAt)} · ${formatGroupSource(
    summary.source
  )} · ${buildLastRunStatusText(summary)}`;
});
const RECENT_RUN_WINDOW_MS = 20000;
let searchDebounceId: number | undefined;
let searchRequestId = 0;
let toastTimer: number | undefined;
let lastShownRunId: string | undefined;
let runSummaryListener:
  | ((changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void)
  | undefined;

onMounted(async () => {
  registerRunSummaryListener();

  try {
    const [loadedArchiveGroupSummaries, loadedSettings, loadedLastRunSummary] =
      await Promise.all([
        loadArchiveGroupSummaries(),
        loadSettings(),
        loadLastRunSummary()
      ]);
    archiveGroupSummaries.value = loadedArchiveGroupSummaries;
    settings.value = loadedSettings;
    applyLastRunSummary(loadedLastRunSummary, { showRecentToast: true });
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : t('archiveLoadErrorFallback');
  } finally {
    isLoading.value = false;
  }
});

function registerRunSummaryListener(): void {
  if (typeof chrome === 'undefined' || chrome.storage?.onChanged === undefined) {
    return;
  }

  runSummaryListener = (changes, areaName) => {
    if (
      areaName !== 'local' ||
      changes[STORAGE_KEYS.lastRunSummary] === undefined
    ) {
      return;
    }

    // A change to this key means a cleanup run just finished; reload the
    // validated summary and surface it as a fresh toast.
    void loadLastRunSummary().then((summary) => applyLastRunSummary(summary));
  };

  chrome.storage.onChanged.addListener(runSummaryListener);
}

function applyLastRunSummary(
  summary: LastRunSummary | undefined,
  options: { showRecentToast?: boolean } = {}
): void {
  if (summary === undefined) {
    return;
  }

  lastRunSummary.value = summary;

  if (summary.id === lastShownRunId) {
    return;
  }

  const isRecent = Date.now() - summary.ranAt < RECENT_RUN_WINDOW_MS;
  if (options.showRecentToast === true ? isRecent : true) {
    lastShownRunId = summary.id;
    showToast(buildLastRunStatusText(summary));
  }
}

function buildLastRunStatusText(summary: LastRunSummary): string {
  if (summary.status === 'completed') {
    return t('archiveLastRunCompleted', [
      summary.archivedTabCount,
      summary.closedTabCount
    ]);
  }

  if (summary.status === 'no-candidates') {
    return t('archiveLastRunNoCandidates');
  }

  return t('archiveLastRunFailed');
}

async function handleOpenOptions(): Promise<void> {
  errorMessage.value = undefined;

  try {
    await openOptionsPage();
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : t('openOptionsErrorFallback');
  }
}

async function handleExport(): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;
  isExporting.value = true;

  try {
    const groups = await exportAllArchiveGroups();
    const payload = buildArchiveExport(groups, Date.now());
    downloadJson(JSON.stringify(payload, null, 2), 'tab-burrow-archive.json');
    showToast(t('archiveExported', [groups.length]));
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : t('archiveExportErrorFallback');
  } finally {
    isExporting.value = false;
  }
}

function handleImportClick(): void {
  importInput.value?.click();
}

async function handleImportFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Reset so selecting the same file again still fires change.
  input.value = '';

  if (file === undefined) {
    return;
  }

  statusMessage.value = undefined;
  errorMessage.value = undefined;
  isImporting.value = true;

  try {
    const groups = parseArchiveExport(JSON.parse(await file.text()));

    if (groups.length === 0) {
      showToast(t('archiveImportEmpty'));
      return;
    }

    const count = await importArchiveGroups(withFreshGroupIds(groups));
    await refreshArchiveData();
    showToast(t('archiveImported', [count]));
  } catch (error) {
    errorMessage.value =
      error instanceof ArchiveImportError || error instanceof SyntaxError
        ? t('archiveImportInvalid')
        : error instanceof Error
          ? error.message
          : t('archiveImportErrorFallback');
  } finally {
    isImporting.value = false;
  }
}

function downloadJson(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function showToast(message: string): void {
  clearToastTimer();
  toastId.value += 1;
  toastMessage.value = message;
  toastTimer = window.setTimeout(() => {
    toastMessage.value = undefined;
    toastTimer = undefined;
  }, 2400);
}

function clearToastTimer(): void {
  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
    toastTimer = undefined;
  }
}

watch(searchQuery, () => {
  if (searchDebounceId !== undefined) {
    window.clearTimeout(searchDebounceId);
  }

  searchDebounceId = window.setTimeout(() => {
    void runArchiveSearch();
  }, 200);
});

onUnmounted(() => {
  if (searchDebounceId !== undefined) {
    window.clearTimeout(searchDebounceId);
  }

  clearToastTimer();

  if (
    runSummaryListener !== undefined &&
    typeof chrome !== 'undefined' &&
    chrome.storage?.onChanged !== undefined
  ) {
    chrome.storage.onChanged.removeListener(runSummaryListener);
  }
});

async function runArchiveSearch(): Promise<void> {
  const query = getNormalizedSearchQuery();
  const requestId = ++searchRequestId;
  searchErrorMessage.value = undefined;

  if (query === '') {
    archiveSearchResults.value = [];
    isSearchLoading.value = false;
    return;
  }

  isSearchLoading.value = true;

  try {
    const results = await searchArchiveGroups(query);

    if (requestId === searchRequestId) {
      archiveSearchResults.value = results;
    }
  } catch (error) {
    if (requestId === searchRequestId) {
      archiveSearchResults.value = [];
      searchErrorMessage.value =
        error instanceof Error ? error.message : t('archiveSearchErrorFallback');
    }
  } finally {
    if (requestId === searchRequestId) {
      isSearchLoading.value = false;
    }
  }
}

function getNormalizedSearchQuery(): string {
  return searchQuery.value.trim();
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(timestamp);
}

function isGroupExpanded(groupId: string): boolean {
  return expandedGroupIds.value.has(groupId);
}

function isGroupLoading(groupId: string): boolean {
  return loadingGroupIds.value.has(groupId);
}

function getLoadedArchiveGroup(groupId: string): ArchiveGroup | undefined {
  return loadedArchiveGroups.value[groupId];
}

function getSearchResultItems(
  searchResult: ArchiveGroupSearchResult
): ArchiveItem[] {
  const matchingItemIdSet = new Set(searchResult.matchingItemIds);

  return searchResult.group.items.filter((item) =>
    matchingItemIdSet.has(item.id)
  );
}

async function handleToggleGroup(groupId: string): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;

  if (expandedGroupIds.value.has(groupId)) {
    expandedGroupIds.value = removeSetValue(expandedGroupIds.value, groupId);
    return;
  }

  try {
    await ensureArchiveGroupLoaded(groupId);
    expandedGroupIds.value = addSetValue(expandedGroupIds.value, groupId);
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : t('archiveGroupLoadErrorFallback');
  }
}

async function handleRestoreItem(groupId: string, itemId: string): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;
  isRestoring.value = true;

  try {
    const shouldDeleteRestoredRecords =
      settings.value?.deleteRestoredArchiveRecords ?? false;
    const result = await restoreArchiveItem(groupId, itemId, {
      deleteRestoredArchiveRecords: shouldDeleteRestoredRecords
    });
    await refreshArchiveData();
    statusMessage.value = buildRestoreStatus(
      result.restoredItemIds.length,
      result.failed.length,
      shouldDeleteRestoredRecords
    );
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : t('archiveRestoreItemErrorFallback');
  } finally {
    isRestoring.value = false;
  }
}

async function handleRestoreGroup(
  groupId: string,
  itemCount: number,
  matchingItemCount?: number,
  target: RestoreTarget = 'current-window'
): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;

  if (
    !confirmGroupRestore(
      {
        itemCount,
        matchingItemCount,
        target
      },
      (message) => window.confirm(message)
    )
  ) {
    return;
  }

  isRestoring.value = true;

  try {
    const shouldDeleteRestoredRecords =
      settings.value?.deleteRestoredArchiveRecords ?? false;
    const result = await restoreArchiveGroup(groupId, {
      deleteRestoredArchiveRecords: shouldDeleteRestoredRecords,
      restoreTarget: target
    });
    await refreshArchiveData();
    statusMessage.value = buildRestoreStatus(
      result.restoredItemIds.length,
      result.failed.length,
      shouldDeleteRestoredRecords
    );
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : t('archiveRestoreGroupErrorFallback');
  } finally {
    isRestoring.value = false;
  }
}

async function handleDeleteGroup(groupId: string): Promise<void> {
  if (!window.confirm(t('archiveDeleteGroupConfirm'))) {
    return;
  }

  statusMessage.value = undefined;
  errorMessage.value = undefined;

  try {
    await deleteArchiveGroupRecord(groupId);
    expandedGroupIds.value = removeSetValue(expandedGroupIds.value, groupId);
    const remainingGroups = { ...loadedArchiveGroups.value };
    delete remainingGroups[groupId];
    loadedArchiveGroups.value = remainingGroups;
    await refreshArchiveData();
    statusMessage.value = t('archiveDeletedGroup');
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : t('archiveDeleteGroupErrorFallback');
  }
}

async function handleDeleteItem(groupId: string, itemId: string): Promise<void> {
  if (!window.confirm(t('archiveDeleteItemConfirm'))) {
    return;
  }

  statusMessage.value = undefined;
  errorMessage.value = undefined;

  try {
    await deleteArchiveItemsFromGroup(groupId, [itemId]);
    await refreshArchiveData();
    statusMessage.value = t('archiveDeletedItem');
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : t('archiveDeleteItemErrorFallback');
  }
}

async function refreshArchiveData(): Promise<void> {
  const summaries = await loadArchiveGroupSummaries();
  const summaryIdSet = new Set(summaries.map((summary) => summary.id));
  const expandedGroupIdList = [...expandedGroupIds.value].filter((groupId) =>
    summaryIdSet.has(groupId)
  );
  const refreshedGroups = await Promise.all(
    expandedGroupIdList.map(async (groupId) => loadArchiveGroup(groupId))
  );
  const nextLoadedArchiveGroups: Record<string, ArchiveGroup> = {};

  for (const archiveGroup of refreshedGroups) {
    if (archiveGroup !== undefined) {
      nextLoadedArchiveGroups[archiveGroup.id] = archiveGroup;
    }
  }

  archiveGroupSummaries.value = summaries;
  expandedGroupIds.value = new Set(Object.keys(nextLoadedArchiveGroups));
  loadedArchiveGroups.value = nextLoadedArchiveGroups;

  if (isSearchMode.value) {
    await runArchiveSearch();
  }
}

async function ensureArchiveGroupLoaded(groupId: string): Promise<ArchiveGroup> {
  const cachedArchiveGroup = loadedArchiveGroups.value[groupId];

  if (cachedArchiveGroup !== undefined) {
    return cachedArchiveGroup;
  }

  loadingGroupIds.value = addSetValue(loadingGroupIds.value, groupId);
  try {
    const archiveGroup = await loadArchiveGroup(groupId);

    if (archiveGroup === undefined) {
      throw new Error(`Archive group ${groupId} was not found.`);
    }

    loadedArchiveGroups.value = {
      ...loadedArchiveGroups.value,
      [groupId]: archiveGroup
    };

    return archiveGroup;
  } finally {
    loadingGroupIds.value = removeSetValue(loadingGroupIds.value, groupId);
  }
}

function addSetValue<T>(set: Set<T>, value: T): Set<T> {
  return new Set([...set, value]);
}

function removeSetValue<T>(set: Set<T>, value: T): Set<T> {
  const nextSet = new Set(set);
  nextSet.delete(value);
  return nextSet;
}

function buildRestoreStatus(
  restoredCount: number,
  failedCount: number,
  deletedRestoredRecords: boolean
): string {
  const restoredMessage = deletedRestoredRecords
    ? t('archiveRestoredAndRemovedCount', [restoredCount])
    : t('archiveRestoredCount', [restoredCount]);

  if (failedCount === 0) {
    return restoredMessage;
  }

  return `${restoredMessage} ${t('archiveRestoreFailedSuffix', [failedCount])}`;
}

function formatGroupSource(source: 'manual' | 'scheduled'): string {
  return source === 'manual'
    ? t('archiveSourceManual')
    : t('archiveSourceScheduled');
}
</script>

<template>
  <main class="page">
    <section class="panel" aria-labelledby="archive-title">
      <p class="eyebrow">{{ t('archiveEyebrow') }}</p>
      <h1 id="archive-title">{{ t('archiveTitle') }}</h1>
      <div class="actions archive-toolbar">
        <button class="secondary-button" type="button" @click="handleOpenOptions">
          {{ t('openOptions') }}
        </button>
        <button
          class="secondary-button"
          type="button"
          :disabled="isExporting"
          @click="handleExport"
        >
          {{ t('archiveExport') }}
        </button>
        <button
          class="secondary-button"
          type="button"
          :disabled="isImporting"
          @click="handleImportClick"
        >
          {{ t('archiveImport') }}
        </button>
        <input
          ref="importInput"
          type="file"
          accept="application/json,.json"
          hidden
          @change="handleImportFile"
        />
      </div>
      <p v-if="lastRunLine" class="muted">{{ lastRunLine }}</p>
      <label class="field archive-search-field">
        <span class="field-label">{{ t('archiveSearchLabel') }}</span>
        <input
          v-model="searchQuery"
          type="search"
          :placeholder="t('archiveSearchPlaceholder')"
          :aria-label="t('archiveSearchLabel')"
        />
      </label>
      <p v-if="isLoading">{{ t('archiveLoading') }}</p>
      <p v-else-if="errorMessage" class="error" role="alert">
        {{ errorMessage }}
      </p>
      <p v-if="statusMessage" class="success" role="status">
        {{ statusMessage }}
      </p>
      <p v-if="searchErrorMessage" class="error" role="alert">
        {{ searchErrorMessage }}
      </p>
      <p
        v-if="
          !isLoading &&
          !errorMessage &&
          !isSearchMode &&
          archiveGroupSummaries.length === 0
        "
        class="empty"
      >
        {{ t('archiveEmpty') }}
      </p>
      <p
        v-if="!isLoading && !errorMessage && isSearchMode && isSearchLoading"
        class="muted"
      >
        {{ t('archiveSearching') }}
      </p>
      <p
        v-if="
          !isLoading &&
          !errorMessage &&
          isSearchMode &&
          !isSearchLoading &&
          !searchErrorMessage &&
          archiveSearchResults.length === 0
        "
        class="empty"
      >
        {{ t('archiveNoMatches') }}
      </p>
      <ol
        v-if="
          !isLoading &&
          !errorMessage &&
          isSearchMode &&
          !isSearchLoading &&
          archiveSearchResults.length > 0
        "
        class="archive-group-list"
      >
        <li
          v-for="searchResult in archiveSearchResults"
          :key="searchResult.group.id"
          class="archive-group"
        >
          <div class="archive-group-header">
            <div>
              <h2>{{ searchResult.summary.title }}</h2>
              <p class="muted">
                {{ formatDateTime(searchResult.summary.createdAt) }} ·
                {{ formatGroupSource(searchResult.summary.source) }}
              </p>
            </div>
            <strong>
              {{ searchResult.matchingItemIds.length }} /
              {{ searchResult.group.items.length }}
            </strong>
          </div>
          <div class="actions">
            <button
              class="primary-button"
              type="button"
              :disabled="isRestoring"
              @click="
                handleRestoreGroup(
                  searchResult.group.id,
                  searchResult.group.items.length,
                  searchResult.matchingItemIds.length
                )
              "
            >
              {{ t('archiveRestoreGroup') }}
            </button>
            <button
              class="secondary-button"
              type="button"
              :disabled="isRestoring"
              @click="
                handleRestoreGroup(
                  searchResult.group.id,
                  searchResult.group.items.length,
                  searchResult.matchingItemIds.length,
                  'new-window'
                )
              "
            >
              {{ t('archiveRestoreGroupNewWindow') }}
            </button>
            <button
              class="secondary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleDeleteGroup(searchResult.group.id)"
            >
              {{ t('archiveDeleteGroup') }}
            </button>
          </div>
          <ol class="archive-item-list">
            <li
              v-for="item in getSearchResultItems(searchResult)"
              :key="item.id"
              class="archive-item"
            >
              <div class="archive-item-main">
                <span class="candidate-title">{{ item.title }}</span>
                <a
                  class="candidate-url"
                  :href="item.url"
                  target="_blank"
                  rel="noreferrer"
                >
                  {{ item.url }}
                </a>
                <span v-if="item.restoredAt" class="restored-label">
                  {{ t('archiveRestoredAt', [formatDateTime(item.restoredAt)]) }}
                </span>
              </div>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleRestoreItem(searchResult.group.id, item.id)"
              >
                {{ t('archiveRestore') }}
              </button>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleDeleteItem(searchResult.group.id, item.id)"
              >
                {{ t('archiveDelete') }}
              </button>
            </li>
          </ol>
          <p v-if="searchResult.group.closeResult" class="muted">
            {{
              t('archiveCloseSummary', [
                searchResult.group.closeResult.closedTabIds.length,
                searchResult.group.closeResult.attemptedTabIds.length,
                searchResult.group.closeResult.failed.length
              ])
            }}
          </p>
        </li>
      </ol>
      <ol
        v-if="
          !isLoading &&
          !errorMessage &&
          !isSearchMode &&
          archiveGroupSummaries.length > 0
        "
        class="archive-group-list"
      >
        <li
          v-for="group in archiveGroupSummaries"
          :key="group.id"
          class="archive-group"
        >
          <div class="archive-group-header">
            <div>
              <h2>{{ group.title }}</h2>
              <p class="muted">
                {{ formatDateTime(group.createdAt) }} ·
                {{ formatGroupSource(group.source) }}
              </p>
            </div>
            <strong>{{ group.itemCount }}</strong>
          </div>
          <div class="actions">
            <button
              class="secondary-button"
              type="button"
              :disabled="isGroupLoading(group.id)"
              @click="handleToggleGroup(group.id)"
            >
              {{
                isGroupExpanded(group.id)
                  ? t('archiveHideTabs')
                  : isGroupLoading(group.id)
                    ? t('archiveLoadingTabs')
                    : t('archiveShowTabs')
              }}
            </button>
            <button
              class="primary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleRestoreGroup(group.id, group.itemCount)"
            >
              {{ t('archiveRestoreGroup') }}
            </button>
            <button
              class="secondary-button"
              type="button"
              :disabled="isRestoring"
              @click="
                handleRestoreGroup(
                  group.id,
                  group.itemCount,
                  undefined,
                  'new-window'
                )
              "
            >
              {{ t('archiveRestoreGroupNewWindow') }}
            </button>
            <button
              class="secondary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleDeleteGroup(group.id)"
            >
              {{ t('archiveDeleteGroup') }}
            </button>
          </div>
          <ol
            v-if="isGroupExpanded(group.id) && getLoadedArchiveGroup(group.id)"
            class="archive-item-list"
          >
            <li
              v-for="item in getLoadedArchiveGroup(group.id)?.items"
              :key="item.id"
              class="archive-item"
            >
              <div class="archive-item-main">
                <span class="candidate-title">{{ item.title }}</span>
                <a class="candidate-url" :href="item.url" target="_blank" rel="noreferrer">
                  {{ item.url }}
                </a>
                <span v-if="item.restoredAt" class="restored-label">
                  {{ t('archiveRestoredAt', [formatDateTime(item.restoredAt)]) }}
                </span>
              </div>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleRestoreItem(group.id, item.id)"
              >
                {{ t('archiveRestore') }}
              </button>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleDeleteItem(group.id, item.id)"
              >
                {{ t('archiveDelete') }}
              </button>
            </li>
          </ol>
          <p
            v-if="
              isGroupExpanded(group.id) && getLoadedArchiveGroup(group.id)?.closeResult
            "
            class="muted"
          >
            {{
              t('archiveCloseSummary', [
                getLoadedArchiveGroup(group.id)?.closeResult?.closedTabIds
                  .length ?? 0,
                getLoadedArchiveGroup(group.id)?.closeResult?.attemptedTabIds
                  .length ?? 0,
                getLoadedArchiveGroup(group.id)?.closeResult?.failed.length ?? 0
              ])
            }}
          </p>
        </li>
      </ol>
    </section>
    <div class="toast-viewport" aria-live="polite" aria-atomic="true">
      <Transition name="toast-slide">
        <p v-if="toastMessage" :key="toastId" class="toast" role="status">
          {{ toastMessage }}
        </p>
      </Transition>
    </div>
  </main>
</template>
