import { t } from '../shared/i18n';
import type { RestoreTarget } from '../../chrome/restore';

export const LARGE_GROUP_RESTORE_CONFIRMATION_THRESHOLD = 10;

export interface GroupRestoreConfirmationDetails {
  itemCount: number;
  matchingItemCount?: number;
  target?: RestoreTarget;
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
  const opensInNewWindow = details.target === 'new-window';
  const lines = [
    details.itemCount === 1
      ? t('restoreConfirmQuestionOne', [details.itemCount])
      : t('restoreConfirmQuestionMany', [details.itemCount]),
    buildOpensLine(details.itemCount, opensInNewWindow)
  ];

  if (
    details.matchingItemCount !== undefined &&
    details.matchingItemCount !== details.itemCount
  ) {
    lines.push(
      details.matchingItemCount === 1
        ? t('restoreConfirmSearchNoteOne', [details.matchingItemCount])
        : t('restoreConfirmSearchNoteMany', [details.matchingItemCount])
    );
  }

  return lines.join('\n\n');
}

function buildOpensLine(itemCount: number, opensInNewWindow: boolean): string {
  if (opensInNewWindow) {
    return itemCount === 1
      ? t('restoreConfirmOpensNewWindowOne')
      : t('restoreConfirmOpensNewWindowMany');
  }

  return itemCount === 1
    ? t('restoreConfirmOpensOne')
    : t('restoreConfirmOpensMany');
}
