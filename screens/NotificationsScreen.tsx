import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ScreenSkeleton } from '../components/Skeleton';
import { Image } from 'expo-image';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { trpc } from '../lib/trpc';
import { useAuth } from '../hooks/use-auth';
import { ContentStackParamList } from '../navigation/types';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { resolveMediaUrl } from '../lib/media-url';
import { NOTIFICATION_COPY, type NotificationKind } from '../lib/notification-utils';
import { openCatalogItem } from '../lib/catalog-navigation';
import GeneralErrorState from '../components/GeneralErrorState';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type FilterMode = 'all' | 'unread';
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

const FILTERS: { key: FilterMode; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'unread', label: 'غير المقروءة' },
];

function actorLabel(item: NotificationItem) {
  return item.actorName || item.actorUsername || 'مستخدم';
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
  const navigation = useNavigation<Nav>();
  const { user } = useAuth();
  const query = trpc.social.notifications.useQuery(undefined, { enabled: Boolean(user) });
  const markRead = trpc.social.markNotificationsRead.useMutation({ onSuccess: () => query.refetch() });
  const markOneRead = trpc.social.markNotificationRead.useMutation({ onSuccess: () => query.refetch() });
  const followingQuery = trpc.social.following.useQuery(undefined, { enabled: Boolean(user) });
  const followBackMutation = trpc.social.toggleFollow.useMutation({ onSuccess: () => followingQuery.refetch() });
  const uniqueNotifications = useMemo(() => {
    const seen = new Set<string>();
    return (query.data ?? []).filter((item) => item.kind !== 'message').filter((item) => {
      // Follow and like rows are deduplicated by their actor and target.
      // Collapse repeated activity from the same person on the same review.
      const key = item.kind === 'follow'
        ? `follow:${item.userId}:${item.actorId ?? 'unknown'}`
        : item.kind === 'like'
          ? `like:${item.userId}:${item.actorId ?? 'unknown'}:${item.reviewId ?? 'unknown'}`
          : item.kind === 'comment'
            ? `comment:${item.userId}:${item.actorId ?? 'unknown'}:${item.reviewId ?? 'unknown'}`
            : `event:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [query.data]);
  const unreadCount = uniqueNotifications.filter((item) => !item.readAt).length;
  const previousCount = useRef<number | null>(null);
  const [newNotificationId, setNewNotificationId] = useState<number | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const arrivalProgress = useRef(new Animated.Value(1)).current;
  const bellProgress = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const currentCount = uniqueNotifications.length;
    if (previousCount.current !== null && currentCount > previousCount.current && uniqueNotifications[0]) {
      setNewNotificationId(uniqueNotifications[0].id);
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
  }, [uniqueNotifications, arrivalProgress, bellProgress]);

  const filteredNotifications = useMemo(() => uniqueNotifications.filter((item) => filterMode === 'all' || !item.readAt), [filterMode, uniqueNotifications]);

  const handleNotificationPress = (item: NotificationItem) => {
    if (!item.readAt) markOneRead.mutate({ notificationId: item.id });
    if (item.kind === 'message' && item.actorId) navigation.navigate('Conversation', { userId: `remote-${item.actorId}` });
    else if (item.kind === 'follow' && item.actorId) navigation.navigate('UserProfile', { userId: `remote-${item.actorId}` });
    else if (item.reviewMediaType === 'book' && item.reviewMediaId) openCatalogItem(navigation, { mediaType: 'book', mediaId: item.reviewMediaId, title: item.reviewTitle ?? undefined, posterPath: item.reviewPosterPath });
    else if ((item.reviewMediaType === 'movie' || item.reviewMediaType === 'tv') && item.reviewMediaId) navigation.navigate('Detail', { mediaType: item.reviewMediaType, id: item.reviewMediaId });
  };

  const handleFollowBack = (actorId: number | null) => {
    if (!actorId || followingQuery.data?.includes(actorId) || followBackMutation.isPending) return;
    followBackMutation.mutate({ userId: actorId });
  };

  const showSettings = () => {
    Alert.alert('إعدادات الإشعارات', 'تعرض هذه الشاشة إشعارات نشاطك داخل Blinkr. إعدادات إشعارات الجهاز غير متاحة حاليًا.', [{ text: 'حسنًا' }]);
  };

  if (query.isLoading) return <SafeAreaView style={styles.safe}><ScreenSkeleton /></SafeAreaView>;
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
            <View style={styles.headingBlock}><Text style={styles.title}>الإشعارات</Text></View>
            <View style={styles.headerActions}><Pressable onPress={() => markRead.mutate()} disabled={markRead.isPending || unreadCount === 0} style={({ pressed }) => [styles.iconAction, (pressed || unreadCount === 0) && styles.mutedAction]} accessibilityLabel="تحديد الكل كمقروء"><Ionicons name="checkmark-done-outline" size={22} color={colors.accent} /></Pressable><Animated.View style={{ transform: [{ scale: bellProgress }] }}><Pressable onPress={showSettings} style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]} accessibilityLabel="إعدادات الإشعارات"><Ionicons name="settings-outline" size={22} color={colors.text} /></Pressable></Animated.View></View>
          </View>
          <View style={styles.filters}>{FILTERS.map((filter) => <Pressable key={filter.key} onPress={() => setFilterMode(filter.key)} style={({ pressed }) => [styles.filterChip, filterMode === filter.key && styles.filterChipActive, pressed && styles.pressed]}><Text style={[styles.filterText, filterMode === filter.key && styles.filterTextActive]}>{filter.label}</Text></Pressable>)}</View>
        </>}
        ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyOrb}><Ionicons name="notifications-outline" size={42} color={colors.accent} /></View><Text style={styles.emptyTitle}>{filterMode === 'all' ? 'لا توجد إشعارات بعد' : 'لا توجد إشعارات من هذا النوع'}</Text><Text style={styles.emptyText}>{filterMode === 'all' ? 'ستظهر هنا المتابعات والإعجابات والتعليقات والتفاعلات الجديدة.' : 'ستظهر هنا الإشعارات الجديدة المطابقة لهذا التصنيف.'}</Text></View>}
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
                {resolveMediaUrl(item.actorAvatarUrl) ? <Image source={{ uri: resolveMediaUrl(item.actorAvatarUrl) }} style={styles.avatar} contentFit="cover" /> : <View style={styles.avatarPlaceholder}><Ionicons name={item.kind === 'follow' ? 'person-add-outline' : item.kind === 'like' ? 'heart' : item.kind === 'message' ? 'chatbubble-ellipses' : 'chatbubble'} size={20} color={colors.text} /></View>}
                <View style={styles.copy}><Text style={styles.message}><Text style={styles.actor}>{actor}</Text> {NOTIFICATION_COPY[item.kind]}</Text><Text style={styles.detail} numberOfLines={2}>{item.kind === 'follow' ? `@${item.actorUsername ?? 'مستخدم'}` : item.kind === 'message' ? 'افتح المحادثة' : item.reviewTitle ?? 'مراجعتك'}</Text><Text style={styles.time}>{relativeTime(item.createdAt)}</Text></View>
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
  safe: { flex: 1, backgroundColor: '#000000' },
  loader: { flex: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 20 },
  emptyList: { flexGrow: 1, paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, paddingBottom: 16 },
  headingBlock: { flex: 1 },
  title: { color: '#F7F9FB', fontSize: 28, lineHeight: 34, fontWeight: '900', letterSpacing: -0.6 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: 8 },
  iconAction: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  mutedAction: { opacity: 0.45 },
  settingsButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  filters: { flexDirection: 'row', gap: 8, paddingBottom: 14 },
  requestsSection: { backgroundColor: '#0C1219', borderWidth: 1, borderColor: '#1F806F', borderRadius: 16, padding: 12, marginBottom: 14 },
  requestsTitle: { color: '#F7F9FB', fontSize: 15, fontWeight: '900', marginBottom: 10 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  requestAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceHigh },
  requestAvatarPlaceholder: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#26303B' },
  requestCopy: { flex: 1, minWidth: 0 },
  requestName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  requestHandle: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  requestActions: { flexDirection: 'row', gap: 5 },
  acceptButton: { backgroundColor: colors.accent, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7 },
  acceptText: { color: '#03110E', fontSize: 11, fontWeight: '900' },
  rejectButton: { borderWidth: 1, borderColor: '#44515E', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6 },
  rejectText: { color: colors.textDim, fontSize: 11, fontWeight: '800' },
  filterChip: { minHeight: 34, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#111613', borderWidth: 1, borderColor: '#252D28', alignItems: 'center', justifyContent: 'center' },
  filterChipActive: { backgroundColor: '#B8F5C8', borderColor: '#B8F5C8' },
  filterText: { color: '#A8B1AA', fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: '#07130B' },
  dayLabel: { color: '#F2F5F8', fontSize: 15, fontWeight: '800', marginBottom: 8, marginTop: 2 },
  row: { minHeight: 82, flexDirection: 'row', alignItems: 'center', backgroundColor: 'transparent', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#252C28', paddingHorizontal: 2, paddingVertical: 10 },
  unread: { backgroundColor: 'rgba(184, 245, 200, 0.035)' },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.surfaceHigh },
  avatarPlaceholder: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#19211C', borderWidth: 1, borderColor: '#303B33' },
  copy: { flex: 1, minWidth: 0 },
  message: { color: '#C5CDC7', fontSize: 14, lineHeight: 19 },
  actor: { color: '#F7F9FB', fontWeight: '800' },
  detail: { color: '#A4AEA6', fontSize: 13, lineHeight: 18, marginTop: 1 },
  time: { color: '#7F8982', fontSize: 11, marginTop: 3 },
  trailing: { alignItems: 'flex-end', justifyContent: 'center', gap: 7, marginLeft: 6 },
  poster: { width: 42, height: 58, borderRadius: 5, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: '#303B33' },
  posterPlaceholder: { width: 42, height: 58, borderRadius: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111713', borderWidth: 1, borderColor: '#303B33' },
  unreadDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
  followButton: { minWidth: 98, minHeight: 38, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  followingButton: { borderColor: '#44515E', backgroundColor: '#151D26' },
  followButtonText: { color: colors.accent, fontSize: 12, fontWeight: '900' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 80 },
  emptyOrb: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20, 213, 170, 0.10)', borderWidth: 1, borderColor: 'rgba(20, 213, 170, 0.35)', marginBottom: 20 },
  emptyTitle: { color: colors.text, fontSize: 23, fontWeight: '900', textAlign: 'center' },
  emptyText: { color: colors.textDim, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
