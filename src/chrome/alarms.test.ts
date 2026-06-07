import { describe, expect, it } from 'vitest';
import {
  configureScheduledCleanupAlarm,
  SCHEDULED_CLEANUP_ALARM_NAME,
  type AlarmsApi
} from './alarms';
import { DEFAULT_SETTINGS } from '../types';

describe('configureScheduledCleanupAlarm', () => {
  it('creates an alarm only when scheduled cleanup is enabled', async () => {
    const alarmsApi = new FakeAlarmsApi();

    await configureScheduledCleanupAlarm(
      {
        ...DEFAULT_SETTINGS,
        scheduledCleanupEnabled: true,
        schedulePeriodMinutes: 60
      },
      alarmsApi
    );

    expect(alarmsApi.created).toEqual([
      {
        name: SCHEDULED_CLEANUP_ALARM_NAME,
        alarmInfo: { delayInMinutes: 60, periodInMinutes: 60 }
      }
    ]);
    expect(alarmsApi.cleared).toEqual([]);
  });

  it('clears the alarm when scheduled cleanup is disabled', async () => {
    const alarmsApi = new FakeAlarmsApi();

    await configureScheduledCleanupAlarm(
      {
        ...DEFAULT_SETTINGS,
        scheduledCleanupEnabled: false
      },
      alarmsApi
    );

    expect(alarmsApi.created).toEqual([]);
    expect(alarmsApi.cleared).toEqual([SCHEDULED_CLEANUP_ALARM_NAME]);
  });
});

class FakeAlarmsApi implements AlarmsApi {
  created: Array<{
    name: string;
    alarmInfo: { delayInMinutes: number; periodInMinutes: number };
  }> = [];
  cleared: string[] = [];

  create(
    name: string,
    alarmInfo: { delayInMinutes: number; periodInMinutes: number }
  ): void {
    this.created.push({ name, alarmInfo });
  }

  clear(name: string): boolean {
    this.cleared.push(name);
    return true;
  }
}
