<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { loadSettings } from '../../chrome/storageApi';
import { getAllTabs } from '../../chrome/tabsApi';
import {
  archiveTabs,
  runManualArchiveAndClose
} from '../../chrome/manualCleanup';
import { openExtensionPage, type ExtensionPageName } from '../../chrome/extensionPages';
import { findStaleTabCandidates } from '../../core/staleTabs';
import {
  summarizeScanResult,
  type CandidatePreviewItem,
  type SkipReasonSummary
} from './preview';
import type { Settings, StaleCandidate } from '../../types';

const isLoading = ref(true);
const isSavingArchive = ref(false);
const isArchivingAndClosing = ref(false);
const normalizedTabCount = ref(0);
const skippedTabCount = ref(0);
const totalTabCount = ref(0);
const candidateCount = ref(0);
const previewSkippedCount = ref(0);
const staleThresholdHours = ref(0);
const candidateItems = ref<CandidatePreviewItem[]>([]);
const skippedReasons = ref<SkipReasonSummary[]>([]);
const scanError = ref<string | undefined>();
const archiveStatus = ref<string | undefined>();
const archiveError = ref<string | undefined>();
const navigationError = ref<string | undefined>();
const currentSettings = ref<Settings | undefined>();
const currentCandidates = ref<StaleCandidate[]>([]);

onMounted(async () => {
  try {
    const [settings, tabsResult] = await Promise.all([
      loadSettings(),
      getAllTabs()
    ]);
    const scanResult = findStaleTabCandidates(
      tabsResult.tabs,
      settings,
      Date.now()
    );
    const preview = summarizeScanResult(scanResult);

    normalizedTabCount.value = tabsResult.tabs.length;
    skippedTabCount.value = tabsResult.skipped.length;
    totalTabCount.value = tabsResult.totalTabs;
    candidateCount.value = scanResult.candidates.length;
    previewSkippedCount.value = scanResult.skipped.length;
    staleThresholdHours.value = settings.staleThresholdHours;
    candidateItems.value = preview.candidates;
    skippedReasons.value = preview.skippedReasons;
    currentSettings.value = settings;
    currentCandidates.value = scanResult.candidates;
  } catch (error) {
    scanError.value =
      error instanceof Error ? error.message : 'Unable to scan tabs.';
  } finally {
    isLoading.value = false;
  }
});

async function handleSaveArchive(): Promise<void> {
  if (currentSettings.value === undefined || currentCandidates.value.length === 0) {
    return;
  }

  archiveStatus.value = undefined;
  archiveError.value = undefined;
  isSavingArchive.value = true;

  try {
    const archiveGroup = await archiveTabs({
      candidates: currentCandidates.value,
      settings: currentSettings.value
    });
    archiveStatus.value = `Saved ${archiveGroup.items.length} tabs to archive.`;
  } catch (error) {
    archiveError.value =
      error instanceof Error ? error.message : 'Unable to save archive.';
  } finally {
    isSavingArchive.value = false;
  }
}

async function handleArchiveAndClose(): Promise<void> {
  if (currentSettings.value === undefined || currentCandidates.value.length === 0) {
    return;
  }

  archiveStatus.value = undefined;
  archiveError.value = undefined;
  isArchivingAndClosing.value = true;

  try {
    const result = await runManualArchiveAndClose({
      candidates: currentCandidates.value,
      settings: currentSettings.value
    });
    const closedCount = result.closeResult.closedTabIds.length;
    const attemptedCount = result.closeResult.attemptedTabIds.length;
    const failedCount = result.closeResult.failed.length;

    archiveStatus.value =
      failedCount === 0
        ? `Archived and closed ${closedCount} tabs.`
        : `Archived ${attemptedCount} tabs; closed ${closedCount}, failed ${failedCount}.`;
  } catch (error) {
    archiveError.value =
      error instanceof Error
        ? error.message
        : 'Archive failed before tabs could be closed.';
  } finally {
    isArchivingAndClosing.value = false;
  }
}

async function handleOpenExtensionPage(pageName: ExtensionPageName): Promise<void> {
  navigationError.value = undefined;

  try {
    await openExtensionPage(pageName);
  } catch (error) {
    navigationError.value =
      error instanceof Error
        ? error.message
        : 'Unable to open extension page.';
  }
}
</script>

<template>
  <main class="popup">
    <section class="panel" aria-labelledby="popup-title">
      <p class="eyebrow">Tab Burrow</p>
      <h1 id="popup-title">Preview</h1>
      <p v-if="isLoading">Scanning open tabs...</p>
      <p v-else-if="scanError">{{ scanError }}</p>
      <p v-else>
        {{ candidateCount }} stale candidates found with a {{ staleThresholdHours }}
        hour threshold.
      </p>
      <p v-if="!isLoading && !scanError" class="muted">
        {{ normalizedTabCount }} of {{ totalTabCount }} tabs scanned;
        {{ previewSkippedCount }} protected or unsupported.
      </p>
      <p v-if="!isLoading && !scanError && skippedTabCount > 0" class="muted">
        {{ skippedTabCount }} tabs were skipped because required Chrome metadata
        was missing.
      </p>

      <section v-if="!isLoading && !scanError" class="preview-block">
        <h2>Candidates</h2>
        <p v-if="candidateItems.length === 0" class="empty">
          No stale tabs matched this run.
        </p>
        <ol v-else class="candidate-list">
          <li
            v-for="candidate in candidateItems"
            :key="candidate.id"
            class="candidate-item"
          >
            <div class="candidate-main">
              <span class="candidate-title">{{ candidate.title }}</span>
              <span class="candidate-host">{{ candidate.hostname }}</span>
            </div>
            <a class="candidate-url" :href="candidate.url" target="_blank" rel="noreferrer">
              {{ candidate.url }}
            </a>
            <div class="candidate-meta">
              <span>{{ candidate.age }}</span>
              <span>{{ candidate.lastViewed }}</span>
            </div>
          </li>
        </ol>

        <details v-if="skippedReasons.length > 0" class="skip-details">
          <summary>Skipped tabs</summary>
          <ul class="skip-list">
            <li v-for="summary in skippedReasons" :key="summary.reason">
              <span>{{ summary.label }}</span>
              <strong>{{ summary.count }}</strong>
            </li>
          </ul>
        </details>
      </section>

      <div class="actions">
        <button
          class="primary-button"
          type="button"
          :disabled="
            isSavingArchive || isArchivingAndClosing || candidateItems.length === 0
          "
          @click="handleSaveArchive"
        >
          {{ isSavingArchive ? 'Saving...' : 'Save to archive' }}
        </button>
        <button
          class="secondary-button"
          type="button"
          :disabled="
            isSavingArchive || isArchivingAndClosing || candidateItems.length === 0
          "
          title="Archives tabs first, then closes only the archived tabs."
          @click="handleArchiveAndClose"
        >
          {{ isArchivingAndClosing ? 'Working...' : 'Archive and close' }}
        </button>
      </div>
      <p v-if="archiveStatus" class="success" role="status">
        {{ archiveStatus }}
      </p>
      <p v-if="archiveError" class="error" role="alert">
        {{ archiveError }}
      </p>

      <nav class="actions" aria-label="Extension pages">
        <button
          class="link-button"
          type="button"
          @click="handleOpenExtensionPage('archive')"
        >
          Archive
        </button>
        <button
          class="link-button"
          type="button"
          @click="handleOpenExtensionPage('options')"
        >
          Options
        </button>
      </nav>
      <p v-if="navigationError" class="error" role="alert">
        {{ navigationError }}
      </p>
    </section>
  </main>
</template>
