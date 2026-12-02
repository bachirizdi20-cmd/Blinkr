import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import AppRefreshControl from '../components/AppRefreshControl';
import BookCard from '../components/BookCard';
import ComicCard from '../components/ComicCard';
import EmptyState from '../components/EmptyState';
import GeneralErrorState from '../components/GeneralErrorState';
import RatingStepper from '../components/RatingStepper';
import { useAuth } from '../hooks/use-auth';
import { useLibrary } from '../context/LibraryContext';
import { trpc } from '../lib/trpc';
import { isAnimeItem } from '../lib/media-categories';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { BookSummary } from '../types/books';
import { ComicSummary } from '../types/comics';
import { ReviewMediaType } from '../types/tmdb';

type Category = 'all' | 'movie' | 'tv' | 'anime' | 'book' | 'comic';
type TmdbItem = {
  id: number;
  media_type?: 'movie' | 'tv';
  title?: string;
  name?: string;
  poster_path?: string | null;
  posterPath?: string | null;
  overview?: string;
  vote_average?: number;
  voteAverage?: number;
  first_air_date?: string;
  release_date?: string;
  genre_ids?: number[];
  original_language?: string;
};
type SelectableItem = TmdbItem | BookSummary | ComicSummary;
type ReviewSelection = {
  mediaType: ReviewMediaType;
  mediaId: number;
  title: string;
  posterPath: string | null;
  genreIds: number[];
  mediaSource?: 'hardcover';
};

const CATEGORIES: { key: Category; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { key: 'all', label: 'الكل', icon: 'sparkles-outline' },
  { key: 'movie', label: 'أفلام', icon: 'film-outline' },
  { key: 'tv', label: 'مسلسلات', icon: 'tv-outline' },
  { key: 'anime', label: 'أنمي', icon: 'color-wand-outline' },
  { key: 'book', label: 'كتب', icon: 'book-outline' },
  { key: 'comic', label: 'كوميكس', icon: 'albums-outline' },
];

function getSelection(item: SelectableItem): ReviewSelection {
  if ('workId' in item) {
    return {
      mediaType: 'book',
      mediaId: item.workId,
      title: item.title,
      posterPath: item.coverUrl,
      genreIds: [],
      mediaSource: 'hardcover',
    };
  }
  if ('coverUrl' in item) {
    return {
      mediaType: 'comic',
      mediaId: item.id,
      title: item.title,
      posterPath: item.coverUrl,
      genreIds: [],
    };
  }
  return {
    mediaType: item.media_type ?? (item.title ? 'movie' : 'tv'),
    mediaId: item.id,
    title: item.title ?? item.name ?? 'عنوان بلا اسم',
    posterPath: item.posterPath ?? item.poster_path ?? null,
    genreIds: item.genre_ids ?? [],
  };
}

function mediaLabel(type: ReviewMediaType) {
  if (type === 'book') return 'كتاب';
  if (type === 'comic') return 'كوميكس';
  if (type === 'tv') return 'مسلسل';
  if (type === 'game') return 'لعبة';
  return 'فيلم';
}

