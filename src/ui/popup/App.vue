<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { loadSettings } from '../../chrome/storageApi';
import { getAllTabs } from '../../chrome/tabsApi';
import { runManualArchiveAndClose } from '../../chrome/manualCleanup';
import { openExtensionPage, openOptionsPage } from '../../chrome/extensionPages';
import { findStaleTabCandidates } from '../../core/staleTabs';
import {
  summarizeScanResult,
  type CandidatePreviewItem,
  type SkipReasonSummary
} from './preview';
import { t } from '../shared/i18n';
import type { Settings, StaleCandidate } from '../../types';

const isLoading = ref(true);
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
  await refreshScan();
});

async function refreshScan(): Promise<void> {
  isLoading.value = true;
  scanError.value = undefined;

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
    candidateCount.value = 0;
    candidateItems.value = [];
    skippedReasons.value = [];
    currentSettings.value = undefined;
    currentCandidates.value = [];
    scanError.value =
      error instanceof Error ? error.message : t('popupScanErrorFallback');
  } finally {
    isLoading.value = false;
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
        ? t('popupArchiveSuccess', [closedCount])
        : t('popupArchivePartial', [attemptedCount, closedCount, failedCount]);
  } catch (error) {
    archiveError.value =
      error instanceof Error
        ? error.message
        : t('popupArchiveErrorFallback');
  } finally {
    isArchivingAndClosing.value = false;
  }

  // The held candidates refer to tabs this run archived (and usually closed);
  // submitting them again would write a duplicate archive group.
  await refreshScan();
}

async function handleOpenArchivePage(): Promise<void> {
  navigationError.value = undefined;

  try {
    await openExtensionPage('archive');
  } catch (error) {
    navigationError.value =
      error instanceof Error
        ? error.message
        : t('popupOpenPageErrorFallback');
  }
}

async function handleOpenOptions(): Promise<void> {
  navigationError.value = undefined;

  try {
    await openOptionsPage();
  } catch (error) {
    navigationError.value =
      error instanceof Error ? error.message : t('openOptionsErrorFallback');
  }
}
</script>

<template>
  <main class="popup">
    <section class="panel" aria-labelledby="popup-title">
      <p class="eyebrow">Tab Burrow</p>
      <h1 id="popup-title">{{ t('popupTitle') }}</h1>
      <p v-if="isLoading">{{ t('popupScanning') }}</p>
      <p v-else-if="scanError">{{ scanError }}</p>
      <p v-else>
        {{ t('popupCandidateSummary', [candidateCount, staleThresholdHours]) }}
      </p>
      <p v-if="!isLoading && !scanError" class="muted">
        {{
          t('popupScanStats', [
            normalizedTabCount,
            totalTabCount,
            previewSkippedCount
          ])
        }}
      </p>
      <p v-if="!isLoading && !scanError && skippedTabCount > 0" class="muted">
        {{ t('popupMissingMetadata', [skippedTabCount]) }}
      </p>

      <section v-if="!isLoading && !scanError" class="preview-block">
        <h2>{{ t('popupCandidatesHeading') }}</h2>
        <p v-if="candidateItems.length === 0" class="empty">
          {{ t('popupNoCandidates') }}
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
          <summary>{{ t('popupSkippedTabsSummary') }}</summary>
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
          :disabled="isArchivingAndClosing || candidateItems.length === 0"
          :title="t('popupArchiveButtonTitle')"
          @click="handleArchiveAndClose"
        >
          {{ isArchivingAndClosing ? t('popupWorking') : t('popupArchiveAndClose') }}
        </button>
      </div>
      <p v-if="archiveStatus" class="success" role="status">
        {{ archiveStatus }}
      </p>
      <p v-if="archiveError" class="error" role="alert">
        {{ archiveError }}
      </p>

      <nav class="actions" :aria-label="t('popupPagesNavLabel')">
        <button
          class="link-button"
          type="button"
          @click="handleOpenArchivePage"
        >
          {{ t('popupOpenArchive') }}
        </button>
        <button
          class="link-button"
          type="button"
          @click="handleOpenOptions"
        >
          {{ t('openOptions') }}
        </button>
      </nav>
      <p v-if="navigationError" class="error" role="alert">
        {{ navigationError }}
      </p>
    </section>
  </main>
</template>
