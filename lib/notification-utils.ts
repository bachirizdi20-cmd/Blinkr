export type NotificationKind = 'follow' | 'like' | 'comment' | 'message';
export type NotificationFilter = 'all' | 'likes' | 'comments' | 'follows' | 'messages';

export const NOTIFICATION_COPY: Record<NotificationKind, string> = {
  follow: 'بدأ بمتابعتك',
  like: 'أعجب بمراجعتك',
  comment: 'علّق على مراجعتك',
  message: 'أرسل إليك رسالة',
};

export function matchesNotificationFilter(kind: NotificationKind, filter: NotificationFilter) {
  if (filter === 'all') return true;
  const expectedKind: NotificationKind = filter === 'messages' ? 'message' : filter.slice(0, -1) as NotificationKind;
  return kind === expectedKind;
}


/** Collapse repeated activity from the same person on the same target. */
export function dedupeNotifications<T extends {
  id: number;
  kind: NotificationKind;
  actorId: number | null;
  reviewId: number | null;
  conversationId: number | null;
}>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const target = item.kind === 'message'
      ? `conversation:${item.conversationId ?? 'none'}`
      : item.kind === 'follow'
        ? 'follow'
        : `review:${item.reviewId ?? 'none'}`;
    const key = `${item.kind}:${item.actorId ?? 'system'}:${target}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
