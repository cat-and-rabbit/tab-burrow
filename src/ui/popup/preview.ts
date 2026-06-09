import { t, type MessageKey } from '../shared/i18n';
import type {
  CandidateScanResult,
  SkippedTab,
  SkipReason,
  StaleCandidate
} from '../../types';

export interface CandidatePreviewItem {
  id: number;
  title: string;
  hostname: string;
  url: string;
  age: string;
  lastViewed: string;
}

export interface SkipReasonSummary {
  reason: SkipReason;
  label: string;
  count: number;
}

const SKIP_REASON_MESSAGE_KEYS: Record<SkipReason, MessageKey> = {
  'active-tab': 'skipReasonActiveTab',
  'pinned-tab': 'skipReasonPinnedTab',
  'audible-tab': 'skipReasonAudibleTab',
  'incognito-tab': 'skipReasonIncognitoTab',
  'discarded-tab': 'skipReasonDiscardedTab',
  'unsupported-scheme': 'skipReasonUnsupportedScheme',
  'excluded-domain': 'skipReasonExcludedDomain',
  'missing-last-accessed': 'skipReasonMissingLastAccessed',
  'last-normal-tab-in-window': 'skipReasonLastNormalTabInWindow',
  'not-old-enough': 'skipReasonNotOldEnough',
  'run-limit-exceeded': 'skipReasonRunLimitExceeded'
};

export function buildCandidatePreviewItems(
  candidates: readonly StaleCandidate[]
): CandidatePreviewItem[] {
  return candidates.map((candidate) => ({
    id: candidate.tab.id,
    title: candidate.tab.title?.trim() || candidate.tab.url || t('untitledTab'),
    hostname: getHostname(candidate.tab.url),
    url: candidate.tab.url ?? '',
    age: formatAge(candidate.ageMs),
    lastViewed: formatDateTime(candidate.lastViewedAt)
  }));
}

export function summarizeSkippedReasons(
  skipped: readonly SkippedTab[]
): SkipReasonSummary[] {
  const counts = new Map<SkipReason, number>();

  for (const skippedTab of skipped) {
    counts.set(skippedTab.reason, (counts.get(skippedTab.reason) ?? 0) + 1);
  }

  return [...counts.entries()].map(([reason, count]) => ({
    reason,
    label: t(SKIP_REASON_MESSAGE_KEYS[reason]),
    count
  }));
}

export function summarizeScanResult(result: CandidateScanResult): {
  candidates: CandidatePreviewItem[];
  skippedReasons: SkipReasonSummary[];
} {
  return {
    candidates: buildCandidatePreviewItems(result.candidates),
    skippedReasons: summarizeSkippedReasons(result.skipped)
  };
}

function getHostname(url: string | undefined): string {
  if (url === undefined) {
    return t('unknownHost');
  }

  try {
    return new URL(url).hostname;
  } catch {
    return t('unknownHost');
  }
}

function formatAge(ageMs: number): string {
  const hours = Math.max(0, Math.floor(ageMs / (60 * 60 * 1000)));
  if (hours < 24) {
    return t('ageHours', [hours]);
  }

  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  return remainingHours === 0
    ? t('ageDays', [days])
    : t('ageDaysAndHours', [days, remainingHours]);
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(timestamp);
}
