import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import AppRefreshControl from '../components/AppRefreshControl';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ContentStackParamList } from '../navigation/types';
import { ComicSummary } from '../types/comics';
import { openCatalogItem } from '../lib/catalog-navigation';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import ComicCard from '../components/ComicCard';
import ApiErrorState from '../components/ApiErrorState';
import DetailActionBar from '../components/DetailActionBar';
import FiveStarRating from '../components/FiveStarRating';
import ContentDetailHero from '../components/ContentDetailHero';
import { useAuth } from '../hooks/use-auth';
import { useLibrary } from '../context/LibraryContext';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { readPersistentCache, writePersistentCache } from '../lib/persistent-cache';
import { ContentDetailSkeleton, PosterSkeletonRow } from '../components/Skeleton';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
function normalizeComic(value?: Partial<ComicSummary> | null): ComicSummary | null {
  if (!value) return null;
  const id = Number(value.id);
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (!Number.isInteger(id) || id <= 0 || !title) return null;
  return {
    id,
    title,
    issueNumber: typeof value.issueNumber === 'string' ? value.issueNumber : null,
    volumeName: typeof value.volumeName === 'string' ? value.volumeName : null,
    coverUrl: typeof value.coverUrl === 'string' ? value.coverUrl : null,
    description: typeof value.description === 'string' ? value.description : null,
    deck: typeof value.deck === 'string' ? value.deck : null,
    publisher: typeof value.publisher === 'string' ? value.publisher : null,
    publishDate: typeof value.publishDate === 'string' ? value.publishDate : null,
    creators: Array.isArray(value.creators) ? value.creators.filter((creator): creator is string => typeof creator === 'string' && creator.trim().length > 0) : [],
    rating: typeof value.rating === 'number' && Number.isFinite(value.rating) ? value.rating : null,
    sourceUrl: typeof value.sourceUrl === 'string' ? value.sourceUrl : '',
  };
}

