import { describe, expect, it } from 'vitest';
import enMessages from '../../i18n/en.json';
import jaMessages from '../../i18n/ja.json';
import { formatMessage, t } from './i18n';

describe('i18n helper', () => {
  it('falls back to bundled English messages without chrome.i18n', () => {
    expect(t('popupTitle')).toBe('Preview');
  });

  it('substitutes positional placeholders in order', () => {
    expect(t('popupCandidateSummary', [3, 72])).toBe(
      '3 stale candidates found with a 72 hour threshold.'
    );
  });

  it('keeps unmatched placeholders literal', () => {
    expect(formatMessage('Closed $1 of $2 tabs.', ['4'])).toBe(
      'Closed 4 of $2 tabs.'
    );
  });

  it('keeps locale files in sync with English keys', () => {
    expect(Object.keys(jaMessages).sort()).toEqual(
      Object.keys(enMessages).sort()
    );
  });

  it('uses identical placeholder sets per key across locales', () => {
    for (const [key, entry] of Object.entries(enMessages)) {
      const jaEntry = jaMessages[key as keyof typeof jaMessages];
      expect(extractPlaceholders(jaEntry.message), key).toEqual(
        extractPlaceholders(entry.message)
      );
    }
  });
});

function extractPlaceholders(message: string): string[] {
  return [...message.matchAll(/\$\d/g)].map((match) => match[0]).sort();
}
