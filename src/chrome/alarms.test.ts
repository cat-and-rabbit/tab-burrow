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

  it('keeps an existing alarm when the schedule period is unchanged', async () => {
    const alarmsApi = new FakeAlarmsApi({
      periodInMinutes: 60
    });

    await configureScheduledCleanupAlarm(
      {
        ...DEFAULT_SETTINGS,
        scheduledCleanupEnabled: true,
        schedulePeriodMinutes: 60
      },
      alarmsApi
    );

    expect(alarmsApi.getCalls).toEqual([SCHEDULED_CLEANUP_ALARM_NAME]);
    expect(alarmsApi.created).toEqual([]);
    expect(alarmsApi.cleared).toEqual([]);
  });

  it('recreates the alarm when the schedule period changes', async () => {
    const alarmsApi = new FakeAlarmsApi({
      periodInMinutes: 30
    });

    await configureScheduledCleanupAlarm(
      {
        ...DEFAULT_SETTINGS,
        scheduledCleanupEnabled: true,
        schedulePeriodMinutes: 60
      },
      alarmsApi
    );

    expect(alarmsApi.getCalls).toEqual([SCHEDULED_CLEANUP_ALARM_NAME]);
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
  getCalls: string[] = [];
  created: Array<{
    name: string;
    alarmInfo: { delayInMinutes: number; periodInMinutes: number };
  }> = [];
  cleared: string[] = [];

  constructor(private alarm?: { periodInMinutes?: number }) {}

  get(name: string): { periodInMinutes?: number } | undefined {
    this.getCalls.push(name);
    return this.alarm;
  }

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
