import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  RefreshControl,
  Pressable,
  Dimensions,
  TextInput,
  Share,
} from 'react-native';
import CompleteImage from '../components/CompleteImage';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SectionRow from '../components/SectionRow';
import BookCard from '../components/BookCard';
import { Skeleton } from '../components/Skeleton';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import {
  fetchTrendingAll,
  fetchMovieList,
  fetchTVList,
  fetchAnime,
  backdropUrl,
} from '../lib/tmdb';
import { NormalizedItem, ReviewMediaType } from '../types/tmdb';
import { catalogPosterUrl, openCatalogItem } from '../lib/catalog-navigation';
import { useAuth } from '../hooks/use-auth';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, spacing, radius } from '../lib/theme';
import { resolveMediaUrl } from '../lib/media-url';
import { BookSummary } from '../types/books';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
const { width: SCREEN_W } = Dimensions.get('window');
const CARD_WIDTH = Math.max(76, (SCREEN_W - spacing.lg * 2 - spacing.md * 3) / 4);

interface SectionData {
  key: string;
  title: string;
  subtitle?: string;
  data: NormalizedItem[];
  loading: boolean;
  seeAll: () => void;
}

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const hardcoverTrendingQuery = trpc.books.trending.useQuery({ limit: 100 }, { retry: 1 });
  const [refreshing, setRefreshing] = useState(false);
  const [trending, setTrending] = useState<NormalizedItem[]>([]);
  const [moviePopular, setMoviePopular] = useState<NormalizedItem[]>([]);
  const [tvPopular, setTvPopular] = useState<NormalizedItem[]>([]);
  const [animeTv, setAnimeTv] = useState<NormalizedItem[]>([]);
  const [animeMovie, setAnimeMovie] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        fetchTrendingAll(1),
        fetchMovieList('popular', 1),
        fetchAnime('movie', 1),
        fetchTVList('popular', 1),
        fetchAnime('tv', 1),
      ]);
      const setters: ((items: NormalizedItem[]) => void)[] = [
        setTrending, setMoviePopular, setAnimeMovie, setTvPopular, setAnimeTv,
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
    void hardcoverTrendingQuery.refetch();
  };

  const openDetail = (item: NormalizedItem) => {
    navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });
  };

  const hero = trending[0];

  const sections: SectionData[] = useMemo(
    () => [
      {
        key: 'movie_popular',
        title: 'الأفلام الرائجة',
        data: [...moviePopular, ...animeMovie],
        loading,
        seeAll: () => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'movieList', list: 'popular' } }),
      },
      {
        key: 'tv_popular',
        title: 'المسلسلات الرائجة',
        data: [...tvPopular, ...animeTv],
        loading,
        seeAll: () => navigation.navigate('CategoryList', { title: 'المسلسلات الرائجة', feed: { kind: 'tvList', list: 'popular' } }),
      },
    ],
    [moviePopular, animeMovie, tvPopular, animeTv, loading]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>Blinkr</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable style={styles.searchBtn} onPress={() => navigation.navigate('Notifications')} accessibilityRole="button" accessibilityLabel="الإشعارات">
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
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

        <SocialReviewFeed onOpenDetail={(review) => openCatalogItem(navigation, review)} enabled={Boolean(user)} />

        {!hardcoverTrendingQuery.isError && (hardcoverTrendingQuery.isLoading || ((hardcoverTrendingQuery.data ?? []) as BookSummary[]).some((book) => Boolean(book.coverUrl))) ? <View style={styles.bookSection}>
          <View style={styles.bookSectionHeader}>
            <View><Text style={styles.bookSectionTitle}>الكتب الرائجة</Text></View>
            <Pressable onPress={() => navigation.navigate('Search', { booksTrending: true })} accessibilityRole="button"><Text style={styles.bookSectionMore}>الكل</Text></Pressable>
          </View>
          {hardcoverTrendingQuery.isLoading ? <View style={styles.bookLoading}>{[0,1,2,3].map((item) => <View key={item} style={{ width: 92, gap: 6 }}><Skeleton height={136} radiusValue={radius.md} /><Skeleton height={9} /><Skeleton width="58%" height={8} /></View>)}</View> : <FlatList
            data={((hardcoverTrendingQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl))}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={(book) => `hardcover-${book.workId}`}
            contentContainerStyle={styles.bookList}
            ListEmptyComponent={<View style={styles.bookLoading}><Text style={styles.bookLoadingText}>لا توجد كتب رائجة بأغلفة متاحة حاليًا.</Text></View>}
            renderItem={({ item }) => <BookCard book={item} width={CARD_WIDTH} onPress={() => navigation.navigate('BookDetail', { workId: item.workId, book: item })} />}
          />}
        </View> : null}

        {error ? <ApiErrorState message={error} onRetry={load} /> : null}
        {sections.map((s) => (
          <SectionRow
            key={s.key}
            title={s.title}
            data={s.data}
            loading={s.loading}
            onSeeAll={s.seeAll}
            onItemPress={openDetail}
          />
        ))}

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

