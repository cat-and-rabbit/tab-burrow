// Capture the Chrome Web Store screenshot slides as exactly 1280x800 PNGs using
// a locally installed Chrome/Chromium (no extra dependencies).
//
// Each docs/store-assets/screenshot-*.html slide is laid out at 1280x800.
// --force-device-scale-factor=1 keeps the output at 1x on HiDPI/Retina displays
// (otherwise captures come out at 2x, e.g. 2560x1600, which the store rejects).
//
// Output: docs/store-assets/png/<name>.<ja|en>.png
// Run: npm run shots   (override the browser with CHROME_BIN=/path npm run shots)

import { execFileSync } from 'node:child_process';
import { readdirSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = resolve(root, 'docs/store-assets');
const outDir = resolve(assetsDir, 'png');

const chromeCandidates = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].filter(Boolean);

const chrome = chromeCandidates.find((path) => existsSync(path));
if (chrome === undefined) {
  console.error(
    'Chrome/Chromium not found. Set CHROME_BIN to your browser binary and retry.'
  );
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const slides = readdirSync(assetsDir)
  .filter((file) => file.startsWith('screenshot-') && file.endsWith('.html'))
  .sort();

if (slides.length === 0) {
  console.error('No screenshot-*.html slides found in docs/store-assets.');
  process.exit(1);
}

for (const file of slides) {
  const lang = file.endsWith('.en.html') ? 'en' : 'ja';
  const base = file.replace(/\.en\.html$/, '').replace(/\.html$/, '');
  const outFile = resolve(outDir, `${base}.${lang}.png`);

  execFileSync(
    chrome,
    [
      '--headless=new',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1280,800',
      `--screenshot=${outFile}`,
      `file://${resolve(assetsDir, file)}`
    ],
    { stdio: 'ignore' }
  );

  console.log(`Wrote ${outFile.slice(root.length + 1)}`);
}

console.log(`Captured ${slides.length} screenshots at 1280x800 into ${outDir.slice(root.length + 1)}.`);
