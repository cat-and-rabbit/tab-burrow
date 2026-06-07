export const STORAGE_KEYS = {
  settings: 'settings',
  archiveGroups: 'archiveGroups',
  lastRunSummary: 'lastRunSummary'
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
