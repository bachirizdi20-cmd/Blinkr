import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import SectionRow from '../components/SectionRow';
import BookCard from '../components/BookCard';
import { Skeleton } from '../components/Skeleton';
import { ContentStackParamList } from '../navigation/types';
import { fetchMovieList, fetchTVList, fetchAnime } from '../lib/tmdb';
import { NormalizedItem } from '../types/tmdb';
import { BookSummary } from '../types/books';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
type Nav = NativeStackNavigationProp<ContentStackParamList>;
const CARD_WIDTH = Math.max(76, (Dimensions.get('window').width - spacing.lg * 2 - spacing.md * 3) / 4);
export default function TrendingScreen() {
  const navigation = useNavigation<Nav>();
  const booksQuery = trpc.books.trending.useQuery({ limit: 100 }, { retry: 1 });
  const [movies, setMovies] = useState<NormalizedItem[]>([]);
  const [shows, setShows] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    const results = await Promise.allSettled([fetchMovieList('popular', 1), fetchAnime('movie', 1), fetchTVList('popular', 1), fetchAnime('tv', 1)]);
    const movieFeeds = results.slice(0, 2);
    const showFeeds = results.slice(2, 4);
    setMovies(movieFeeds.flatMap((r) => r.status === 'fulfilled' ? r.value.results : []));
    setShows(showFeeds.flatMap((r) => r.status === 'fulfilled' ? r.value.results : []));
    setLoading(false); setRefreshing(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const openDetail = (item: NormalizedItem) => navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });
  const books = ((booksQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl));
  const movieRows = useMemo(() => movies.filter((item, index, all) => all.findIndex((x) => x.id === item.id && x.mediaType === item.mediaType) === index), [movies]);
  const showRows = useMemo(() => shows.filter((item, index, all) => all.findIndex((x) => x.id === item.id && x.mediaType === item.mediaType) === index), [shows]);
  const refresh = () => { setRefreshing(true); void load(); void booksQuery.refetch(); };
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}>
        <View style={styles.header}><View style={styles.titleRow}><View style={styles.flame}><Ionicons name='flame' size={21} color={colors.accent} /></View><View><Text style={styles.title}>رائج</Text><Text style={styles.subtitle}>اكتشف ما يتصدر الاهتمام الآن</Text></View></View></View>
        <View style={styles.intro}><Text style={styles.eyebrow}>مختارات Blinkr</Text><Text style={styles.description}>الأعمال التي تستحق أن تكون على قائمتك التالية.</Text></View>
        <View style={styles.section}><View style={styles.sectionHeader}><View style={styles.sectionTitleRow}><Ionicons name='book-outline' size={18} color={colors.accent} /><Text style={styles.sectionTitle}>الكتب الرائجة</Text></View><Text style={styles.count}>{books.length ? books.length + ' كتاب' : ''}</Text></View>
          {booksQuery.isLoading ? <View style={styles.loadingRow}>{[0,1,2,3].map((n) => <View key={n} style={{ width: CARD_WIDTH, gap: 7 }}><Skeleton height={CARD_WIDTH * 1.46} radiusValue={radius.md} /><Skeleton height={10} /><Skeleton width='60%' height={8} /></View>)}</View> : books.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookList}>{books.map((book) => <BookCard key={book.workId} book={book} width={CARD_WIDTH} onPress={() => navigation.navigate('BookDetail', { workId: book.workId, book })} />)}</ScrollView> : null}
        </View>
        <SectionRow title='الأفلام الرائجة' data={movieRows} loading={loading} onSeeAll={() => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'movieList', list: 'popular' } })} onItemPress={openDetail} />
        <SectionRow title='المسلسلات الرائجة' data={showRows} loading={loading} onSeeAll={() => navigation.navigate('CategoryList', { title: 'المسلسلات الرائجة', feed: { kind: 'tvList', list: 'popular' } })} onItemPress={openDetail} />
        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flame: { width: 42, height: 42, borderRadius: 15, backgroundColor: 'rgba(51,214,166,0.10)', alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '900' },
  subtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 2 },
  intro: { marginHorizontal: spacing.lg, marginBottom: spacing.xl, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  eyebrow: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800', letterSpacing: 0.6 },
  description: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: spacing.xs },
  section: { marginBottom: spacing.lg },
  sectionHeader: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  count: { color: colors.textFaint, fontSize: fontSizes.xs },
  bookList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  loadingRow: { flexDirection: 'row', paddingHorizontal: spacing.lg, gap: spacing.md },
});