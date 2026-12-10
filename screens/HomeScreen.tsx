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
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Path } from 'react-native-svg';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SectionRow from '../components/SectionRow';
import SectionHeader from '../components/SectionHeader';
import { HeroSkeleton, PosterSkeletonRow, ReviewsSkeleton } from '../components/Skeleton';
import BookCard from '../components/BookCard';
import ComicCard from '../components/ComicCard';
import FiveStarRating from '../components/FiveStarRating';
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
import { ComicSummary } from '../types/comics';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { readPersistentCache, writePersistentCache } from '../lib/persistent-cache';

type Nav = NativeStackNavigationProp<ContentStackParamList>;

const { width: SCREEN_W } = Dimensions.get('window');

function catalogKey(value: string): string {
  return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and').replace(/[^a-z0-9\s]/g, ' ').replace(/\b(season|series|volume|vol|part|episode|issue)\s*\d*\b/g, ' ')
    .replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim();
}

function diversifyMedia(items: NormalizedItem[]): NormalizedItem[] {
  const seen = new Set<string>();
  const familyCounts = new Map<string, number>();
  const result: NormalizedItem[] = [];
  const ranked = [...items].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0) || b.voteCount - a.voteCount);
  for (const item of ranked) {
    const titleKey = catalogKey(item.title);
    const uniqueKey = `${item.mediaType}:${item.id}`;
    if (seen.has(uniqueKey)) continue;
    const familyKey = `${item.mediaType}:${titleKey}`;
    const familyCount = familyCounts.get(familyKey) ?? 0;
    if (titleKey && familyCount >= 2) continue;
    seen.add(uniqueKey);
    familyCounts.set(familyKey, familyCount + 1);
    result.push(item);
  }
  return result;
}

function mergeRankedCatalogs<T>(...lists: T[][]): T[] {
  const entries = lists.flatMap((list, sourceIndex) => list.map((item, rank) => ({
    item,
    sourceIndex,
    rank: (rank + 1) / Math.max(1, list.length),
  })));
  return entries.sort((a, b) => a.rank - b.rank || a.sourceIndex - b.sourceIndex).map((entry) => entry.item);
}

type BookComicEntry =
  | { kind: 'book'; item: BookSummary; rankScore?: number }
  | { kind: 'comic'; item: ComicSummary; rankScore?: number };

function diversifyBooksAndComics(items: BookComicEntry[]): BookComicEntry[] {
  const authorCounts = new Map<string, number>();
  const seriesCounts = new Map<string, number>();
  const seen = new Set<string>();
  return items.filter((entry) => {
    const isBook = entry.kind === 'book';
    const item = entry.item;
    const id = isBook ? `book:${(item as BookSummary).workId}` : `comic:${(item as ComicSummary).id}`;
    if (seen.has(id)) return false;
    seen.add(id);
    const creator = isBook
      ? (item as BookSummary).authorNames[0]
      : (item as ComicSummary).creators[0];
    const creatorKey = creator ? catalogKey(creator) : id;
    const seriesName = isBook
      ? catalogKey((item as BookSummary).title)
      : catalogKey((item as ComicSummary).volumeName || (item as ComicSummary).title);
    const creatorCount = authorCounts.get(creatorKey) ?? 0;
    const seriesCount = seriesCounts.get(seriesName) ?? 0;
    if (creator && creatorCount >= 2) return false;
    if (seriesName && seriesCount >= 2) return false;
    if (creator) authorCounts.set(creatorKey, creatorCount + 1);
    if (seriesName) seriesCounts.set(seriesName, seriesCount + 1);
    return true;
  });
}

