import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { ActivityIndicator, Animated, Easing, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from '../components/AppImage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { ContentStackParamList } from '../navigation/types';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { resolveMediaUrl } from '../lib/media-url';
import { NOTIFICATION_COPY, dedupeNotifications, type NotificationKind } from '../lib/notification-utils';
import { normalizeReviewMediaType, openCatalogItem } from '../lib/catalog-navigation';
import GeneralErrorState from '../components/GeneralErrorState';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { NotificationListSkeleton } from '../components/Skeleton';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type NotificationItem = {
  id: number;
  userId: number;
  actorId: number | null;
  kind: NotificationKind;
  reviewId: number | null;
  conversationId: number | null;
  readAt: Date | null;
  createdAt: Date | string;
  actorName: string | null;
  actorUsername: string | null;
  actorAvatarUrl: string | null;
  reviewTitle: string | null;
  reviewPosterPath: string | null;
  reviewMediaType: string | null;
  reviewMediaId: number | null;
  reviewRating: number | null;
};

function actorLabel(item: NotificationItem) {
  return item.actorName || 'مستخدم';
}

function relativeTime(value: Date | string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'الآن';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `قبل ${minutes.toLocaleString('ar')} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `قبل ${hours.toLocaleString('ar')} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `قبل ${days.toLocaleString('ar')} يوم`;
  return new Date(value).toLocaleDateString('ar', { month: 'long', day: 'numeric' });
}

function dayGroup(value: Date | string) {
  const date = new Date(value);
  const now = new Date();
  const startOfDay = (item: Date) => new Date(item.getFullYear(), item.getMonth(), item.getDate()).getTime();
  const dayDifference = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDifference === 0) return 'اليوم';
  if (dayDifference === 1) return 'أمس';
  return date.toLocaleDateString('ar', { year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric', month: 'long', day: 'numeric' });
}

function posterUri(path: string | null) {
  if (!path) return undefined;
  return path.startsWith('http') ? path : `https://image.tmdb.org/t/p/w154${path}`;
}

export default function NotificationsScreen() {
  const { t } = useLanguage();
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const query = trpc.social.notifications.useQuery(undefined, { enabled: Boolean(user) });
  const markRead = trpc.social.markNotificationsRead.useMutation({ onSuccess: () => query.refetch() });
  const markOneRead = trpc.social.markNotificationRead.useMutation({ onSuccess: () => query.refetch() });
  const followingQuery = trpc.social.following.useQuery(undefined, { enabled: Boolean(user) });
  const followBackMutation = trpc.social.toggleFollow.useMutation({ onSuccess: () => followingQuery.refetch() });
  const notificationItems = dedupeNotifications(query.data ?? []);
  const unreadCount = notificationItems.filter((item) => item.kind !== 'message' && !item.readAt).length;
  const previousCount = useRef<number | null>(null);
  const [newNotificationId, setNewNotificationId] = useState<number | null>(null);
  const autoMarkedUnreadRef = useRef(false);
  const arrivalProgress = useRef(new Animated.Value(1)).current;
  const bellProgress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const currentCount = query.data?.filter((item) => item.kind !== 'message').length ?? 0;
    if (previousCount.current !== null && currentCount > previousCount.current && query.data?.[0]) {
      setNewNotificationId(query.data[0].id);
      arrivalProgress.setValue(0);
      bellProgress.setValue(0.72);
      Animated.parallel([
        Animated.timing(arrivalProgress, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(bellProgress, { toValue: 1.12, duration: 160, useNativeDriver: true }),
          Animated.timing(bellProgress, { toValue: 1, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
      ]).start();
    }
    previousCount.current = currentCount;
  }, [query.data, arrivalProgress, bellProgress]);

  const filteredNotifications = notificationItems.filter((item) => item.kind !== 'message');

  // Opening the notifications screen marks the visible unread batch as read.
  // New items fetched while this screen is open are marked on the next query update.
  useEffect(() => {
    if (unreadCount === 0) {
      autoMarkedUnreadRef.current = false;
      return;
    }
    if (query.isSuccess && !autoMarkedUnreadRef.current && !markRead.isPending) {
      autoMarkedUnreadRef.current = true;
      markRead.mutate();
    }
  }, [query.isSuccess, unreadCount, markRead.isPending]);

  const handleNotificationPress = (item: NotificationItem) => {
    if (!item.readAt) markOneRead.mutate({ notificationId: item.id });
    if (item.kind === 'follow' && item.actorId) navigation.navigate('UserProfile', { userId: `remote-${item.actorId}` });
    else if (item.reviewMediaType && item.reviewMediaId) openCatalogItem(navigation, { mediaType: normalizeReviewMediaType(item.reviewMediaType), mediaId: item.reviewMediaId, title: item.reviewTitle ?? undefined, posterPath: item.reviewPosterPath });
  };

  const handleFollowBack = (actorId: number | null) => {
    if (!actorId || followingQuery.data?.includes(actorId) || followBackMutation.isPending) return;
    followBackMutation.mutate({ userId: actorId });
  };

  const showSettings = () => {
    Alert.alert('إعدادات الإشعارات', 'تعرض هذه الشاشة إشعارات نشاطك داخل Blinkr. إعدادات إشعارات الجهاز غير متاحة حاليًا.', [{ text: 'حسنًا' }]);
  };

  if (query.isLoading) return <SafeAreaView style={styles.safe}><NotificationListSkeleton count={7} /></SafeAreaView>;
  if (query.isError) return <SafeAreaView style={styles.safe}><GeneralErrorState title="تعذر تحميل الإشعارات" message="تحقق من اتصالك بالإنترنت ثم أعد المحاولة." onRetry={() => query.refetch()} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <FlatList
        data={filteredNotifications}
        keyExtractor={(item) => String(item.id)}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => query.refetch()} tintColor={colors.accent} />}
        contentContainerStyle={filteredNotifications.length === 0 ? styles.emptyList : styles.list}
        ListHeaderComponent={<>
          <View style={styles.header}>
            <View style={styles.headingBlock}><Text style={styles.title}>{t("الإشعارات")}</Text><Text style={styles.subtitle}>{t("آخر تفاعلات مجتمع Blinkr")}</Text></View>
            <View style={styles.headerActions}><Pressable onPress={() => markRead.mutate()} disabled={markRead.isPending || unreadCount === 0} style={({ pressed }) => [styles.markAllButton, (pressed || unreadCount === 0) && styles.mutedAction]}><Text style={styles.markAll}>{markRead.isPending ? 'جارٍ التحديث…' : 'تحديد الكل كمقروء'}</Text></Pressable><Animated.View style={{ transform: [{ scale: bellProgress }] }}><Pressable onPress={showSettings} style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]} accessibilityLabel="إعدادات الإشعارات"><Ionicons name="settings-outline" size={24} color={colors.text} /></Pressable></Animated.View></View>
          </View>
        </>}
        ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyOrb}><Ionicons name="notifications-outline" size={42} color={colors.accent} /></View><Text style={styles.emptyTitle}>{t("لا توجد إشعارات بعد")}</Text><Text style={styles.emptyText}>{t("ستظهر هنا المتابعات والتعليقات والتفاعلات على مراجعاتك.")}</Text></View>}
        renderItem={({ item, index }) => {
          const isNew = item.id === newNotificationId;
          const animatedStyle = isNew ? { opacity: arrivalProgress, transform: [{ translateY: arrivalProgress.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] } : undefined;
          const isFollowing = Boolean(item.actorId && followingQuery.data?.includes(item.actorId));
          const actor = actorLabel(item);
          const poster = posterUri(item.reviewPosterPath);
          const showDay = index === 0 || dayGroup(filteredNotifications[index - 1].createdAt) !== dayGroup(item.createdAt);
          return <Animated.View style={animatedStyle}>
            {showDay ? <Text style={styles.dayLabel}>{dayGroup(item.createdAt)}</Text> : null}
            <View style={[styles.row, !item.readAt && styles.unread]}>
              <Pressable onPress={() => handleNotificationPress(item)} style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${actor} ${NOTIFICATION_COPY[item.kind]}`}>
                {resolveMediaUrl(item.actorAvatarUrl) ? <Image source={{ uri: resolveMediaUrl(item.actorAvatarUrl) }} style={styles.avatar} contentFit="cover" /> : <View style={styles.avatarPlaceholder}><Ionicons name={item.kind === 'follow' ? 'person-add-outline' : item.kind === 'like' ? 'heart' : 'chatbubble'} size={20} color={colors.text} /></View>}
                <View style={styles.copy}><Text style={styles.message}><Text style={styles.actor}>{actor}</Text> {NOTIFICATION_COPY[item.kind]}</Text><Text style={styles.detail} numberOfLines={2}>{item.kind === 'follow' ? 'بدأ بمتابعتك' : item.reviewTitle ?? 'مراجعتك'}</Text><Text style={styles.time}>{relativeTime(item.createdAt)}</Text></View>
              </Pressable>
              <View style={styles.trailing}>{item.kind === 'follow' && item.actorId ? <Pressable onPress={() => handleFollowBack(item.actorId)} disabled={isFollowing || followBackMutation.isPending} style={({ pressed }) => [styles.followButton, isFollowing && styles.followingButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={isFollowing ? 'تتابعه' : 'متابعة بالمثل'}>{followBackMutation.isPending && !isFollowing ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.followButtonText}>{isFollowing ? 'تتابعه' : 'متابعة بالمثل'}</Text>}</Pressable> : poster ? <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" /> : <View style={styles.posterPlaceholder}><Ionicons name={item.kind === 'like' ? 'heart-outline' : 'chatbubble-outline'} size={19} color={colors.textDim} /></View>}{!item.readAt ? <View style={styles.unreadDot} /> : null}</View>
            </View>
          </Animated.View>;
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  loader: { flex: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 20 },
  emptyList: { flexGrow: 1, paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: 4, paddingBottom: 14 },
  headingBlock: { flex: 1 },
  title: { color: colors.text, fontSize: 30, lineHeight: 35, fontWeight: '900', letterSpacing: -0.7 },
  subtitle: { color: colors.textDim, fontSize: 14, lineHeight: 19, marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 8 },
  markAllButton: { paddingTop: 11, paddingBottom: 10 },
  markAll: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  mutedAction: { opacity: 0.45 },
  settingsButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  requestsSection: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.accentDark, borderRadius: 16, padding: 12, marginBottom: 14 },
  requestsTitle: { color: colors.text, fontSize: 15, fontWeight: '900', marginBottom: 10 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  requestAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceHigh },
  requestAvatarPlaceholder: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  requestCopy: { flex: 1, minWidth: 0 },
  requestName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  requestHandle: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  requestActions: { flexDirection: 'row', gap: 5 },
  acceptButton: { backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7 },
  acceptText: { color: colors.bg, fontSize: 11, fontWeight: '900' },
  rejectButton: { borderWidth: 1, borderColor: colors.borderLight, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  rejectText: { color: colors.textDim, fontSize: 11, fontWeight: '800' },
  dayLabel: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 8, marginTop: 2 },
  row: { minHeight: 88, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 4 },
  unread: { borderColor: colors.accentDark },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderLight },
  copy: { flex: 1, minWidth: 0 },
  message: { color: colors.textDim, fontSize: 14, lineHeight: 19 },
  actor: { color: colors.text, fontWeight: '900' },
  detail: { color: colors.textDim, fontSize: 14, lineHeight: 19, marginTop: 1 },
  time: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  trailing: { alignItems: 'flex-end', justifyContent: 'center', gap: 7, marginLeft: 6 },
  poster: { width: 46, height: 64, borderRadius: 5, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderLight },
  posterPlaceholder: { width: 46, height: 64, borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderLight },
  unreadDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
  followButton: { minWidth: 98, minHeight: 38, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  followingButton: { borderColor: colors.borderLight, backgroundColor: colors.surfaceHigh },
  followButtonText: { color: colors.accent, fontSize: 12, fontWeight: '900' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 80 },
  emptyOrb: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(51, 214, 166, 0.10)', borderWidth: 1, borderColor: 'rgba(51, 214, 166, 0.35)', marginBottom: 20 },
  emptyTitle: { color: colors.text, fontSize: 23, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.textDim, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
