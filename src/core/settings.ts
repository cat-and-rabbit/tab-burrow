import {
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
  type AllowedScheme,
  type Settings
} from '../types/settings';

const ALLOWED_SCHEMES: readonly AllowedScheme[] = ['http:', 'https:'];

export type StoredSettings = Partial<Omit<Settings, 'archiveBeforeClose'>> & {
  archiveBeforeClose?: unknown;
};

export function isAllowedScheme(value: unknown): value is AllowedScheme {
  return (
    typeof value === 'string' &&
    ALLOWED_SCHEMES.includes(value as AllowedScheme)
  );
}

export function isValidStaleThresholdHours(value: unknown): value is number {
  return Number.isInteger(value) && isPositiveFiniteNumber(value);
}

export function isValidSchedulePeriodMinutes(value: unknown): value is number {
  return isPositiveFiniteNumber(value);
}

export function isValidScheduleIntervalHours(value: unknown): value is number {
  return Number.isInteger(value) && isPositiveFiniteNumber(value);
}

export function scheduleIntervalHoursToMinutes(hours: number): number {
  return hours * 60;
}

export function schedulePeriodMinutesToHours(minutes: number): number {
  return minutes / 60;
}

export function isValidMaxTabsPerRun(value: unknown): value is number {
  return Number.isInteger(value) && isPositiveFiniteNumber(value);
}

export function isValidArchiveRetentionDays(value: unknown): value is number {
  return Number.isInteger(value) && isPositiveFiniteNumber(value);
}

export function isValidMaxArchiveGroups(value: unknown): value is number {
  return Number.isInteger(value) && isPositiveFiniteNumber(value);
}

export function normalizeExcludedDomains(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const normalized = value
    .filter((domain): domain is string => typeof domain === 'string')
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(normalized)];
}

export function normalizeAllowedSchemes(value: unknown): AllowedScheme[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_SETTINGS.allowedSchemes];
  }

  const normalized = value.filter(isAllowedScheme);
  return normalized.length > 0
    ? [...new Set(normalized)]
    : [...DEFAULT_SETTINGS.allowedSchemes];
}

export function mergeSettingsWithDefaults(stored: unknown): Settings {
  if (!isRecord(stored)) {
    return cloneDefaultSettings();
  }

  const settings: Settings = {
    settingsVersion: SETTINGS_VERSION,
    staleThresholdHours: isValidStaleThresholdHours(stored.staleThresholdHours)
      ? stored.staleThresholdHours
      : DEFAULT_SETTINGS.staleThresholdHours,
    manualPreviewRequired: isVersionedSettings(stored)
      ? booleanOrDefault(
          stored.manualPreviewRequired,
          DEFAULT_SETTINGS.manualPreviewRequired
        )
      : DEFAULT_SETTINGS.manualPreviewRequired,
    scheduledCleanupEnabled: booleanOrDefault(
      stored.scheduledCleanupEnabled,
      DEFAULT_SETTINGS.scheduledCleanupEnabled
    ),
    schedulePeriodMinutes: isValidSchedulePeriodMinutes(
      stored.schedulePeriodMinutes
    )
      ? stored.schedulePeriodMinutes
      : DEFAULT_SETTINGS.schedulePeriodMinutes,
    excludePinned: booleanOrDefault(
      stored.excludePinned,
      DEFAULT_SETTINGS.excludePinned
    ),
    excludeActive: booleanOrDefault(
      stored.excludeActive,
      DEFAULT_SETTINGS.excludeActive
    ),
    excludeAudible: booleanOrDefault(
      stored.excludeAudible,
      DEFAULT_SETTINGS.excludeAudible
    ),
    excludeIncognito: booleanOrDefault(
      stored.excludeIncognito,
      DEFAULT_SETTINGS.excludeIncognito
    ),
    allowedSchemes: normalizeAllowedSchemes(stored.allowedSchemes),
    excludedDomains: normalizeExcludedDomains(stored.excludedDomains),
    keepLastNormalTabInWindow: booleanOrDefault(
      stored.keepLastNormalTabInWindow,
      DEFAULT_SETTINGS.keepLastNormalTabInWindow
    ),
    maxTabsPerRun: isValidMaxTabsPerRun(stored.maxTabsPerRun)
      ? stored.maxTabsPerRun
      : DEFAULT_SETTINGS.maxTabsPerRun,
    archiveBeforeClose: true,
    includeDiscardedTabs: booleanOrDefault(
      stored.includeDiscardedTabs,
      DEFAULT_SETTINGS.includeDiscardedTabs
    ),
    deleteRestoredArchiveRecords: booleanOrDefault(
      stored.deleteRestoredArchiveRecords,
      DEFAULT_SETTINGS.deleteRestoredArchiveRecords
    )
  };

  if (isValidArchiveRetentionDays(stored.archiveRetentionDays)) {
    settings.archiveRetentionDays = stored.archiveRetentionDays;
  }

  if (isValidMaxArchiveGroups(stored.maxArchiveGroups)) {
    settings.maxArchiveGroups = stored.maxArchiveGroups;
  }

  return settings;
}

function cloneDefaultSettings(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    allowedSchemes: [...DEFAULT_SETTINGS.allowedSchemes],
    excludedDomains: [...DEFAULT_SETTINGS.excludedDomains]
  };
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

// Settings saved before SETTINGS_VERSION existed inherited the old
// manualPreviewRequired default (true). Treat that legacy value as the old
// default rather than a user choice so action clicks stay immediate.
function isVersionedSettings(stored: Record<string, unknown>): boolean {
  return (
    typeof stored.settingsVersion === 'number' &&
    stored.settingsVersion >= SETTINGS_VERSION
  );
}

function booleanOrDefault(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
