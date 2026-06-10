import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const POPUP_APP_URL = new URL('./App.vue', import.meta.url);

describe('Popup preview refresh', () => {
  it('uses one scan routine for the initial load and later refreshes', async () => {
    const source = await readFile(POPUP_APP_URL, 'utf8');

    expect(source).toContain('async function refreshScan');
    expect(source.match(/await refreshScan\(\)/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('rescans after archive and close so a finished run cannot be submitted again', async () => {
    const source = await readFile(POPUP_APP_URL, 'utf8');
    const archiveHandlerIndex = source.indexOf(
      'async function handleArchiveAndClose'
    );
    const rescanIndex = source.indexOf('await refreshScan()', archiveHandlerIndex);

    expect(archiveHandlerIndex).toBeGreaterThan(-1);
    expect(rescanIndex).toBeGreaterThan(archiveHandlerIndex);
  });

  it('clears held candidates when a scan fails', async () => {
    const source = await readFile(POPUP_APP_URL, 'utf8');
    const scanCatchIndex = source.indexOf('catch (error)', source.indexOf('async function refreshScan'));
    const clearIndex = source.indexOf('currentCandidates.value = []', scanCatchIndex);
    const scanFinallyIndex = source.indexOf('finally', scanCatchIndex);

    expect(scanCatchIndex).toBeGreaterThan(-1);
    expect(clearIndex).toBeGreaterThan(scanCatchIndex);
    expect(clearIndex).toBeLessThan(scanFinallyIndex);
  });
});
