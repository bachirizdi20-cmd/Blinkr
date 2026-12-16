import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import AppRefreshControl from '../components/AppRefreshControl';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { Image } from '../components/AppImage';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import CastRow from '../components/CastRow';
import SectionRow from '../components/SectionRow';
import GenreChips from '../components/GenreChips';
import FiveStarRating from '../components/FiveStarRating';
import ContentDetailHero from '../components/ContentDetailHero';
import DetailActionBar from '../components/DetailActionBar';
import LoadingView from '../components/LoadingView';
import EmptyState from '../components/EmptyState';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { fetchDetail, readCachedDetail, posterUrl, backdropUrl, profileUrl } from '../lib/tmdb';
import { DetailResult, MediaType } from '../types/tmdb';
import { useLibrary, mediaKey } from '../context/LibraryContext';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'Detail'>;

function formatReviewDate(value: string) {
  if (!value) return 'مراجعة من TMDB';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'مراجعة من TMDB' : date.toLocaleDateString('ar', { month: 'short', year: 'numeric' });
}

function formatRuntime(mins: number | null) {
  if (!mins) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h.toLocaleString('ar')} س ${m.toLocaleString('ar')} د` : `${m.toLocaleString('ar')} د`;
}

export default function DetailScreen() {
  const { t } = useLanguage();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const backdropHeight = Math.max(220, Math.min(windowHeight * 0.36, 360));
  const routeMediaType = route.params?.mediaType;
  const isSupportedMediaType = routeMediaType === 'movie' || routeMediaType === 'tv';
  const mediaType: MediaType = isSupportedMediaType ? routeMediaType : 'movie';
  const id = Number(route.params?.id);
  const lib = useLibrary();
  const { user } = useAuth();
  const setStatusMutation = trpc.library.setStatus.useMutation();
  const removeStatusMutation = trpc.library.removeStatus.useMutation();
  const saveReviewMutation = trpc.reviews.save.useMutation();
  const myReviewQuery = trpc.reviews.getMine.useQuery({ mediaType, mediaId: id }, { enabled: !!user, retry: false });
  const myStatusQuery = trpc.library.getStatus.useQuery({ mediaType, mediaId: id }, { enabled: !!user, retry: false });

  const fallbackDetail = useMemo<DetailResult | null>(() => {
    const fallback = route.params?.fallback;
    if (!fallback?.title?.trim()) return null;
    return {
      id,
      mediaType,
      title: fallback.title.trim(),
      overview: fallback.overview ?? '',
      posterPath: fallback.posterPath ?? null,
      backdropPath: fallback.backdropPath ?? null,
      date: fallback.date ?? '',
      voteAverage: Number.isFinite(fallback.voteAverage) ? Number(fallback.voteAverage) : 0,
      voteCount: Number.isFinite(fallback.voteCount) ? Number(fallback.voteCount) : 0,
      popularity: fallback.popularity ?? 0,
      genreIds: Array.isArray(fallback.genreIds) ? fallback.genreIds : [],
      originalLanguage: fallback.originalLanguage ?? '',
      isAnime: fallback.isAnime ?? false,
      genres: [], runtimeMinutes: null, tagline: '', status: '', cast: [], crew: [],
      videos: [], similar: [], seasons: [], numberOfSeasons: 0, numberOfEpisodes: 0, reviews: [],
    };
  }, [route.params?.fallback, id, mediaType]);
  const [detail, setDetail] = useState<DetailResult | null>(fallbackDetail);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    let hasCached = Boolean(fallbackDetail);
    setDetail(fallbackDetail);
    setLoading(true);
    setError(null);
    if (!isSupportedMediaType) {
      setLoading(false);
      setError('نوع المحتوى غير مدعوم في هذه الواجهة. افتح الكتب من واجهة تفاصيل الكتب.');
      return;
    }
    if (!Number.isInteger(id) || id <= 0) {
      setLoading(false);
      setError('معرّف هذا العنوان غير صالح. أعد فتحه من القائمة.');
      return;
    }
    try {
      const cached = await Promise.race([
        readCachedDetail(mediaType, id),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
      ]);
      if (version !== loadVersion.current) return;
      if (cached) {
        hasCached = true;
        setDetail(cached);
        setLoading(false);
      }
    } catch {
      // Cache failures must never block the live request.
    }
    try {
      const data = await Promise.race([
        fetchDetail(mediaType, id),
        new Promise<DetailResult>((_, reject) => setTimeout(() => reject(new Error('TMDB detail request timed out')), 15000)),
      ]);
      if (version !== loadVersion.current) return;
      setDetail(data);
      setError(null);
    } catch (err) {
      console.warn(err);
      if (version === loadVersion.current) setError(hasCached ? 'تعذر تحميل بقية التفاصيل. نعرض بيانات العنوان المتاحة مؤقتًا.' : 'تعذر تحميل بيانات هذا العنوان. تحقق من الاتصال وحاول مجددًا.');
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, [mediaType, id, isSupportedMediaType, fallbackDetail]);

  useEffect(() => {
    void load();
  }, [load]);

  const key = mediaKey(mediaType, id);
  const inWatchlist = lib.isInWatchlist(mediaType, id);
  const liked = lib.isLiked(mediaType, id);
  const watched = lib.isWatched(mediaType, id) || myStatusQuery.data?.status === 'watched';
  const watching = myStatusQuery.data?.status === 'watching';
  const userRating = lib.getLatestRating(mediaType, id) ?? myReviewQuery.data?.rating ?? 0;
  const diaryEntries = lib.getDiaryForMedia(mediaType, id);

  const mediaRef = useMemo(
    () =>
      detail
        ? {
            mediaType,
            mediaId: id,
            title: detail.title,
            posterPath: detail.posterPath,
            date: detail.date,
            genreIds: detail.genreIds,
            voteAverage: detail.voteAverage,
          }
        : null,
    [detail, mediaType, id]
  );

  if (loading && !detail) return <LoadingView />;
  if (!detail) {
    return (
      <View style={styles.stateScreen}>
        <SafeAreaView edges={['top']} style={styles.stateTopBar}>
          <Pressable style={styles.iconBtn} onPress={() => navigation.goBack()} accessibilityLabel="رجوع">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
        </SafeAreaView>
        <ApiErrorState message={error ?? 'هذا العنوان غير متاح حاليًا.'} onRetry={load} />
      </View>
    );
  }

  const trailer = detail.videos.find((v) => v.type === 'Trailer') ?? detail.videos[0];
  const director = detail.crew.find((c) => c.job === 'Director' || c.job === 'Creator');
  const year = detail.date ? detail.date.slice(0, 4) : '—';
  const runtimeLabel =
    mediaType === 'movie'
      ? formatRuntime(detail.runtimeMinutes)
      : `${Number(detail.numberOfSeasons ?? 0).toLocaleString('ar')} موسم`;

  const handleRate = async (rating: number) => {
    if (!mediaRef) return;
    lib.setQuickRating(mediaRef, rating);
    if (!user) return;
    try {
      await saveReviewMutation.mutateAsync({ mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, rating, review: myReviewQuery.data?.review ?? '', spoiler: false, watchedDate: myReviewQuery.data?.watchedDate ? new Date(myReviewQuery.data.watchedDate).toISOString() : new Date().toISOString() });
      await myReviewQuery.refetch();
    } catch (error) {
      Alert.alert('تعذر حفظ التقييم', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    }
  };

  const handleToggleWatched = async () => {
    if (!mediaRef) return;
    lib.toggleWatchedQuick(mediaRef);
    try {
      if (watched) await removeStatusMutation.mutateAsync({ mediaType, mediaId: id });
      else await setStatusMutation.mutateAsync({ mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, status: 'watched' });
      await myStatusQuery.refetch();
    } catch (error) {
      Alert.alert('تعذرت المزامنة', 'احتفظنا بالتغيير على هذا الجهاز. تحقق من اتصالك وحاول مجددًا.');
    }
  };

  const handleSetWatching = async () => {
    if (!mediaRef) return;
    try {
      await setStatusMutation.mutateAsync({ mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, status: watching ? 'watchlist' : 'watching' });
      await myStatusQuery.refetch();
    } catch (error) {
      Alert.alert('تعذرت المزامنة', 'تحقق من اتصالك وحاول مرة أخرى.');
    }
  };

  const handleToggleWatchlist = async () => {
    if (!mediaRef) return;
    lib.toggleWatchlist(mediaRef);
    try {
      if (inWatchlist) await removeStatusMutation.mutateAsync({ mediaType, mediaId: id });
      else await setStatusMutation.mutateAsync({ mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, status: 'watchlist' });
      await myStatusQuery.refetch();
    } catch (error) {
      Alert.alert('تعذرت المزامنة', 'احتفظنا بالتغيير على هذا الجهاز. تحقق من اتصالك وحاول مجددًا.');
    }
  };

  const handleDeleteEntry = (entryId: string) => {
    Alert.alert('حذف من اليوميات', 'هل تريد حذف هذا السجل؟', [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: () => lib.deleteDiaryEntry(entryId) },
    ]);
  };

  const backdrop = backdropUrl(detail.backdropPath, 'w1280');
  const poster = posterUrl(detail.posterPath, 'w342');

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} refreshControl={<AppRefreshControl />} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={{ height: backdropHeight, backgroundColor: colors.surface }}>
          {backdrop && <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" />}
          <LinearGradient colors={['rgba(6,8,11,0.3)', 'transparent', colors.bg]} style={StyleSheet.absoluteFill} />
          <SafeAreaView edges={['top']} style={styles.topBar}>
            <Pressable style={styles.iconBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
            {detail.isAnime && (
              <View style={styles.animeTag}>
                <Text style={styles.animeTagText}>أنمي</Text>
              </View>
            )}
          </SafeAreaView>
        </View>

        {error ? <Pressable style={styles.fallbackNotice} onPress={() => void load()} accessibilityRole="button"><Text style={styles.fallbackNoticeText}>{error} · إعادة المحاولة</Text></Pressable> : null}
        <View style={{ paddingHorizontal: spacing.lg }}>
        <ContentDetailHero
          title={detail.title}
          imageUri={poster}
          fallbackIcon="film-outline"
          metadata={[`${year}  •  ${mediaType === 'movie' ? 'فيلم' : 'مسلسل'}`, ...(runtimeLabel ? [runtimeLabel] : [])]}
          scoreText={Number(detail.voteAverage ?? 0).toFixed(1)}
          scoreLabel={`TMDB · ${Number(detail.voteCount ?? 0).toLocaleString('ar')} تقييم`}
        />
        </View>

        <View style={styles.body}>
          <GenreChips names={detail.genres.map((g) => g.name)} />

          {!!detail.tagline && <Text style={styles.tagline}>"{detail.tagline}"</Text>}

          <DetailActionBar
            completed={watched}
            inList={inWatchlist}
            completionLabel="تمت مشاهدته"
            listLabel="قائمة المشاهدة"
            onReview={() => navigation.navigate('ReviewModal', { mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, genreIds: detail.genreIds })}
            onToggleList={handleToggleWatchlist}
            onToggleCompleted={handleToggleWatched}
            inProgress={watching}
            inProgressLabel="أشاهده الآن"
            startProgressLabel="بدء المشاهدة"
            onToggleInProgress={handleSetWatching}
            rating={userRating}
            onRatingChange={handleRate}
          />

          {trailer && (
            <Pressable
              style={styles.trailerBtn}
              onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${trailer.key}`)}
            >
              <Ionicons name="play-circle" size={20} color={colors.bg} />
              <Text style={styles.trailerText}>مشاهدة الإعلان</Text>
            </Pressable>
          )}

          {myReviewQuery.data && (
            <View style={styles.ownReviewCard}>
              <View style={styles.ownReviewHeader}><Text style={styles.sectionTitle}>{t("مراجعتك")}</Text><FiveStarRating rating={myReviewQuery.data.rating} size={15} /></View>
              {!!myReviewQuery.data.review && <Text style={styles.ownReviewBody}>{myReviewQuery.data.review}</Text>}
            </View>
          )}

          <Text style={styles.sectionTitle}>{t("نبذة")}</Text>
          <Text style={styles.overview}>{detail.overview || 'لا تتوفر نبذة لهذا العنوان.'}</Text>

          {director && (
            <Text style={styles.directorText}>
              <Text style={{ color: colors.textDim }}>{director.job === 'Director' ? 'المخرج' : 'المبتكر'}: </Text>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{director.name}</Text>
            </Text>
          )}
        </View>

        {(detail.cast.length > 0 || detail.crew.length > 0) && (
          <View style={styles.peopleSection}>
            <Text style={[styles.sectionTitle, { paddingHorizontal: spacing.lg }]}>طاقم العمل</Text>
            {detail.cast.length > 0 && (
              <CastRow
                cast={detail.cast}
                onPress={(m) => navigation.navigate('Person', { personId: m.id, name: m.name })}
              />
            )}
            {detail.crew.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crewRow}>
                {detail.crew.slice(0, 8).map((member) => (
                  <Pressable
                    key={`${member.id}-${member.job}`}
                    style={({ pressed }) => [styles.crewCard, pressed && styles.cardPressed]}
                    onPress={() => navigation.navigate('Person', { personId: member.id, name: member.name })}
                  >
                    {member.profile_path ? (
                      <Image source={{ uri: profileUrl(member.profile_path) ?? undefined }} style={styles.crewAvatar} contentFit="cover" />
                    ) : (
                      <View style={[styles.crewAvatar, styles.avatarFallback]}><Ionicons name="person" size={20} color={colors.textFaint} /></View>
                    )}
                    <View style={styles.crewInfo}>
                      <Text style={styles.crewName} numberOfLines={1}>{member.name}</Text>
                      <Text style={styles.crewJob} numberOfLines={1}>{member.job}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        <View style={styles.reviewsSection}>
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>مراجعات TMDB</Text>
              <Text style={styles.sectionSubtitle}>آراء المشاهدين</Text>
            </View>
            {detail.reviews.length > 0 && (
              <Pressable
                style={styles.allReviewsButton}
                onPress={() => navigation.navigate('AllReviews', { mediaType, id, title: detail.title })}
                accessibilityRole="button"
                accessibilityLabel="عرض جميع المراجعات"
              >
                <Text style={styles.allReviewsText}>عرض الكل</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.accent} />
              </Pressable>
            )}
          </View>
          {detail.reviews.length === 0 ? (
            <EmptyState icon="chatbox-ellipses-outline" title="لا توجد مراجعات من TMDB بعد" message="كن أول من يكتب مراجعة لهذا العنوان." />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewsRow}>
              {detail.reviews.map((review) => (
                <Pressable
                  key={review.id}
                  style={({ pressed }) => [styles.reviewCard, { width: Math.min(Math.max(windowWidth * 0.78, 240), 330) }, pressed && styles.cardPressed]}
                  onPress={() => review.url && Linking.openURL(review.url)}
                  accessibilityRole="button"
                  accessibilityLabel={`مراجعة كتبها ${review.author}`}
                >
                  <View style={styles.reviewHeader}>
                    {review.authorAvatarPath ? (
                      <Image source={{ uri: profileUrl(review.authorAvatarPath) ?? undefined }} style={styles.reviewAvatar} contentFit="cover" />
                    ) : (
                      <View style={[styles.reviewAvatar, styles.avatarFallback]}><Ionicons name="person" size={18} color={colors.textFaint} /></View>
                    )}
                    <View style={styles.reviewAuthorBlock}>
                      <Text style={styles.reviewAuthor} numberOfLines={1}>{review.author}</Text>
                      {!!review.authorUsername && <Text style={styles.reviewUsername} numberOfLines={1}>@{review.authorUsername}</Text>}
                    </View>
                    {review.rating !== null && (
                      <View style={styles.reviewRating}><Ionicons name="star" size={13} color={colors.gold} /><Text style={styles.reviewRatingText}>{review.rating}/10</Text></View>
                    )}
                  </View>
                  <Text style={styles.reviewBody} numberOfLines={7}>{review.content.trim()}</Text>
                  <View style={styles.reviewFooter}>
                    <Text style={styles.reviewDate}>{formatReviewDate(review.createdAt)}</Text>
                    <Text style={styles.readReview}>قراءة المراجعة كاملة</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {mediaType === 'tv' && detail.seasons.length > 0 && (
          <View style={{ marginBottom: spacing.lg }}>
            <Text style={[styles.sectionTitle, { paddingHorizontal: spacing.lg }]}>المواسم</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
              {detail.seasons
                .filter((s) => s.season_number > 0 || detail.seasons.length === 1)
                .map((s) => {
                  const sUri = posterUrl(s.poster_path, 'w200');
                  return (
                    <Pressable
                      key={s.id}
                      style={styles.seasonCard}
                      onPress={() => navigation.navigate('Season', { tvId: id, seasonNumber: s.season_number, tvName: detail.title })}
                    >
                      {sUri ? (
                        <Image source={{ uri: sUri }} style={styles.seasonPoster} contentFit="cover" />
                      ) : (
                        <View style={[styles.seasonPoster, styles.posterFallback]}>
                          <Ionicons name="tv-outline" size={24} color={colors.textFaint} />
                        </View>
                      )}
                      <Text numberOfLines={1} style={styles.seasonName}>{s.name}</Text>
                      <Text style={styles.seasonEpCount}>{s.episode_count.toLocaleString('ar')} حلقات</Text>
                    </Pressable>
                  );
                })}
            </ScrollView>
          </View>
        )}

        {diaryEntries.length > 0 && (
          <View style={{ marginBottom: spacing.lg, paddingHorizontal: spacing.lg }}>
            <Text style={styles.sectionTitle}>سجل المشاهدة</Text>
            {diaryEntries.map((entry) => (
              <Pressable
                key={entry.id}
                style={styles.logCard}
                onLongPress={() => handleDeleteEntry(entry.id)}
                onPress={() =>
                  navigation.navigate('ReviewModal', {
                    mediaType,
                    mediaId: id,
                    title: detail.title,
                    posterPath: detail.posterPath,
                    genreIds: detail.genreIds,
                    entryId: entry.id,
                  })
                }
              >
                <View style={styles.logHeader}>
                  <Text style={styles.logDate}>
                    {new Date(entry.watchedDate).toLocaleDateString('ar', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                  {entry.rewatch && <Text style={styles.rewatchTag}>إعادة المشاهدة</Text>}
                </View>
                {!!entry.rating && <FiveStarRating rating={entry.rating} size={15} />}
                {!!entry.review && <Text style={styles.reviewText} numberOfLines={4}>{entry.review}</Text>}
              </Pressable>
            ))}
          </View>
        )}

        {detail.similar.length > 0 && (
          <SectionRow
            title={mediaType === 'movie' ? 'أعمال مشابهة' : 'مسلسلات مشابهة'}
            data={detail.similar}
            onItemPress={(item) => navigation.push('Detail', { mediaType: item.mediaType, id: item.id })}
          />
        )}

        <View style={{ height: spacing.xxl }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackNotice: { marginHorizontal: spacing.lg, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  fallbackNoticeText: { color: colors.textDim, fontSize: fontSizes.xs, textAlign: 'right', writingDirection: 'rtl' },
  container: { flex: 1, minHeight: 0, backgroundColor: colors.bg },
  scroll: { flex: 1, minHeight: 0, width: '100%' },
  scrollContent: { flexGrow: 1 },
  stateScreen: { flex: 1, backgroundColor: colors.bg },
  stateTopBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  topBar: { flexDirection: 'row-reverse', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(10,13,18,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  animeTag: { backgroundColor: colors.accent3, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, justifyContent: 'center' },
  animeTagText: { color: '#04121B', fontSize: 10, fontWeight: '800' },
  headerRow: { flexDirection: 'row-reverse', paddingHorizontal: spacing.lg, marginTop: -70, gap: spacing.md },
  posterWrap: { width: 108, height: 162, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.bg },
  poster: { width: '100%', height: '100%' },
  posterFallback: { alignItems: 'center', justifyContent: 'center' },
  headerInfo: { flex: 1, justifyContent: 'flex-end', paddingBottom: spacing.xs, alignItems: 'flex-end' },
  title: { color: colors.text, fontSize: fontSizes.xl, fontWeight: '800', lineHeight: 26, textAlign: 'right', writingDirection: 'rtl' },
  metaLine: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: 6, fontWeight: '600', textAlign: 'right', writingDirection: 'rtl' },
  tmdbRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, marginTop: spacing.sm },
  tmdbScore: { color: colors.text, fontWeight: '800', fontSize: fontSizes.md },
  tmdbLabel: { color: colors.textFaint, fontSize: fontSizes.xs },
  body: { paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  tagline: { color: colors.textDim, fontStyle: 'italic', fontSize: fontSizes.sm, marginTop: spacing.md },
  actionsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ratingSection: { alignItems: 'center', marginBottom: spacing.md },
  ratingLabel: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '700', marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  actionsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  actionBtn: { alignItems: 'center', gap: 4, flex: 1 },
  actionLabel: { color: colors.textDim, fontSize: 10, fontWeight: '600' },
  trailerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  trailerText: { color: colors.bg, fontWeight: '800', fontSize: fontSizes.md },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800', marginTop: spacing.xl, marginBottom: spacing.sm },
  ownReviewCard: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginBottom: spacing.lg },
  ownReviewHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center' },
  ownReviewBody: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 20, marginTop: spacing.sm },
  overview: { color: colors.textDim, fontSize: fontSizes.md, lineHeight: 22 },
  directorText: { fontSize: fontSizes.sm, marginTop: spacing.md },
  peopleSection: { marginBottom: spacing.lg },
  crewRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingTop: spacing.sm },
  crewCard: { width: 190, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  crewAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surfaceHigh },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  crewInfo: { flex: 1 },
  crewName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700' },
  crewJob: { color: colors.textDim, fontSize: fontSizes.xs, marginTop: 2 },
  reviewsSection: { marginBottom: spacing.lg },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: spacing.lg },
  sectionSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: -spacing.xs, marginBottom: spacing.sm },
  reviewCount: { color: colors.accent2, fontSize: fontSizes.xs, fontWeight: '700', marginBottom: spacing.sm },
  allReviewsButton: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: spacing.xs, marginBottom: spacing.sm },
  allReviewsText: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  reviewsRow: { paddingHorizontal: spacing.lg, gap: spacing.md },
  reviewCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  reviewHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm },
  reviewAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceHigh },
  reviewAuthorBlock: { flex: 1 },
  reviewAuthor: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  reviewUsername: { color: colors.textFaint, fontSize: 11, marginTop: 1 },
  reviewRating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  reviewRatingText: { color: colors.gold, fontSize: fontSizes.xs, fontWeight: '800' },
  reviewBody: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 20, marginTop: spacing.md },
  reviewFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.md },
  reviewDate: { color: colors.textFaint, fontSize: 11 },
  readReview: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  cardPressed: { opacity: 0.78, transform: [{ scale: 0.985 }] },
  seasonCard: { width: 120 },
  seasonPoster: { width: 120, height: 170, borderRadius: radius.md, backgroundColor: colors.surface },
  seasonName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', marginTop: spacing.xs },
  seasonEpCount: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 1 },
  logCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border },
  logHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  logDate: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '700' },
  rewatchTag: { color: colors.accent2, fontSize: 10, fontWeight: '700' },
  reviewText: { color: colors.text, fontSize: fontSizes.sm, marginTop: spacing.xs, lineHeight: 20 },
});
