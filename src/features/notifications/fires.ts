import type { NotificationFeedRecord } from '@/db';
import { notificationUrlForSubject } from './notificationOptions';

export const FIRES_PAGE = 10;

export function fireUrl(fire: NotificationFeedRecord): string {
  return notificationUrlForSubject(
    fire.eventId,
    fire.subjectId ?? fire.typeId,
    fire.characterId,
    fire.id
  );
}
