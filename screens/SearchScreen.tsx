import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from '../components/AppImage';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import BookCard from '../components/BookCard';
import ComicCard from '../components/ComicCard';
import PosterCard from '../components/PosterCard';
import EmptyState from '../components/EmptyState';
import ApiErrorState from '../components/ApiErrorState';
import UserAvatar from '../components/UserAvatar';
import { ContentStackParamList } from '../navigation/types';
import { searchMulti } from '../lib/tmdb';
import { NormalizedItem, ReviewMediaType } from '../types/tmdb';
import { BookSummary } from '../types/books';
import { ComicSummary } from '../types/comics';
import { openCatalogItem } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { useLibrary } from '../context/LibraryContext';
import { PeopleListSkeleton, PosterGridSkeleton, ReviewsSkeleton, SearchAllSkeleton, Skeleton } from '../components/Skeleton';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type SearchRoute = RouteProp<ContentStackParamList, 'Search'>;
type Tab = 'all' | 'people' | 'movies' | 'tv' | 'books' | 'comics' | 'reviews' | 'history';
const tabs: { key: Tab; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'movies', label: 'الأفلام', icon: 'film-outline' }, { key: 'tv', label: 'المسلسلات', icon: 'tv-outline' },
  { key: 'books', label: 'الكتب', icon: 'book-outline' },
  { key: 'people', label: 'الأشخاص', icon: 'people-outline' },
];

