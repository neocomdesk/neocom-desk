import type { TFunction } from 'i18next';

export const killmailStopText = (t: TFunction, reason: string, name: string): string =>
  t(`srp.detected.source.reason.${reason}`, {
    name,
    defaultValue: t('srp.detected.source.reason.unknown'),
  });
