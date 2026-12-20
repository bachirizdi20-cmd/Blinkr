import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, FlatList, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SectionRow from '../components/SectionRow';
import BookCard from '../components/BookCard';
import { Skeleton } from '../components/Skeleton';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import { fetchMovieList, fetchTVList, fetchAnime } from '../lib/tmdb';
import { NormalizedItem } from '../types/tmdb';
import { BookSummary } from '../types/books';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, spacing, radius } from '../lib/theme';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
const BOOK_WIDTH = 92;

export default function TrendingScreen() {
  const navigation = useNavigation<Nav>();
  const booksQuery = trpc.books.trending.useQuery({ limit: 100 }, { retry: 1 });
  const [movies, setMovies] = useState<NormalizedItem[]>([]);
  const [shows, setShows] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      fetchMovieList('popular', 1), fetchAnime('movie', 1),
      fetchTVList('popular', 1), fetchAnime('tv', 1),
    ]);
    const failures = results.filter((result) => result.status === 'rejected').length;
    const movieA = results[0], movieB = results[1], showA = results[2], showB = results[3];
    setMovies([
      ...(movieA.status === 'fulfilled' ? movieA.value.results : []),
      ...(movieB.status === 'fulfilled' ? movieB.value.results : []),
    ]);
    setShows([
      ...(showA.status === 'fulfilled' ? showA.value.results : []),
      ...(showB.status === 'fulfilled' ? showB.value.results : []),
    ]);
    if (failures === results.length) setError('تعذر تحميل المحتوى الرائج. تحقق من الاتصال وحاول مجددًا.');
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { void load(); }, [load]);
  const onRefresh = () => { setRefreshing(true); void load(); void booksQuery.refetch(); };
  const openDetail = (item: NormalizedItem) => navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}>
        <View style={styles.header}><Text style={styles.title}>رائج</Text></View>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>الكتب الرائجة</Text>
            <Pressable onPress={() => navigation.navigate('Search', { booksTrending: true })} accessibilityRole="button"><Text style={styles.more}>عرض الكل</Text></Pressable>
          </View>
          {booksQuery.isLoading ? (
            <View style={styles.bookRow}>{[0,1,2,3].map((n) => <View key={n} style={{ width: BOOK_WIDTH, gap: spacing.xs }}><Skeleton height={136} radiusValue={radius.md}/><Skeleton height={9}/><Skeleton width="58%" height={8}/></View>)}</View>
          ) : (
            <FlatList horizontal data={((booksQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl))} keyExtractor={(book) => String(book.workId)} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookList}
              ListEmptyComponent={<Text style={styles.empty}>لا توجد كتب رائجة متاحة حاليًا.</Text>}
              renderItem={({ item }) => <BookCard book={item} width={BOOK_WIDTH} onPress={() => navigation.navigate('BookDetail', { workId: item.workId, book: item })} />}
            />
          )}
        </View>
        {error ? <ApiErrorState message={error} onRetry={load} /> : null}
        <SectionRow title="الأفلام الرائجة" data={movies} loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'movieList', list: 'popular' } })}
          onItemPress={openDetail} />
        <SectionRow title="المسلسلات الرائجة" data={shows} loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'المسلسلات الرائجة', feed: { kind: 'tvList', list: 'popular' } })}
          onItemPress={openDetail} />
        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
  title: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '900' },
  section: { marginBottom: spacing.lg },
  sectionHeader: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  more: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800' },
  bookRow: { minHeight: 180, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, gap: spacing.sm },
  bookList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  empty: { color: colors.textFaint, fontSize: fontSizes.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
});
