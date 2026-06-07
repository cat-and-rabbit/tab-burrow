import { mergeSettingsWithDefaults } from '../core/settings';
import type { Settings } from '../types';
import { STORAGE_KEYS } from '../types';
import { loadSettings } from './storageApi';
import { runScheduledCleanup } from './scheduledCleanup';

export const SCHEDULED_CLEANUP_ALARM_NAME = 'scheduled-cleanup';

export interface AlarmsApi {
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

  alarmsApi.create(SCHEDULED_CLEANUP_ALARM_NAME, {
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

    void runScheduledCleanup();
  });
}

function getChromeAlarmsApi(): AlarmsApi {
  return chrome.alarms;
}
