import { describe, expect, it } from 'vitest';
import {
  isAllowedScheme,
  isValidArchiveRetentionDays,
  isValidMaxTabsPerRun,
  isValidMaxArchiveGroups,
  isValidScheduleIntervalHours,
  isValidSchedulePeriodMinutes,
  isValidStaleThresholdHours,
  mergeSettingsWithDefaults,
  normalizeAllowedSchemes,
  normalizeExcludedDomains,
  scheduleIntervalHoursToMinutes,
  schedulePeriodMinutesToHours
} from './settings';
import { DEFAULT_SETTINGS, STORAGE_KEYS, type ArchiveGroup } from '../types';

describe('DEFAULT_SETTINGS', () => {
  it('matches the documented MVP defaults', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      settingsVersion: 2,
      staleThresholdHours: 72,
      manualPreviewRequired: false,
      scheduledCleanupEnabled: false,
      schedulePeriodMinutes: 1440,
      excludePinned: true,
      excludeActive: true,
      excludeAudible: true,
      excludeIncognito: true,
      allowedSchemes: ['http:', 'https:'],
      excludedDomains: [],
      keepLastNormalTabInWindow: true,
      maxTabsPerRun: 50,
      archiveBeforeClose: true,
      includeDiscardedTabs: true,
      deleteRestoredArchiveRecords: false
    });
  });

  it('keeps archive-before-close mandatory', () => {
    const settings = mergeSettingsWithDefaults({ archiveBeforeClose: false });

    expect(settings.archiveBeforeClose).toBe(true);
  });
});

describe('settings version migration', () => {
  it('drops legacy manualPreviewRequired saved before settingsVersion', () => {
    const settings = mergeSettingsWithDefaults({
      staleThresholdHours: 1,
      manualPreviewRequired: true
    });

    expect(settings.manualPreviewRequired).toBe(false);
    expect(settings.staleThresholdHours).toBe(1);
    expect(settings.settingsVersion).toBe(2);
  });

  it('respects manualPreviewRequired saved with the current version', () => {
    const settings = mergeSettingsWithDefaults({
      settingsVersion: 2,
      manualPreviewRequired: true
    });

    expect(settings.manualPreviewRequired).toBe(true);
  });

  it('always stamps merged settings with the current version', () => {
    expect(mergeSettingsWithDefaults(undefined).settingsVersion).toBe(2);
    expect(
      mergeSettingsWithDefaults({ settingsVersion: 1 }).settingsVersion
    ).toBe(2);
  });
});

describe('STORAGE_KEYS', () => {
  it('matches the documented storage keys', () => {
    expect(STORAGE_KEYS).toEqual({
      settings: 'settings',
      archiveGroups: 'archiveGroups',
      archiveGroupIndex: 'archiveGroupIndex',
      lastRunSummary: 'lastRunSummary'
    });
  });
});

describe('settings validation helpers', () => {
  it('accepts only supported URL schemes', () => {
    expect(isAllowedScheme('http:')).toBe(true);
    expect(isAllowedScheme('https:')).toBe(true);
    expect(isAllowedScheme('chrome:')).toBe(false);
  });

  it('validates numeric settings without accepting unsafe values', () => {
    expect(isValidStaleThresholdHours(72)).toBe(true);
    expect(isValidScheduleIntervalHours(24)).toBe(true);
    expect(isValidSchedulePeriodMinutes(1440)).toBe(true);
    expect(isValidMaxTabsPerRun(50)).toBe(true);
    expect(isValidArchiveRetentionDays(90)).toBe(true);
    expect(isValidMaxArchiveGroups(500)).toBe(true);

    expect(isValidStaleThresholdHours(0)).toBe(false);
    expect(isValidStaleThresholdHours(1.5)).toBe(false);
    expect(isValidScheduleIntervalHours(1.5)).toBe(false);
    expect(isValidSchedulePeriodMinutes(Number.NaN)).toBe(false);
    expect(isValidMaxTabsPerRun(1.5)).toBe(false);
    expect(isValidArchiveRetentionDays(0)).toBe(false);
    expect(isValidMaxArchiveGroups(1.5)).toBe(false);
  });

  it('converts schedule hours for internal alarm minutes', () => {
    expect(scheduleIntervalHoursToMinutes(24)).toBe(1440);
    expect(schedulePeriodMinutesToHours(1440)).toBe(24);
  });

  it('normalizes domain exclusions', () => {
    expect(
      normalizeExcludedDomains([' Example.com ', 'example.com', '', 42])
    ).toEqual(['example.com']);
  });

  it('normalizes supported schemes and falls back when none remain', () => {
    expect(normalizeAllowedSchemes(['https:', 'chrome:', 'https:'])).toEqual([
      'https:'
    ]);
    expect(normalizeAllowedSchemes(['chrome:'])).toEqual(['http:', 'https:']);
  });

  it('merges stored partial settings with validated defaults', () => {
    const settings = mergeSettingsWithDefaults({
      staleThresholdHours: 24,
      scheduledCleanupEnabled: true,
      schedulePeriodMinutes: -1,
      excludedDomains: [' News.YCombinator.com '],
      allowedSchemes: ['https:', 'file:'],
      maxTabsPerRun: 10,
      deleteRestoredArchiveRecords: true,
      archiveRetentionDays: 90,
      maxArchiveGroups: 500
    });

    expect(settings).toEqual({
      ...DEFAULT_SETTINGS,
      staleThresholdHours: 24,
      scheduledCleanupEnabled: true,
      schedulePeriodMinutes: DEFAULT_SETTINGS.schedulePeriodMinutes,
      allowedSchemes: ['https:'],
      excludedDomains: ['news.ycombinator.com'],
      maxTabsPerRun: 10,
      deleteRestoredArchiveRecords: true,
      archiveRetentionDays: 90,
      maxArchiveGroups: 500
    });
  });

  it('returns a fresh default object when stored data is absent', () => {
    const settings = mergeSettingsWithDefaults(undefined);

    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings).not.toBe(DEFAULT_SETTINGS);
    expect(settings.allowedSchemes).not.toBe(DEFAULT_SETTINGS.allowedSchemes);
  });
});

describe('archive types', () => {
  it('compile with the documented archive group shape', () => {
    const group: ArchiveGroup = {
      id: 'group-1',
      createdAt: 1_700_000_000_000,
      source: 'manual',
      thresholdHours: 72,
      title: 'Archived 1 tab',
      items: [
        {
          id: 'item-1',
          originalTabId: 10,
          url: 'https://example.com/',
          title: 'Example',
          favIconUrl: 'https://example.com/favicon.ico',
          lastAccessed: 1_699_999_000_000,
          archivedAt: 1_700_000_000_000,
          originalWindowId: 1,
          originalIndex: 3
        }
      ],
      closeResult: {
        attemptedTabIds: [10],
        closedTabIds: [],
        failed: [{ tabId: 10, message: 'not implemented in Task 2' }]
      }
    };

    expect(group.items[0]?.url).toBe('https://example.com/');
  });
});
