import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../hooks/use-auth';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary, MediaRef } from '../context/LibraryContext';
import { ProfileFavoriteSlots } from '../components/ProfileFavoriteSlots';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';
import { isStoredMediaUrl, resolveMediaUrl } from '../lib/media-url';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import { PlatformAlert as Alert } from '../lib/platform-alert';

type FavoriteType = 'book' | 'movie' | 'tv';
type TmdbSearchItem = {
  id: number;
  media_type?: 'movie' | 'tv';
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
};

const SLOT_LABELS: Record<FavoriteType, string> = { book: 'كتب', movie: 'أفلام', tv: 'مسلسلات' };

async function prepareAvatarDataUri(uri: string, width?: number, height?: number) {
  const maxSide = 512;
  const ratio = width && height ? Math.min(1, maxSide / Math.max(width, height)) : 1;
  const resizeAction = width && height
    ? { resize: { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) } }
    : { resize: { width: maxSide } };
  const image = await ImageManipulator.manipulateAsync(uri, [resizeAction], {
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true,
  });
  if (!image.base64) throw new Error('تعذر تجهيز الصورة للرفع. اختر صورة أخرى.');
  if (Math.ceil(image.base64.length * 3 / 4) > 5 * 1024 * 1024) {
    throw new Error('حجم الصورة ما زال كبيرًا. اختر صورة أخرى أصغر.');
  }
  return `data:image/jpeg;base64,${image.base64}`;
}

function showProfileMessage(title: string, message: string) {
  Alert.alert(title, message);
}