export default function CreateScreen() {
  const [selectedItem, setSelectedItem] = useState<SelectableItem | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();
  const library = useLibrary();
  const saveReviewMutation = trpc.reviews.save.useMutation();

  const selection = useMemo(
    () => selectedItem ? getSelection(selectedItem) : null,
    [selectedItem],
  );

  const publishReview = async () => {
    if (!selection) {
      Alert.alert('اختر عنوانًا أولًا', 'اختر فيلمًا أو مسلسلًا أو كتابًا أو كوميكس قبل النشر.');
      return;
    }
    if (!user) {
      Alert.alert('يلزم تسجيل الدخول', 'سجّل الدخول لنشر مراجعتك.');
      return;
    }
    const text = review.trim();
    if (rating === 0 && !text) {
      Alert.alert('أضف تقييمًا أو مراجعة', 'اختر تقييمًا أو اكتب رأيك قبل النشر.');
      return;
    }

    setSaving(true);
    try {
      const watchedDate = new Date().toISOString();
      await saveReviewMutation.mutateAsync({
        mediaType: selection.mediaType,
        mediaId: selection.mediaId,
        ...(selection.mediaSource ? { mediaSource: selection.mediaSource } : {}),
        title: selection.title,
        posterPath: selection.posterPath,
        rating,
        review: text,
        spoiler: false,
        watchedDate,
      });
      library.addDiaryEntry({
        mediaType: selection.mediaType,
        mediaId: selection.mediaId,
        title: selection.title,
        posterPath: selection.posterPath,
        genreIds: selection.genreIds,
        watchedDate: watchedDate.slice(0, 10),
        rating,
        review: text,
        rewatch: false,
        spoiler: false,
      });
      Alert.alert('تم نشر المراجعة', 'ظهرت مراجعتك بنجاح.');
      setSelectedItem(null);
      setRating(0);
      setReview('');
      setPickerVisible(false);
    } catch (error) {
      Alert.alert('تعذر نشر المراجعة', error instanceof Error ? error.message : 'تحقق من الاتصال ثم حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  if (pickerVisible) {
    return (
      <ContentPicker
        onClose={() => setPickerVisible(false)}
        onSelect={(item) => {
          setSelectedItem(item);
          setPickerVisible(false);
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView
        style={styles.editorScroll}
        contentContainerStyle={styles.editorContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<AppRefreshControl />}
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>BLINKR</Text>
          <Text style={styles.title}>إنشاء مراجعة</Text>
          <Text style={styles.subtitle}>وثّق ما شاهدت أو قرأت وشارك رأيك.</Text>
        </View>

        <View style={styles.section}>
          <SectionHeading title="العمل" subtitle="اختر العمل الذي تريد مراجعته" />
          {selection ? (
            <View style={styles.selectedCard}>
              <View style={styles.selectedInfo}>
                <View style={styles.selectedPosterWrap}>
                  {selection.posterPath ? (
                    <Image
                      source={{ uri: selection.mediaType === 'book' || selection.mediaType === 'comic'
                        ? selection.posterPath
                        : 'https://image.tmdb.org/t/p/w342' + selection.posterPath }}
                      style={styles.selectedPoster}
                      contentFit="cover"
                      transition={180}
                    />
                  ) : (
                    <View style={[styles.selectedPoster, styles.posterFallback]}>
                      <Ionicons name="image-outline" size={25} color={colors.textFaint} />
                    </View>
                  )}
                </View>
                <View style={styles.selectedText}>
                  <Text style={styles.selectedType}>{mediaLabel(selection.mediaType)}</Text>
                  <Text style={styles.selectedTitle} numberOfLines={2}>{selection.title}</Text>
                  <Text style={styles.selectedHint}>جاهز لإضافة تقييمك</Text>
                </View>
              </View>
              <View style={styles.selectedActions}>
                <Pressable onPress={() => setPickerVisible(true)} style={styles.changeButton} accessibilityRole="button">
                  <Ionicons name="swap-horizontal-outline" size={15} color={colors.accent} />
                  <Text style={styles.changeText}>تغيير العنوان</Text>
                </Pressable>
                <Pressable onPress={() => setSelectedItem(null)} style={styles.removeButton} accessibilityRole="button">
                  <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  <Text style={styles.removeText}>إزالة</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setPickerVisible(true)}
              style={({ pressed }) => [styles.addCard, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="اختيار فيلم أو كتاب أو عمل آخر"
            >
              <View style={styles.addIcon}><Ionicons name="add" size={27} color={colors.bg} /></View>
              <View style={styles.addCopy}>
                <Text style={styles.addTitle}>اختر عنوانًا</Text>
                <Text style={styles.addSubtitle}>أفلام، مسلسلات، أنمي، كتب وكوميكس</Text>
              </View>
              <Ionicons name="chevron-back" size={19} color={colors.textFaint} />
            </Pressable>
          )}
        </View>

        <View style={styles.section}>
          <SectionHeading title="تقييمك" subtitle="يمكنك ترك التقييم فارغًا إذا أردت كتابة مراجعة فقط" />
          <View style={styles.ratingPanel}>
            <RatingStepper rating={rating} onChange={setRating} label="التقييم من 10" />
            <Text style={styles.ratingNote}>استخدم + و− لتحديد تقييمك</Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.reviewHeading}>
            <View>
              <Text style={styles.sectionTitle}>مراجعتك</Text>
              <Text style={styles.sectionSubtitle}>ما رأيك في هذا العمل؟</Text>
            </View>
            <Text style={styles.counter}>{review.length}/1000</Text>
          </View>
          <TextInput
            style={styles.reviewInput}
            value={review}
            onChangeText={(value) => setReview(value.slice(0, 1000))}
            placeholder="اكتب مراجعتك هنا..."
            placeholderTextColor={colors.textFaint}
            multiline
            textAlignVertical="top"
            maxLength={1000}
            accessibilityLabel="نص المراجعة"
          />
          <Text style={styles.helperText}>اكتب انطباعك، أكثر ما أعجبك، أو ما لم يعجبك.</Text>
        </View>

        <Pressable
          onPress={publishReview}
          disabled={saving}
          style={({ pressed }) => [styles.publishButton, pressed && styles.pressed, saving && styles.disabled]}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color={colors.bg} /> : <Ionicons name="send" size={17} color={colors.bg} />}
          <Text style={styles.publishText}>{saving ? 'جارٍ النشر...' : 'نشر المراجعة'}</Text>
        </Pressable>
        <View style={styles.bottomSpace} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionSubtitle}>{subtitle}</Text>
    </View>
  );
}

function ContentPicker({ onClose, onSelect }: { onClose: () => void; onSelect: (item: SelectableItem) => void }) {
  const [category, setCategory] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [bookPage, setBookPage] = useState(1);
  const [comicPage, setComicPage] = useState(1);
  const [tmdbItems, setTmdbItems] = useState<TmdbItem[]>([]);
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [comics, setComics] = useState<ComicSummary[]>([]);
  const { width } = useWindowDimensions();
  const trimmed = query.trim();
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const searching = debouncedQuery.length >= 2 && debouncedQuery === trimmed;
  const bookMode = category === 'book';
  const comicMode = category === 'comic';

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(trimmed), 300);
    return () => clearTimeout(timer);
  }, [trimmed]);

  useEffect(() => {
    setPage(1);
    setBookPage(1);
    setComicPage(1);
    setTmdbItems([]);
    setBooks([]);
    setComics([]);
  }, [category, debouncedQuery]);

  const tmdbPath = searching ? '/search/multi' : '/trending/all/week';
  const tmdbQuery = trpc.tmdb.get.useQuery(
    { path: tmdbPath, params: { page, include_adult: false, ...(searching ? { query: debouncedQuery } : {}) } },
    { retry: 1, enabled: !bookMode && !comicMode },
  );
  const bookQuery = trpc.books.search.useQuery(
    { query: debouncedQuery, page: bookPage, limit: 20 },
    { retry: 1, enabled: bookMode && searching },
  );
  const comicQuery = trpc.comics.search.useQuery(
    { query: debouncedQuery, page: comicPage, limit: 20 },
    { retry: 1, enabled: comicMode && searching },
  );

  useEffect(() => {
    if (!tmdbQuery.data || bookMode || comicMode) return;
    const next = ((tmdbQuery.data as any).results ?? []).filter((item: TmdbItem) =>
      item.media_type === 'movie' || item.media_type === 'tv' ||
      (!item.media_type && Boolean(item.title || item.release_date || item.first_air_date)),
    );
    setTmdbItems((current) => page === 1
      ? next
      : [...current, ...next.filter((item: TmdbItem) =>
          !current.some((old) => old.id === item.id && old.media_type === item.media_type),
        )],
    );
  }, [tmdbQuery.data, page, bookMode, comicMode]);

  useEffect(() => {
    if (!bookQuery.data || !searching || !bookMode || bookQuery.data.page !== bookPage) return;
    setBooks((current) => bookPage === 1
      ? bookQuery.data.results
      : [...current, ...bookQuery.data.results.filter((book) => !current.some((old) => old.workId === book.workId))],
    );
  }, [bookQuery.data, bookPage, searching, bookMode]);

  useEffect(() => {
    if (!comicQuery.data || !searching || !comicMode) return;
    const next = comicQuery.data.results ?? [];
    setComics((current) => comicPage === 1
      ? next
      : [...current, ...next.filter((comic) => !current.some((old) => old.id === comic.id))],
    );
  }, [comicQuery.data, comicPage, searching, comicMode]);

  const filteredTmdb = useMemo(() => tmdbItems.filter((item) => {
    const type = item.media_type ?? (item.title ? 'movie' : 'tv');
    if (category === 'all') return true;
    if (category === 'anime') return isAnimeItem(item.genre_ids, item.original_language);
    return type === category;
  }), [tmdbItems, category]);

  const tmdbPages = Number((tmdbQuery.data as any)?.total_pages ?? 1);
  const bookPages = Number(bookQuery.data?.totalPages ?? 1);
  const comicPages = Number(comicQuery.data?.totalPages ?? 1);
  const loading = bookMode ? bookQuery.isLoading : comicMode ? comicQuery.isLoading : tmdbQuery.isLoading;
  const failed = bookMode ? bookQuery.isError : comicMode ? comicQuery.isError : tmdbQuery.isError;
  const hasResults = bookMode ? books.length > 0 : comicMode ? comics.length > 0 : filteredTmdb.length > 0;
  const retry = () => {
    if (bookMode) void bookQuery.refetch();
    else if (comicMode) void comicQuery.refetch();
    else void tmdbQuery.refetch();
  };
  const loadMore = () => {
    if (bookMode && !bookQuery.isFetching && bookPage < bookPages) setBookPage((value) => value + 1);
    else if (comicMode && !comicQuery.isFetching && comicPage < comicPages) setComicPage((value) => value + 1);
    else if (!bookMode && !comicMode && !tmdbQuery.isFetching && page < tmdbPages) setPage((value) => value + 1);
  };
  const cardWidth = Math.max(88, Math.floor((width - spacing.lg * 2 - spacing.md * 2) / 3));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.pickerHeader}>
        <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="العودة إلى كتابة المراجعة">
          <Ionicons name="arrow-forward" size={21} color={colors.text} />
        </Pressable>
        <View style={styles.pickerHeaderText}>
          <Text style={styles.pickerTitle}>اختيار عنوان</Text>
          <Text style={styles.pickerSubtitle}>ابحث في مكتبة Blinkr</Text>
        </View>
        <View style={styles.headerMark}><Ionicons name="search" size={19} color={colors.accent} /></View>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={19} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={bookMode ? 'اسم الكتاب أو المؤلف...' : comicMode ? 'اسم الكوميكس أو الناشر...' : 'اسم الفيلم أو المسلسل أو الأنمي...'}
          placeholderTextColor={colors.textFaint}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="البحث عن عنوان"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="مسح البحث">
            <Ionicons name="close-circle" size={19} color={colors.textFaint} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryStrip} keyboardShouldPersistTaps="handled">
        {CATEGORIES.map((item) => {
          const active = category === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setCategory(item.key)}
              style={[styles.categoryChip, active && styles.categoryChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={item.icon} size={14} color={active ? colors.bg : colors.textDim} />
              <Text style={[styles.categoryLabel, active && styles.categoryLabelActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.resultsHeader}>
        <Text style={styles.resultsTitle}>{searching ? 'نتائج البحث' : bookMode || comicMode ? 'البحث' : 'رائج هذا الأسبوع'}</Text>
        <Text style={styles.resultsHint}>{searching ? 'اختر عملاً للمتابعة' : 'اختر تصنيفًا أو اكتب اسم العمل'}</Text>
      </View>

      {bookMode && !searching ? (
        <View style={styles.emptyArea}><EmptyState icon="book-outline" title="ابحث عن كتاب" message="اكتب اسم كتاب أو مؤلف لعرض النتائج والأغلفة." /></View>
      ) : comicMode && !searching ? (
        <View style={styles.emptyArea}><EmptyState icon="albums-outline" title="ابحث عن كوميكس" message="اكتب اسم سلسلة أو مؤلف للعثور على الكوميكس." /></View>
      ) : loading && !hasResults ? (
        <View style={styles.loadingArea}><ActivityIndicator color={colors.accent} size="large" /><Text style={styles.loadingText}>جارٍ تحميل العناوين...</Text></View>
      ) : failed && !hasResults ? (
        <View style={styles.emptyArea}><GeneralErrorState title="تعذر تحميل النتائج" message="تحقق من اتصال الإنترنت ثم حاول مرة أخرى." onRetry={retry} /></View>
      ) : bookMode ? (
        <FlatList
          key="books"
          style={styles.resultsList}
          data={books}
          numColumns={3}
          keyExtractor={(item) => String(item.workId)}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          keyboardShouldPersistTaps="handled"
          refreshControl={<AppRefreshControl onRefresh={retry} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.55}
          ListEmptyComponent={!bookQuery.isFetching ? <EmptyState icon="search-outline" title="لم نعثر على كتب" message="جرّب عنوانًا أو اسم مؤلف مختلفًا." /> : null}
          ListFooterComponent={bookQuery.isFetching && books.length > 0 ? <ActivityIndicator color={colors.accent} style={styles.footerLoader} /> : null}
          renderItem={({ item }) => <BookCard book={item} width={cardWidth} onPress={() => onSelect(item)} />}
        />
      ) : comicMode ? (
        <FlatList
          key="comics"
          style={styles.resultsList}
          data={comics}
          numColumns={3}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          keyboardShouldPersistTaps="handled"
          refreshControl={<AppRefreshControl onRefresh={retry} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.55}
          ListEmptyComponent={!comicQuery.isFetching ? <EmptyState icon="search-outline" title="لم نعثر على كوميكس" message="جرّب اسمًا أو مؤلفًا مختلفًا." /> : null}
          ListFooterComponent={comicQuery.isFetching && comics.length > 0 ? <ActivityIndicator color={colors.accent} style={styles.footerLoader} /> : null}
          renderItem={({ item }) => <ComicCard comic={item} width={cardWidth} onPress={() => onSelect(item)} />}
        />
      ) : (
        <FlatList
          key="tmdb"
          style={styles.resultsList}
          data={filteredTmdb}
          numColumns={3}
          keyExtractor={(item) => (item.media_type ?? (item.title ? 'movie' : 'tv')) + '-' + item.id}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.gridRow}
          keyboardShouldPersistTaps="handled"
          refreshControl={<AppRefreshControl onRefresh={retry} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.55}
          ListEmptyComponent={!tmdbQuery.isFetching ? <EmptyState icon="search-outline" title={searching ? 'لم نعثر على عناوين' : 'لا توجد عناوين'} message="جرّب البحث بكلمات أخرى." /> : null}
          ListFooterComponent={tmdbQuery.isFetching && tmdbItems.length > 0 ? <ActivityIndicator color={colors.accent} style={styles.footerLoader} /> : null}
          renderItem={({ item }) => <TmdbResultCard item={item} width={cardWidth} onPress={() => onSelect(item)} />}
        />
      )}
    </SafeAreaView>
  );
}

function TmdbResultCard({ item, width, onPress }: { item: TmdbItem; width: number; onPress: () => void }) {
  const type = item.media_type ?? (item.title ? 'movie' : 'tv');
  const title = item.title ?? item.name ?? 'عنوان بلا اسم';
  const poster = item.posterPath ?? item.poster_path;
  const year = (item.release_date ?? item.first_air_date ?? '').slice(0, 4);
  const vote = Number(item.voteAverage ?? item.vote_average ?? 0);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.resultCard, { width }, pressed && styles.resultPressed]} accessibilityRole="button" accessibilityLabel={'اختيار ' + title}>
      <View style={[styles.resultPosterWrap, { height: width * 1.48 }]}>
        {poster ? (
          <Image source={{ uri: 'https://image.tmdb.org/t/p/w342' + poster }} style={styles.resultPoster} contentFit="cover" transition={160} />
        ) : (
          <View style={[styles.resultPoster, styles.posterFallback]}><Ionicons name="image-outline" size={27} color={colors.textFaint} /></View>
        )}
        <View style={styles.typeTag}><Text style={styles.typeTagText}>{type === 'tv' ? 'مسلسل' : 'فيلم'}</Text></View>
      </View>
      <Text style={styles.resultName} numberOfLines={2}>{title}</Text>
      <View style={styles.resultMeta}>
        {year ? <Text style={styles.resultYear}>{year}</Text> : <View />}
        {vote > 0 ? <View style={styles.vote}><Ionicons name="star" size={10} color={colors.gold} /><Text style={styles.voteText}>{vote.toFixed(1)}</Text></View> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, minHeight: 0, width: '100%', backgroundColor: colors.bg },
  editorScroll: { flex: 1, minHeight: 0, width: '100%' },
  editorContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  header: { alignItems: 'flex-end', paddingTop: spacing.lg, paddingBottom: spacing.xl },
  eyebrow: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: colors.text, fontSize: 27, fontWeight: '900', marginTop: 5, textAlign: 'right' },
  subtitle: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: 6, textAlign: 'right' },
  section: { marginBottom: spacing.xl },
  sectionHeading: { alignItems: 'flex-end', marginBottom: spacing.md },
  sectionTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900', textAlign: 'right' },
  sectionSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 4, textAlign: 'right' },
  addCard: { minHeight: 92, flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  addIcon: { width: 46, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  addCopy: { flex: 1, alignItems: 'flex-end' },
  addTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900', textAlign: 'right' },
  addSubtitle: { color: colors.textDim, fontSize: fontSizes.xs, marginTop: 4, textAlign: 'right' },
  selectedCard: { padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  selectedInfo: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md },
  selectedPosterWrap: { width: 66, height: 94, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  selectedPoster: { width: '100%', height: '100%' },
  posterFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  selectedText: { flex: 1, alignItems: 'flex-end', gap: 5 },
  selectedType: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '900' },
  selectedTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900', textAlign: 'right' },
  selectedHint: { color: colors.textFaint, fontSize: fontSizes.xs, textAlign: 'right' },
  selectedActions: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.md, paddingTop: spacing.md },
  changeButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5 },
  changeText: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  removeButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5 },
  removeText: { color: colors.danger, fontSize: fontSizes.xs, fontWeight: '800' },
  ratingPanel: { paddingVertical: spacing.lg, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', gap: spacing.sm },
  ratingNote: { color: colors.textFaint, fontSize: fontSizes.xs },
  reviewHeading: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  counter: { color: colors.textFaint, fontSize: fontSizes.xs, fontVariant: ['tabular-nums'] },
  reviewInput: { minHeight: 156, maxHeight: 260, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, color: colors.text, fontSize: fontSizes.md, lineHeight: 23, textAlign: 'right' },
  helperText: { color: colors.textFaint, fontSize: fontSizes.xs, textAlign: 'right', marginTop: spacing.sm },
  publishButton: { minHeight: 52, borderRadius: radius.lg, backgroundColor: colors.accent, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.xs },
  publishText: { color: colors.bg, fontSize: fontSizes.md, fontWeight: '900' },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  bottomSpace: { height: spacing.xl },
  pickerHeader: { flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.md },
  closeButton: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  pickerHeaderText: { flex: 1, alignItems: 'flex-end' },
  pickerTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  pickerSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 3 },
  headerMark: { width: 42, height: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  searchBox: { minHeight: 48, marginHorizontal: spacing.lg, paddingHorizontal: spacing.md, flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, color: colors.text, fontSize: fontSizes.sm, textAlign: 'right', paddingVertical: spacing.sm },
  categoryStrip: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  categoryChip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  categoryChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  categoryLabel: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '800' },
  categoryLabelActive: { color: colors.bg },
  resultsHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  resultsTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '900' },
  resultsHint: { color: colors.textFaint, fontSize: 10 },
  resultsList: { flex: 1, minHeight: 0, width: '100%' },
  gridContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  gridRow: { justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.md },
  resultCard: { overflow: 'hidden', marginBottom: spacing.xs },
  resultPosterWrap: { width: '100%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceHigh, position: 'relative' },
  resultPoster: { width: '100%', height: '100%' },
  typeTag: { position: 'absolute', top: 6, right: 6, paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: 'rgba(10,13,18,0.86)' },
  typeTagText: { color: colors.accent, fontSize: 9, fontWeight: '900' },
  resultName: { color: colors.text, fontSize: 11, lineHeight: 15, fontWeight: '800', textAlign: 'right', marginTop: 6 },
  resultMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  resultYear: { color: colors.textFaint, fontSize: 10 },
  vote: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  voteText: { color: colors.gold, fontSize: 10, fontWeight: '800' },
  resultPressed: { opacity: 0.72 },
  emptyArea: { flex: 1, minHeight: 180, justifyContent: 'center', paddingHorizontal: spacing.lg },
  loadingArea: { flex: 1, minHeight: 180, justifyContent: 'center', alignItems: 'center', gap: spacing.sm },
  loadingText: { color: colors.textDim, fontSize: fontSizes.sm },
  footerLoader: { paddingVertical: spacing.lg },
});
