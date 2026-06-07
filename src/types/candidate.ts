import type { NormalizedTab } from './tab';

export type SkipReason =
  | 'active-tab'
  | 'pinned-tab'
  | 'audible-tab'
  | 'incognito-tab'
  | 'discarded-tab'
  | 'unsupported-scheme'
  | 'excluded-domain'
  | 'missing-last-accessed'
  | 'last-normal-tab-in-window'
  | 'not-old-enough'
  | 'run-limit-exceeded';

export interface StaleCandidate {
  tab: NormalizedTab;
  ageMs: number;
  lastViewedAt: number;
}

export interface SkippedTab {
  tab: NormalizedTab;
  reason: SkipReason;
}

export interface CandidateScanResult {
  candidates: StaleCandidate[];
  skipped: SkippedTab[];
  scannedAt: number;
}
