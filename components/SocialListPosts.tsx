import React, { useState } from 'react';
import { View, Text, Pressable, TextInput, StyleSheet, Share } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { trpc } from '../lib/trpc';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import type { CatalogItemLink } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type ListItem = { mediaType: 'movie' | 'tv' | 'book'; mediaId: number; title: string; posterPath: string | null };
export type ListPost = {
  eventType: 'list';
  list: { id: number; name: string; description: string; itemsJson: string; updatedAt: string | Date };
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
};

export default function SocialListPosts({ enabled, onOpenMedia }: { enabled: boolean; onOpenMedia: (item: CatalogItemLink) => void }) {
  const query = trpc.social.listFeed.useQuery(undefined, { enabled });
  if (!enabled || query.isError || !query.data?.length) return null;
  return (
    <View style={styles.section}>
      {query.data.map((row) => <ListPostCard key={row.list.id} row={row as ListPost} onOpenMedia={onOpenMedia} onRefresh={() => void query.refetch()} />)}
    </View>
  );
}

export function ListPostCard({ row, onOpenMedia, onRefresh }: { row: ListPost; onOpenMedia: (item: CatalogItemLink) => void; onRefresh: () => void }) {
  const [commentOpen, setCommentOpen] = useState(false);
  const [comment, setComment] = useState('');
  const like = trpc.social.toggleListLike.useMutation({ onSuccess: onRefresh });
  const save = trpc.social.toggleListSave.useMutation({ onSuccess: onRefresh });
  const comments = trpc.social.listComments.useQuery({ listId: row.list.id }, { enabled: commentOpen });
  const addComment = trpc.social.addListComment.useMutation({ onSuccess: () => { setComment(''); void comments.refetch(); onRefresh(); } });
  let items: ListItem[] = [];
  try {
    const parsed: unknown = JSON.parse(row.list.itemsJson || '[]');
    if (Array.isArray(parsed)) items = parsed.filter((item) => item && typeof item === 'object' && ['movie', 'tv', 'book'].includes((item as any).mediaType) && Number.isFinite(Number((item as any).mediaId)) && typeof (item as any).title === 'string').slice(0, 80) as ListItem[];
  } catch {}
  const owner = row.displayName?.trim() || row.username || 'مستخدم Blinkr';
  return (
    <View style={styles.card}>
      <View style={styles.authorRow}>
        <View style={styles.avatar}><Ionicons name="person" size={15} color={colors.textDim} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.author}>{owner}</Text>
          <Text style={styles.meta}>قائمة · {items.length.toLocaleString('ar')} عمل</Text>
        </View>
        <Ionicons name="albums-outline" size={20} color={colors.accent} />
      </View>
      <Text style={styles.title}>{row.list.name}</Text>
      {!!row.list.description && <Text style={styles.description}>{row.list.description}</Text>}
      <View style={styles.items}>
        {items.slice(0, 6).map((item) => {
          const poster = catalogPosterUrl(item.mediaType, item.posterPath, 'w200');
          return (
            <Pressable key={item.mediaType + '-' + item.mediaId} onPress={() => onOpenMedia({ mediaType: item.mediaType, mediaId: item.mediaId, title: item.title, posterPath: item.posterPath })}>
              {poster ? <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" /> : <View style={[styles.poster, styles.posterEmpty]}><Ionicons name="image-outline" size={18} color={colors.textFaint} /></View>}
            </Pressable>
          );
        })}
        {items.length > 6 ? <View style={[styles.poster, styles.more]}><Text style={styles.moreText}>+{items.length - 6}</Text></View> : null}
      </View>
      <View style={styles.actions}>
        <Pressable style={styles.action} onPress={() => like.mutate({ listId: row.list.id })} disabled={like.isPending}>
          <Ionicons name={row.likedByMe ? 'heart' : 'heart-outline'} size={19} color={row.likedByMe ? colors.danger : colors.textDim} />
          <Text style={styles.count}>{row.likeCount.toLocaleString('ar')}</Text>
        </Pressable>
        <Pressable style={styles.action} onPress={() => setCommentOpen((v) => !v)}>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textDim} />
          <Text style={styles.count}>{row.commentCount.toLocaleString('ar')}</Text>
        </Pressable>
        <Pressable style={styles.action} onPress={() => { void Share.share({ message: `${row.list.name}${row.list.description ? '\\n' + row.list.description : ''}` }); }}>
          <Ionicons name="share-social-outline" size={18} color={colors.textDim} />
        </Pressable>
        <Pressable style={styles.action} onPress={() => save.mutate({ listId: row.list.id })} disabled={save.isPending}>
          <Ionicons name={row.savedByMe ? 'bookmark' : 'bookmark-outline'} size={18} color={row.savedByMe ? colors.accent : colors.textDim} />
          <Text style={styles.count}>{row.saveCount.toLocaleString('ar')}</Text>
        </Pressable>
      </View>
      {commentOpen ? (
        <View style={styles.commentPanel}>
          {(comments.data ?? []).slice(0, 3).map((entry) => <Text key={entry.comment.id} style={styles.commentText}><Text style={styles.author}>{entry.username || entry.name || 'مستخدم'}: </Text>{entry.comment.text}</Text>)}
          <View style={styles.composer}>
            <TextInput style={styles.input} value={comment} onChangeText={setComment} placeholder="أضف تعليقاً..." placeholderTextColor={colors.textFaint} maxLength={1000} />
            <Pressable disabled={!comment.trim() || addComment.isPending} onPress={() => addComment.mutate({ listId: row.list.id, text: comment.trim() })}><Ionicons name="send" size={19} color={colors.accent} /></Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: spacing.lg, gap: spacing.md, marginBottom: spacing.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  author: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '800' },
  meta: { color: colors.textFaint, fontSize: 10, marginTop: 2 },
  title: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900', textAlign: 'right', marginTop: spacing.md },
  description: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'right', marginTop: 3 },
  items: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  poster: { width: 58, height: 82, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  posterEmpty: { alignItems: 'center', justifyContent: 'center' },
  more: { alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.textDim, fontWeight: '800' },
  actions: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.xl, borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.md, paddingTop: spacing.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  count: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  commentPanel: { marginTop: spacing.sm, gap: spacing.sm },
  commentText: { color: colors.textDim, fontSize: 12, textAlign: 'right' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: { flex: 1, minHeight: 38, backgroundColor: colors.bg, color: colors.text, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, textAlign: 'right' },
});
