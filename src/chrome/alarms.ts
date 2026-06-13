import { mergeSettingsWithDefaults } from '../core/settings';
import type { Settings } from '../types';
import { STORAGE_KEYS } from '../types';
import { loadSettings } from './storageApi';
import { runScheduledCleanup } from './scheduledCleanup';

export const SCHEDULED_CLEANUP_ALARM_NAME = 'scheduled-cleanup';

export interface ScheduledCleanupAlarm {
  periodInMinutes?: number;
}

type MaybePromise<T> = Promise<T> | T;

export interface AlarmsApi {
  get(
    name: string
  ): MaybePromise<ScheduledCleanupAlarm | undefined>;
  create(
    name: string,
    alarmInfo: { delayInMinutes: number; periodInMinutes: number }
  ): Promise<void> | void;
  clear(name: string): Promise<boolean> | boolean;
}

export async function configureScheduledCleanupAlarm(
  settings: Settings,
  alarmsApi = getChromeAlarmsApi()
): Promise<void> {
  if (!settings.scheduledCleanupEnabled) {
    await alarmsApi.clear(SCHEDULED_CLEANUP_ALARM_NAME);
    return;
  }

  const existingAlarm = await alarmsApi.get(SCHEDULED_CLEANUP_ALARM_NAME);
  if (existingAlarm?.periodInMinutes === settings.schedulePeriodMinutes) {
    return;
  }

  await alarmsApi.create(SCHEDULED_CLEANUP_ALARM_NAME, {
    delayInMinutes: settings.schedulePeriodMinutes,
    periodInMinutes: settings.schedulePeriodMinutes
  });
}

export async function configureScheduledCleanupAlarmFromStorage(
  options: {
    alarmsApi?: AlarmsApi;
  } = {}
): Promise<void> {
  const settings = await loadSettings();

  await configureScheduledCleanupAlarm(settings, options.alarmsApi);
}

export function setupScheduledCleanupListeners(): void {
  chrome.runtime.onInstalled.addListener(() => {
    void configureScheduledCleanupAlarmFromStorage();
  });

  chrome.runtime.onStartup.addListener(() => {
    void configureScheduledCleanupAlarmFromStorage();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || changes[STORAGE_KEYS.settings] === undefined) {
      return;
    }

    const settings = mergeSettingsWithDefaults(
      changes[STORAGE_KEYS.settings].newValue
    );
    void configureScheduledCleanupAlarm(settings);
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== SCHEDULED_CLEANUP_ALARM_NAME) {
      return;
    }

    // runScheduledCleanup records failures in its own run summary, but attach a
    // catch so an unexpected rejection never surfaces as an unhandled rejection.
    void runScheduledCleanup().catch((error) => {
      console.error('Tab Burrow scheduled cleanup failed', error);
    });
  });
}

function getChromeAlarmsApi(): AlarmsApi {
  return chrome.alarms;
}
