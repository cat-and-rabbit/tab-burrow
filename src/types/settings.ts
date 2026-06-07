export type AllowedScheme = 'http:' | 'https:';

export interface Settings {
  staleThresholdHours: number;
  manualPreviewRequired: boolean;
  scheduledCleanupEnabled: boolean;
  schedulePeriodMinutes: number;
  excludePinned: boolean;
  excludeActive: boolean;
  excludeAudible: boolean;
  excludeIncognito: boolean;
  allowedSchemes: AllowedScheme[];
  excludedDomains: string[];
  keepLastNormalTabInWindow: boolean;
  maxTabsPerRun: number;
  archiveBeforeClose: true;
  includeDiscardedTabs: boolean;
  deleteRestoredArchiveRecords: boolean;
  archiveRetentionDays?: number;
  maxArchiveGroups?: number;
}

export const DEFAULT_SETTINGS: Settings = {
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
};
