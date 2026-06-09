import { t } from '../shared/i18n';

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
  const lines = [
    details.itemCount === 1
      ? t('restoreConfirmQuestionOne', [details.itemCount])
      : t('restoreConfirmQuestionMany', [details.itemCount]),
    details.itemCount === 1
      ? t('restoreConfirmOpensOne')
      : t('restoreConfirmOpensMany')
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