export default function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const bookTrendingQuery = trpc.books.trending.useQuery({ limit: 20 }, { retry: 1, staleTime: 10 * 60 * 1000 });
  const comicTrendingQuery = trpc.comics.trending.useQuery({ limit: 20 }, { retry: 1, staleTime: 10 * 60 * 1000 });
  const [refreshing, setRefreshing] = useState(false);
  const [feedRefreshToken, setFeedRefreshToken] = useState(0);
  const [cachedTrending, setCachedTrending] = useState<NormalizedItem[]>([]);
  const [cachedBooks, setCachedBooks] = useState<BookSummary[]>([]);
  const [cachedComics, setCachedComics] = useState<ComicSummary[]>([]);
  const [trending, setTrending] = useState<NormalizedItem[]>([]);
  const [moviePopular, setMoviePopular] = useState<NormalizedItem[]>([]);
  const [tvPopular, setTvPopular] = useState<NormalizedItem[]>([]);
  const [animeTv, setAnimeTv] = useState<NormalizedItem[]>([]);
  const [animeMovie, setAnimeMovie] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([
      readPersistentCache<NormalizedItem[]>('home:trending').then((value) => { if (value?.length) setCachedTrending(value); }),
      readPersistentCache<BookSummary[]>('home:books').then((value) => { if (value?.length) setCachedBooks(value); }),
      readPersistentCache<ComicSummary[]>('home:comics').then((value) => { if (value?.length) setCachedComics(value); }),
    ]);
  }, []);

  useEffect(() => { if (trending.length) void writePersistentCache('home:trending', trending); }, [trending]);
  useEffect(() => {
    if (bookTrendingQuery.data?.length) {
      const books = bookTrendingQuery.data as BookSummary[];
      setCachedBooks(books);
      void writePersistentCache('home:books', books);
    }
  }, [bookTrendingQuery.data]);
  useEffect(() => {
    if (comicTrendingQuery.data?.length) {
      const comics = comicTrendingQuery.data as ComicSummary[];
      setCachedComics(comics);
      void writePersistentCache('home:comics', comics);
    }
  }, [comicTrendingQuery.data]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const applyBatch = (results: PromiseSettledResult<{ results: NormalizedItem[] }>[], setters: ((items: NormalizedItem[]) => void)[]) => {
      let failures = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') setters[index](result.value.results);
        else failures += 1;
      });
      return failures;
    };
    try {
      // Render the first two catalog rows as soon as their essential data arrives.
      const primary = await Promise.allSettled([
        fetchMovieList('popular', 1),
        fetchTVList('popular', 1),
        fetchTrendingAll(1),
      ]);
      const primaryFailures = applyBatch(primary, [setMoviePopular, setTvPopular, (items) => setTrending(items)]);

      // Load anime alongside popular movies and series.
      const secondary = await Promise.allSettled([fetchAnime('tv', 1), fetchAnime('movie', 1)]);
      const secondaryFailures = applyBatch(secondary, [setAnimeTv, setAnimeMovie]);
      setLoading(false);
      setRefreshing(false);
      if (primaryFailures + secondaryFailures === 5) setError('تعذر تحميل العناوين الآن. اسحب الشاشة لإعادة المحاولة.');
      else if (primaryFailures + secondaryFailures > 0) setError('تعذر تحميل بعض الأقسام؛ ستبقى الأقسام المتاحة ظاهرة. اسحب الشاشة لإعادة المحاولة.');
    } catch {
      setError('تعذر الاتصال بخدمة العناوين الآن.');
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The web pull gesture refreshes active React Query data globally.
  // Home also has TMDB feeds loaded outside React Query, so refresh them here.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleWebPullRefresh = () => {
      void load();
      setFeedRefreshToken((value) => value + 1);
    };
    window.addEventListener('blinkr:pull-refresh', handleWebPullRefresh);
    return () => window.removeEventListener('blinkr:pull-refresh', handleWebPullRefresh);
  }, [load]);

  const onRefresh = () => {
    setRefreshing(true);
    load();
    void bookTrendingQuery.refetch();
    void comicTrendingQuery.refetch();
    setFeedRefreshToken((value) => value + 1);
  };

  const openDetail = (item: NormalizedItem) => {
    openCatalogItem(navigation, { mediaType: item.mediaType, mediaId: item.id, title: item.title, posterPath: item.posterPath, date: item.date, voteAverage: item.voteAverage });
  };

  const visibleTrending = trending.length ? trending : cachedTrending;
  const bookItems = ((bookTrendingQuery.data ?? cachedBooks) as BookSummary[]).filter((book) => Boolean(book.coverUrl));
  const comicItems = ((comicTrendingQuery.data ?? cachedComics) as ComicSummary[]).filter((comic) => Boolean(comic.coverUrl));
  const mixedBookComicItems = useMemo(() => {
    const maxBookSignal = Math.max(1, ...bookItems.map((item) => Math.log1p(item.ratingsCount ?? 0)));
    const rankedBooks = bookItems.map((item, index) => ({
      kind: 'book' as const,
      item,
      rankScore: (index + 1) / Math.max(1, bookItems.length) - (Math.log1p(item.ratingsCount ?? 0) / maxBookSignal) * 0.08,
    }));
    const rankedComics = comicItems.map((item, index) => ({
      kind: 'comic' as const,
      item,
      rankScore: (index + 1) / Math.max(1, comicItems.length) - ((item.rating ?? 0) / 5) * 0.08,
    }));
    // Keep each source's trending order, use its popularity signals only to
    // resolve close ranks, then cap repeated authors and comic volumes.
    const ranked = [...rankedBooks, ...rankedComics].sort((a, b) => a.rankScore - b.rankScore);
    return diversifyBooksAndComics(ranked);
  }, [bookItems, comicItems]);
  const hero = visibleTrending.find((item) => item.mediaType === 'movie') ?? visibleTrending[0];
  const trendingTvItems = useMemo(() => {
    const merged = mergeRankedCatalogs(tvPopular, animeTv);
    return diversifyMedia(Array.from(new Map(merged.map((item) => [item.mediaType + '-' + item.id, item])).values()));
  }, [tvPopular, animeTv]);
  const trendingMovieItems = useMemo(() => {
    const merged = mergeRankedCatalogs(moviePopular, animeMovie);
    return diversifyMedia(Array.from(new Map(merged.map((item) => [item.mediaType + '-' + item.id, item])).values()));
  }, [moviePopular, animeMovie]);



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
            <Pressable style={styles.searchBtn} onPress={() => navigation.navigate('Search')} accessibilityRole="button" accessibilityLabel="البحث">
              <Ionicons name="search" size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>

        <View style={styles.heroSection}>
          {visibleTrending.length === 0 && loading ? (
            <HeroSkeleton />
          ) : hero ? (
            <Pressable style={styles.hero} onPress={() => openDetail(hero)} accessibilityRole="button" accessibilityLabel={`فتح ${hero.title}`}>
              <Image source={{ uri: backdropUrl(hero.backdropPath, 'w1280') ?? catalogPosterUrl(hero.mediaType, hero.posterPath, 'w500') ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <LinearGradient colors={['transparent', 'rgba(6,8,11,0.55)', colors.bg]} style={StyleSheet.absoluteFill} />
              <View style={styles.heroContent}>
                <View style={styles.trendingTag}><Ionicons name="flame" size={12} color={colors.accent2} /><Text style={styles.trendingTagText}>الرائج اليوم</Text></View>
                <Text style={styles.heroTitle} numberOfLines={2}>{hero.title}</Text>
                <View style={styles.heroMetaRow}><Text style={styles.heroMetaText}>{hero.date?.slice(0, 4)}</Text><Text style={styles.heroDot}>•</Text><Text style={styles.heroMetaText}>{hero.mediaType === 'movie' ? 'فيلم' : 'مسلسل'}</Text></View>
              </View>
            </Pressable>
          ) : null}
        </View>
        <SocialReviewFeed enabled={Boolean(user)} refreshToken={feedRefreshToken} onOpenDetail={(item) => openCatalogItem(navigation, { mediaType: item.mediaType, mediaId: item.mediaId, title: item.title, posterPath: item.posterPath })} />

        <View style={styles.bookSection}>
          <View style={styles.bookSectionHeader}>
            <View><Text style={styles.bookSectionTitle}>الكتب والكوميك الرائجة</Text></View>
            <Pressable onPress={() => navigation.navigate('Search', { booksTrending: true, comicsTrending: true })}><Text style={styles.bookSectionMore}>عرض الكل</Text></Pressable>
          </View>
          {bookTrendingQuery.isLoading && comicTrendingQuery.isLoading && mixedBookComicItems.length === 0 ? <PosterSkeletonRow count={4} />
            : bookTrendingQuery.isError && comicTrendingQuery.isError && mixedBookComicItems.length === 0 ? <Pressable onPress={() => { void bookTrendingQuery.refetch(); void comicTrendingQuery.refetch(); }} style={styles.bookError}><Text style={styles.bookErrorText}>تعذر تحميل الكتب والكوميك — اضغط لإعادة المحاولة.</Text></Pressable>
            : <FlatList
                data={mixedBookComicItems}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(entry) => entry.kind === 'book' ? `book-${entry.item.workId}` : `comic-${entry.item.id}`}
                contentContainerStyle={styles.bookList}
                ListEmptyComponent={<View style={styles.bookLoading}><Text style={styles.bookLoadingText}>لا توجد عناوين رائجة بأغلفة متاحة حاليًا.</Text></View>}
                renderItem={({ item }) => item.kind === 'book'
                  ? <BookCard book={item.item} width={112} onPress={() => openCatalogItem(navigation, { mediaType: 'book', mediaId: item.item.workId, book: item.item, title: item.item.title, posterPath: item.item.coverUrl })} />
                  : <ComicCard comic={item.item} width={112} onPress={() => openCatalogItem(navigation, { mediaType: 'comic', mediaId: item.item.id, comic: item.item, title: item.item.title, posterPath: item.item.coverUrl })} />}
              />}
        </View>

        {error ? <ApiErrorState message={error} onRetry={load} /> : null}
        <SectionRow
          title="العروض التلفزيونية الرائجة"
          data={trendingTvItems}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'العروض التلفزيونية الرائجة', feed: { kind: 'seriesAndAnime' } })}
          onItemPress={openDetail}
        />
        <SectionRow
          title="الأفلام الرائجة"
          data={trendingMovieItems}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'moviesAndAnime' } })}
          onItemPress={openDetail}
        />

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
};

