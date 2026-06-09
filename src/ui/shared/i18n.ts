import enMessages from '../../i18n/en.json';

export type MessageKey = keyof typeof enMessages;

export type Substitution = string | number;

interface ChromeI18nApi {
  getMessage(key: string, substitutions?: string[]): string;
}

/**
 * Resolve a UI message for the browser locale via chrome.i18n, falling back
 * to the bundled English messages when chrome.i18n is unavailable (unit
 * tests) or the key is missing from the active locale.
 */
export function t(
  key: MessageKey,
  substitutions: readonly Substitution[] = []
): string {
  const stringSubstitutions = substitutions.map(String);
  const localized = getChromeMessage(key, stringSubstitutions);

  if (localized !== undefined && localized !== '') {
    return localized;
  }

  return formatMessage(enMessages[key].message, stringSubstitutions);
}

export function formatMessage(
  template: string,
  substitutions: readonly string[]
): string {
  return template.replace(/\$(\d)/g, (placeholder, digit: string) => {
    const value = substitutions[Number(digit) - 1];
    return value ?? placeholder;
  });
}

function getChromeMessage(
  key: string,
  substitutions: string[]
): string | undefined {
  const i18nApi = getChromeI18nApi();

  if (i18nApi === undefined) {
    return undefined;
  }

  try {
    return i18nApi.getMessage(key, substitutions);
  } catch {
    return undefined;
  }
}

function getChromeI18nApi(): ChromeI18nApi | undefined {
  if (typeof chrome === 'undefined' || chrome.i18n === undefined) {
    return undefined;
  }

  return chrome.i18n;
}
