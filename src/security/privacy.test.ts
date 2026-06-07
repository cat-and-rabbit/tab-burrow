import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PROJECT_ROOT = new URL('../../', import.meta.url);

describe('security and privacy guardrails', () => {
  it('keeps the manifest permissions minimal for the MVP', async () => {
    const manifest = JSON.parse(
      await readFile(new URL('public/manifest.json', PROJECT_ROOT), 'utf8')
    ) as Record<string, unknown>;

    expect(manifest.permissions).toEqual([
      'tabs',
      'storage',
      'alarms',
      'unlimitedStorage'
    ]);
    expect(manifest.options_page).toBe('options.html');
    expect(manifest.action).not.toHaveProperty('default_popup');
    expect(manifest).not.toHaveProperty('host_permissions');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('externally_connectable');
  });

  it('does not use external network or telemetry APIs in production source', async () => {
    const sourceFiles = await listSourceFiles(new URL('src/', PROJECT_ROOT).pathname);
    const productionFiles = sourceFiles.filter((file) => !file.endsWith('.test.ts'));
    const prohibitedPatterns = [
      /\bfetch\s*\(/,
      /\bXMLHttpRequest\b/,
      /\bsendBeacon\b/,
      /\bWebSocket\b/,
      /\bEventSource\b/,
      /\banalytics\b/i,
      /\btelemetry\b/i,
      /\bsentry\b/i,
      /\bposthog\b/i,
      /\bsegment\b/i,
      /\bmixpanel\b/i
    ];

    for (const file of productionFiles) {
      const source = await readFile(file, 'utf8');

      for (const pattern of prohibitedPatterns) {
        expect(source, `${file} should not match ${pattern}`).not.toMatch(pattern);
      }
    }
  });
});

async function listSourceFiles(directoryPath: string): Promise<string[]> {
  const entries = await readdir(directoryPath, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = join(directoryPath, entry.name);

      if (entry.isDirectory()) {
        return listSourceFiles(entryPath);
      }

      return entry.isFile() && entry.name.endsWith('.ts') ? [entryPath] : [];
    })
  );

  return files.flat();
}
