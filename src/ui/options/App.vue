<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { loadSettings, saveSettings } from '../../chrome/storageApi';
import {
  isValidArchiveRetentionDays,
  isValidMaxArchiveGroups,
  isValidScheduleIntervalHours,
  isValidSchedulePeriodMinutes,
  isValidStaleThresholdHours,
  normalizeExcludedDomains,
  scheduleIntervalHoursToMinutes,
  schedulePeriodMinutesToHours
} from '../../core/settings';
import { t } from '../shared/i18n';
import type { Settings } from '../../types';

const STALE_THRESHOLD_MIN_HOURS = 1;
const STALE_THRESHOLD_MAX_HOURS = 8760;
const SCHEDULE_INTERVAL_MIN_HOURS = 1;
const SCHEDULE_INTERVAL_MAX_HOURS = 720;
const ARCHIVE_RETENTION_MIN_DAYS = 1;
const ARCHIVE_RETENTION_MAX_DAYS = 3650;
const MAX_ARCHIVE_GROUPS_MIN = 1;
const MAX_ARCHIVE_GROUPS_MAX = 10000;

const isLoading = ref(true);
const isSaving = ref(false);
const staleThresholdHours = ref('72');
const manualPreviewRequired = ref(false);
const scheduledCleanupEnabled = ref(false);
const scheduleIntervalHours = ref('24');
const includeDiscardedTabs = ref(true);
const excludeAudibleTabs = ref(true);
const deleteRestoredArchiveRecords = ref(false);
const archiveRetentionDays = ref('');
const maxArchiveGroups = ref('');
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
      error instanceof Error ? error.message : t('optionsLoadErrorFallback');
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
  if (
    !isValidStaleThresholdHours(threshold) ||
    threshold < STALE_THRESHOLD_MIN_HOURS ||
    threshold > STALE_THRESHOLD_MAX_HOURS
  ) {
    errorMessage.value = t('optionsThresholdValidation', [
      STALE_THRESHOLD_MIN_HOURS,
      STALE_THRESHOLD_MAX_HOURS
    ]);
    return;
  }

  const scheduleInterval = Number(scheduleIntervalHours.value);
  let schedulePeriodMinutes = settings.value.schedulePeriodMinutes;
  if (scheduledCleanupEnabled.value) {
    if (
      !isValidScheduleIntervalHours(scheduleInterval) ||
      scheduleInterval < SCHEDULE_INTERVAL_MIN_HOURS ||
      scheduleInterval > SCHEDULE_INTERVAL_MAX_HOURS
    ) {
      errorMessage.value = t('optionsIntervalValidation', [
        SCHEDULE_INTERVAL_MIN_HOURS,
        SCHEDULE_INTERVAL_MAX_HOURS
      ]);
      return;
    }

    schedulePeriodMinutes = scheduleIntervalHoursToMinutes(scheduleInterval);
    if (!isValidSchedulePeriodMinutes(schedulePeriodMinutes)) {
      errorMessage.value = t('optionsIntervalPositiveValidation');
      return;
    }
  }

  const retentionDays = parseOptionalWholeNumber(
    archiveRetentionDays.value,
    t('optionsRetentionLabel'),
    ARCHIVE_RETENTION_MIN_DAYS,
    ARCHIVE_RETENTION_MAX_DAYS,
    isValidArchiveRetentionDays
  );
  if (errorMessage.value !== undefined) {
    return;
  }

  const archiveGroupLimit = parseOptionalWholeNumber(
    maxArchiveGroups.value,
    t('optionsMaxGroupsLabel'),
    MAX_ARCHIVE_GROUPS_MIN,
    MAX_ARCHIVE_GROUPS_MAX,
    isValidMaxArchiveGroups
  );
  if (errorMessage.value !== undefined) {
    return;
  }

  isSaving.value = true;
  try {
    const savedSettings = await saveSettings({
      ...settings.value,
      staleThresholdHours: threshold,
      manualPreviewRequired: manualPreviewRequired.value,
      scheduledCleanupEnabled: scheduledCleanupEnabled.value,
      schedulePeriodMinutes,
      includeDiscardedTabs: includeDiscardedTabs.value,
      excludeAudible: excludeAudibleTabs.value,
      deleteRestoredArchiveRecords: deleteRestoredArchiveRecords.value,
      archiveRetentionDays: retentionDays,
      maxArchiveGroups: archiveGroupLimit,
      excludedDomains: normalizeExcludedDomains(
        excludedDomainsText.value.split('\n')
      )
    });
    setFormValues(savedSettings);
    showToast(t('optionsSaved'));
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : t('optionsSaveErrorFallback');
  } finally {
    isSaving.value = false;
  }
}

function setFormValues(nextSettings: Settings): void {
  settings.value = nextSettings;
  staleThresholdHours.value = String(nextSettings.staleThresholdHours);
  manualPreviewRequired.value = nextSettings.manualPreviewRequired;
  scheduledCleanupEnabled.value = nextSettings.scheduledCleanupEnabled;
  scheduleIntervalHours.value = String(
    schedulePeriodMinutesToHours(nextSettings.schedulePeriodMinutes)
  );
  includeDiscardedTabs.value = nextSettings.includeDiscardedTabs;
  excludeAudibleTabs.value = nextSettings.excludeAudible;
  deleteRestoredArchiveRecords.value =
    nextSettings.deleteRestoredArchiveRecords;
  archiveRetentionDays.value =
    nextSettings.archiveRetentionDays === undefined
      ? ''
      : String(nextSettings.archiveRetentionDays);
  maxArchiveGroups.value =
    nextSettings.maxArchiveGroups === undefined
      ? ''
      : String(nextSettings.maxArchiveGroups);
  excludedDomainsText.value = nextSettings.excludedDomains.join('\n');
}

