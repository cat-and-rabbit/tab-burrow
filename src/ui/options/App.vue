<script setup lang="ts">
import { onMounted, ref } from 'vue';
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
const statusMessage = ref<string | undefined>();
const errorMessage = ref<string | undefined>();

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

async function handleSubmit(): Promise<void> {
  if (settings.value === undefined) {
    return;
  }

  statusMessage.value = undefined;
  errorMessage.value = undefined;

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
    statusMessage.value = 'Saved.';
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
        <p v-if="statusMessage" class="success" role="status">
          {{ statusMessage }}
        </p>

        <div class="actions">
          <button class="primary-button" type="submit" :disabled="isSaving">
            {{ isSaving ? 'Saving...' : 'Save' }}
          </button>
        </div>
      </form>
    </section>
  </main>
</template>
