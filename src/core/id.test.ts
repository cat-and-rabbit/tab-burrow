import { afterEach, describe, expect, it, vi } from 'vitest';
import { createId } from './id';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('createId', () => {
  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', {
      randomUUID: () => 'uuid-1'
    });

    expect(createId('archive-group')).toBe('archive-group-uuid-1');
  });

  it('falls back to timestamp and random suffix', () => {
    vi.stubGlobal('crypto', undefined);
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);

    expect(createId('scheduled-run')).toBe('scheduled-run-1700000000000-8');
  });
});
