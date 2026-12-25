import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  Dimensions,
  TextInput,
} from 'react-native';
import CompleteImage from '../components/CompleteImage';
import { ListPostCard, type ListPost } from '../components/SocialListPosts';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Skeleton } from '../components/Skeleton';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import {
  fetchTrendingAll,
  backdropUrl,
} from '../lib/tmdb';
import { NormalizedItem, ReviewMediaType } from '../types/tmdb';
import { catalogPosterUrl, openCatalogItem } from '../lib/catalog-navigation';
import { useAuth } from '../hooks/use-auth';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, spacing, radius } from '../lib/theme';
import { resolveMediaUrl } from '../lib/media-url';
import { useLibrary } from '../context/LibraryContext';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
const { width: SCREEN_W } = Dimensions.get('window');

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const notificationsQuery = trpc.social.notifications.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const unreadNotifications = notificationsQuery.data?.filter((item) => !item.readAt).length ?? 0;
  const [refreshing, setRefreshing] = useState(false);
  const [feedScrollY, setFeedScrollY] = useState(0);
  const [feedViewportHeight, setFeedViewportHeight] = useState(0);
  const [trending, setTrending] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        fetchTrendingAll(1),
      ]);
      const setters: ((items: NormalizedItem[]) => void)[] = [
        setTrending,
      ];
      const failures: unknown[] = [];
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') setters[index](result.value.results);
        else failures.push(result.reason);
      });
      // Individual failed feeds stay hidden; show one page-level message only if every feed failed.
      if (failures.length === results.length) setError('تعذر الاتصال بمصادر المحتوى حالياً. تحقق من اتصالك وسنحاول مجدداً.');
    } catch {
      setError('تعذر الاتصال بخدمة العناوين الآن.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const openDetail = (item: NormalizedItem) => {
    navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });
  };

  const hero = trending[0];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        onScroll={(event) => setFeedScrollY(event.nativeEvent.contentOffset.y)}
        onLayout={(event) => setFeedViewportHeight(event.nativeEvent.layout.height)}
        scrollEventThrottle={100}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>Blinkr</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={styles.notificationBtn} onPress={() => navigation.navigate('Notifications')} accessibilityRole="button" accessibilityLabel="الإشعارات">
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
              {unreadNotifications > 0 ? (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>{unreadNotifications > 99 ? '99+' : unreadNotifications}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        {loading && !hero ? (
          <View style={styles.heroSkeleton}>
            <Skeleton width={112} height={24} radiusValue={radius.pill} />
            <View style={{ flex: 1 }} />
            <Skeleton width="66%" height={20} />
            <Skeleton width="42%" height={11} />
          </View>
        ) : hero ? (
          <Pressable style={styles.hero} onPress={() => openDetail(hero)} accessibilityRole="button" accessibilityLabel={`Trending today: ${hero.title}`}>
            <CompleteImage source={{ uri: backdropUrl(hero.backdropPath, 'w1280') ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <LinearGradient colors={['transparent', 'rgba(6,8,11,0.55)', colors.bg]} style={StyleSheet.absoluteFill} />
            <View style={styles.heroContent}>
              <View style={styles.trendingTag}>
                <Ionicons name="flame" size={12} color={colors.accent2} />
                <Text style={styles.trendingTagText}>الرائج اليوم</Text>
              </View>
              <Text style={styles.heroTitle} numberOfLines={2}>{hero.title}</Text>
              <View style={styles.heroMetaRow}>
                <Ionicons name="star" size={13} color={colors.gold} />
                <Text style={styles.heroMetaText}>{hero.voteAverage.toFixed(1)}</Text>
                <Text style={styles.heroDot}>•</Text>
                <Text style={styles.heroMetaText}>{hero.date?.slice(0, 4)}</Text>
                <Text style={styles.heroDot}>•</Text>
                <Text style={styles.heroMetaText}>{hero.mediaType === 'movie' ? 'فيلم' : 'مسلسل'}</Text>
              </View>
            </View>
          </Pressable>
        ) : null}

        <SocialReviewFeed onOpenDetail={(review) => openCatalogItem(navigation, review)} enabled={Boolean(user)} scrollY={feedScrollY} viewportHeight={feedViewportHeight} />
        {error ? <ApiErrorState message={error} onRetry={load} /> : null}

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

type FeedReviewRow = {
  eventType: 'review';
  id: number;
  review: { id: number; userId: number; mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null; rating: number; review: string; createdAt: string | Date };
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  listAddCount: number;
  createdAt: string | Date;
  latestFollowedCommentId: number;
};
type FeedStatusRow = {
  eventType: 'status';
  id: number;
  userId: number;
  mediaType: ReviewMediaType;
  mediaId: number;
  mediaSource: string | null;
  title: string;
  posterPath: string | null;
  status: 'watchlist' | 'watching' | 'watched';
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string | Date;
};
type FeedRow = FeedReviewRow | FeedStatusRow;

function SocialReviewFeed({ onOpenDetail, enabled, scrollY, viewportHeight }: { onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void; enabled: boolean; scrollY: number; viewportHeight: number }) {
  const feedQuery = trpc.social.feed.useQuery(undefined, { enabled });
  const listFeedQuery = trpc.social.listFeed.useQuery(undefined, { enabled });
  const reviewRows = (feedQuery.data ?? []) as FeedRow[];
  const listRows = (listFeedQuery.data ?? []) as ListPost[];
  const rows = [...reviewRows, ...listRows].sort((left, right) => {
    const leftDate = left.eventType === 'list' ? left.list.updatedAt : left.createdAt;
    const rightDate = right.eventType === 'list' ? right.list.updatedAt : right.createdAt;
    return new Date(rightDate).getTime() - new Date(leftDate).getTime();
  });
  const [sectionTop, setSectionTop] = useState(0);
  const [listTop, setListTop] = useState(0);
  if (feedQuery.isError && listFeedQuery.isError) return null;

  return (
    <View style={styles.socialSection} onLayout={(event) => setSectionTop(event.nativeEvent.layout.y)}>
      {feedQuery.isLoading || listFeedQuery.isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md, paddingVertical: spacing.sm }}>
          {[0, 1, 2].map((item) => <View key={item} style={{ width: '100%', padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}><Skeleton width={36} height={36} radiusValue={18} /><View style={{ flex: 1, gap: 5 }}><Skeleton width="48%" height={10} /><Skeleton width="30%" height={8} /></View></View>
            <Skeleton width="68%" height={12} /><Skeleton height={10} /><Skeleton width="82%" height={10} />
          </View>)}
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.socialEmpty}>
          <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.textFaint} />
          <Text style={styles.socialEmptyTitle}>لا توجد منشورات جديدة بعد</Text>
          <Text style={styles.socialEmptyText}>تابع أشخاصًا آخرين لتظهر آراؤهم هنا.</Text>
        </View>
      ) : (
        <View style={styles.reviewsList} onLayout={(event) => setListTop(event.nativeEvent.layout.y)}>
          {rows.map((row, index) => row.eventType === 'list' ? (
            <ListPostCard
              key={`list-${row.list.id}`}
              row={row}
              onOpenMedia={(item) => onOpenDetail({ mediaType: item.mediaType, mediaId: item.mediaId, title: item.title ?? " ", posterPath: item.posterPath ?? null })}
              onRefresh={() => void listFeedQuery.refetch()}
            />
          ) : row.eventType === 'review' ? (
            <FeedReviewCard
              key={`review-${row.review.id}`}
              row={row}
              index={index}
              onOpenDetail={onOpenDetail}
              onChanged={() => feedQuery.refetch()}
              absoluteTop={sectionTop + listTop}
              scrollY={scrollY}
              viewportHeight={viewportHeight}
            />
          ) : (
            <FeedStatusCard
              key={`status-${row.id}`}
              row={row}
              index={index}
              onOpenDetail={onOpenDetail}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function FeedReviewCard({
  row,
  index,
  onOpenDetail,
  onChanged,
  absoluteTop,
  scrollY,
  viewportHeight,
}: {
  row: FeedReviewRow;
  index: number;
  onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void;
  onChanged: () => void;
  absoluteTop: number;
  scrollY: number;
  viewportHeight: number;
}) {
  const navigation = useNavigation<Nav>();
  const lib = useLibrary();
  const { user } = useAuth();
  const { review, username, displayName, avatarUrl, likeCount, commentCount, likedByMe, listAddCount } = row;
  const [cardLayout, setCardLayout] = useState({ y: 0, height: 0 });
  const lastMarkedCommentId = useRef(-1);
  const markSeenMutation = trpc.social.markFeedReviewSeen.useMutation({ onSuccess: onChanged });
  useEffect(() => {
    if (!cardLayout.height || viewportHeight <= 0) return;
    const cardTop = absoluteTop + cardLayout.y;
    const visibleHeight = Math.max(0, Math.min(cardTop + cardLayout.height, scrollY + viewportHeight) - Math.max(cardTop, scrollY));
    const isVisible = visibleHeight / cardLayout.height >= 0.2;
    const latestCommentId = row.latestFollowedCommentId ?? 0;
    if (isVisible && latestCommentId > lastMarkedCommentId.current) {
      lastMarkedCommentId.current = latestCommentId;
      markSeenMutation.mutate({ reviewId: review.id });
    }
  }, [absoluteTop, cardLayout, markSeenMutation, review.id, row.latestFollowedCommentId, scrollY, viewportHeight]);
  const mediaRef = { mediaType: review.mediaType, mediaId: review.mediaId, title: review.title, posterPath: review.posterPath };
  const statusQuery = trpc.library.getStatus.useQuery({ mediaType: review.mediaType, mediaId: review.mediaId }, { enabled: !!user, retry: false });
  const setStatusMutation = trpc.library.setStatus.useMutation({ onSuccess: onChanged });
  const removeStatusMutation = trpc.library.removeStatus.useMutation({ onSuccess: onChanged });
  const savedByMe = lib.isInWatchlist(review.mediaType, review.mediaId) || statusQuery.data?.status === 'watchlist';
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [reviewExpanded, setReviewExpanded] = useState(false);
  const commentsQuery = trpc.social.comments.useQuery({ reviewId: review.id }, { enabled: commentOpen });
  const toggleLikeMutation = trpc.social.toggleLike.useMutation({ onSuccess: onChanged });
  const addCommentMutation = trpc.social.addComment.useMutation({
    onSuccess: () => { setCommentText(''); commentsQuery.refetch(); onChanged(); },
  });
  const reportMutation = trpc.social.report.useMutation({ onSuccess: () => Alert.alert('تم إرسال البلاغ', 'شكرًا، سيراجع فريق Blinkr البلاغ.') });

  const submitComment = () => {
    if (!commentText.trim()) return;
    addCommentMutation.mutate({ reviewId: review.id, text: commentText.trim() });
  };

  const toggleSavedWork = () => {
    lib.toggleWatchlist(mediaRef);
    if (!user) return;
    if (savedByMe) removeStatusMutation.mutate({ mediaType: review.mediaType, mediaId: review.mediaId });
    else setStatusMutation.mutate({ mediaType: review.mediaType, mediaId: review.mediaId, title: review.title, posterPath: review.posterPath, status: 'watchlist' });
  };

  const poster = catalogPosterUrl(review.mediaType, review.posterPath, 'w342');
  const createdAtMs = new Date(review.createdAt).getTime();
  const openReviewMenu = () => Alert.alert('خيارات المراجعة', 'اختر إجراءً', [
    { text: 'إبلاغ', onPress: () => reportMutation.mutate({ targetType: 'review', targetId: review.id, reason: 'other' }) },
    { text: 'إلغاء', style: 'cancel' },
  ]);

  return (
    <Animated.View
      onLayout={(event) => setCardLayout({ y: event.nativeEvent.layout.y, height: event.nativeEvent.layout.height })}
      style={styles.socialCard}
      entering={index >= 3 ? FadeInDown.duration(240).withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] }) : undefined}
      exiting={index >= 3 ? FadeOutUp.duration(180) : undefined}
    >
      <View style={styles.socialCardHeader}>
        <Pressable onPress={() => navigation.navigate('UserProfile', { userId: String(review.userId) })} accessibilityRole="button" accessibilityLabel={`فتح الملف الشخصي لـ ${displayName ?? username ?? 'مستخدم'}`}>
          <View style={[styles.socialAvatar, { backgroundColor: colors.accent }]}>
            {resolveMediaUrl(avatarUrl) ? (
              <CompleteImage source={{ uri: resolveMediaUrl(avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
            ) : (
              <Text style={styles.socialAvatarText}>{(displayName ?? username ?? '?').slice(0, 1)}</Text>
            )}
          </View>
        </Pressable>
        <View style={styles.socialAuthorBlock}>
          <Pressable onPress={() => navigation.navigate('UserProfile', { userId: String(review.userId) })} accessibilityRole="link">
            <Text style={styles.socialAuthor}>{displayName ?? username ?? 'مستخدم'}</Text>
          </Pressable>
          <Text style={styles.socialHandle}>{formatSocialTime(createdAtMs)}</Text>
        </View>
        <Pressable onPress={openReviewMenu} accessibilityLabel="خيارات المراجعة"><Ionicons name="ellipsis-vertical" size={20} color={colors.textDim} /></Pressable>
      </View>
      <Pressable style={styles.socialMediaRow} onPress={() => onOpenDetail({ mediaType: review.mediaType, mediaId: review.mediaId, title: review.title, posterPath: review.posterPath })}>
        {poster ? <CompleteImage source={{ uri: poster }} style={styles.socialPoster} contentFit="cover" /> : <View style={[styles.socialPoster, styles.socialPosterFallback]}><Ionicons name={review.mediaType === 'book' ? 'book-outline' : 'film-outline'} size={20} color={colors.textFaint} /></View>}
        <View style={styles.socialMediaInfo}><Text style={styles.socialMediaTitle} numberOfLines={2}>{review.title}</Text></View>
      </Pressable>
      {!!review.review.trim() && (
        <>
          <Text style={styles.socialReviewText} numberOfLines={reviewExpanded ? undefined : 3}>{review.review}</Text>
          {review.review.trim().length > 140 && (
            <Pressable style={styles.socialReadMore} onPress={() => setReviewExpanded((value) => !value)} accessibilityRole="button">
              <Text style={styles.socialReadMoreText}>{reviewExpanded ? 'عرض أقل' : 'عرض الكل'}</Text>
              <Ionicons name={reviewExpanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textDim} />
            </Pressable>
          )}
        </>
      )}
      <View style={styles.socialActions}>
        <Pressable style={styles.socialActionIcon} onPress={() => toggleLikeMutation.mutate({ reviewId: review.id })} accessibilityRole="button" accessibilityLabel={likedByMe ? 'إلغاء الإعجاب' : 'إعجاب'}>
          <Ionicons name={likedByMe ? 'heart' : 'heart-outline'} size={21} color={likedByMe ? colors.accent : colors.textDim} />
          {likeCount > 0 && <Text style={[styles.socialActionCount, likedByMe && styles.socialActionCountActive]}>{likeCount}</Text>}
        </Pressable>
        <Pressable style={styles.socialActionIcon} onPress={() => setCommentOpen((current) => !current)} accessibilityRole="button" accessibilityLabel={`التعليقات ${commentCount}`}>
          <Ionicons name="chatbubble-outline" size={20} color={colors.textDim} />
        </Pressable>
        <Pressable style={styles.socialActionIcon} onPress={toggleSavedWork} accessibilityRole="button" accessibilityLabel={savedByMe ? 'إزالة العمل من المحفوظات' : 'حفظ العمل'}>
          <Ionicons name={savedByMe ? 'bookmark' : 'bookmark-outline'} size={20} color={savedByMe ? colors.accent : colors.textDim} />
          {listAddCount > 0 && <Text style={[styles.socialActionCount, savedByMe && styles.socialActionCountActive]}>{listAddCount}</Text>}
        </Pressable>
      </View>
      {commentOpen && (commentsQuery.data ?? []).slice(0, 2).map((item) => (
        <View key={item.comment.id} style={styles.commentRow}>
          <Text style={styles.commentAuthor}>{item.name ?? item.username ?? 'مستخدم'}</Text>
          <Text style={styles.commentBody}>{item.comment.text}</Text>
        </View>
      ))}
      {commentOpen && (
        <View style={styles.commentComposer}>
          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder="اكتب تعليقًا…"
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            style={styles.commentInput}
            returnKeyType="send"
            onSubmitEditing={submitComment}
          />
          <Pressable style={styles.commentSend} onPress={submitComment} accessibilityRole="button" accessibilityLabel="إرسال التعليق">
            <Ionicons name="arrow-up" size={16} color={colors.bg} />
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
}

function FeedStatusCard({
  row,
  index,
  onOpenDetail,
}: {
  row: FeedStatusRow;
  index: number;
  onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void;
}) {
  const navigation = useNavigation<Nav>();
  const poster = catalogPosterUrl(row.mediaType, row.posterPath, 'w342');
  const isBook = row.mediaType === 'book';
  const action = row.status === 'watchlist'
    ? (isBook ? 'أضاف إلى أود قراءته' : 'أضاف إلى أود مشاهدته')
    : row.status === 'watching'
      ? (isBook ? 'بدأ قراءة' : 'بدأ مشاهدة')
      : (isBook ? 'أتم قراءة' : 'أتم مشاهدة');
  const createdAtMs = new Date(row.createdAt).getTime();

  return (
    <Animated.View
      style={styles.socialCard}
      entering={index >= 3 ? FadeInDown.duration(240).withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] }) : undefined}
      exiting={index >= 3 ? FadeOutUp.duration(180) : undefined}
    >
      <View style={styles.socialCardHeader}>
        <Pressable onPress={() => navigation.navigate('UserProfile', { userId: String(row.userId) })} accessibilityRole="button" accessibilityLabel={`فتح الملف الشخصي لـ ${row.displayName ?? row.username ?? 'مستخدم'}`}>
          <View style={[styles.socialAvatar, { backgroundColor: colors.accent }]}>
            {resolveMediaUrl(row.avatarUrl) ? (
              <CompleteImage source={{ uri: resolveMediaUrl(row.avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
            ) : (
              <Text style={styles.socialAvatarText}>{(row.displayName ?? row.username ?? '?').slice(0, 1)}</Text>
            )}
          </View>
        </Pressable>
        <View style={styles.socialAuthorBlock}>
          <Pressable onPress={() => navigation.navigate('UserProfile', { userId: String(row.userId) })} accessibilityRole="link">
            <Text style={styles.socialAuthor}>{row.displayName ?? row.username ?? 'مستخدم'}</Text>
          </Pressable>
          <Text style={styles.socialHandle}>{action} · {formatSocialTime(createdAtMs)}</Text>
        </View>
        <Ionicons name={row.status === 'watchlist' ? 'bookmark-outline' : row.status === 'watching' ? 'time-outline' : 'checkmark-circle-outline'} size={20} color={colors.accent} />
      </View>
      <Pressable
        style={styles.socialMediaRow}
        onPress={() => onOpenDetail({ mediaType: row.mediaType, mediaId: row.mediaId, title: row.title, posterPath: row.posterPath })}
      >
        {poster ? <CompleteImage source={{ uri: poster }} style={styles.socialPoster} contentFit="cover" /> : <View style={[styles.socialPoster, styles.socialPosterFallback]}><Ionicons name={isBook ? 'book-outline' : 'film-outline'} size={20} color={colors.textFaint} /></View>}
        <View style={styles.socialMediaInfo}>
          <Text style={styles.socialMediaTitle} numberOfLines={2}>{row.title}</Text>
          <Text style={styles.socialHandle}>{isBook ? 'كتاب' : row.mediaType === 'tv' ? 'مسلسل' : 'فيلم'}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function formatSocialTime(value: number) {
  const minutes = Math.max(1, Math.round((Date.now() - value) / 60000));
  if (minutes < 60) return minutes === 1 ? 'قبل دقيقة' : `قبل ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? 'قبل ساعة' : `قبل ${hours} ساعة`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'قبل يوم' : `قبل ${days} يوم`;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  brand: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800', letterSpacing: 0.3 },
  notificationBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  notificationBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 3,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
  notificationBadgeText: { color: colors.bg, fontSize: 9, lineHeight: 12, fontWeight: '800' },
  hero: {
    width: SCREEN_W - spacing.lg * 2,
    height: 224,
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    marginBottom: spacing.lg,
  },
  heroSkeleton: { width: SCREEN_W - spacing.lg * 2, height: 224, marginHorizontal: spacing.lg, marginBottom: spacing.lg, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, padding: spacing.lg },
  heroContent: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg },
  trendingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(10,13,18,0.6)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginBottom: spacing.sm,
  },
  trendingTagText: { color: colors.accent2, fontSize: 11, fontWeight: '700' },
  heroTitle: { color: colors.text, fontSize: 21, lineHeight: 27, fontWeight: '800', letterSpacing: 0.1 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.xs },
  heroMetaText: { color: colors.textDim, fontSize: fontSizes.sm, fontWeight: '600' },
  heroDot: { color: colors.textFaint },
  categoryRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  categoryPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  categoryText: { color: colors.textDim, fontSize: fontSizes.sm, fontWeight: '700' },
  categoryTextActive: { color: '#04120C' },
  genreScroll: { marginBottom: spacing.lg },
  genreChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  genreChipText: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '600' },
  socialSection: { marginTop: spacing.sm, marginBottom: spacing.lg },
  reviewsList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  socialMoreButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  socialMoreText: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  socialEmpty: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  socialEmptyTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800', marginTop: spacing.sm },
  socialEmptyText: { color: colors.textDim, fontSize: fontSizes.xs, textAlign: 'center', marginTop: 4 },
  socialCard: { width: '100%', alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 0, padding: spacing.md, marginBottom: 0 },
  socialCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  socialAvatar: { width: 38, height: 38, borderRadius: 19, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  socialAvatarText: { color: colors.bg, fontSize: fontSizes.md, fontWeight: '800' },
  socialAuthorBlock: { flex: 1 },
  socialAuthor: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  socialHandle: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  socialMediaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  socialPoster: { width: 54, height: 80, borderRadius: radius.md, backgroundColor: colors.surfaceHigh },
  socialPosterFallback: { alignItems: 'center', justifyContent: 'center' },
  socialMediaInfo: { flex: 1 },
  socialMediaTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  socialMediaHint: { color: colors.accent, fontSize: 11, marginTop: 4, fontWeight: '700' },
  socialReviewText: { color: colors.textDim, fontSize: fontSizes.md, lineHeight: 21, marginTop: spacing.md, textAlign: 'right' },
  socialReadMore: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, paddingTop: 2 },
  socialReadMoreText: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '700' },
  socialActions: { width: '72%', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'transparent', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, borderRadius: 0, marginTop: spacing.sm, paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, minHeight: 34 },
  socialActionIcon: { minWidth: 42, height: 32, flexDirection: 'row', gap: 5, flexGrow: 0, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  socialActionCount: { color: colors.textDim, fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  socialActionCountActive: { color: colors.accent },
  commentRow: { flexDirection: 'row', gap: 5, marginTop: spacing.xs, backgroundColor: colors.surfaceHigh, borderRadius: radius.sm, padding: spacing.sm },
  commentAuthor: { color: colors.text, fontSize: 11, fontWeight: '800' },
  commentBody: { color: colors.textDim, flex: 1, fontSize: 11, lineHeight: 16 },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  commentInput: { flex: 1, minHeight: 38, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, fontSize: fontSizes.sm },
  commentSend: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