function SocialReviewFeed({ onOpenDetail, enabled, refreshToken }: { onOpenDetail: (review: { mediaType: ReviewMediaType; mediaId: number; title: string; posterPath: string | null }) => void; enabled: boolean; refreshToken: number }) {
  const feedQuery = trpc.social.feed.useQuery(undefined, { enabled, retry: 1, staleTime: 60 * 1000 });
  useEffect(() => { if (refreshToken > 0) void feedQuery.refetch(); }, [refreshToken, feedQuery.refetch]);
  const rows = (feedQuery.data ?? []) as FeedRow[];

  return (
    <View style={styles.socialSection}>
      <SectionHeader title="مراجعات المتابعين" subtitle="آخر ما نشره الأشخاص الذين تتابعهم" />
      {!enabled ? (
        <View style={styles.socialEmpty}><Ionicons name="people-outline" size={24} color={colors.textFaint} /><Text style={styles.socialEmptyTitle}>سجّل الدخول لمتابعة المراجعات</Text><Text style={styles.socialEmptyText}>ستظهر هنا مراجعات الأشخاص الذين تتابعهم.</Text></View>
      ) : feedQuery.isLoading ? (
        <ReviewsSkeleton />
      ) : feedQuery.isError ? (
        <ApiErrorState message="تعذر تحميل مراجعات المتابعين." onRetry={() => feedQuery.refetch()} />
      ) : rows.length === 0 ? (
        <View style={styles.socialEmpty}>
          <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.textFaint} />
          <Text style={styles.socialEmptyTitle}>لا توجد مراجعات جديدة بعد</Text>
          <Text style={styles.socialEmptyText}>عندما ينشر من تتابعهم مراجعة ستظهر هنا.</Text>
        </View>
      ) : (
        <FlatList
          horizontal
          data={rows}
          keyExtractor={(row) => String(row.review.id)}
          renderItem={({ item, index }) => (
            <FeedReviewCard
              row={item}
              index={index}
              onOpenDetail={onOpenDetail}
              onChanged={() => feedQuery.refetch()}
            />
          )}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.socialCarouselContent}
          snapToInterval={SCREEN_W - spacing.lg}
          decelerationRate="fast"
          disableIntervalMomentum
          getItemLayout={(_, index) => ({ length: SCREEN_W - spacing.lg, offset: (SCREEN_W - spacing.lg) * index, index })}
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
  const { review, username, displayName, avatarUrl, likeCount, commentCount, likedByMe } = row;
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTarget, setReplyTarget] = useState<{ id: number; name: string } | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const commentsQuery = trpc.social.comments.useQuery({ reviewId: review.id }, { enabled: commentOpen });
  const toggleLikeMutation = trpc.social.toggleLike.useMutation({ onSuccess: onChanged });
  const addCommentMutation = trpc.social.addComment.useMutation({
    onSuccess: () => { setCommentText(''); setReplyTarget(null); commentsQuery.refetch(); onChanged(); },
  });
  const updateCommentMutation = trpc.social.updateComment.useMutation({
    onSuccess: () => { setEditingCommentId(null); setEditingCommentText(''); void commentsQuery.refetch(); },
  });
  const deleteCommentMutation = trpc.social.deleteComment.useMutation({
    onSuccess: () => { void commentsQuery.refetch(); onChanged(); },
  });
  const reportMutation = trpc.social.report.useMutation({ onSuccess: () => Alert.alert('تم إرسال البلاغ', 'شكرًا، سيراجع فريق Blinkr البلاغ.') });
  const deleteReviewMutation = trpc.reviews.delete.useMutation({ onSuccess: onChanged });

  const submitComment = () => {
    if (!commentText.trim()) return;
    addCommentMutation.mutate({ reviewId: review.id, text: commentText.trim(), ...(replyTarget ? { parentCommentId: replyTarget.id } : {}) });
  };

  const poster = catalogPosterUrl(review.mediaType, review.posterPath, 'w342');
  const createdAtMs = new Date(review.createdAt).getTime();
  const openReviewMenu = () => Alert.alert('خيارات المراجعة', 'اختر إجراءً', [
    ...(review.userId === user?.id ? [
      { text: 'تعديل المراجعة', onPress: () => navigation.navigate('ReviewModal', { mediaType: review.mediaType, mediaId: review.mediaId, ...(review.mediaType === 'book' ? { mediaSource: 'hardcover' as const } : {}), title: review.title, posterPath: review.posterPath }) },
      { text: 'حذف المراجعة', style: 'destructive' as const, onPress: () => Alert.alert('حذف المراجعة؟', 'سيتم حذف المراجعة نهائيًا.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'حذف', style: 'destructive', onPress: () => deleteReviewMutation.mutate({ mediaType: review.mediaType, mediaId: review.mediaId, ...(review.mediaType === 'book' ? { mediaSource: 'hardcover' as const } : {}) }) }]) },
    ] : [{ text: 'إبلاغ', onPress: () => reportMutation.mutate({ targetType: 'review', targetId: review.id, reason: 'other' }) }]),
    { text: 'إلغاء', style: 'cancel' },
  ]);
  const openCommentMenu = (item: any) => {
    if (item.comment.userId === user?.id) {
      Alert.alert('خيارات التعليق', 'اختر إجراءً', [
        { text: 'تعديل التعليق', onPress: () => { setEditingCommentId(item.comment.id); setEditingCommentText(item.comment.text); } },
        { text: 'حذف التعليق', style: 'destructive', onPress: () => Alert.alert('حذف التعليق', 'هل تريد حذف هذا التعليق؟', [
          { text: 'إلغاء', style: 'cancel' },
          { text: 'حذف', style: 'destructive', onPress: () => deleteCommentMutation.mutate({ commentId: item.comment.id }) },
        ]) },
        { text: 'إلغاء', style: 'cancel' },
      ]);
    } else {
      Alert.alert('خيارات التعليق', 'اختر إجراءً', [
        { text: 'إبلاغ', onPress: () => reportMutation.mutate({ targetType: 'comment', targetId: item.comment.id, reason: 'other' }) },
        { text: 'إلغاء', style: 'cancel' },
      ]);
    }
  };

  return (
    <Animated.View
      style={styles.socialCard}
      entering={index >= 3 ? FadeInDown.duration(240).withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] }) : undefined}
      exiting={index >= 3 ? FadeOutUp.duration(180) : undefined}
    >
      <View style={styles.socialCardHeader}>
        <View style={[styles.socialAvatar, { backgroundColor: colors.accent }]}>
          {resolveMediaUrl(avatarUrl) ? (
            <Image source={{ uri: resolveMediaUrl(avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
          ) : (
            <Text style={styles.socialAvatarText}>{(displayName ?? username ?? '?').slice(0, 1)}</Text>
          )}
        </View>
        <View style={styles.socialAuthorBlock}>
          <Text style={styles.socialAuthor}>{displayName || username || 'مستخدم'}</Text>
          <Text style={styles.socialHandle}>{username ? `@${username}` : 'مراجعة جديدة'}</Text>
        </View>
        <Pressable onPress={openReviewMenu} accessibilityLabel="خيارات المراجعة"><Ionicons name="ellipsis-vertical" size={20} color={colors.textDim} /></Pressable>
      </View>
      <Pressable style={styles.socialMediaRow} onPress={() => onOpenDetail({ mediaType: review.mediaType, mediaId: review.mediaId, title: review.title, posterPath: review.posterPath })}>
        {poster ? <Image source={{ uri: poster }} style={styles.socialPoster} contentFit="cover" /> : <View style={[styles.socialPoster, styles.socialPosterFallback]}><Ionicons name={review.mediaType === 'book' ? 'book-outline' : 'film-outline'} size={20} color={colors.textFaint} /></View>}
        <View style={styles.socialMediaInfo}>
          <Text style={styles.socialMediaTitle} numberOfLines={2}>{review.title}</Text>
          <FiveStarRating rating={review.rating} size={12} showValue />
          <Text style={styles.socialMediaMeta}>{formatSocialTime(createdAtMs)}</Text>
        </View>
      </Pressable>
      <Text style={styles.socialReviewText}>{review.review}</Text>
      <View style={styles.socialActions}>
        <Pressable style={styles.socialAction} onPress={() => toggleLikeMutation.mutate({ reviewId: review.id })} accessibilityRole="button" accessibilityLabel={likedByMe ? 'إلغاء التفاعل مع المراجعة' : 'التفاعل مع المراجعة'}>
          <Ionicons name={likedByMe ? 'heart' : 'heart-outline'} size={20} color={likedByMe ? colors.accent : colors.textDim} />
          <Text style={[styles.socialActionText, likedByMe && { color: colors.accent }]}>{likeCount}</Text>
        </Pressable>
        <Pressable style={styles.socialAction} onPress={() => setCommentOpen((current) => !current)} accessibilityRole="button" accessibilityLabel="التعليق على المراجعة">
          <Ionicons name="chatbubble-outline" size={19} color={colors.textDim} />
          <Text style={styles.socialActionText}>{commentCount}</Text>
        </Pressable>
      </View>
      {commentOpen && (commentsQuery.data ?? []).filter((item) => !item.comment.parentCommentId).map((item) => {
        const authorName = 'مستخدم';
        const replies = (commentsQuery.data ?? []).filter((reply) => reply.comment.parentCommentId === item.comment.id);
        const renderCommentBody = (comment: any) => editingCommentId === comment.comment.id ? (
          <View>
            <TextInput value={editingCommentText} onChangeText={setEditingCommentText} style={styles.commentEditInput} multiline maxLength={1000} textAlign="right" />
            <View style={styles.commentInlineActions}>
              <Pressable onPress={() => { setEditingCommentId(null); setEditingCommentText(''); }}><Text style={styles.replyAction}>إلغاء</Text></Pressable>
              <Pressable disabled={!editingCommentText.trim() || updateCommentMutation.isPending} onPress={() => updateCommentMutation.mutate({ commentId: comment.comment.id, text: editingCommentText.trim() })}><Text style={styles.replyAction}>{updateCommentMutation.isPending ? 'جارٍ الحفظ…' : 'حفظ'}</Text></Pressable>
            </View>
          </View>
        ) : <Text style={styles.commentBody}>{comment.comment.text}</Text>;
        return (
          <View key={item.comment.id} style={styles.commentThread}>
            <View style={styles.commentRow}>
              <View style={styles.commentAvatar}>
                {resolveMediaUrl(item.avatarUrl) ? <Image source={{ uri: resolveMediaUrl(item.avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" /> : <Text style={styles.commentAvatarText}>{authorName.slice(0, 1)}</Text>}
              </View>
              <View style={styles.commentContent}>
                <View style={styles.commentHeaderLine}>
                  <Text style={styles.commentAuthor}>{authorName}</Text>
                  <Pressable onPress={() => openCommentMenu(item)} hitSlop={8} accessibilityLabel="خيارات التعليق"><Ionicons name="ellipsis-horizontal" size={16} color={colors.textFaint} /></Pressable>
                </View>
                {renderCommentBody(item)}
                {editingCommentId !== item.comment.id ? <Pressable onPress={() => setReplyTarget({ id: item.comment.id, name: authorName })} accessibilityRole="button"><Text style={styles.replyAction}>رد</Text></Pressable> : null}
              </View>
            </View>
            {replies.map((reply: any) => {
              const replyName = 'مستخدم';
              return (
                <View key={reply.comment.id} style={styles.replyRow}>
                  <View style={styles.commentAvatarSmall}>
                    {resolveMediaUrl(reply.avatarUrl) ? <Image source={{ uri: resolveMediaUrl(reply.avatarUrl) }} style={StyleSheet.absoluteFillObject} contentFit="cover" /> : <Text style={styles.commentAvatarText}>{replyName.slice(0, 1)}</Text>}
                  </View>
                  <View style={styles.commentContent}>
                    <View style={styles.commentHeaderLine}>
                      <Text style={styles.commentAuthor}>{replyName}</Text>
                      <Pressable onPress={() => openCommentMenu(reply)} hitSlop={8} accessibilityLabel="خيارات الرد"><Ionicons name="ellipsis-horizontal" size={16} color={colors.textFaint} /></Pressable>
                    </View>
                    {renderCommentBody(reply)}
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
      {commentOpen && (
        <View style={styles.commentComposer}>
          {replyTarget && <View style={styles.replyingTo}><Text style={styles.replyingToText}>الرد على {replyTarget.name}</Text><Pressable onPress={() => setReplyTarget(null)}><Ionicons name="close-circle" size={17} color={colors.textDim} /></Pressable></View>}
          <TextInput
            value={commentText}
            onChangeText={setCommentText}            placeholder={replyTarget ? `اكتب ردًا على ${replyTarget.name}…` : "اكتب تعليقًا…"}
            placeholderTextColor={colors.textFaint}
            selectionColor={colors.accent}
            cursorColor={colors.accent}
            style={styles.commentInput}
            returnKeyType="send"
            onSubmitEditing={submitComment}
          />
          <Pressable style={styles.commentSend} onPress={submitComment} accessibilityRole="button" accessibilityLabel={replyTarget ? "إرسال الرد" : "إرسال التعليق"}>
            <Ionicons name="arrow-up" size={16} color={colors.bg} />
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
}

function OkayHandIcon({ active }: { active: boolean }) {
  const color = active ? colors.accent : colors.textFaint;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityLabel="رمز التفاعل">
      <Path d="M2.5 10.5h3.2v10H2.5zM8 20.5h8.2c1 0 1.8-.7 2-1.6l1.4-6.1c.3-1.2-.6-2.3-1.8-2.3h-5.1l.8-4.1c.2-1-.3-2-1.2-2.4L11.5 4 6.8 10.2c-.5.6-.8 1.3-.8 2.1v6.2c0 1.1.9 2 2 2z" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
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
  heroSection: { marginBottom: spacing.lg },
  heroLoading: { height: 220, marginHorizontal: spacing.lg, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, marginBottom: spacing.lg },
  hero: {
    width: SCREEN_W - spacing.lg * 2,
    height: 220,
    marginHorizontal: spacing.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    marginBottom: spacing.lg,
  },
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
  heroTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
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
  socialCarouselContent: { paddingHorizontal: spacing.lg },
  socialSectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  socialTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800' },
  socialSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 2 },
  socialMoreButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  socialMoreText: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  socialEmpty: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  socialEmptyTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800', marginTop: spacing.sm },
  socialEmptyText: { color: colors.textDim, fontSize: fontSizes.xs, textAlign: 'center', marginTop: 4 },
  socialCard: { width: SCREEN_W - spacing.lg * 2 - spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginRight: spacing.md, marginVertical: 2 },
  socialCardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  socialAvatar: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  socialAvatarText: { color: colors.bg, fontSize: fontSizes.md, fontWeight: '800' },
  socialAuthorBlock: { flex: 1 },
  socialAuthor: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  socialHandle: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  socialRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  socialRatingText: { color: colors.gold, fontSize: fontSizes.sm, fontWeight: '800' },
  socialMediaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  socialPoster: { width: 46, height: 68, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  socialPosterFallback: { alignItems: 'center', justifyContent: 'center' },
  socialMediaInfo: { flex: 1, alignItems: 'flex-start', gap: 5 },
  socialMediaMeta: { color: colors.textFaint, fontSize: 11, marginTop: 1 },
  socialMediaTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  socialMediaHint: { color: colors.accent, fontSize: 11, marginTop: 4, fontWeight: '700' },
  socialReviewText: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 20, marginTop: spacing.md },
  socialActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.md, paddingTop: spacing.sm },
  socialAction: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  socialActionText: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '700' },
  commentThread: { marginTop: spacing.xs },
  commentRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.xs, backgroundColor: colors.surfaceHigh, borderRadius: radius.md, padding: spacing.sm },
  replyRow: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.sm, marginTop: 5, marginRight: 34, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRightWidth: 2, borderRightColor: colors.border },
  commentAvatarSmall: { width: 24, height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  replyAction: { color: colors.accent, fontSize: 11, fontWeight: '800', marginTop: 5 },
  replyingTo: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, marginBottom: 4 },
  replyingToText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
  commentAvatar: { width: 30, height: 30, borderRadius: 15, overflow: 'hidden', backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  commentAvatarText: { color: colors.bg, fontSize: 12, fontWeight: '800' },
  commentContent: { flex: 1, gap: 3 },
  commentHeaderLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  commentEditInput: { minHeight: 54, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.sm, marginTop: spacing.xs, textAlignVertical: 'top' },
  commentInlineActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  commentAuthor: { color: colors.text, fontSize: 11, fontWeight: '800' },
  commentBody: { color: colors.textDim, fontSize: 11, lineHeight: 17 },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  commentInput: { flex: 1, minHeight: 38, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, fontSize: fontSizes.sm },
  commentSend: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  bookSection: { marginBottom: spacing.lg },
  bookSectionHeader: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bookSectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  bookSectionSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 3 },
  bookSectionMore: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800' },
  bookList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  bookLoading: { height: 180, alignItems: 'center', justifyContent: 'center' },
  bookLoadingText: { color: colors.textFaint, fontSize: fontSizes.sm },
  bookError: { marginHorizontal: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  bookErrorText: { color: colors.accent, fontSize: fontSizes.sm },
});