type FeedRow = {
  review: { id: number; userId: number; mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null; rating: number; review: string; createdAt: string | Date };
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  listAddCount: number;
};

function SocialReviewFeed({ onOpenDetail, enabled }: { onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void; enabled: boolean }) {
  const feedQuery = trpc.social.feed.useQuery(undefined, { enabled });
  const rows = (feedQuery.data ?? []) as FeedRow[];
  if (feedQuery.isError) return null;

  return (
    <View style={styles.socialSection}>
      <View style={styles.socialSectionHeader}>
        <View>
          <Text style={styles.socialTitle}>من تتابعهم</Text>
          <Text style={styles.socialSubtitle}>أحدث آراء دائرتك</Text>
        </View>
        <Ionicons name="people-outline" size={19} color={colors.accent} />
      </View>
      {feedQuery.isLoading ? (
        <View style={{ flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm }}>
          {[0, 1, 2].map((item) => <View key={item} style={{ width: 250, padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}><Skeleton width={36} height={36} radiusValue={18} /><View style={{ flex: 1, gap: 5 }}><Skeleton width="48%" height={10} /><Skeleton width="30%" height={8} /></View></View>
            <Skeleton width="68%" height={12} /><Skeleton height={10} /><Skeleton width="82%" height={10} />
          </View>)}
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.socialEmpty}>
          <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.textFaint} />
          <Text style={styles.socialEmptyTitle}>لا توجد مراجعات جديدة بعد</Text>
          <Text style={styles.socialEmptyText}>تابع أشخاصًا آخرين لتظهر آراؤهم هنا.</Text>
        </View>
      ) : (
        <FlatList
          horizontal
          data={rows}
          keyExtractor={(row) => String(row.review.id)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.reviewsList}
          snapToAlignment="start"
          decelerationRate="fast"
          renderItem={({ item: row, index }) => (
            <FeedReviewCard
              row={row}
              index={index}
              onOpenDetail={onOpenDetail}
              onChanged={() => feedQuery.refetch()}
            />
          )}
        />
      )}
    </View>
  );
}