export default function SearchScreen() {
  const { t } = useLanguage();
  const navigation = useNavigation<Nav>();
  const { width: windowWidth } = useWindowDimensions();
  const posterCardWidth = (windowWidth - spacing.lg * 2 - spacing.md * 3) / 4;
  const catalogCardWidth = posterCardWidth;
  const route = useRoute<SearchRoute>();
  const mediaOnly = Boolean(route.params?.mediaOnly);
  const booksTrending = Boolean(route.params?.booksTrending);
  const comicsTrending = false;
  const { user: authUser } = useAuth();
  const lib = useLibrary();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>(booksTrending && comicsTrending ? 'all' : booksTrending ? 'books' : comicsTrending ? 'comics' : mediaOnly ? 'movies' : 'all');
  const [mediaResults, setMediaResults] = useState<NormalizedItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaRetry, setMediaRetry] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const recentSearchesRef = useRef<string[]>([]);
  const setRecent = (items: string[]) => { recentSearchesRef.current = items; setRecentSearches(items); };
  const [bookPage, setBookPage] = useState(1);
  const [bookResults, setBookResults] = useState<BookSummary[]>([]);
  const [comicPage, setComicPage] = useState(1);
  const [comicResults, setComicResults] = useState<ComicSummary[]>([]);
  const trimmed = query.trim();
  const [debouncedQuery, setDebouncedQuery] = useState(trimmed);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(trimmed), 350);
    return () => clearTimeout(timer);
  }, [trimmed]);
  const shouldSearch = debouncedQuery.length >= 2 && trimmed === debouncedQuery;
  const peopleQuery = trpc.social.users.useQuery({ query: debouncedQuery }, { enabled: Boolean(authUser) && shouldSearch && !mediaOnly, retry: 1 });
  const reviewsQuery = trpc.social.searchReviews.useQuery({ query: debouncedQuery }, { enabled: Boolean(authUser) && shouldSearch && !mediaOnly, retry: 1 });
  const booksQuery = trpc.books.search.useQuery(
    { query: debouncedQuery, page: bookPage, limit: 20 },
    { enabled: shouldSearch && !mediaOnly && !booksTrending && !comicsTrending && (tab === 'all' || tab === 'books'), retry: 1 },
  );
  const trendingBooksQuery = trpc.books.trending.useQuery({ limit: 100 }, { enabled: booksTrending, retry: 1, staleTime: 10 * 60 * 1000 });
  const trendingComicsQuery = trpc.comics.trending.useQuery({ limit: 20 }, { enabled: false as boolean, retry: false, staleTime: 10 * 60 * 1000 });
  const comicsQuery = trpc.comics.search.useQuery({ query: debouncedQuery, page: comicPage, limit: 20 }, { enabled: false as boolean, retry: false });
  const historyQuery = trpc.history.search.useQuery(
    { query: debouncedQuery.length >= 2 ? debouncedQuery : undefined, page: 1, limit: 25 },
    { enabled: !mediaOnly && (tab === 'history' || (tab === 'all' && shouldSearch)), retry: 1 },
  );
  const historyPeople = historyQuery.data?.results ?? [];
  const [historyFavorites, setHistoryFavorites] = useState<string[]>([]);
  const historyFavoritesKey = '@blinkr/history-favorites';
  useEffect(() => {
    AsyncStorage.getItem(historyFavoritesKey).then((value) => {
      if (!value) return;
      try { const parsed = JSON.parse(value); if (Array.isArray(parsed)) setHistoryFavorites(parsed.filter((item): item is string => typeof item === 'string')); } catch { setHistoryFavorites([]); }
    }).catch(() => undefined);
  }, []);
  const toggleHistoryFavorite = (slug: string) => {
    setHistoryFavorites((current) => {
      const next = current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug];
      void AsyncStorage.setItem(historyFavoritesKey, JSON.stringify(next));
      return next;
    });
  };
  const recentStorageKey = authUser ? `@blinkr/recent-searches/${authUser.id}` : null;
  const visibleTabs = booksTrending ? tabs.filter((item) => item.key === 'books') : comicsTrending ? tabs.filter((item) => item.key === 'comics') : mediaOnly ? tabs.filter((item) => item.key === 'movies' || item.key === 'tv') : tabs;

  useEffect(() => {
    let active = true;
    if (!recentStorageKey) { setRecent([]); return; }
    AsyncStorage.getItem(recentStorageKey).then((stored) => {
      if (!active || !stored) return;
      try { const parsed = JSON.parse(stored); if (Array.isArray(parsed)) setRecent(parsed.filter((item): item is string => typeof item === 'string').slice(0, 8)); } catch { setRecent([]); }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [recentStorageKey]);

  const persistRecentSearches = (next: string[]) => {
    setRecent(next);
    if (recentStorageKey) void AsyncStorage.setItem(recentStorageKey, JSON.stringify(next));
  };
  const commitSearch = (value: string) => {
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized || normalized.length < 2) return;
    persistRecentSearches([normalized, ...recentSearchesRef.current.filter((item) => item.toLowerCase() !== normalized.toLowerCase())].slice(0, 8));
  };
  const removeRecentSearch = (value: string) => persistRecentSearches(recentSearchesRef.current.filter((item) => item !== value));
  const clearRecentSearches = () => persistRecentSearches([]);
  const updateQuery = (value: string) => { setQuery(value); setBookPage(1); setComicPage(1); setBookResults([]); setComicResults([]); };

  useEffect(() => {
    setTab(booksTrending && comicsTrending ? 'all' : booksTrending ? 'books' : comicsTrending ? 'comics' : mediaOnly ? 'movies' : 'all');
    setQuery('');
    setDebouncedQuery('');
  }, [mediaOnly, booksTrending, comicsTrending]);

  useEffect(() => {
    if (!shouldSearch) return;
    const timer = setTimeout(() => commitSearch(trimmed), 700);
    return () => clearTimeout(timer);
  }, [trimmed, shouldSearch]);

  useEffect(() => {
    if (!shouldSearch || !booksQuery.data || booksQuery.data.page !== bookPage) return;
    const next = booksQuery.data.results;
    setBookResults((current) => bookPage === 1 ? next : [...current, ...next.filter((book) => !current.some((item) => item.workId === book.workId))]);
  }, [booksQuery.data, bookPage, shouldSearch]);

  useEffect(() => {
    if (!comicsQuery.data || comicsQuery.data.page !== comicPage) return;
    setComicResults((current) => comicPage === 1 ? comicsQuery.data.results : [...current, ...comicsQuery.data.results.filter((comic) => !current.some((item) => item.id === comic.id))]);
  }, [comicsQuery.data, comicPage]);

  useEffect(() => {
    let active = true;
    if (!shouldSearch || tab === 'people' || tab === 'reviews' || tab === 'books') {
      setMediaResults([]);
      setMediaLoading(false);
      return () => { active = false; };
    }
    setMediaLoading(true);
    setMediaError(null);
    setMediaResults([]);
    searchMulti(debouncedQuery, 1)
      .then((data) => { if (active) setMediaResults(data.results.filter((item) => item.mediaType === 'movie' || item.mediaType === 'tv')); })
      .catch((error) => { if (active) setMediaError(error instanceof Error ? error.message : 'تعذر البحث عن العناوين الآن.'); })
      .finally(() => { if (active) setMediaLoading(false); });
    return () => { active = false; };
  }, [debouncedQuery, tab, shouldSearch, mediaRetry]);

  const media = mediaResults.filter((item) => {
    if (tab === 'all') return true;
    if (tab === 'movies') return item.mediaType === 'movie';
    if (tab === 'tv') return item.mediaType === 'tv';
    return false;
  });
  const people = peopleQuery.data ?? [];
  const reviews = (reviewsQuery.data ?? []).filter((row: any) => row.review?.mediaType === 'book' || row.review?.mediaType === 'movie' || row.review?.mediaType === 'tv');
  const books = booksTrending ? ((trendingBooksQuery.data ?? []) as BookSummary[]).filter((book) => Boolean(book.coverUrl)) : bookResults.filter((book) => Boolean(book.coverUrl));
  const comics = comicsTrending ? ((trendingComicsQuery.data ?? []) as ComicSummary[]).filter((comic) => Boolean(comic.coverUrl)) : comicResults;
  const trendingCatalogOnly = booksTrending || comicsTrending;
  const mixedTrendingCatalog = useMemo(() => {
    if (!booksTrending || !comicsTrending) return [];
    const maxBookSignal = Math.max(1, ...books.map((book) => Math.log1p(book.ratingsCount ?? 0)));
    const rankedBooks = books.map((item, index) => ({
      kind: 'book' as const,
      item,
      rankScore: (index + 1) / Math.max(1, books.length) - (Math.log1p(item.ratingsCount ?? 0) / maxBookSignal) * 0.08,
    }));
    const rankedComics = comics.map((item, index) => ({
      kind: 'comic' as const,
      item,
      rankScore: (index + 1) / Math.max(1, comics.length) - ((item.rating ?? 0) / 5) * 0.08,
    }));
    return [...rankedBooks, ...rankedComics].sort((a, b) => a.rankScore - b.rankScore);
  }, [books, comics, booksTrending, comicsTrending]);
  const isRefreshing = booksTrending && comicsTrending ? trendingBooksQuery.isRefetching || trendingComicsQuery.isRefetching : booksTrending ? trendingBooksQuery.isRefetching : comicsTrending ? trendingComicsQuery.isRefetching : tab === 'history' ? historyQuery.isRefetching : tab === 'people' ? peopleQuery.isRefetching : tab === 'reviews' ? reviewsQuery.isRefetching : tab === 'books' ? booksQuery.isRefetching : tab === 'comics' ? comicsQuery.isRefetching : false;
  const isLoading = booksTrending && comicsTrending ? trendingBooksQuery.isLoading || trendingComicsQuery.isLoading : booksTrending ? trendingBooksQuery.isLoading : comicsTrending ? trendingComicsQuery.isLoading : tab === 'history' ? historyQuery.isLoading : tab === 'all'
    ? mediaLoading || (booksQuery.isLoading && books.length === 0) || comicsQuery.isLoading || (Boolean(authUser) && (peopleQuery.isLoading || reviewsQuery.isLoading))
    : tab === 'people' ? peopleQuery.isLoading
      : tab === 'reviews' ? reviewsQuery.isLoading
        : tab === 'books' ? booksQuery.isLoading && books.length === 0
          : tab === 'comics' ? comicsQuery.isLoading
          : mediaLoading;
  const [searchTimedOut, setSearchTimedOut] = useState(false);
  useEffect(() => {
    setSearchTimedOut(false);
    if (!isLoading) return;
    const timer = setTimeout(() => setSearchTimedOut(true), 15000);
    return () => clearTimeout(timer);
  }, [debouncedQuery, tab, isLoading, booksTrending, comicsTrending]);
  const displayLoading = isLoading && !searchTimedOut;
  const hasError = booksTrending && comicsTrending ? (trendingBooksQuery.error || trendingComicsQuery.error) : booksTrending ? trendingBooksQuery.error : comicsTrending ? trendingComicsQuery.error : tab === 'history' ? historyQuery.error : tab === 'people' ? peopleQuery.error
    : tab === 'reviews' ? reviewsQuery.error
      : tab === 'books' ? booksQuery.error
        : tab === 'comics' ? comicsQuery.error
        : tab === 'movies' || tab === 'tv' ? mediaError
          : null;
  const allHasError = trendingCatalogOnly
    ? Boolean((booksTrending && trendingBooksQuery.error) || (comicsTrending && trendingComicsQuery.error))
    : Boolean(mediaError || booksQuery.error || comicsQuery.error || (shouldSearch && historyQuery.error) || (authUser && (peopleQuery.error || reviewsQuery.error)));
  const hasAnySearchResults = trendingCatalogOnly
    ? (booksTrending && books.length > 0) || (comicsTrending && comics.length > 0)
    : media.length > 0 || people.length > 0 || reviews.length > 0 || books.length > 0 || comics.length > 0 || historyPeople.length > 0;
  const fatalSearchError = searchTimedOut || (tab === 'all' ? allHasError && !hasAnySearchResults : Boolean(hasError) && (tab !== 'books' || books.length === 0) && (tab !== 'comics' || comics.length === 0));
  const retrySearch = () => {
    if (booksTrending && comicsTrending) { void trendingBooksQuery.refetch(); void trendingComicsQuery.refetch(); return; }
    if (booksTrending) { void trendingBooksQuery.refetch(); return; }
    if (comicsTrending) { void trendingComicsQuery.refetch(); return; }
    if (tab === 'history') { void historyQuery.refetch(); return; }
    if (tab === 'people') { void peopleQuery.refetch(); return; }
    if (tab === 'reviews') { void reviewsQuery.refetch(); return; }
    if (tab === 'books') { void booksQuery.refetch(); return; }
    if (tab === 'comics') { void comicsQuery.refetch(); return; }
    if (tab === 'all') {
      if (authUser) { void peopleQuery.refetch(); void reviewsQuery.refetch(); }
      void booksQuery.refetch(); void comicsQuery.refetch();
      if (shouldSearch) void historyQuery.refetch();
    }
    setMediaRetry((attempt) => attempt + 1);
  };
  const showNoResults = trendingCatalogOnly
    ? !isLoading && !fatalSearchError && mixedTrendingCatalog.length === 0 && books.length === 0 && comics.length === 0
    : !isLoading && !fatalSearchError && !(tab === 'all' && allHasError) && (tab === 'all'
    ? people.length === 0 && media.length === 0 && books.length === 0 && comics.length === 0 && reviews.length === 0 && historyPeople.length === 0
    : tab === 'history' ? historyPeople.length === 0
      : tab === 'people' ? people.length === 0
      : tab === 'reviews' ? reviews.length === 0
        : tab === 'books' ? books.length === 0
          : tab === 'comics' ? comics.length === 0
          : media.length === 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Trending catalog page intentionally shows only the media cards. */}
      {!booksTrending && !comicsTrending ? <View style={styles.searchBar}><Ionicons name="search" size={19} color={colors.textFaint} /><TextInput style={styles.input} placeholder={mediaOnly ? 'ابحث عن فيلم أو مسلسل' : 'ابحث عن فيلم، مسلسل، كتاب، كوميك أو شخص'} placeholderTextColor={colors.textFaint} value={query} onChangeText={updateQuery} onSubmitEditing={() => { commitSearch(query); setTab(mediaOnly ? 'movies' : 'all'); }} returnKeyType="search" autoCorrect={false} selectionColor={colors.accent} cursorColor={colors.accent} />{query ? <Pressable onPress={() => updateQuery('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.textFaint} /></Pressable> : null}</View> : null}
      {trimmed.length >= 2 && !booksTrending && !comicsTrending ? (
        <ScrollView horizontal style={styles.tabsScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          <Pressable onPress={() => setTab('all')} style={[styles.tab, tab === 'all' && styles.tabActive]}><Text style={[styles.tabText, tab === 'all' && styles.tabTextActive]}>{t("الكل")}</Text></Pressable>
          {visibleTabs.map((item) => <Pressable key={item.key} onPress={() => setTab(item.key)} style={[styles.tab, tab === item.key && styles.tabActive]}><Ionicons name={item.icon} size={14} color={tab === item.key ? colors.bg : colors.textDim} /><Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text></Pressable>)}
        </ScrollView>
      ) : null}
      {!shouldSearch && !booksTrending && !comicsTrending ? <View style={styles.initialBrowse}><EmptyState icon="search-outline" title={t("ابدأ الاستكشاف")} message={t("ابحث عن فيلم أو مسلسل أو كتاب أو كوميك لعرض النتائج والتفاصيل.")} /></View> : displayLoading ? <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{tab === 'all' ? <SearchAllSkeleton /> : tab === 'reviews' ? <ReviewsSkeleton /> : tab === 'people' || tab === 'history' ? <PeopleListSkeleton count={7} /> : <PosterGridSkeleton count={9} columns={3} />}</ScrollView> : fatalSearchError ? <ApiErrorState message={searchTimedOut ? 'استغرق البحث وقتًا أطول من المتوقع. تحقق من الاتصال ثم أعد المحاولة.' : tab === 'history' ? 'تعذر تحميل الأرشيف التاريخي. تحقق من الاتصال ثم أعد المحاولة.' : comicsTrending ? 'تعذر تحميل الكوميكس الرائجة. تحقق من الاتصال ثم أعد المحاولة.' : 'تعذر تحميل النتائج الآن. تحقق من الاتصال ثم أعد المحاولة.'} onRetry={retrySearch} /> : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={retrySearch} tintColor={colors.accent} />} >
          {tab === 'all' && allHasError ? <View style={styles.partialError}><Text style={styles.partialErrorText}>تعذر تحميل بعض النتائج. يمكنك مراجعة النتائج المتاحة أو إعادة المحاولة.</Text><Pressable onPress={retrySearch} accessibilityRole="button"><Text style={styles.partialRetry}>إعادة المحاولة</Text></Pressable></View> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'people') && people.length > 0 ? <Section title={t("الأشخاص")} action={() => setTab('people')}><View>{people.slice(0, tab === 'people' ? 50 : 5).map((person: any) => <Pressable key={person.id} style={styles.personRow} onPress={() => navigation.navigate('UserProfile', { userId: String(person.id) })}><UserAvatar name={person.name || 'مستخدم Blinkr'} color={colors.accent} size={42} /><View style={styles.resultCopy}><Text style={styles.resultTitle}>{person.name || 'مستخدم Blinkr'}</Text>{person.bio ? <Text style={styles.resultSub} numberOfLines={1}>{person.bio}</Text> : null}</View><Ionicons name="chevron-forward" size={18} color={colors.textFaint} /></Pressable>)}</View></Section> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'movies' || tab === 'tv') && media.length > 0 ? <Section title={tab === 'all' ? 'الأفلام والمسلسلات' : tab === 'movies' ? 'الأفلام' : 'المسلسلات'} action={() => setTab(tab === 'tv' ? 'tv' : 'movies')}><View style={styles.mediaGrid}>{media.slice(0, tab === 'all' ? 6 : 30).map((item) => <PosterCard key={`${item.mediaType}-${item.id}`} item={item} width={posterCardWidth} onPress={() => { if (mediaOnly) { lib.toggleLike({ mediaType: item.mediaType, mediaId: item.id, title: item.title, posterPath: item.posterPath }); navigation.goBack(); } else openCatalogItem(navigation, { mediaType: item.mediaType, mediaId: item.id, title: item.title, posterPath: item.posterPath, date: item.date, voteAverage: item.voteAverage }); }} />)}</View></Section> : null}
          {trendingCatalogOnly && booksTrending && comicsTrending && mixedTrendingCatalog.length > 0 ? <Section title={t("الكتب والكوميك الرائجة")} hideHeader={trendingCatalogOnly}><View style={styles.mediaGrid}>{mixedTrendingCatalog.map((entry) => entry.kind === 'book' ? <BookCard key={`book-${entry.item.workId}`} book={entry.item} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'book', mediaId: entry.item.workId, book: entry.item, title: entry.item.title, posterPath: entry.item.coverUrl })} /> : <ComicCard key={`comic-${entry.item.id}`} comic={entry.item} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'comic', mediaId: entry.item.id, comic: entry.item, title: entry.item.title, posterPath: entry.item.coverUrl })} />)}</View></Section> : null}
          {trendingCatalogOnly && booksTrending && !comicsTrending && books.length > 0 ? <Section title={t("الكتب الرائجة عالميًا")} hideHeader={trendingCatalogOnly}><View style={styles.mediaGrid}>{books.map((book) => <BookCard key={book.workId} book={book} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'book', mediaId: book.workId, book, title: book.title, posterPath: book.coverUrl })} />)}</View></Section> : null}
          {trendingCatalogOnly && comicsTrending && !booksTrending && comics.length > 0 ? <Section title={t("الكوميك الرائجة")} hideHeader={trendingCatalogOnly}><View style={styles.mediaGrid}>{comics.map((comic) => <ComicCard key={comic.id} comic={comic} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'comic', mediaId: comic.id, comic, title: comic.title, posterPath: comic.coverUrl })} />)}</View></Section> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'books') && books.length > 0 ? <Section title={t("الكتب")} action={() => setTab('books')}><View style={styles.mediaGrid}>{(tab === 'all' ? books.slice(0, 6) : books).map((book) => <BookCard key={book.workId} book={book} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'book', mediaId: book.workId, book, title: book.title, posterPath: book.coverUrl })} />)}</View></Section> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'comics') && comics.length > 0 ? <Section title={comicsTrending ? 'الكوميك الرائجة' : 'الكوميك'} action={() => setTab('comics')}><View style={styles.mediaGrid}>{(comicsTrending ? comics : comics.slice(0, tab === 'all' ? 6 : 20)).map((comic) => <ComicCard key={comic.id} comic={comic} width={catalogCardWidth} onPress={() => openCatalogItem(navigation, { mediaType: 'comic', mediaId: comic.id, comic, title: comic.title, posterPath: comic.coverUrl })} />)}</View></Section> : null}
          {tab === 'books' && booksQuery.data && bookPage < booksQuery.data.totalPages ? <Pressable disabled={booksQuery.isFetching} style={styles.loadMore} onPress={() => setBookPage((page) => page + 1)}>{booksQuery.isFetching ? <Skeleton width={110} height={13} /> : <Text style={styles.loadMoreText}>{t("عرض المزيد من الكتب")}</Text>}</Pressable> : null}
          {tab === 'comics' && comicsQuery.data && comicPage < comicsQuery.data.totalPages ? <Pressable disabled={comicsQuery.isFetching} style={styles.loadMore} onPress={() => setComicPage((page) => page + 1)}>{comicsQuery.isFetching ? <Skeleton width={110} height={13} /> : <Text style={styles.loadMoreText}>{t("عرض المزيد من الكوميك")}</Text>}</Pressable> : null}
          {tab === 'books' && booksQuery.isFetching && !booksQuery.data && books.length > 0 ? <ActivityIndicator color={colors.accent} /> : null}
          {tab === 'books' && booksQuery.isError && books.length > 0 ? <Pressable onPress={() => void booksQuery.refetch()} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل المزيد من الكتب — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'history') && historyPeople.length > 0 ? <Section title={t("شخصيات تاريخية")} action={() => setTab('history')}><View>{historyPeople.slice(0, tab === 'all' ? 4 : 25).map((person: any) => { const portrait = typeof person.portrait === 'string' ? person.portrait : typeof person.image === 'string' ? person.image : null; return <View key={person.slug} style={styles.personRow}>{portrait ? <Image source={{ uri: portrait }} style={styles.historyPortrait} contentFit="cover" /> : <View style={[styles.historyPortrait, styles.historyPortraitFallback]}><Ionicons name="person-outline" size={19} color={colors.textFaint} /></View>}<Pressable style={styles.historyCopy} onPress={() => { navigation.navigate('HistoryPerson', { slug: person.slug }); }}><Text style={styles.resultTitle}>{person.name}</Text>{person.summary ? <Text style={styles.resultSub} numberOfLines={2}>{person.summary}</Text> : null}<Text style={styles.historySource}>Humans of History · السيرة والمراجع</Text></Pressable><Pressable onPress={() => toggleHistoryFavorite(person.slug)} hitSlop={10} accessibilityLabel={historyFavorites.includes(person.slug) ? 'إزالة من الشخصيات المحفوظة' : 'حفظ الشخصية'}><Ionicons name={historyFavorites.includes(person.slug) ? 'heart' : 'heart-outline'} size={21} color={historyFavorites.includes(person.slug) ? colors.accent : colors.textFaint} /></Pressable><Pressable onPress={() => { if (person.url) void Linking.openURL(person.url); }} hitSlop={8}><Ionicons name="open-outline" size={18} color={colors.textFaint} /></Pressable></View>; })}</View></Section> : null}
          {!trendingCatalogOnly && (tab === 'all' || tab === 'reviews') && reviews.length > 0 ? <Section title={t("المراجعات")} action={() => setTab('reviews')}><View>{reviews.slice(0, tab === 'all' ? 5 : 50).map((row: any) => <Pressable key={row.review.id} style={styles.reviewRow} onPress={() => openCatalogItem(navigation, { mediaType: (row.review.mediaType === 'book' ? 'book' : row.review.mediaType === 'tv' ? 'tv' : 'movie') as ReviewMediaType, mediaId: row.review.mediaId, title: row.review.title, posterPath: row.review.posterPath })}><UserAvatar name={row.displayName || 'مستخدم'} color={colors.accent} size={38} /><View style={styles.resultCopy}><Text style={styles.reviewAuthor}>{row.displayName || 'مستخدم'} <Text style={styles.reviewMuted}>قيّم</Text></Text><Text style={styles.resultTitle} numberOfLines={1}>{row.review.title}</Text><Text style={styles.reviewText} numberOfLines={2}>{row.review.review}</Text><Text style={styles.rating}>★ {row.review.rating.toFixed(1)}</Text></View></Pressable>)}</View></Section> : null}
          {!trendingCatalogOnly && tab === 'all' && mediaError ? <Pressable onPress={() => setMediaRetry((attempt) => attempt + 1)} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل نتائج الأفلام والمسلسلات — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {!trendingCatalogOnly && tab === 'all' && booksQuery.error ? <Pressable onPress={() => void booksQuery.refetch()} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل نتائج الكتب — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {!trendingCatalogOnly && tab === 'all' && comicsQuery.error ? <Pressable onPress={() => void comicsQuery.refetch()} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل نتائج الكوميك — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {!trendingCatalogOnly && tab === 'all' && authUser && peopleQuery.error ? <Pressable onPress={() => void peopleQuery.refetch()} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل الأشخاص — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {!trendingCatalogOnly && tab === 'all' && authUser && reviewsQuery.error ? <Pressable onPress={() => void reviewsQuery.refetch()} accessibilityRole="button"><Text style={styles.inlineError}>تعذر تحميل المراجعات — اضغط لإعادة المحاولة.</Text></Pressable> : null}
          {showNoResults ? <EmptyState icon="search-outline" title={t("لا توجد نتائج")} message={t("جرّب اسمًا أو عنوانًا أو مؤلفًا أو عبارة مراجعة مختلفة.")} /> : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Section({ title, action, children, hideHeader = false }: { title: string; action?: () => void; children: React.ReactNode; hideHeader?: boolean }) {
  const { t } = useLanguage(); return <View style={styles.section}>{!hideHeader ? <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Pressable onPress={action}><Text style={styles.seeAll}>{t("عرض الكل")}</Text></Pressable> : null}</View> : null}{children}</View>; }

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg }, initialBrowse: { flex: 1, minHeight: 240, justifyContent: 'center' }, header: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '900', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.md, height: 48, borderWidth: 1, borderColor: colors.border }, input: { flex: 1, color: colors.text, fontSize: fontSizes.md }, historyCopy: { flex: 1, minWidth: 0 }, historyPortrait: { width: 46, height: 58, borderRadius: radius.sm, backgroundColor: colors.surface }, historyPortraitFallback: { alignItems: 'center', justifyContent: 'center' }, historySource: { color: colors.textFaint, fontSize: 10, marginTop: 4 }, recentPanel: { marginHorizontal: spacing.lg, marginTop: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing.xs }, recentTitle: { color: colors.text, fontSize: 13, fontWeight: '900' }, clearRecent: { color: colors.accent, fontSize: 12, fontWeight: '800' }, recentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38, borderTopWidth: 1, borderTopColor: colors.border }, recentSelect: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 }, recentText: { flex: 1, color: colors.textDim, fontSize: 13 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md }, categoryCard: { width: '48%', minHeight: 100, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, justifyContent: 'center' }, categoryIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.accent + '18', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm }, categoryLabel: { color: colors.text, fontSize: 14, fontWeight: '900' }, tabsScroll: { height: 52, flexGrow: 0, flexShrink: 0 }, tabs: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs }, tab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 36, paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, tabActive: { backgroundColor: colors.accent, borderColor: colors.accent }, tabText: { color: colors.textDim, fontSize: 12, fontWeight: '800' }, tabTextActive: { color: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 36 }, partialError: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.sm, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border }, partialErrorText: { color: colors.textDim, fontSize: 12, flex: 1 }, partialRetry: { color: colors.accent, fontSize: 12, fontWeight: '800', paddingHorizontal: spacing.sm }, section: { marginBottom: spacing.lg }, sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }, sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' }, seeAll: { color: colors.accent, fontSize: 12, fontWeight: '800' }, personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }, resultCopy: { flex: 1, minWidth: 0 }, resultTitle: { color: colors.text, fontSize: 14, fontWeight: '800' }, resultMeta: { color: colors.textDim, fontSize: 12, marginTop: 3 }, resultSub: { color: colors.textFaint, fontSize: 11, marginTop: 3 }, mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }, reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }, reviewAuthor: { color: colors.text, fontSize: 13, fontWeight: '800' }, reviewMuted: { color: colors.textDim, fontWeight: '500' }, reviewText: { color: colors.textDim, fontSize: 12, lineHeight: 18, marginTop: 3 }, rating: { color: colors.gold, fontSize: 12, fontWeight: '800', marginTop: 3 }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, loadingText: { color: colors.textDim, fontSize: 12 }, inlineError: { color: colors.textFaint, fontSize: 12, paddingVertical: spacing.sm }, loadMore: { minHeight: 42, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md }, loadMoreText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
});
