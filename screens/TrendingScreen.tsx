import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Dimensions, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { trpc } from '../lib/trpc';
import { ContentStackParamList } from '../navigation/types';
import { fetchMovieList, fetchTVList, fetchAnime } from '../lib/tmdb';
import { NormalizedItem } from '../types/tmdb';
import { BookSummary } from '../types/books';
import { colors, fontSizes, spacing, radius } from '../lib/theme';
import SectionRow from '../components/SectionRow';
import BookCard from '../components/BookCard';
import { Skeleton } from '../components/Skeleton';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
const CARD_WIDTH = Math.max(76, (Dimensions.get('window').width - spacing.lg * 2 - spacing.md * 3) / 4);

export default function TrendingScreen() {
  const navigation = useNavigation<Nav>();
  const booksQuery = trpc.books.trending.useQuery({ limit: 100 }, { retry: 1 });
  const [movies, setMovies] = useState<NormalizedItem[]>([]);
  const [tv, setTv] = useState<NormalizedItem[]>([]);
  const [animeMovies, setAnimeMovies] = useState<NormalizedItem[]>([]);
  const [animeTv, setAnimeTv] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const results = await Promise.allSettled([
        fetchMovieList('popular', 1),
        fetchTVList('popular', 1),
        fetchAnime('movie', 1),
        fetchAnime('tv', 1),
      ]);
      const setters: ((items: NormalizedItem[]) => void)[] = [setMovies, setTv, setAnimeMovies, setAnimeTv];
      let failures = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') setters[index](result.value.results);
        else failures += 1;
      });
      setError(failures === results.length);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const openDetail = (item: NormalizedItem) => navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });
  const bookItems = ((booksQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); void booksQuery.refetch(); }} tintColor={colors.accent} />}
      >
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Ionicons name="flame" size={23} color={colors.accent} />
            <Text style={styles.title}>رائج</Text>
          </View>
          <Text style={styles.subtitle}>اكتشف الكتب والأفلام والمسلسلات الأكثر تداولاً</Text>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>الكتب الرائجة</Text>
            <Pressable onPress={() => navigation.navigate('Search', { booksTrending: true })} accessibilityRole="button">
              <Text style={styles.more}>عرض الكل</Text>
            </Pressable>
          </View>
          {booksQuery.isLoading ? (
            <View style={styles.bookLoading}>
              {[0, 1, 2, 3].map((item) => <View key={item} style={{ width: CARD_WIDTH, gap: spacing.xs }}><Skeleton height={CARD_WIDTH * 1.46} radiusValue={radius.md} /><Skeleton height={9} /><Skeleton width="58%" height={8} /></View>)}
            </View>
          ) : bookItems.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookList}>
              {bookItems.map((book) => <BookCard key={book.workId} book={book} width={CARD_WIDTH} onPress={() => navigation.navigate('BookDetail', { workId: book.workId, book })} />)}
            </ScrollView>
          ) : <Text style={styles.empty}>لا تتوفر كتب رائجة حالياً.</Text>}
        </View>

        <SectionRow
          title="الأفلام الرائجة"
          data={[...movies, ...animeMovies]}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'movieList', list: 'popular' } })}
          onItemPress={openDetail}
        />
        <SectionRow
          title="المسلسلات الرائجة"
          data={[...tv, ...animeTv]}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'المسلسلات الرائجة', feed: { kind: 'tvList', list: 'popular' } })}
          onItemPress={openDetail}
        />
        {error ? <Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>تعذر تحميل بعض الأقسام. اضغط للمحاولة مجدداً.</Text></Pressable> : null}
        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800' },
  subtitle: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: spacing.xs },
  section: { marginBottom: spacing.lg },
  sectionHeader: { paddingHorizontal: spacing.lg, marginBottom: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800' },
  more: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '700' },
  bookList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  bookLoading: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
  empty: { color: colors.textFaint, paddingHorizontal: spacing.lg, fontSize: fontSizes.sm },
  retry: { marginHorizontal: spacing.lg, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md },
  retryText: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'center' },
});
