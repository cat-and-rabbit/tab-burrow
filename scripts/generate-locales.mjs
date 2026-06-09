// Copy src/i18n/<locale>.json into public/_locales/<locale>/messages.json.
//
// src/i18n holds the single source of truth so the UI fallback (used in
// tests, where chrome.i18n is unavailable) and the Chrome runtime messages
// can never drift apart. Every locale must define exactly the same keys as
// English; a mismatch fails the build.
//
// Run: npm run locales

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = resolve(root, 'src/i18n');
const outDir = resolve(root, 'public/_locales');
const locales = ['en', 'ja'];

const messagesByLocale = new Map(
  locales.map((locale) => [
    locale,
    JSON.parse(readFileSync(resolve(sourceDir, `${locale}.json`), 'utf8'))
  ])
);

const englishKeys = Object.keys(messagesByLocale.get('en'));

for (const [locale, messages] of messagesByLocale) {
  const keys = Object.keys(messages);
  const missing = englishKeys.filter((key) => !keys.includes(key));
  const extra = keys.filter((key) => !englishKeys.includes(key));

  if (missing.length > 0 || extra.length > 0) {
    throw new Error(
      `Locale ${locale} keys differ from en. Missing: [${missing.join(', ')}] Extra: [${extra.join(', ')}]`
    );
  }

  for (const [key, entry] of Object.entries(messages)) {
    if (typeof entry?.message !== 'string' || entry.message === '') {
      throw new Error(`Locale ${locale} key ${key} has no message string.`);
    }
  }

  const localeDir = resolve(outDir, locale);
  mkdirSync(localeDir, { recursive: true });
  writeFileSync(
    resolve(localeDir, 'messages.json'),
    `${JSON.stringify(messages, null, 2)}\n`
  );
  console.log(`Wrote public/_locales/${locale}/messages.json (${keys.length} messages)`);
}