function FeedReviewCard({
  row,
  index,
  onOpenDetail,
  onChanged,
}: {
  row: FeedRow;
  index: number;
  onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void;
  onChanged: () => void;
}) {
  const { review, username, displayName, avatarUrl, likeCount, commentCount, likedByMe, listAddCount } = row;
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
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

  const poster = catalogPosterUrl(review.mediaType, review.posterPath, 'w342');
  const createdAtMs = new Date(review.createdAt).getTime();
  const openReviewMenu = () => Alert.alert('خيارات المراجعة', 'اختر إجراءً', [
    { text: 'إبلاغ', onPress: () => reportMutation.mutate({ targetType: 'review', targetId: review.id, reason: 'other' }) },
    { text: 'إلغاء', style: 'cancel' },
  ]);

  return (
    <Animated.View
      style={styles.socialCard}
      entering={index >= 3 ? FadeInDown.duration(240).withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] }) : undefined}
      exiting={index >= 3 ? FadeOutUp.duration(180) : undefined}
    >
      <View style={styles.socialCardHeader}>
        <View style={[styles.socialAvatar, { backgroundColor: colors.accent }]}>
          {resolveMediaUrl(avatarUrl) ? (
            <CompleteImage source={{ uri: resolveMediaUrl(avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
          ) : (
            <Text style={styles.socialAvatarText}>{(displayName ?? username ?? '?').slice(0, 1)}</Text>
          )}
        </View>
        <View style={styles.socialAuthorBlock}>
          <Text style={styles.socialAuthor}>{displayName ?? username ?? 'مستخدم'}</Text>
          <Text style={styles.socialHandle}>{formatSocialTime(createdAtMs)}</Text>
        </View>
        <Pressable onPress={openReviewMenu} accessibilityLabel="خيارات المراجعة"><Ionicons name="ellipsis-vertical" size={20} color={colors.textDim} /></Pressable>
      </View>
      <Pressable style={styles.socialMediaRow} onPress={() => onOpenDetail({ mediaType: review.mediaType, mediaId: review.mediaId, title: review.title, posterPath: review.posterPath })}>
        {poster ? <CompleteImage source={{ uri: poster }} style={styles.socialPoster} contentFit="cover" /> : <View style={[styles.socialPoster, styles.socialPosterFallback]}><Ionicons name={review.mediaType === 'book' ? 'book-outline' : 'film-outline'} size={20} color={colors.textFaint} /></View>}
        <View style={styles.socialMediaInfo}><Text style={styles.socialMediaTitle} numberOfLines={2}>{review.title}</Text></View>
      </Pressable>
      <Text style={styles.socialReviewText}>{review.review}</Text>
      <View style={styles.socialActions}>
        <Pressable style={styles.socialActionIcon} onPress={() => toggleLikeMutation.mutate({ reviewId: review.id })} accessibilityRole="button" accessibilityLabel={likedByMe ? 'إلغاء الإعجاب' : 'إعجاب'}>
          <Ionicons name={likedByMe ? 'heart' : 'heart-outline'} size={23} color={likedByMe ? colors.accent : colors.textDim} />
        </Pressable>
        <Pressable style={styles.socialActionIcon} onPress={() => setCommentOpen((current) => !current)} accessibilityRole="button" accessibilityLabel="التعليقات">
          <Ionicons name="chatbubble-outline" size={22} color={colors.textDim} />
        </Pressable>
        <Pressable style={styles.socialActionIcon} onPress={() => Alert.alert('إعادة النشر', 'إعادة نشر المراجعات غير متاحة حالياً.')} accessibilityRole="button" accessibilityLabel="إعادة النشر">
          <Ionicons name="repeat" size={23} color={colors.accent} />
        </Pressable>
        <View style={styles.socialActionIcon} accessibilityLabel={`أضيف إلى قوائم ${listAddCount} مستخدمين`}>
          <Ionicons name="bookmark-outline" size={22} color={colors.textDim} />
        </View>
        <Pressable style={styles.socialActionIcon} onPress={() => Share.share({ message: review.review ? `${review.title}\n\n${review.review}` : review.title })} accessibilityRole="button" accessibilityLabel="مشاركة">
          <Ionicons name="paper-plane-outline" size={22} color={colors.textDim} />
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
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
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
  socialSection: { marginBottom: spacing.lg },
  reviewsList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  socialSectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  socialTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800' },
  socialSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 2 },
  socialMoreButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  socialMoreText: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  socialEmpty: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  socialEmptyTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800', marginTop: spacing.sm },
  socialEmptyText: { color: colors.textDim, fontSize: fontSizes.xs, textAlign: 'center', marginTop: 4 },
  socialCard: { width: SCREEN_W - spacing.lg * 2, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginBottom: 0 },
  socialCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  socialAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  socialAvatarText: { color: colors.bg, fontSize: fontSizes.md, fontWeight: '800' },
  socialAuthorBlock: { flex: 1 },
  socialAuthor: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  socialHandle: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  socialMediaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  socialPoster: { width: 46, height: 68, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  socialPosterFallback: { alignItems: 'center', justifyContent: 'center' },
  socialMediaInfo: { flex: 1 },
  socialMediaTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  socialMediaHint: { color: colors.accent, fontSize: 11, marginTop: 4, fontWeight: '700' },
  socialReviewText: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 20, marginTop: spacing.md },
  socialActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#171B24', borderRadius: radius.pill, marginTop: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 0, height: 46, minHeight: 46 },
  socialActionIcon: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 42 },
  commentRow: { flexDirection: 'row', gap: 5, marginTop: spacing.xs, backgroundColor: colors.surfaceHigh, borderRadius: radius.sm, padding: spacing.sm },
  commentAuthor: { color: colors.text, fontSize: 11, fontWeight: '800' },
  commentBody: { color: colors.textDim, flex: 1, fontSize: 11, lineHeight: 16 },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  commentInput: { flex: 1, minHeight: 38, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, fontSize: fontSizes.sm },
  commentSend: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  bookSection: { marginBottom: spacing.lg },
  bookSectionHeader: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bookSectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  bookSectionSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 3 },
  bookSectionMore: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800' },
  bookList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  bookLoading: { minHeight: 180, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: spacing.lg, gap: spacing.sm },
  bookLoadingText: { color: colors.textFaint, fontSize: fontSizes.sm },
  bookError: { marginHorizontal: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  bookErrorText: { color: colors.accent, fontSize: fontSizes.sm },
});
