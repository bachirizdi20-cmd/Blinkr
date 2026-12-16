import React, { useCallback, useEffect, useRef, useState } from 'react';
import AppRefreshControl from '../components/AppRefreshControl';
import { View, StyleSheet, ScrollView, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import PosterCard from '../components/PosterCard';
import { openCatalogItem } from '../lib/catalog-navigation';
import EmptyState from '../components/EmptyState';
import GeneralErrorState from '../components/GeneralErrorState';
import { ContentStackParamList } from '../navigation/types';
import { fetchFeedPage, readCachedFeedPage, FeedDescriptor } from '../lib/tmdb';
import { NormalizedItem } from '../types/tmdb';
import { colors, spacing } from '../lib/theme';
import { PosterGridSkeleton } from '../components/Skeleton';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'CategoryList'>;

const NUM_COLUMNS = 4;
const GUTTER = spacing.md;

export default function CategoryListScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = Math.max(0, (windowWidth - spacing.lg * 2 - GUTTER * (NUM_COLUMNS - 1)) / NUM_COLUMNS);
  // Depend on the descriptor's value, not its object identity. Navigation can
  // recreate params objects during renders; that must not restart the catalog load.
  const feed = route.params?.feed;
  const feedKey = feed ? JSON.stringify(feed) : '';
  const requestIdRef = useRef(0);

  const [items, setItems] = useState<NormalizedItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (pageToLoad: number, replace: boolean) => {
      const requestId = ++requestIdRef.current;
      try {
        if (!feedKey) throw new Error('بيانات هذا القسم غير مكتملة.');
        const descriptor = JSON.parse(feedKey) as FeedDescriptor;
        const data = await fetchFeedPage(descriptor, pageToLoad);
        const results = Array.isArray(data?.results)
          ? data.results.filter((item) => item && Number.isFinite(item.id) && (item.mediaType === 'movie' || item.mediaType === 'tv'))
          : [];
        if (!Array.isArray(data?.results)) throw new Error('استجابة المحتوى غير صالحة.');
        if (requestId !== requestIdRef.current) return false;
        setError(null);
        setTotalPages(Number.isFinite(data.totalPages) ? Math.max(1, data.totalPages) : 1);
        setItems((prev) => {
          if (replace) return results;
          const merged = new Map(prev.map((item) => [`${item.mediaType}:${item.id}`, item]));
          for (const item of results) merged.set(`${item.mediaType}:${item.id}`, item);
          return Array.from(merged.values());
        });
        setPage(Number.isFinite(data.page) ? data.page : pageToLoad);
        return true;
      } catch (err) {
        if (requestId !== requestIdRef.current) return false;
        setError(err instanceof Error ? err.message : 'تعذر تحميل هذا القسم.');
        return false;
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [feedKey]
  );

  useEffect(() => {
    let cancelled = false;
    let liveRequestSucceeded = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setItems([]);
    setPage(1);
    setTotalPages(1);

    // Show the last saved first page immediately; refresh it from the API in parallel.
    if (feed) {
      void readCachedFeedPage(feed, 1).then((cached) => {
        if (cancelled || liveRequestSucceeded || !cached?.results?.length) return;
        setItems(cached.results);
        setPage(cached.page || 1);
        setTotalPages(Math.max(1, cached.totalPages || 1));
        setLoading(false);
        setError(null);
      }).catch(() => {
        // A cache read failure must not prevent the live catalog request.
      });
    }
    void loadPage(1, true).then((succeeded) => {
      if (!cancelled && succeeded) liveRequestSucceeded = true;
    });
    return () => {
      cancelled = true;
      requestIdRef.current += 1;
    };
  }, [feedKey, loadPage]);

  const handleEnd = () => {
    if (error || loadingMore || loading || page >= totalPages) return;
    setLoadingMore(true);
    loadPage(page + 1, false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {loading && items.length === 0 ? (
        <View style={styles.fill}><PosterGridSkeleton count={9} columns={NUM_COLUMNS} /></View>
      ) : error && items.length === 0 ? (
        <View style={styles.fill}><GeneralErrorState message={error} onRetry={() => { setLoading(true); setError(null); loadPage(1, true); }} /></View>
      ) : items.length === 0 ? (
        <View style={[styles.fill, styles.emptyFill]}><EmptyState icon="film-outline" title="لا توجد عناوين لعرضها" message="لم تصل نتائج لهذا القسم. يمكنك السحب للتحديث أو المحاولة لاحقًا." /></View>
      ) : (
        <View style={styles.fill}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.grid}
          refreshControl={<AppRefreshControl onRefresh={() => { setLoading(true); return loadPage(1, true); }} />}
          scrollEventThrottle={250}
          onScroll={(event) => {
            const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
            if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 320) handleEnd();
          }}
        >
          <View style={styles.cardsGrid}>
            {items.map((item) => (
              <PosterCard
                key={`${item.mediaType}-${item.id}`}
                item={item}
                width={cardWidth}
                onPress={() => openCatalogItem(navigation, { mediaType: item.mediaType, mediaId: item.id, title: item.title, posterPath: item.posterPath, backdropPath: item.backdropPath, overview: item.overview, date: item.date, voteAverage: item.voteAverage, voteCount: item.voteCount, genreIds: item.genreIds, originalLanguage: item.originalLanguage, isAnime: item.isAnime, popularity: item.popularity })}
              />
            ))}
          </View>
          {loadingMore ? <PosterGridSkeleton count={3} columns={NUM_COLUMNS} /> : null}
          {error && items.length > 0 ? <GeneralErrorState title="More results unavailable" message={error} retryLabel="Retry" onRetry={() => { setLoadingMore(true); setError(null); loadPage(page + 1, false); }} /> : null}
        </ScrollView>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1, minHeight: 0, width: '100%' },
  scroll: { flex: 1, minHeight: 0, width: '100%' },
  emptyFill: { alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flexGrow: 1, padding: spacing.lg },
  // RN Web can collapse an intrinsic wrapping child inside ScrollView content.
  // Books use FlatList and did not hit this path; movie/TV received data but
  // had no measurable card host. Stretch the shared grid explicitly.
  cardsGrid: { width: '100%', alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: GUTTER },
});
