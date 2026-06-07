<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { loadSettings, saveSettings } from '../../chrome/storageApi';
import {
  isValidScheduleIntervalHours,
  isValidSchedulePeriodMinutes,
  isValidStaleThresholdHours,
  normalizeExcludedDomains,
  scheduleIntervalHoursToMinutes,
  schedulePeriodMinutesToHours
} from '../../core/settings';
import type { Settings } from '../../types';

const isLoading = ref(true);
const isSaving = ref(false);
const staleThresholdHours = ref('72');
const scheduledCleanupEnabled = ref(false);
const scheduleIntervalHours = ref('24');
const includeDiscardedTabs = ref(true);
const deleteRestoredArchiveRecords = ref(false);
const excludedDomainsText = ref('');
const settings = ref<Settings | undefined>();
const toastMessage = ref<string | undefined>();
const toastId = ref(0);
const errorMessage = ref<string | undefined>();
let toastTimer: number | undefined;

onMounted(async () => {
  try {
    const loadedSettings = await loadSettings();
    setFormValues(loadedSettings);
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to load settings.';
  } finally {
    isLoading.value = false;
  }
});

onBeforeUnmount(() => {
  dismissToast();
});

async function handleSubmit(): Promise<void> {
  if (settings.value === undefined) {
    return;
  }

  errorMessage.value = undefined;
  dismissToast();

  const threshold = Number(staleThresholdHours.value);
  if (!isValidStaleThresholdHours(threshold)) {
    errorMessage.value = 'Threshold must be greater than 0.';
    return;
  }

  const scheduleInterval = Number(scheduleIntervalHours.value);
  if (!isValidScheduleIntervalHours(scheduleInterval)) {
    errorMessage.value = 'Schedule interval must be a whole number of hours.';
    return;
  }

  const schedulePeriodMinutes =
    scheduleIntervalHoursToMinutes(scheduleInterval);
  if (!isValidSchedulePeriodMinutes(schedulePeriodMinutes)) {
    errorMessage.value = 'Schedule interval must be greater than 0.';
    return;
  }

  isSaving.value = true;
  try {
    const savedSettings = await saveSettings({
      ...settings.value,
      staleThresholdHours: threshold,
      scheduledCleanupEnabled: scheduledCleanupEnabled.value,
      schedulePeriodMinutes,
      includeDiscardedTabs: includeDiscardedTabs.value,
      deleteRestoredArchiveRecords: deleteRestoredArchiveRecords.value,
      excludedDomains: normalizeExcludedDomains(
        excludedDomainsText.value.split('\n')
      )
    });
    setFormValues(savedSettings);
    showToast('Saved.');
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Unable to save settings.';
  } finally {
    isSaving.value = false;
  }
}

function setFormValues(nextSettings: Settings): void {
  settings.value = nextSettings;
  staleThresholdHours.value = String(nextSettings.staleThresholdHours);
  scheduledCleanupEnabled.value = nextSettings.scheduledCleanupEnabled;
  scheduleIntervalHours.value = String(
    schedulePeriodMinutesToHours(nextSettings.schedulePeriodMinutes)
  );
  includeDiscardedTabs.value = nextSettings.includeDiscardedTabs;
  deleteRestoredArchiveRecords.value =
    nextSettings.deleteRestoredArchiveRecords;
  excludedDomainsText.value = nextSettings.excludedDomains.join('\n');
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

function dismissToast(): void {
  clearToastTimer();
  toastMessage.value = undefined;
}
</script>

<template>
  <main class="page">
    <section class="panel" aria-labelledby="options-title">
      <p class="eyebrow">Options</p>
      <h1 id="options-title">Settings</h1>
      <p v-if="isLoading">Loading settings...</p>
      <form v-else class="form" @submit.prevent="handleSubmit">
        <label class="field">
          <span>Stale threshold hours</span>
          <input
            v-model="staleThresholdHours"
            min="1"
            step="1"
            type="number"
            inputmode="numeric"
          />
        </label>

        <label class="check-field">
          <input v-model="scheduledCleanupEnabled" type="checkbox" />
          <span>Enable scheduled cleanup</span>
        </label>

        <label class="check-field">
          <input v-model="includeDiscardedTabs" type="checkbox" />
          <span>Include discarded tabs</span>
        </label>

        <label class="check-field">
          <input v-model="deleteRestoredArchiveRecords" type="checkbox" />
          <span>Remove restored records from Archive</span>
        </label>

        <label class="field">
          <span>Schedule interval hours</span>
          <input
            v-model="scheduleIntervalHours"
            min="1"
            step="1"
            type="number"
            inputmode="numeric"
          />
        </label>

        <label class="field">
          <span>Excluded domains</span>
          <textarea
            v-model="excludedDomainsText"
            rows="6"
            placeholder="example.com"
          />
        </label>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <div class="actions">
          <button class="primary-button" type="submit" :disabled="isSaving">
            {{ isSaving ? 'Saving...' : 'Save' }}
          </button>
        </div>
      </form>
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
