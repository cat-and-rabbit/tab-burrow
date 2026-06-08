export const LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD = 10;

export interface GroupRestoreConfirmationDetails {
  itemCount: number;
  matchingItemCount?: number;
}

type ConfirmFn = (message: string) => boolean;

export function confirmGroupRestore(
  details: GroupRestoreConfirmationDetails,
  confirmFn: ConfirmFn
): boolean {
  if (!shouldConfirmGroupRestore(details.itemCount)) {
    return true;
  }

  return confirmFn(buildGroupRestoreConfirmationMessage(details));
}

export function shouldConfirmGroupRestore(itemCount: number): boolean {
  return itemCount >= LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD;
}

export function buildGroupRestoreConfirmationMessage(
  details: GroupRestoreConfirmationDetails
): string {
  const tabLabel = details.itemCount === 1 ? 'tab' : 'tabs';
  const pronoun = details.itemCount === 1 ? 'it' : 'them';
  const lines = [
    `Restore ${details.itemCount} archived ${tabLabel}?`,
    `This will open ${pronoun} in the current Chrome window.`
  ];

  if (
    details.matchingItemCount !== undefined &&
    details.matchingItemCount !== details.itemCount
  ) {
    const matchingTabLabel =
      details.matchingItemCount === 1 ? 'tab' : 'tabs';
    lines.push(
      `Search is showing ${details.matchingItemCount} matching ${matchingTabLabel}, but Restore group opens the full archived group.`
    );
  }

  return lines.join('\n\n');
}
