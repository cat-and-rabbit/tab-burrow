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

const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  'active-tab': 'Active',
  'pinned-tab': 'Pinned',
  'audible-tab': 'Audible',
  'incognito-tab': 'Incognito',
  'discarded-tab': 'Discarded',
  'unsupported-scheme': 'Unsupported URL',
  'excluded-domain': 'Excluded domain',
  'missing-last-accessed': 'Missing last viewed time',
  'last-normal-tab-in-window': 'Last normal tab in window',
  'not-old-enough': 'Not old enough',
  'run-limit-exceeded': 'Run limit'
};

export function buildCandidatePreviewItems(
  candidates: readonly StaleCandidate[]
): CandidatePreviewItem[] {
  return candidates.map((candidate) => ({
    id: candidate.tab.id,
    title: candidate.tab.title?.trim() || candidate.tab.url || 'Untitled tab',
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
    label: SKIP_REASON_LABELS[reason],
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
    return 'Unknown host';
  }

  try {
    return new URL(url).hostname;
  } catch {
    return 'Unknown host';
  }
}

function formatAge(ageMs: number): string {
  const hours = Math.max(0, Math.floor(ageMs / (60 * 60 * 1000)));
  if (hours < 24) {
    return `${hours}h`;
  }

  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  return remainingHours === 0 ? `${days}d` : `${days}d ${remainingHours}h`;
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(timestamp);
}
