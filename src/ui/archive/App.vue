<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { loadArchiveGroups } from '../../chrome/storageApi';
import { restoreArchiveGroup, restoreArchiveItem } from '../../chrome/restore';
import type { ArchiveGroup } from '../../types';

const isLoading = ref(true);
const isRestoring = ref(false);
const archiveGroups = ref<ArchiveGroup[]>([]);
const errorMessage = ref<string | undefined>();
const statusMessage = ref<string | undefined>();

onMounted(async () => {
  try {
    archiveGroups.value = await loadArchiveGroups();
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

async function handleRestoreItem(groupId: string, itemId: string): Promise<void> {
  statusMessage.value = undefined;
  errorMessage.value = undefined;
  isRestoring.value = true;

  try {
    const result = await restoreArchiveItem(groupId, itemId);
    await refreshArchiveGroups();
    statusMessage.value = buildRestoreStatus(
      result.restoredItemIds.length,
      result.failed.length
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
    const result = await restoreArchiveGroup(groupId);
    await refreshArchiveGroups();
    statusMessage.value = buildRestoreStatus(
      result.restoredItemIds.length,
      result.failed.length
    );
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to restore group.';
  } finally {
    isRestoring.value = false;
  }
}

async function refreshArchiveGroups(): Promise<void> {
  archiveGroups.value = await loadArchiveGroups();
}

function buildRestoreStatus(restoredCount: number, failedCount: number): string {
  if (failedCount === 0) {
    return `Restored ${restoredCount} tabs.`;
  }

  return `Restored ${restoredCount} tabs; ${failedCount} failed.`;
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
      <p v-else-if="archiveGroups.length === 0" class="empty">
        No archived tabs yet.
      </p>
      <ol v-else class="archive-group-list">
        <li v-for="group in archiveGroups" :key="group.id" class="archive-group">
          <div class="archive-group-header">
            <div>
              <h2>{{ group.title }}</h2>
              <p class="muted">
                {{ formatDateTime(group.createdAt) }} · {{ group.thresholdHours }}h threshold
              </p>
            </div>
            <strong>{{ group.items.length }}</strong>
          </div>
          <div class="actions">
            <button
              class="primary-button"
              type="button"
              :disabled="isRestoring"
              @click="handleRestoreGroup(group.id)"
            >
              Restore group
            </button>
          </div>
          <ol class="archive-item-list">
            <li v-for="item in group.items" :key="item.id" class="archive-item">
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
            </li>
          </ol>
          <p v-if="group.closeResult" class="muted">
            Closed {{ group.closeResult.closedTabIds.length }} of
            {{ group.closeResult.attemptedTabIds.length }} attempted tabs;
            {{ group.closeResult.failed.length }} failed.
          </p>
        </li>
      </ol>
    </section>
  </main>
</template>
