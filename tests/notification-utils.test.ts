import { describe, expect, it } from 'vitest';
import { dedupeNotifications, matchesNotificationFilter, NOTIFICATION_COPY } from '../lib/notification-utils';

describe('notification utilities', () => {
  it('describes message notifications separately from review comments', () => {
    expect(NOTIFICATION_COPY.message).toBe('أرسل إليك رسالة');
    expect(NOTIFICATION_COPY.comment).toBe('علّق على مراجعتك');
  });

  it('collapses repeated notifications for the same actor and target but keeps different actors', () => {
    const items = [
      { id: 3, kind: 'like' as const, actorId: 7, reviewId: 12, conversationId: null },
      { id: 2, kind: 'like' as const, actorId: 7, reviewId: 12, conversationId: null },
      { id: 1, kind: 'like' as const, actorId: 8, reviewId: 12, conversationId: null },
    ];
    expect(dedupeNotifications(items).map((item) => item.id)).toEqual([3, 1]);
  });

  it('matches the messages filter without matching comments', () => {
    expect(matchesNotificationFilter('message', 'messages')).toBe(true);
    expect(matchesNotificationFilter('comment', 'messages')).toBe(false);
    expect(matchesNotificationFilter('message', 'comments')).toBe(false);
    expect(matchesNotificationFilter('message', 'all')).toBe(true);
  });
});
