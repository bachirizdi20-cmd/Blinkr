import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AppRefreshControl from '../components/AppRefreshControl';
import ApiErrorState from '../components/ApiErrorState';
import LoadingView from '../components/LoadingView';
import ContentDetailHero from '../components/ContentDetailHero';
import DetailActionBar from '../components/DetailActionBar';
import FiveStarRating from '../components/FiveStarRating';
import { ContentStackParamList } from '../navigation/types';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { useLibrary } from '../context/LibraryContext';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'GameDetail'>;

export default function GameDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const id = Number(route.params.id);
  const { user } = useAuth();
  const lib = useLibrary();
  const detail = trpc.games.detail.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0, retry: 1 });
  const shots = trpc.games.screenshots.useQuery({ id, page: 1 }, { enabled: Number.isInteger(id) && id > 0, retry: 1 });
  const mine = trpc.reviews.getMine.useQuery({ mediaType: 'game', mediaId: id }, { enabled: !!user && id > 0, retry: false });
  const status = trpc.library.getStatus.useQuery({ mediaType: 'game', mediaId: id }, { enabled: !!user && id > 0, retry: false });
  const save = trpc.reviews.save.useMutation();
  const setStatus = trpc.library.setStatus.useMutation();
  const removeStatus = trpc.library.removeStatus.useMutation();

  const game = detail.data ?? route.params.game;
  const title = typeof game?.name === 'string' && game.name.trim() ? game.name.trim() : 'اللعبة';
  const poster = typeof game?.background_image === 'string' ? game.background_image : null;
  const mediaRef = { mediaType: 'game' as const, mediaId: id, title, posterPath: poster, date: typeof game?.released === 'string' ? game.released : undefined };
  const saved = lib.isInWatchlist('game', id) || status.data?.status === 'watchlist';
  const completed = lib.isWatched('game', id) || status.data?.status === 'watched';
  const rating = lib.getLatestRating('game', id) ?? mine.data?.rating ?? 0;

  const requireSignIn = () => Alert.alert('يلزم تسجيل الدخول', 'سجّل الدخول لحفظ الألعاب وتقييمها ومزامنتها مع حسابك.');
  const toggle = async (next: 'watchlist' | 'watched') => {
    if (!user) { requireSignIn(); return; }
    const active = next === 'watchlist' ? saved : completed;
    if (next === 'watchlist') lib.toggleWatchlist(mediaRef);
    else lib.toggleWatchedQuick(mediaRef);
    try {
      if (active) await removeStatus.mutateAsync({ mediaType: 'game', mediaId: id });
      else await setStatus.mutateAsync({ mediaType: 'game', mediaId: id, title, posterPath: poster, status: next });
      await status.refetch();
    } catch {
      Alert.alert('تعذر تحديث المكتبة', 'تم الاحتفاظ بالتغيير على هذا الجهاز. تحقق من الاتصال وحاول مجددًا.');
    }
  };

  const updateRating = (value: number) => {
    lib.setQuickRating(mediaRef, value);
    if (!user) return;
    void save.mutateAsync({
      mediaType: 'game',
      mediaId: id,
      title,
      posterPath: poster,
      rating: value,
      review: mine.data?.review ?? '',
      spoiler: false,
      watchedDate: mine.data?.watchedDate ? new Date(mine.data.watchedDate).toISOString() : new Date().toISOString(),
    }).then(() => mine.refetch()).catch(() => Alert.alert('تعذر حفظ التقييم', 'تحقق من الاتصال وحاول مرة أخرى.'));
  };

  if (!Number.isInteger(id) || id <= 0) {
    return <SafeAreaView style={styles.safe}><ApiErrorState message="معرّف اللعبة غير صالح. أعد فتحها من القائمة." onRetry={() => navigation.goBack()} /></SafeAreaView>;
  }
  if (detail.isLoading && !game) return <LoadingView />;
  if (detail.isError && !game) {
    return <SafeAreaView style={styles.safe}><View style={styles.top}><Pressable onPress={() => navigation.goBack()} style={styles.iconButton}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable><Text style={styles.topTitle}>تفاصيل اللعبة</Text><View style={styles.iconButton} /></View><ApiErrorState message="تعذر تحميل تفاصيل اللعبة من مصدر البيانات." onRetry={() => void detail.refetch()} /></SafeAreaView>;
  }
  if (!game) {
    return <SafeAreaView style={styles.safe}><ApiErrorState message="لا تتوفر بيانات هذه اللعبة حاليًا." onRetry={() => void detail.refetch()} /></SafeAreaView>;
  }

  const genres = Array.isArray(game.genres) ? game.genres.map((item: any) => item?.name).filter((name: unknown): name is string => typeof name === 'string' && name.length > 0) : [];
  const platforms = Array.isArray(game.platforms) ? game.platforms.map((item: any) => item?.platform?.name).filter((name: unknown): name is string => typeof name === 'string' && name.length > 0).slice(0, 8) : [];
  const screenshots = Array.isArray(shots.data?.results) ? shots.data.results.filter((item: any) => typeof item?.image === 'string') : [];
  const description = typeof game.description_raw === 'string' ? game.description_raw.trim() : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable onPress={() => navigation.goBack()} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="رجوع"><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
        <Text style={styles.topTitle}>تفاصيل اللعبة</Text>
        <View style={styles.iconButton} />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} refreshControl={<AppRefreshControl />} showsVerticalScrollIndicator={false}>
        <ContentDetailHero
          title={title}
          imageUri={poster}
          fallbackIcon="game-controller-outline"
          metadata={[game.released ? `تاريخ الإصدار ${game.released}` : 'تاريخ الإصدار غير متاح', game.developers?.map((item: any) => item?.name).filter(Boolean).slice(0, 2).join('، ')]}
          scoreText={Number.isFinite(Number(game.rating)) ? `${Number(game.rating).toFixed(1)} / 5` : null}
          scoreLabel={game.ratings_count ? `RAWG · ${Number(game.ratings_count).toLocaleString('ar')} تقييم` : 'RAWG'}
        />

        <DetailActionBar
          completed={completed}
          inList={saved}
          completionLabel="تمت تجربتها"
          listLabel="قائمة الألعاب"
          onReview={() => navigation.navigate('ReviewModal', { mediaType: 'game', mediaId: id, title, posterPath: poster })}
          onToggleList={() => void toggle('watchlist')}
          onToggleCompleted={() => void toggle('watched')}
          rating={rating}
          onRatingChange={updateRating}
        />

        {mine.data ? <Pressable style={styles.ownReviewCard} onPress={() => navigation.navigate('ReviewModal', { mediaType: 'game', mediaId: id, title, posterPath: poster })} accessibilityRole="button">
          <View style={styles.reviewHeader}><Text style={styles.sectionTitle}>مراجعتك</Text><FiveStarRating rating={mine.data.rating} size={15} /></View>
          {mine.data.review ? <Text style={styles.description}>{mine.data.review}</Text> : <Text style={styles.muted}>اضغط لإضافة مراجعتك أو تعديلها.</Text>}
        </Pressable> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>نبذة</Text>
          <Text style={styles.description}>{description || 'لا يتوفر وصف لهذه اللعبة حاليًا.'}</Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الأنواع</Text>
          <Text style={styles.description}>{genres.join('، ') || 'غير متاحة'}</Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>المنصات</Text>
          <Text style={styles.description}>{platforms.join('، ') || 'غير متاحة'}</Text>
        </View>
        {screenshots.length > 0 ? <View style={styles.section}>
          <Text style={styles.sectionTitle}>صور من اللعبة</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shots}>
            {screenshots.map((shot: any) => <Image key={String(shot.id ?? shot.image)} source={{ uri: shot.image }} style={styles.shot} contentFit="cover" />)}
          </ScrollView>
        </View> : shots.isError ? <Text style={styles.muted}>تعذر تحميل صور اللعبة الإضافية.</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { minHeight: 54, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  topTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  scroll: { flex: 1, minHeight: 0, width: '100%' },
  content: { flexGrow: 1, padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  section: { marginTop: spacing.xl },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', marginBottom: spacing.sm },
  description: { color: colors.textDim, fontSize: fontSizes.md, lineHeight: 24 },
  muted: { color: colors.textFaint, fontSize: fontSizes.sm, lineHeight: 20 },
  ownReviewCard: { marginTop: spacing.lg, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  reviewHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm },
  shots: { gap: spacing.sm },
  shot: { width: 230, height: 130, borderRadius: radius.md, backgroundColor: colors.surface },
});