export default function EditProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ContentStackParamList>>();
  const { user, refresh } = useAuth();
  const lib = useLibrary();
  const accountQuery = trpc.account.me.useQuery(undefined, { retry: false });
  const updateProfileMutation = trpc.account.updateProfile.useMutation();
  const syncLibraryMutation = trpc.account.sync.useMutation();
  const uploadAvatarMutation = trpc.account.uploadAvatar.useMutation();
  const discardAvatarMutation = trpc.account.discardAvatar.useMutation();
  const hydrated = useRef(false);
  const [displayName, setDisplayName] = useState(user?.name ?? lib.profile.displayName ?? '');
  const [bio, setBio] = useState(lib.profile.bio ?? '');
  const [avatarColor, setAvatarColor] = useState(lib.profile.avatarColor);
  const [avatarUri, setAvatarUri] = useState(lib.profile.avatarUri ?? null);
  const [avatarDimensions, setAvatarDimensions] = useState<{ width: number; height: number } | null>(null);
  const [favorites, setFavorites] = useState<(MediaRef | null)[]>(() => Array.from({ length: 5 }, (_, index) => lib.profile.favorites?.[index] ?? null));
  const [saving, setSaving] = useState(false);
  const [searchSlot, setSearchSlot] = useState<number | null>(null);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearchText, setDebouncedSearchText] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchText(searchText.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (!accountQuery.data || hydrated.current) return;
    hydrated.current = true;
    const remoteProfile = accountQuery.data.data;
    const remoteName = accountQuery.data.user?.name;
    if (remoteName) setDisplayName(remoteName);
    else if (lib.profile.displayName) setDisplayName(lib.profile.displayName);
    setBio(remoteProfile?.bio ?? lib.profile.bio ?? '');
    if (remoteProfile?.avatarUrl !== undefined) setAvatarUri(remoteProfile.avatarUrl ?? null);
    try {
      const library = remoteProfile?.libraryJson ? JSON.parse(remoteProfile.libraryJson) : null;
      const remoteFavorites = library?.profile?.favorites;
      if ((!lib.profile.favorites || lib.profile.favorites.length === 0) && Array.isArray(remoteFavorites)) {
        setFavorites(Array.from({ length: 5 }, (_, index) => remoteFavorites[index] ?? null));
      }
    } catch {
      // Keep the account-scoped local favorites if older server data is malformed.
    }
  }, [accountQuery.data, lib.profile.displayName, lib.profile.favorites, lib.profile.avatarUri]);

  const searchReady = searchSlot !== null && debouncedSearchText.length >= 2 && debouncedSearchText === searchText.trim();
  const tmdbSearchQuery = trpc.tmdb.get.useQuery(
    { path: '/search/multi', params: { query: debouncedSearchText, page: 1, include_adult: false } },
    { retry: 1, enabled: searchReady },
  );
  const booksSearchQuery = trpc.books.search.useQuery(
    { query: debouncedSearchText, page: 1, limit: 30 },
    { retry: 1, enabled: searchReady },
  );

  const searchResults = useMemo<MediaRef[]>(() => {
    if (!searchReady) return [];
    const books: MediaRef[] = (booksSearchQuery.data?.results ?? [])
      .filter((book) => Boolean(book.coverUrl))
      .map((book) => ({
        mediaType: 'book' as const,
        mediaId: book.workId,
        title: book.title,
        posterPath: book.coverUrl,
        date: book.firstPublishDate ?? (book.firstPublishYear ? String(book.firstPublishYear) : undefined),
      }));
    const catalog: MediaRef[] = (((tmdbSearchQuery.data as any)?.results ?? []) as TmdbSearchItem[])
      .filter((item) => (item.media_type === 'movie' || item.media_type === 'tv') && Boolean(item.poster_path))
      .map((item) => ({
        mediaType: item.media_type as 'movie' | 'tv',
        mediaId: item.id,
        title: item.title ?? item.name ?? 'عنوان بلا اسم',
        posterPath: item.poster_path ?? null,
        date: item.release_date ?? item.first_air_date,
      }));
    return [...books, ...catalog];
  }, [searchReady, booksSearchQuery.data, tmdbSearchQuery.data]);

  const searchGroups = useMemo(() => ([
    { type: 'book' as const, label: SLOT_LABELS.book, items: searchResults.filter((item) => item.mediaType === 'book') },
    { type: 'movie' as const, label: SLOT_LABELS.movie, items: searchResults.filter((item) => item.mediaType === 'movie') },
    { type: 'tv' as const, label: SLOT_LABELS.tv, items: searchResults.filter((item) => item.mediaType === 'tv') },
  ]).filter((group) => group.items.length > 0), [searchResults]);

  const searchLoading = searchSlot !== null && searchText.trim().length >= 2 && (!searchReady || booksSearchQuery.isLoading || tmdbSearchQuery.isLoading);
  const searchError = booksSearchQuery.error || tmdbSearchQuery.error;

  const pickAvatar = async () => {
    if (accountQuery.data?.storageConfigured === false) {
      showProfileMessage('رفع الصور غير مهيأ', 'يلزم إعداد تخزين دائم للصور على الخادم قبل رفع صورة جديدة.');
      return;
    }
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          showProfileMessage('إذن الصور مطلوب', 'اسمح لـ Blinkr بالوصول إلى الصور لاختيار صورة الملف الشخصي.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      const asset = result.canceled ? undefined : result.assets[0];
      if (!asset?.uri) return;
      setAvatarUri(asset.uri);
      setAvatarDimensions({ width: asset.width, height: asset.height });
    } catch (error) {
      showProfileMessage('تعذر اختيار الصورة', error instanceof Error ? error.message : 'حاول مرة أخرى.');
    }
  };

  const openFavoriteSearch = (index: number) => {
    setSearchText('');
    setDebouncedSearchText('');
    setSearchSlot(index);
  };

  const selectFavorite = (item: MediaRef) => {
    setFavorites((current) => {
      const next = Array.from({ length: 5 }, (_, index) => current[index] ?? null);
      next[searchSlot ?? 0] = item;
      return next;
    });
    setSearchSlot(null);
    setSearchText('');
    setDebouncedSearchText('');
  };

  const handleSave = async () => {
    const cleanDisplayName = displayName.trim();
    const cleanBio = bio.trim();
    if (cleanDisplayName.length < 2 || cleanDisplayName.length > 64) {
      showProfileMessage('الاسم الظاهر غير صالح', 'اكتب اسمًا يتراوح بين حرفين و64 حرفًا.');
      return;
    }
    if (cleanBio.length > 160) {
      showProfileMessage('النبذة طويلة', 'اجعل النبذة 160 حرفًا أو أقل.');
      return;
    }
    if (favorites.length !== 5) {
      showProfileMessage('تعذر حفظ المفضلات', 'يمكنك اختيار أي خمسة أعمال من الكتب والأفلام والمسلسلات.');
      return;
    }
    if (avatarUri && !isStoredMediaUrl(avatarUri) && accountQuery.data?.storageConfigured === false) {
      showProfileMessage('رفع الصور غير مهيأ', 'تعذر حفظ الصورة لأن تخزين الصور غير مفعّل على الخادم.');
      return;
    }

    setSaving(true);
    let uncommittedAvatarKey: string | null = null;
    try {
      let cloudAvatarUri = avatarUri;
      if (avatarUri && !isStoredMediaUrl(avatarUri)) {
        const dataUri = await prepareAvatarDataUri(avatarUri, avatarDimensions?.width, avatarDimensions?.height);
        const uploaded = await uploadAvatarMutation.mutateAsync({ dataUri });
        cloudAvatarUri = uploaded.url;
        uncommittedAvatarKey = uploaded.key;
      }

      await updateProfileMutation.mutateAsync({ displayName: cleanDisplayName, bio: cleanBio, avatarUrl: cloudAvatarUri });
      uncommittedAvatarKey = null;
      const updatedProfile = { ...lib.profile, displayName: cleanDisplayName, bio: cleanBio, avatarColor, avatarUri: cloudAvatarUri, favorites };
      lib.updateProfile(updatedProfile);
      const libraryJson = JSON.stringify({
        watchlist: lib.watchlist,
        likes: lib.likes,
        diary: lib.diary,
        lists: lib.lists,
        profile: updatedProfile,
        episodeWatched: lib.episodeWatched,
      });
      await syncLibraryMutation.mutateAsync({ libraryJson, socialJson: accountQuery.data?.data?.socialJson ?? '{}' });
      void accountQuery.refetch().catch(() => undefined);
      await refresh();
      navigation.goBack();
    } catch (error) {
      if (uncommittedAvatarKey) {
        try {
          await discardAvatarMutation.mutateAsync({ key: uncommittedAvatarKey });
        } catch (cleanupError) {
          console.warn('[Profile] Could not discard an uncommitted avatar', cleanupError);
        }
      }
      console.warn('[Profile] Profile update failed', error);
      showProfileMessage('تعذر حفظ الملف الشخصي', error instanceof Error ? error.message : 'تحقق من اتصالك ثم حاول مرة أخرى.');
    } finally {
      setSaving(false);
    }
  };

  const previewUri = resolveMediaUrl(avatarUri);
  const initials = (displayName.trim().slice(0, 2) || '؟').toUpperCase();

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8} accessibilityLabel="إلغاء">
            <Text style={styles.cancelText}>إلغاء</Text>
          </Pressable>
          <Text style={styles.headerTitle}>تعديل الملف الشخصي</Text>
          <Pressable onPress={handleSave} hitSlop={8} disabled={saving} accessibilityRole="button">
            {saving ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.saveText}>حفظ</Text>}
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.avatarPreview}>
            <Pressable onPress={pickAvatar} disabled={saving} style={styles.avatarButton} accessibilityLabel="اختيار صورة الملف الشخصي">
              {previewUri ? <Image source={{ uri: previewUri }} style={styles.avatar} contentFit="cover" /> : (
                <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: avatarColor }]}>
                  <Text style={styles.avatarText}>{initials}</Text>
                </View>
              )}
              <View style={styles.cameraBadge}><Ionicons name="camera" size={16} color={colors.bg} /></View>
            </Pressable>
            <Text style={styles.changePhoto}>اضغط لاختيار صورة</Text>
            {avatarUri ? (
              <Pressable onPress={() => { setAvatarUri(null); setAvatarDimensions(null); }} disabled={saving} style={styles.removePhoto}>
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                <Text style={styles.removePhotoText}>إزالة الصورة</Text>
              </Pressable>
            ) : null}
          </View>

          {accountQuery.data?.storageConfigured === false ? (
            <View style={styles.warningBox}>
              <Ionicons name="warning-outline" size={18} color={colors.gold} />
              <Text style={styles.warningText}>رفع الصور يحتاج إلى تفعيل تخزين دائم على الخادم. يمكنك تعديل الاسم الظاهر والمفضلات الآن.</Text>
            </View>
          ) : null}

          <Text style={styles.label}>الاسم الظاهر</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="الاسم الظاهر"
            placeholderTextColor={colors.textFaint}
            maxLength={64}
            textAlign="right"
            returnKeyType="done"
          />

          <Text style={styles.label}>النبذة الشخصية</Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="اكتب نبذة قصيرة عن ذوقك في الكتب والأفلام والمسلسلات"
            placeholderTextColor={colors.textFaint}
            maxLength={160}
            multiline
            textAlign="right"
            textAlignVertical="top"
          />
          <Text style={styles.bioCounter}>{bio.length}/160</Text>

          <View style={styles.favoritesSection}>
            <Text style={styles.label}>المفضلات</Text>
            <ProfileFavoriteSlots
              items={favorites}
              onSelect={openFavoriteSearch}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={searchSlot !== null} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setSearchSlot(null)}>
        <SafeAreaView style={styles.searchSafe} edges={['top', 'bottom']}>
          <View style={styles.searchHeader}>
            <Pressable onPress={() => setSearchSlot(null)} hitSlop={10}><Text style={styles.cancelText}>إغلاق</Text></Pressable>
            <Text style={styles.searchHeaderTitle}>بحث</Text>
            <View style={{ width: 42 }} />
          </View>
          <View style={styles.searchBar}>
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="بحث"
              placeholderTextColor={colors.textFaint}
              textAlign="right"
              autoFocus
              returnKeyType="search"
              autoCorrect={false}
              selectionColor={colors.accent}
              cursorColor={colors.accent}
            />
          </View>
          {searchText.trim().length < 2 ? (
            <View style={styles.searchHint}><Ionicons name="search-outline" size={25} color={colors.textFaint} /><Text style={styles.searchHintText}>اكتب اسم العمل للبحث</Text></View>
          ) : searchLoading ? (
            <View style={styles.searchHint}><ActivityIndicator color={colors.accent} size="large" /><Text style={styles.searchHintText}>جارٍ البحث…</Text></View>
          ) : searchError ? (
            <View style={styles.searchHint}><Text style={styles.searchHintText}>تعذر تحميل النتائج. تحقق من اتصالك وحاول مجددًا.</Text><Pressable onPress={() => { void booksSearchQuery.refetch(); void tmdbSearchQuery.refetch(); }}><Text style={styles.retryText}>إعادة المحاولة</Text></Pressable></View>
          ) : searchResults.length === 0 ? (
            <View style={styles.searchHint}><Text style={styles.searchHintText}>لا توجد نتائج مطابقة.</Text></View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.resultsContent}>
              {searchGroups.map((group) => (
                <View key={group.type} style={styles.resultGroup}>
                  <Text style={styles.searchCategoryText}>{group.label}</Text>
                  {group.items.map((item) => {
                    const poster = catalogPosterUrl(item.mediaType, item.posterPath, 'w200');
                    const alreadySelected = favorites.some((favorite, index) => index !== searchSlot && favorite?.mediaType === item.mediaType && favorite.mediaId === item.mediaId);
                    return (
                      <Pressable
                        key={`${item.mediaType}-${item.mediaId}`}
                        onPress={() => selectFavorite(item)}
                        disabled={alreadySelected}
                        style={({ pressed }) => [styles.resultRow, alreadySelected && styles.resultDisabled, pressed && styles.resultPressed]}
                      >
                        {poster ? <Image source={{ uri: poster }} style={styles.resultPoster} contentFit="cover" /> : <View style={[styles.resultPoster, styles.resultPosterFallback]}><Ionicons name="image-outline" color={colors.textFaint} size={22} /></View>}
                        <View style={styles.resultInfo}>
                          <Text style={styles.resultTitle} numberOfLines={2}>{item.title}</Text>
                        </View>
                        {alreadySelected ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} /> : <Ionicons name="plus" size={20} color={colors.accent} />}
                      </Pressable>
                    );
                  })}
                </View>
              ))}            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  cancelText: { color: colors.textDim, fontSize: fontSizes.md },
  saveText: { color: colors.accent, fontSize: fontSizes.md, fontWeight: '800' },
  headerTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800', writingDirection: 'rtl' },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  avatarPreview: { alignItems: 'center', marginBottom: spacing.xl },
  avatarButton: { position: 'relative' },
  avatar: { width: 104, height: 104, borderRadius: 52 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  cameraBadge: { position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.bg },
  changePhoto: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '700', marginTop: spacing.sm },
  removePhoto: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm, padding: spacing.xs },
  removePhotoText: { color: colors.danger, fontSize: fontSizes.xs, fontWeight: '700' },
  avatarText: { color: '#04120C', fontSize: fontSizes.xxl, fontWeight: '800' },
  warningBox: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, padding: spacing.md, marginBottom: spacing.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  warningText: { flex: 1, color: colors.textDim, fontSize: fontSizes.xs, lineHeight: 18, textAlign: 'right', writingDirection: 'rtl' },
  label: { color: colors.textDim, fontSize: fontSizes.sm, fontWeight: '700', marginBottom: spacing.sm, textAlign: 'right', writingDirection: 'rtl' },
  favoritesSection: { marginTop: spacing.md },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 4, color: colors.text, fontSize: fontSizes.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.lg },
  bioInput: { minHeight: 104, textAlignVertical: 'top', marginBottom: spacing.xs },
  bioCounter: { color: colors.textFaint, fontSize: 11, textAlign: 'left', marginBottom: spacing.lg },
  searchSafe: { flex: 1, backgroundColor: colors.bg },
  searchHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  searchHeaderTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800' },
  searchBar: { marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md },
  searchInput: { minHeight: 48, color: colors.text, fontSize: fontSizes.md, textAlign: 'right', writingDirection: 'rtl' },
  searchCategory: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  searchCategoryText: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800', textAlign: 'right' },
  searchHint: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  searchHintText: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'center' },
  retryText: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800' },
  resultsContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.lg },
  resultGroup: { gap: spacing.sm },
  resultRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md, minHeight: 100, padding: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  resultDisabled: { opacity: 0.45 },
  resultPressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  resultPoster: { width: 54, height: 78, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  resultPosterFallback: { alignItems: 'center', justifyContent: 'center' },
  resultInfo: { flex: 1, alignItems: 'flex-end', gap: spacing.xs },
  resultTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800', textAlign: 'right', writingDirection: 'rtl' },
  resultType: { color: colors.textFaint, fontSize: fontSizes.xs, textAlign: 'right' },
});
