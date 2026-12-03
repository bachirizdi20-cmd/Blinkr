import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AppRefreshControl from '../components/AppRefreshControl';
import ContentDetailHero from '../components/ContentDetailHero';
import DetailActionBar from '../components/DetailActionBar';
import ApiErrorState from '../components/ApiErrorState';
import { ContentStackParamList } from '../navigation/types';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { colors, radius, spacing, fontSizes } from '../lib/theme';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'GameDetail'>;

export default function GameDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const id = Number(route.params.id);
  const { user } = useAuth();
  const detail = trpc.games.detail.useQuery({ id }, { enabled: id > 0, retry: 1 });
  const shots = trpc.games.screenshots.useQuery({ id, page: 1 }, { enabled: id > 0, retry: 1 });
  const mine = trpc.reviews.getMine.useQuery({ mediaType: 'game', mediaId: id }, { enabled: !!user && id > 0, retry: false });
  const status = trpc.library.getStatus.useQuery({ mediaType: 'game', mediaId: id }, { enabled: !!user && id > 0, retry: false });
  const save = trpc.reviews.save.useMutation();
  const setStatus = trpc.library.setStatus.useMutation();
  const removeStatus = trpc.library.removeStatus.useMutation();
  const game = detail.data ?? route.params.game;
  const title = game?.name ?? 'اللعبة';
  const poster = game?.background_image ?? null;
  const saved = status.data?.status === 'watchlist';
  const completed = status.data?.status === 'watched';
  const playing = status.data?.status === 'watching';
  const userRating = mine.data?.rating ?? 0;

  const requireSignIn = () => Alert.alert('يلزم تسجيل الدخول', 'سجّل الدخول لحفظ اللعبة وتقييمها.');
  const toggle = async (next: 'watchlist' | 'watched' | 'watching' | null) => {
    if (!user) { requireSignIn(); return; }
    const active = next === 'watchlist' ? saved : next === 'watched' ? completed : next === 'watching' ? playing : false;
    try {
      if (active || next === null) await removeStatus.mutateAsync({ mediaType: 'game', mediaId: id });
      else await setStatus.mutateAsync({ mediaType: 'game', mediaId: id, title, posterPath: poster, status: next });
      await status.refetch();
    } catch {
      Alert.alert('تعذر تحديث المكتبة', 'تحقق من الاتصال وحاول مجددًا.');
    }
  };
  const handleRate = async (value: number) => {
    if (!user) { requireSignIn(); return; }
    try {
      await save.mutateAsync({ mediaType: 'game', mediaId: id, title, posterPath: poster, rating: value, review: mine.data?.review ?? '', spoiler: false, watchedDate: mine.data?.watchedDate ? new Date(mine.data.watchedDate).toISOString() : new Date().toISOString() });
      await mine.refetch();
    } catch {
      Alert.alert('تعذر حفظ التقييم', 'تحقق من الاتصال وحاول مجددًا.');
    }
  };

  if (detail.isLoading && !game) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /></View></SafeAreaView>;
  if (detail.isError && !game) return <SafeAreaView style={styles.safe}><View style={styles.topBar}><Pressable onPress={() => navigation.goBack()} style={styles.iconButton}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable></View><ApiErrorState message="تعذر تحميل تفاصيل اللعبة." onRetry={() => void detail.refetch()} /></SafeAreaView>;
  if (!game) return <SafeAreaView style={styles.safe}><ApiErrorState message="اللعبة غير متاحة حاليًا." onRetry={() => void detail.refetch()} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} style={styles.iconButton} accessibilityLabel="رجوع"><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
        <View style={styles.iconButton} />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} refreshControl={<AppRefreshControl />} showsVerticalScrollIndicator={false}>
        <ContentDetailHero
          title={title}
          imageUri={poster}
          fallbackIcon="game-controller-outline"
          metadata={[game.released ?? 'تاريخ الإصدار غير متاح', (game.platforms ?? []).map((p: any) => p.platform?.name).filter(Boolean).slice(0, 5).join('، ')]}
          scoreText={Number(game.rating ?? 0).toFixed(1)}
          scoreLabel="RAWG"
        />
        <DetailActionBar
          completed={completed}
          inList={saved}
          completionLabel="تم لعبها"
          listLabel="قائمة الألعاب"
          onReview={() => navigation.navigate('ReviewModal', { mediaType: 'game', mediaId: id, title, posterPath: poster })}
          onToggleList={() => void toggle('watchlist')}
          onToggleCompleted={() => void toggle('watched')}
          inProgress={playing}
          inProgressLabel="ألعب الآن"
          startProgressLabel="بدء اللعب"
          onToggleInProgress={() => void toggle(playing ? null : 'watching')}
          rating={userRating}
          onRatingChange={(value) => void handleRate(value)}
        />
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>نبذة</Text>
          <Text style={styles.description}>{game.description_raw ?? 'لا يتوفر وصف لهذه اللعبة حاليًا.'}</Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>التصنيفات والمنصات</Text>
          <Text style={styles.meta}>الأنواع: {(game.genres ?? []).map((g: any) => g.name).join('، ') || 'غير متاحة'}</Text>
          <Text style={styles.meta}>المنصات: {(game.platforms ?? []).map((p: any) => p.platform?.name).filter(Boolean).slice(0, 8).join('، ') || 'غير متاحة'}</Text>
        </View>
        {shots.data?.results?.length ? <View style={styles.section}><Text style={styles.sectionTitle}>صور من اللعبة</Text><ScrollView horizontal showsHorizontalScrollIndicator={false}>{shots.data.results.map((shot: any) => <Image key={shot.id} source={{ uri: shot.image }} style={styles.shot} contentFit="cover" />)}</ScrollView></View> : null}
        {mine.data ? <View style={styles.ownReview}><View style={styles.ownReviewHeader}><Text style={styles.sectionTitle}>مراجعتك</Text><Text style={styles.ratingText}>{mine.data.rating ? `${(mine.data.rating / 2).toFixed(1)}/5` : ''}</Text></View>{mine.data.review ? <Text style={styles.description}>{mine.data.review}</Text> : null}</View> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  scroll: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  section: { marginTop: spacing.xl },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', marginBottom: spacing.sm },
  description: { color: colors.textDim, fontSize: fontSizes.md, lineHeight: 24, textAlign: 'right' },
  meta: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 22, textAlign: 'right' },
  shot: { width: 230, height: 130, borderRadius: radius.md, marginLeft: spacing.sm },
  ownReview: { marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  ownReviewHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' },
  ratingText: { color: colors.gold, fontSize: fontSizes.sm, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
