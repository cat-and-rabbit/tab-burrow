import type {
  AllowedScheme,
  CandidateScanResult,
  NormalizedTab,
  Settings,
  SkipReason,
  StaleCandidate
} from '../types';

const MS_PER_HOUR = 60 * 60 * 1000;
const ALLOWED_SCHEMES: readonly AllowedScheme[] = ['http:', 'https:'];

export function findStaleTabCandidates(
  tabs: NormalizedTab[],
  settings: Settings,
  now: number
): CandidateScanResult {
  const candidates: StaleCandidate[] = [];
  const skipped: CandidateScanResult['skipped'] = [];
  const remainingNormalTabsByWindow = countNormalTabsByWindow(tabs, settings);
  const thresholdMs = settings.staleThresholdHours * MS_PER_HOUR;

  for (const tab of tabs) {
    const protectedReason = getProtectedSkipReason(tab, settings);
    if (protectedReason !== undefined) {
      skipped.push({ tab, reason: protectedReason });
      continue;
    }

    if (!settings.includeDiscardedTabs && tab.discarded) {
      skipped.push({ tab, reason: 'discarded-tab' });
      continue;
    }

    const parsedUrl = parseSupportedUrl(tab.url, settings);
    if (parsedUrl === undefined) {
      skipped.push({ tab, reason: 'unsupported-scheme' });
      continue;
    }

    if (isExcludedDomain(parsedUrl.hostname, settings.excludedDomains)) {
      skipped.push({ tab, reason: 'excluded-domain' });
      continue;
    }

    if (!isFiniteTimestamp(tab.lastAccessed)) {
      skipped.push({ tab, reason: 'missing-last-accessed' });
      continue;
    }

    const ageMs = now - tab.lastAccessed;
    if (ageMs < thresholdMs) {
      skipped.push({ tab, reason: 'not-old-enough' });
      continue;
    }

    if (candidates.length >= settings.maxTabsPerRun) {
      skipped.push({ tab, reason: 'run-limit-exceeded' });
      continue;
    }

    if (settings.keepLastNormalTabInWindow) {
      const remainingInWindow = remainingNormalTabsByWindow.get(tab.windowId) ?? 0;
      if (remainingInWindow <= 1) {
        skipped.push({ tab, reason: 'last-normal-tab-in-window' });
        continue;
      }

      remainingNormalTabsByWindow.set(tab.windowId, remainingInWindow - 1);
    }

    candidates.push({
      tab,
      ageMs,
      lastViewedAt: tab.lastAccessed
    });
  }

  return {
    candidates,
    skipped,
    scannedAt: now
  };
}

function getProtectedSkipReason(
  tab: NormalizedTab,
  settings: Settings
): SkipReason | undefined {
  if (settings.excludeActive && tab.active) {
    return 'active-tab';
  }

  if (settings.excludePinned && tab.pinned) {
    return 'pinned-tab';
  }

  if (settings.excludeAudible && tab.audible) {
    return 'audible-tab';
  }

  if (settings.excludeIncognito && tab.incognito) {
    return 'incognito-tab';
  }

  return undefined;
}

function parseSupportedUrl(
  url: string | undefined,
  settings: Settings
): URL | undefined {
  if (url === undefined) {
    return undefined;
  }

  try {
    const parsedUrl = new URL(url);
    return isAllowedScheme(parsedUrl.protocol) &&
      settings.allowedSchemes.includes(parsedUrl.protocol)
      ? parsedUrl
      : undefined;
  } catch {
    return undefined;
  }
}

function isAllowedScheme(value: string): value is AllowedScheme {
  return ALLOWED_SCHEMES.includes(value as AllowedScheme);
}

function isExcludedDomain(
  hostname: string,
  excludedDomains: readonly string[]
): boolean {
  const normalizedHostname = hostname.toLowerCase();

  return excludedDomains.some((domain) => {
    const normalizedDomain = domain.trim().toLowerCase();
    if (normalizedDomain.length === 0) {
      return false;
    }

    if (normalizedDomain.startsWith('*.')) {
      const suffix = normalizedDomain.slice(2);
      return normalizedHostname.endsWith(`.${suffix}`);
    }

    return normalizedHostname === normalizedDomain;
  });
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// Count the tabs that the keep-last-tab guard should treat as the window's
// closeable pool. A tab is excluded from the pool only when the active settings
// would also protect it from archiving, so the guard stays accurate when, e.g.,
// excludePinned is turned off and pinned tabs become real candidates.
function countNormalTabsByWindow(
  tabs: NormalizedTab[],
  settings: Settings
): Map<number, number> {
  const counts = new Map<number, number>();

  for (const tab of tabs) {
    if (settings.excludePinned && tab.pinned) {
      continue;
    }

    if (settings.excludeIncognito && tab.incognito) {
      continue;
    }

    counts.set(tab.windowId, (counts.get(tab.windowId) ?? 0) + 1);
  }

  return counts;
}