function parseOptionalWholeNumber(
  value: string,
  label: string,
  min: number,
  max: number,
  validator: (value: unknown) => value is number
): number | undefined {
  if (value.trim() === '') {
    return undefined;
  }

  const parsedValue = Number(value);
  if (!validator(parsedValue) || parsedValue < min || parsedValue > max) {
    errorMessage.value = t('optionsRangeValidation', [label, min, max]);
    return undefined;
  }

  return parsedValue;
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
      <p class="eyebrow">{{ t('optionsEyebrow') }}</p>
      <h1 id="options-title">{{ t('optionsTitle') }}</h1>
      <p v-if="isLoading">{{ t('optionsLoading') }}</p>
      <form v-else class="form" @submit.prevent="handleSubmit">
        <fieldset class="settings-section">
          <legend>{{ t('optionsSectionStale') }}</legend>

          <label class="field">
            <span class="field-label">{{ t('optionsStaleThresholdLabel') }}</span>
            <span class="input-with-suffix">
              <input
                v-model="staleThresholdHours"
                :min="STALE_THRESHOLD_MIN_HOURS"
                :max="STALE_THRESHOLD_MAX_HOURS"
                step="1"
                type="number"
                inputmode="numeric"
                required
              />
              <span class="input-suffix">{{ t('optionsUnitHours') }}</span>
            </span>
            <span class="help-text">
              {{ t('optionsStaleThresholdHelp') }}
            </span>
          </label>

          <label class="check-field">
            <input v-model="includeDiscardedTabs" type="checkbox" />
            <span class="check-copy">
              <span>{{ t('optionsIncludeDiscardedLabel') }}</span>
              <span class="help-text">
                {{ t('optionsIncludeDiscardedHelp') }}
              </span>
            </span>
          </label>

          <label class="check-field">
            <input v-model="excludeAudibleTabs" type="checkbox" />
            <span class="check-copy">
              <span>{{ t('optionsExcludeAudibleLabel') }}</span>
              <span class="help-text">
                {{ t('optionsExcludeAudibleHelp') }}
              </span>
            </span>
          </label>

          <label class="field">
            <span class="field-label">{{ t('optionsExcludedDomainsLabel') }}</span>
            <textarea
              v-model="excludedDomainsText"
              rows="6"
              placeholder="example.com&#10;*.example.com"
            />
            <span class="help-text">
              {{ t('optionsExcludedDomainsHelp') }}
            </span>
          </label>
        </fieldset>

        <fieldset class="settings-section">
          <legend>{{ t('optionsSectionSchedule') }}</legend>

          <label class="check-field">
            <input v-model="manualPreviewRequired" type="checkbox" />
            <span class="check-copy">
              <span>{{ t('optionsPreviewLabel') }}</span>
              <span class="help-text">
                {{ t('optionsPreviewHelp') }}
              </span>
            </span>
          </label>

          <label class="check-field">
            <input v-model="scheduledCleanupEnabled" type="checkbox" />
            <span>{{ t('optionsScheduledLabel') }}</span>
          </label>

          <label
            class="field"
            :class="{ 'field-disabled': !scheduledCleanupEnabled }"
          >
            <span class="field-label">{{ t('optionsIntervalLabel') }}</span>
            <span class="input-with-suffix">
              <input
                v-model="scheduleIntervalHours"
                :disabled="!scheduledCleanupEnabled"
                :min="SCHEDULE_INTERVAL_MIN_HOURS"
                :max="SCHEDULE_INTERVAL_MAX_HOURS"
                step="1"
                type="number"
                inputmode="numeric"
                required
              />
              <span class="input-suffix">{{ t('optionsUnitHours') }}</span>
            </span>
            <span class="help-text">
              {{ t('optionsIntervalHelp') }}
            </span>
          </label>
        </fieldset>

        <fieldset class="settings-section">
          <legend>{{ t('optionsSectionArchive') }}</legend>

          <label class="check-field">
            <input v-model="deleteRestoredArchiveRecords" type="checkbox" />
            <span class="check-copy">
              <span>{{ t('optionsDeleteRestoredLabel') }}</span>
              <span class="help-text">
                {{ t('optionsDeleteRestoredHelp') }}
              </span>
            </span>
          </label>

          <label class="field">
            <span class="field-label">{{ t('optionsRetentionLabel') }}</span>
            <span class="input-with-suffix">
              <input
                v-model="archiveRetentionDays"
                :min="ARCHIVE_RETENTION_MIN_DAYS"
                :max="ARCHIVE_RETENTION_MAX_DAYS"
                step="1"
                type="number"
                inputmode="numeric"
                :placeholder="t('optionsNoLimitPlaceholder')"
              />
              <span class="input-suffix">{{ t('optionsUnitDays') }}</span>
            </span>
            <span class="help-text">
              {{ t('optionsRetentionHelp') }}
            </span>
          </label>

          <label class="field">
            <span class="field-label">{{ t('optionsMaxGroupsLabel') }}</span>
            <input
              v-model="maxArchiveGroups"
              :min="MAX_ARCHIVE_GROUPS_MIN"
              :max="MAX_ARCHIVE_GROUPS_MAX"
              step="1"
              type="number"
              inputmode="numeric"
              :placeholder="t('optionsNoLimitPlaceholder')"
            />
            <span class="help-text">
              {{ t('optionsMaxGroupsHelp') }}
            </span>
          </label>
        </fieldset>

        <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
        <div class="actions">
          <button class="primary-button" type="submit" :disabled="isSaving">
            {{ isSaving ? t('optionsSaving') : t('optionsSave') }}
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
