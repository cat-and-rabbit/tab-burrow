<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  deleteArchiveGroupRecord,
  deleteArchiveItemsFromGroup,
  loadArchiveGroup,
  loadArchiveGroupSummaries,
  loadSettings,
} from '../../chrome/storageApi';
import { restoreArchiveGroup, restoreArchiveItem } from '../../chrome/restore';
import type { ArchiveGroup, ArchiveGroupIndexEntry, Settings } from '../../types';

const isLoading = ref(true);
const isRestoring = ref(false);
const archiveGroupSummaries = ref<ArchiveGroupIndexEntry[]>([]);
const expandedGroupIds = ref<Set<string>>(new Set());
const loadingGroupIds = ref<Set<string>>(new Set());
const loadedArchiveGroups = ref<Record<string, ArchiveGroup>>({});
const settings = ref<Settings | undefined>();
const errorMessage = ref<string | undefined>();
const statusMessage = ref<string | undefined>();

onMounted(async () => {
  try {
    const [loadedArchiveGroupSummaries, loadedSettings] = await Promise.all([
      loadArchiveGroupSummaries(),
      loadSettings()
    ]);
    archiveGroupSummaries.value = loadedArchiveGroupSummaries;
    settings.value = loadedSettings;
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to load archive.';
  } finally {
    isLoading.value = false;
  }
});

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
      error instanceof Error ? error.message : 'Unable to load archived tabs.';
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
      error instanceof Error ? error.message : 'Unable to restore tab.';
  } finally {
    isRestoring.value = false;
  }
}

async function handleRestoreGroup(groupId: string): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;
  isRestoring.value = true;

  try {
    const shouldDeleteRestoredRecords =
      settings.value?.deleteRestoredArchiveRecords ?? false;
    const result = await restoreArchiveGroup(groupId, {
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
      error instanceof Error ? error.message : 'Unable to restore group.';
  } finally {
    isRestoring.value = false;
  }
}

async function handleDeleteGroup(groupId: string): Promise<void> {
  if (!window.confirm('Delete this archived group? This cannot be undone.')) {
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
    statusMessage.value = 'Deleted archived group.';
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : 'Unable to delete archived group.';
  }
}

async function handleDeleteItem(groupId: string, itemId: string): Promise<void> {
  if (!window.confirm('Delete this archived tab? This cannot be undone.')) {
    return;
  }

  statusMessage.value = undefined;
  errorMessage.value = undefined;

  try {
    await deleteArchiveItemsFromGroup(groupId, [itemId]);
    await refreshArchiveData();
    statusMessage.value = 'Deleted archived tab.';
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to delete archived tab.';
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
    ? `Restored ${restoredCount} tabs and removed them from archive.`
    : `Restored ${restoredCount} tabs.`;

  if (failedCount === 0) {
    return restoredMessage;
  }

  return `${restoredMessage} ${failedCount} failed.`;
}
</script>

<template>
  <main class="page">
    <section class="panel" aria-labelledby="archive-title">
      <p class="eyebrow">Archive</p>
      <h1 id="archive-title">Saved tabs</h1>
      <p v-if="isLoading">Loading archive...</p>
      <p v-else-if="errorMessage" class="error" role="alert">
        {{ errorMessage }}
      </p>
      <p v-if="statusMessage" class="success" role="status">
        {{ statusMessage }}
      </p>
      <p
        v-if="!isLoading && !errorMessage && archiveGroupSummaries.length === 0"
        class="empty"
      >
        No archived tabs yet.
      </p>
      <ol
        v-if="!isLoading && !errorMessage && archiveGroupSummaries.length > 0"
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
                {{ formatDateTime(group.createdAt) }} · {{ group.source }}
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
                  ? 'Hide tabs'
                  : isGroupLoading(group.id)
                    ? 'Loading...'
                    : 'Show tabs'
              }}
            </button>
            <button
              class="primary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleRestoreGroup(group.id)"
            >
              Restore group
            </button>
            <button
              class="secondary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleDeleteGroup(group.id)"
            >
              Delete group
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
                  Restored {{ formatDateTime(item.restoredAt) }}
                </span>
              </div>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleRestoreItem(group.id, item.id)"
              >
                Restore
              </button>
              <button
                class="secondary-button"
                type="button"
                :disabled="isRestoring"
                @click="handleDeleteItem(group.id, item.id)"
              >
                Delete
              </button>
            </li>
          </ol>
          <p
            v-if="
              isGroupExpanded(group.id) && getLoadedArchiveGroup(group.id)?.closeResult
            "
            class="muted"
          >
            Closed
            {{ getLoadedArchiveGroup(group.id)?.closeResult?.closedTabIds.length }}
            of
            {{
              getLoadedArchiveGroup(group.id)?.closeResult?.attemptedTabIds
                .length
            }}
            attempted tabs;
            {{ getLoadedArchiveGroup(group.id)?.closeResult?.failed.length }}
            failed.
          </p>
        </li>
      </ol>
    </section>
  </main>
</template>
