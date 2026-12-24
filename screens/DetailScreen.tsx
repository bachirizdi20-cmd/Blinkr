import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Dimensions,
  Linking,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import CastRow from '../components/CastRow';
import SectionRow from '../components/SectionRow';
import GenreChips from '../components/GenreChips';
import RatingStars from '../components/RatingStars';
import DetailActionBar from '../components/DetailActionBar';
import LoadingView from '../components/LoadingView';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { fetchDetail, posterUrl, backdropUrl, profileUrl } from '../lib/tmdb';
import { DetailResult } from '../types/tmdb';
import { useLibrary, mediaKey } from '../context/LibraryContext';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'Detail'>;

const { width, height } = Dimensions.get('window');
const BACKDROP_HEIGHT = height * 0.36;

function formatRuntime(mins: number | null) {
  if (!mins) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h.toLocaleString('ar')} س ${m.toLocaleString('ar')} د` : `${m.toLocaleString('ar')} د`;
}

export default function DetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const { mediaType, id } = route.params;
  const lib = useLibrary();
  const { user } = useAuth();
  const setStatusMutation = trpc.library.setStatus.useMutation();
  const removeStatusMutation = trpc.library.removeStatus.useMutation();
  const myReviewQuery = trpc.reviews.getMine.useQuery({ mediaType, mediaId: id }, { enabled: !!user, retry: false });
  const myStatusQuery = trpc.library.getStatus.useQuery({ mediaType, mediaId: id }, { enabled: !!user, retry: false });
  const accountQuery = trpc.account.me.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const syncLibraryMutation = trpc.account.sync.useMutation();

  const [detail, setDetail] = useState<DetailResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDetail(mediaType, id);
      setDetail(data);
    } catch (err) {
      console.warn(err);
      setError('تعذر تحميل بيانات هذا العنوان. تحقق من الاتصال وحاول مجددًا.');
    } finally {
      setLoading(false);
    }
  }, [mediaType, id]);

  useEffect(() => {
    load();
  }, [load]);

  const key = mediaKey(mediaType, id);
  const inWatchlist = lib.isInWatchlist(mediaType, id);
  const liked = lib.isLiked(mediaType, id);
  const watched = lib.isWatched(mediaType, id) || myStatusQuery.data?.status === 'watched';
  const watching = myStatusQuery.data?.status === 'watching';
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

  const openAddToList = () => {
    if (!mediaRef) return;
    navigation.navigate('AddToList', {
      mediaType,
      mediaId: id,
      title: mediaRef.title,
      posterPath: mediaRef.posterPath,
      genreIds: mediaRef.genreIds,
    });
  };
  const listCount = lib.lists.filter((list) => lib.isItemInList(list.id, mediaType, id)).length;

  const favoriteSlots = Array.from({ length: 5 }, (_, index) => lib.profile.favorites?.[index] ?? null);
  const alreadyFavorite = Boolean(mediaRef && favoriteSlots.some((item) => item?.mediaType === mediaRef.mediaType && item.mediaId === mediaRef.mediaId));
  const hasFavoriteSlot = favoriteSlots.some((item) => item === null);
  const handleToggleFavorite = async () => {
    if (!mediaRef) return;
    const nextFavorites = [...favoriteSlots];
    if (alreadyFavorite) {
      const favoriteIndex = nextFavorites.findIndex((item) => item?.mediaType === mediaRef.mediaType && item.mediaId === mediaRef.mediaId);
      if (favoriteIndex < 0) return;
      nextFavorites[favoriteIndex] = null;
    } else {
      const emptyIndex = nextFavorites.findIndex((item) => item === null);
      if (emptyIndex < 0) {
        Alert.alert('المفضلات ممتلئة', 'احذف عملاً من المفضلات أولاً لإضافة عمل جديد.');
        return;
      }
      nextFavorites[emptyIndex] = mediaRef;
    }
    const updatedProfile = { ...lib.profile, favorites: nextFavorites };
    lib.updateProfile({ favorites: nextFavorites });
    if (user) {
      try {
        const libraryJson = JSON.stringify({ watchlist: lib.watchlist, likes: lib.likes, diary: lib.diary, lists: lib.lists, profile: updatedProfile, episodeWatched: lib.episodeWatched });
        await syncLibraryMutation.mutateAsync({ libraryJson, socialJson: accountQuery.data?.data?.socialJson ?? '{}' });
        await accountQuery.refetch();
      } catch {
        Alert.alert('حُفظ التغيير محليًا', 'تعذرت مزامنته مع الحساب الآن. حاول المزامنة لاحقًا.');
      }
    }
  };

  if (loading) return <LoadingView />;
  if (error || !detail) {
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
      : `${detail.numberOfSeasons.toLocaleString('ar')} موسم`;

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
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <View style={{ height: BACKDROP_HEIGHT, backgroundColor: colors.surface }}>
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

        <View style={styles.headerRow}>
          <View style={styles.posterWrap}>
            {poster ? (
              <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" />
            ) : (
              <View style={[styles.poster, styles.posterFallback]}>
                <Ionicons name="film-outline" size={30} color={colors.textFaint} />
              </View>
            )}
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.title} numberOfLines={3}>{detail.title}</Text>
            <Text style={styles.metaLine}>
              {year}{runtimeLabel ? `  •  ${runtimeLabel}` : ''}{'  •  '}{mediaType === 'movie' ? 'فيلم' : 'مسلسل'}
            </Text>
            <View style={styles.tmdbRow}>
              <Ionicons name="star" size={14} color={colors.gold} />
              <Text style={styles.tmdbScore}>{detail.voteAverage.toFixed(1)}</Text>
              <Text style={styles.tmdbLabel}>TMDB ({detail.voteCount.toLocaleString()})</Text>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <GenreChips names={detail.genres.map((g) => g.name)} />

          {!!detail.tagline && <Text style={styles.tagline}>"{detail.tagline}"</Text>}

          <DetailActionBar
            completed={watched}
            inList={inWatchlist}
            completionLabel="تمت مشاهدته"
            listLabel="أود مشاهدته"
            onReview={() => navigation.navigate('ReviewModal', { mediaType, mediaId: id, title: detail.title, posterPath: detail.posterPath, genreIds: detail.genreIds })}
            onToggleList={handleToggleWatchlist}
            onToggleCompleted={handleToggleWatched}
            isFavorite={alreadyFavorite}
            showFavorite={alreadyFavorite || hasFavoriteSlot}
            onToggleFavorite={() => void handleToggleFavorite()}
          />

          <Pressable style={styles.addToListButton} onPress={openAddToList}>
            <Ionicons name="list-outline" size={19} color={colors.accent} />
            <Text style={styles.addToListText}>إضافة إلى القائمة</Text>
            <View style={styles.addToListSpacer} />
            {listCount > 0 ? <Text style={styles.addToListCount}>{listCount.toLocaleString('ar')}</Text> : null}
            <Ionicons name="chevron-back" size={17} color={colors.textFaint} />
          </Pressable>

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
              <View style={styles.ownReviewHeader}><Text style={styles.sectionTitle}>مراجعتك</Text><RatingStars rating={myReviewQuery.data.rating} size={15} /></View>
              {!!myReviewQuery.data.review && <Text style={styles.ownReviewBody}>{myReviewQuery.data.review}</Text>}
            </View>
          )}

          <Text style={styles.sectionTitle}>نبذة</Text>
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
                {!!entry.rating && <RatingStars rating={entry.rating} size={15} />}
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
  addToListButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  addToListText: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  addToListSpacer: { flex: 1 },
  addToListCount: { color: colors.accent, fontSize: fontSizes.xs, fontWeight: '800' },
  container: { flex: 1, backgroundColor: colors.bg },
  stateScreen: { flex: 1, backgroundColor: colors.bg },
  stateTopBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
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
  headerRow: { flexDirection: 'row', paddingHorizontal: spacing.lg, marginTop: -70, gap: spacing.md },
  posterWrap: { width: 108, height: 162, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.bg },
  poster: { width: '100%', height: '100%' },
  posterFallback: { alignItems: 'center', justifyContent: 'center' },
  headerInfo: { flex: 1, justifyContent: 'flex-end', paddingBottom: spacing.xs },
  title: { color: colors.text, fontSize: fontSizes.xl, fontWeight: '800', lineHeight: 26 },
  metaLine: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: 6, fontWeight: '600' },
  tmdbRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm },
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
  ownReviewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