export default function ComicDetailScreen({ mediaId, comic: fallback }: { mediaId: number; comic?: Partial<ComicSummary> }) {
  const { t } = useLanguage();
  const navigation = useNavigation<Nav>();
  const id = Number(mediaId);
  const { user } = useAuth();
  const lib = useLibrary();
  const [cachedComic, setCachedComic] = useState<Partial<ComicSummary> | undefined>(undefined);
  const validId = Number.isInteger(id) && id > 0;
  const detailQuery = trpc.comics.detail.useQuery({ id }, { enabled: false as boolean, retry: false, staleTime: 30 * 60 * 1000 });
  useEffect(() => {
    void readPersistentCache<Partial<ComicSummary>>(`comic-detail:${id}`).then((value) => { if (value) setCachedComic((current) => current ?? value); });
  }, [id]);
  useEffect(() => {
    if (detailQuery.data) void writePersistentCache(`comic-detail:${id}`, detailQuery.data);
  }, [id, detailQuery.data]);
  const comic = useMemo(() => normalizeComic(detailQuery.data ?? cachedComic ?? fallback), [detailQuery.data, cachedComic, fallback]);
  const statusQuery = trpc.library.getStatus.useQuery({ mediaType: 'comic', mediaId: id }, { enabled: Boolean(user), retry: false });
  const setStatusMutation = trpc.library.setStatus.useMutation();
  const removeStatusMutation = trpc.library.removeStatus.useMutation();
  const saveReviewMutation = trpc.reviews.save.useMutation();
  const myReviewQuery = trpc.reviews.getMine.useQuery({ mediaType: 'comic', mediaId: id }, { enabled: Boolean(user), retry: false });
  const similarQuery = trpc.comics.similar.useQuery({ id, title: comic?.title ?? '', publisher: comic?.publisher ?? null, limit: 8 }, { enabled: false as boolean, retry: false, staleTime: 10 * 60 * 1000 });
  const info = useMemo(() => [comic?.issueNumber ? `العدد ${comic.issueNumber}` : null, comic?.publishDate, comic?.publisher].filter(Boolean), [comic]);

  if (!validId) return <View style={styles.safe}><ApiErrorState message="معرّف الكوميك غير صالح. أعد فتحه من القائمة." onRetry={() => navigation.goBack()} /></View>;
  if (detailQuery.isLoading && !comic) return <ContentDetailSkeleton kind="comic" />;
  if (detailQuery.isError && !comic) return <View style={styles.safe}><ApiErrorState message="تعذر تحميل تفاصيل الكوميك الآن." onRetry={() => void detailQuery.refetch()} /></View>;
  if (!comic) return <View style={styles.safe}><ApiErrorState message="بيانات الكوميك غير مكتملة. أعد المحاولة." onRetry={() => void detailQuery.refetch()} /></View>;

  const mediaRef = { mediaType: 'comic' as const, mediaId: id, title: comic.title, posterPath: comic.coverUrl, date: comic.publishDate ?? undefined };
  const completed = lib.isWatched('comic', id) || statusQuery.data?.status === 'watched';
  const isReading = statusQuery.data?.status === 'watching';
  const inList = lib.isInWatchlist('comic', id) || statusQuery.data?.status === 'watchlist';
  const rating = lib.getLatestRating('comic', id) ?? myReviewQuery.data?.rating ?? 0;
  const requireSignIn = () => Alert.alert('يلزم تسجيل الدخول', 'سجّل الدخول لحفظ حالة القراءة والمراجعة.', [{ text: 'حسنًا' }]);
  const syncStatus = async (status: 'watched' | 'watching' | 'watchlist' | null) => {
    if (!user) { requireSignIn(); return; }
    try {
      if (status) await setStatusMutation.mutateAsync({ ...mediaRef, status });
      else await removeStatusMutation.mutateAsync({ mediaType: 'comic', mediaId: id });
      await statusQuery.refetch();
    } catch (error) {
      Alert.alert('تعذرت مزامنة الحالة', error instanceof Error ? error.message : 'تحقق من الاتصال وحاول مرة أخرى.');
    }
  };

  return <View style={styles.safe}><View style={styles.topBar}><Pressable onPress={() => navigation.goBack()} style={styles.iconButton}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable><Text style={styles.topTitle}>{t("تفاصيل الكوميك")}</Text><View style={styles.iconButton} /></View><ScrollView style={styles.scroll} refreshControl={<AppRefreshControl />} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <ContentDetailHero title={comic.title} imageUri={comic.coverUrl} fallbackIcon="book-outline" metadata={info} scoreText={comic.rating != null ? comic.rating.toFixed(1) : null} >
      {comic.volumeName ? <Text style={styles.volume}>{comic.volumeName}</Text> : null}
      {comic.creators.length ? <View style={styles.creatorRow}>{comic.creators.map((creator) => <Pressable key={creator} onPress={() => navigation.navigate('ComicCreator', { creatorName: creator, excludeId: id })}><Text style={styles.creators}>{creator}</Text></Pressable>)}</View> : null}
    </ContentDetailHero>

    <DetailActionBar completed={completed} inList={inList} completionLabel={t("تمت قراءته")} listLabel={t("قائمة القراءة")} onReview={() => navigation.navigate('ReviewModal', { mediaType: 'comic', mediaId: id, title: comic.title, posterPath: comic.coverUrl })} onToggleList={() => void syncStatus(inList ? null : 'watchlist')} onToggleCompleted={() => { lib.toggleWatchedQuick(mediaRef); void syncStatus(completed ? null : 'watched'); }} inProgress={isReading} inProgressLabel={t("أقرأ الآن")} startProgressLabel={t("بدء القراءة")} onToggleInProgress={() => void syncStatus(isReading ? null : 'watching')} rating={rating} onRatingChange={(value) => { lib.setQuickRating(mediaRef, value); if (user) void saveReviewMutation.mutateAsync({ mediaType: 'comic', mediaId: id, title: comic.title, posterPath: comic.coverUrl, rating: value, review: myReviewQuery.data?.review ?? '', spoiler: false, watchedDate: myReviewQuery.data?.watchedDate ? new Date(myReviewQuery.data.watchedDate).toISOString() : new Date().toISOString() }).then(() => myReviewQuery.refetch()).catch((error) => Alert.alert('تعذر حفظ التقييم', error instanceof Error ? error.message : 'حاول مرة أخرى.')); }} />
    {myReviewQuery.data ? <Pressable style={styles.ownReviewCard} onPress={() => navigation.navigate('ReviewModal', { mediaType: 'comic', mediaId: id, title: comic.title, posterPath: comic.coverUrl })} accessibilityRole="button"><View style={styles.ownReviewHeader}><Text style={styles.sectionTitle}>{t("مراجعتك")}</Text><FiveStarRating rating={myReviewQuery.data.rating} size={15} /></View>{myReviewQuery.data.review ? <Text style={styles.description}>{myReviewQuery.data.review}</Text> : <Text style={styles.muted}>{t("اضغط لتعديل تقييمك.")}</Text>}</Pressable> : null}
    {comic.description || comic.deck ? <View style={styles.section}><Text style={styles.sectionTitle}>{t("نبذة")}</Text><Text style={styles.description}>{comic.description ?? comic.deck}</Text></View> : null}
    <View style={styles.section}><Text style={styles.sectionTitle}>كوميك مشابهة</Text>{similarQuery.isLoading ? <PosterSkeletonRow count={3} /> : similarQuery.isError ? <Text style={styles.muted}>تعذر تحميل الكوميك المشابهة.</Text> : (similarQuery.data ?? []).length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.similarList}>{(similarQuery.data ?? []).filter((item) => Boolean(item.coverUrl)).map((item) => <ComicCard key={item.id} comic={item} width={112} onPress={() => openCatalogItem(navigation, { mediaType: 'comic', mediaId: item.id, comic: item, title: item.title, posterPath: item.coverUrl })} />)}</ScrollView> : <Text style={styles.muted}>لا توجد كوميك مشابهة بأغلفة متاحة حاليًا.</Text>}</View>
  </ScrollView></View>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.bg }, topBar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }, topTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: fontSizes.md, fontWeight: '800' }, iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, scroll: { flex: 1, minHeight: 1, width: '100%' }, content: { flexGrow: 1, minHeight: '100%', padding: spacing.lg, paddingBottom: spacing.xl * 2 }, hero: { flexDirection: 'row-reverse', gap: spacing.md }, coverFrame: { width: 132, height: 194, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface }, cover: { width: '100%', height: '100%' }, fallback: { alignItems: 'center', justifyContent: 'center' }, heroCopy: { flex: 1, gap: spacing.sm, alignItems: 'flex-end' }, title: { color: colors.text, fontSize: fontSizes.xl, lineHeight: 28, fontWeight: '900', textAlign: 'right', writingDirection: 'rtl' }, volume: { color: colors.accent, fontSize: fontSizes.md, fontWeight: '700', textAlign: 'right', writingDirection: 'rtl' }, creatorRow: { gap: 4 }, creators: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '700' }, meta: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'right', writingDirection: 'rtl' }, rating: { color: colors.gold, fontSize: fontSizes.sm, fontWeight: '800' }, ownReviewCard: { marginTop: spacing.lg, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }, ownReviewHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm }, section: { marginTop: spacing.xl }, sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', marginBottom: spacing.sm }, description: { color: colors.textDim, fontSize: fontSizes.md, lineHeight: 24 }, similarList: { gap: spacing.md, paddingLeft: spacing.sm }, muted: { color: colors.textFaint, fontSize: fontSizes.sm }, center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: spacing.sm } });
