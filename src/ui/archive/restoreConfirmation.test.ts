import { describe, expect, it, vi } from 'vitest';
import {
  buildGroupRestoreConfirmationMessage,
  confirmGroupRestore,
  LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD,
  shouldConfirmGroupRestore
} from './restoreConfirmation';

describe('group restore confirmation', () => {
  it('keeps small group restore simple', () => {
    const confirmFn = vi.fn(() => false);

    expect(shouldConfirmGroupRestore(1)).toBe(false);
    expect(
      shouldConfirmGroupRestore(LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD - 1)
    ).toBe(false);
    expect(confirmGroupRestore({ itemCount: 2 }, confirmFn)).toBe(true);
    expect(confirmFn).not.toHaveBeenCalled();
  });

  it('asks before restoring a large archive group', () => {
    const confirmFn = vi.fn(() => true);

    expect(shouldConfirmGroupRestore(LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD))
      .toBe(true);
    expect(
      confirmGroupRestore(
        { itemCount: LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD },
        confirmFn
      )
    ).toBe(true);
    expect(confirmFn).toHaveBeenCalledWith(
      expect.stringContaining(
        `Restore ${LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD} archived tabs?`
      )
    );
    expect(confirmFn).toHaveBeenCalledWith(
      expect.stringContaining('current Chrome window')
    );
  });

  it('honors cancellation before a large group restore starts', () => {
    const confirmFn = vi.fn(() => false);

    expect(
      confirmGroupRestore(
        { itemCount: LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD },
        confirmFn
      )
    ).toBe(false);
  });

  it('warns search users that Restore group opens the full group', () => {
    expect(
      buildGroupRestoreConfirmationMessage({
        itemCount: 20,
        matchingItemCount: 3
      })
    ).toContain(
      'Search is showing 3 matching tabs, but Restore group opens the full archived group.'
    );
  });

  it('says tabs open in a new window for a new-window restore', () => {
    const message = buildGroupRestoreConfirmationMessage({
      itemCount: LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD,
      target: 'new-window'
    });

    expect(message).toContain('new Chrome window');
    expect(message).not.toContain('current Chrome window');
  });
});
