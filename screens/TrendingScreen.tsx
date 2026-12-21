import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, ScrollView, Pressable, useWindowDimensions, RefreshControl } from 'react-native';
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
import { HistoricalPerson, searchHistoricalPeople } from '../lib/historical-people';

type Nav = NativeStackNavigationProp<ContentStackParamList>;

function uniqueItems(items: NormalizedItem[]): NormalizedItem[] {
  const unique = new Map<string, NormalizedItem>();
  items.forEach((item) => unique.set(`${item.mediaType}:${item.id}`, item));
  return Array.from(unique.values());
}

export default function TrendingScreen() {
  const navigation = useNavigation<Nav>();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.max(76, (screenWidth - spacing.lg * 2 - spacing.md * 3) / 4);
  const booksQuery = trpc.books.trending.useQuery({ limit: 100 }, { retry: 1 });
  const [movies, setMovies] = useState<NormalizedItem[]>([]);
  const [tv, setTv] = useState<NormalizedItem[]>([]);
  const [animeMovies, setAnimeMovies] = useState<NormalizedItem[]>([]);
  const [animeTv, setAnimeTv] = useState<NormalizedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [historicalPeople, setHistoricalPeople] = useState<HistoricalPerson[]>([]);
  const [historicalError, setHistoricalError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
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
    setError(failures > 0);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { let active = true; searchHistoricalPeople('', 1, 8).then((rows) => { if (active) setHistoricalPeople(rows); }).catch(() => { if (active) setHistoricalError(true); }); return () => { active = false; }; }, []);

  const openDetail = (item: NormalizedItem) => navigation.navigate('Detail', { mediaType: item.mediaType, id: item.id });
  const bookItems = ((booksQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl));
  const movieItems = uniqueItems([...movies, ...animeMovies]);
  const tvItems = uniqueItems([...tv, ...animeTv]);

  const refresh = () => {
    setRefreshing(true);
    void load();
    void booksQuery.refetch();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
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
              {[0, 1, 2, 3].map((item) => <View key={item} style={{ width: cardWidth, gap: spacing.xs }}><Skeleton height={cardWidth * 1.46} radiusValue={radius.md} /><Skeleton height={9} /><Skeleton width="58%" height={8} /></View>)}
            </View>
          ) : bookItems.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookList}>
              {bookItems.map((book) => <BookCard key={book.workId} book={book} width={cardWidth} onPress={() => navigation.navigate('BookDetail', { workId: book.workId, book })} />)}
            </ScrollView>
          ) : booksQuery.isError ? (
            <Pressable style={styles.retry} onPress={() => void booksQuery.refetch()} accessibilityRole="button">
              <Text style={styles.retryText}>تعذر تحميل الكتب. اضغط لإعادة المحاولة.</Text>
            </Pressable>
          ) : <Text style={styles.empty}>لا تتوفر كتب رائجة حالياً.</Text>}
          {booksQuery.isError && bookItems.length > 0 ? (
            <Pressable style={styles.bookError} onPress={() => void booksQuery.refetch()} accessibilityRole="button">
              <Text style={styles.retryText}>تعذر تحديث الكتب. اضغط لإعادة المحاولة.</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>شخصيات رائجة</Text>
            <Pressable onPress={() => navigation.navigate('HistoricalPeople', { title: 'الشخصيات الرائجة' })} accessibilityRole="button"><Text style={styles.more}>عرض الكل</Text></Pressable>
          </View>
          {historicalPeople.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bookList}>
              {historicalPeople.map((person) => <Pressable key={person.slug} style={[styles.historicalCard, { width: cardWidth }]} onPress={() => navigation.navigate('HistoricalPerson', { slug: person.slug })}>
                {person.imageUrl && person.imageCredit ? <Image source={{ uri: person.imageUrl }} style={styles.historicalImage} /> : <View style={[styles.historicalImage, styles.historicalFallback]}><Ionicons name="person-outline" size={25} color={colors.textFaint} /></View>}
                <Text numberOfLines={2} style={styles.historicalName}>{person.name}</Text>
              </Pressable>)}
            </ScrollView>
          ) : <Pressable style={styles.historicalEntry} onPress={() => navigation.navigate('HistoricalPeople', { title: 'الشخصيات الرائجة' })}>
            <Ionicons name="people-outline" size={20} color={colors.accent} />
            <Text style={styles.historicalEntryText}>{historicalError ? 'تعذر تحميل الشخصيات. اضغط للمحاولة مجدداً.' : 'اكتشف شخصيات تاريخية مؤثرة'}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </Pressable>}
        </View>

        <SectionRow
          title="الأفلام الرائجة"
          data={movieItems}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'الأفلام الرائجة', feed: { kind: 'movieList', list: 'popular' } })}
          onItemPress={openDetail}
        />
        <SectionRow
          title="المسلسلات الرائجة"
          data={tvItems}
          loading={loading}
          onSeeAll={() => navigation.navigate('CategoryList', { title: 'المسلسلات الرائجة', feed: { kind: 'tvList', list: 'popular' } })}
          onItemPress={openDetail}
        />
        {error ? <Pressable style={styles.retry} onPress={() => void load()} accessibilityRole="button"><Text style={styles.retryText}>تعذر تحميل بعض الأقسام. اضغط للمحاولة مجدداً.</Text></Pressable> : null}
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
  historicalCard: { gap: spacing.xs },
  historicalImage: { width: '100%', aspectRatio: 0.78, borderRadius: radius.md, backgroundColor: colors.surfaceHigh },
  historicalFallback: { alignItems: 'center', justifyContent: 'center' },
  historicalName: { color: colors.text, fontSize: 11, lineHeight: 16, fontWeight: '800', textAlign: 'right' },
  historicalEntry: { marginHorizontal: spacing.lg, minHeight: 62, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  historicalEntryText: { flex: 1, color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', textAlign: 'right' },
  bookError: { marginHorizontal: spacing.lg, paddingTop: spacing.xs },
  retryText: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'center' },
});
