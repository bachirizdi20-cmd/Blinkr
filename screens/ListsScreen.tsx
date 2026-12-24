import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import EmptyState from '../components/EmptyState';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary, UserList, MediaRef } from '../context/LibraryContext';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { trpc } from '../lib/trpc';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type TmdbResult = { id: number; media_type?: 'movie' | 'tv'; title?: string; name?: string; poster_path?: string | null; release_date?: string; first_air_date?: string; genre_ids?: number[]; vote_average?: number };
type SearchRow = MediaRef & { group: 'books' | 'movies' | 'shows' };

export default function ListsScreen() {
  const navigation = useNavigation<Nav>();
  const lib = useLibrary();
  const syncListMutation = trpc.social.syncList.useMutation();
  const deleteListMutation = trpc.social.deleteList.useMutation();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selected, setSelected] = useState<MediaRef[]>([]);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const searchEnabled = creating && debouncedQuery.length >= 2 && debouncedQuery === query.trim();
  const tmdbQuery = trpc.tmdb.get.useQuery(
    { path: '/search/multi', params: { query: debouncedQuery, page: 1, include_adult: false } },
    { enabled: creating && debouncedQuery.length >= 2, retry: 1 },
  );
  const booksQuery = trpc.books.search.useQuery(
    { query: debouncedQuery, page: 1, limit: 20 },
    { enabled: creating && debouncedQuery.length >= 2, retry: 1 },
  );

  const searchRows = useMemo<SearchRow[]>(() => {
    if (!searchEnabled) return [];
    const books: SearchRow[] = (booksQuery.data?.results ?? [])
      .filter((book) => Boolean(book.coverUrl))
      .map((book) => ({
        mediaType: 'book', mediaId: book.workId, title: book.title,
        posterPath: book.coverUrl, date: book.firstPublishDate ?? (book.firstPublishYear ? String(book.firstPublishYear) : undefined),
        group: 'books',
      }));
    const catalog: SearchRow[] = (((tmdbQuery.data as { results?: TmdbResult[] } | undefined)?.results ?? []))
      .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
      .filter((item) => Boolean(item.poster_path))
      .map((item) => ({
        mediaType: item.media_type as 'movie' | 'tv', mediaId: item.id,
        title: item.title ?? item.name ?? 'عنوان بلا اسم', posterPath: item.poster_path ?? null,
        date: item.release_date ?? item.first_air_date, genreIds: item.genre_ids ?? [], voteAverage: item.vote_average,
        group: item.media_type === 'movie' ? 'movies' : 'shows',
      }));
    return [...books, ...catalog];
  }, [searchEnabled, booksQuery.data, tmdbQuery.data]);

  const groupedResults = useMemo(() => ({
    books: searchRows.filter((item) => item.group === 'books'),
    movies: searchRows.filter((item) => item.group === 'movies'),
    shows: searchRows.filter((item) => item.group === 'shows'),
  }), [searchRows]);

  useEffect(() => {
    if (!lib.loaded) return;
    lib.lists.forEach((item) => {
      void syncListMutation.mutateAsync({
        listKey: item.id, name: item.name, description: item.description,
        itemsJson: JSON.stringify(item.items), visibility: item.visibility ?? 'public',
      }).catch(() => {});
    });
  }, [lib.loaded, lib.lists]);

  const toggleSelected = (item: MediaRef) => {
    setSelected((current) => current.some((entry) => entry.mediaType === item.mediaType && entry.mediaId === item.mediaId)
      ? current.filter((entry) => !(entry.mediaType === item.mediaType && entry.mediaId === item.mediaId))
      : [...current, item]);
  };

  const handleCreate = () => {
    const cleanName = name.trim();
    if (!cleanName || selected.length === 0) return;
    const publish = selected.length >= 3;
    const finalVisibility = publish ? visibility : 'private';
    const id = lib.createList(cleanName, desc.trim(), finalVisibility);
    selected.forEach((item) => lib.toggleItemInList(id, item));
    void syncListMutation.mutateAsync({
      listKey: id, name: cleanName, description: desc.trim(),
      itemsJson: JSON.stringify(selected), visibility: finalVisibility,
    }).catch(() => {});
    setName(''); setDesc(''); setDescriptionOpen(false); setQuery(''); setSelected([]);
    setVisibility('public'); setCreating(false);
    navigation.navigate('ListDetail', { listId: id });
  };

  const handleDelete = (item: UserList) => {
    Alert.alert('حذف القائمة', `هل تريد حذف «${item.name}»؟`, [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: () => { lib.deleteList(item.id); void deleteListMutation.mutateAsync({ listKey: item.id }).catch(() => {}); } },
    ]);
  };

  const renderSearchGroup = (title: string, items: SearchRow[]) => items.length ? (
    <View style={styles.group} key={title}>
      <Text style={styles.groupTitle}>{title}</Text>
      {items.map((item) => {
        const isSelected = selected.some((entry) => entry.mediaType === item.mediaType && entry.mediaId === item.mediaId);
        const poster = catalogPosterUrl(item.mediaType, item.posterPath, 'w200');
        return (
          <Pressable key={`${item.mediaType}-${item.mediaId}`} style={styles.resultRow} onPress={() => toggleSelected(item)}>
            {poster ? <Image source={{ uri: poster }} style={styles.resultPoster} contentFit="cover" /> : <View style={[styles.resultPoster, styles.coverEmpty]} />}
            <View style={styles.resultCopy}>
              <Text style={styles.resultTitle} numberOfLines={2}>{item.title}</Text>
              {item.date ? <Text style={styles.rowSubtitle}>{item.date.slice(0, 4)}</Text> : null}
            </View>
            <Ionicons name={isSelected ? 'checkmark-circle' : 'add-circle-outline'} size={23} color={isSelected ? colors.accent : colors.textFaint} />
          </Pressable>
        );
      })}
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <Text style={styles.header}>القوائم</Text>
        <Pressable style={styles.addBtn} onPress={() => { setCreating((v) => !v); setSelected([]); }} accessibilityLabel={creating ? 'إغلاق إنشاء قائمة' : 'إنشاء قائمة'}>
          <Ionicons name={creating ? 'close' : 'add'} size={22} color={colors.text} />
        </Pressable>
      </View>

      {creating ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.createContent}>
          <TextInput style={styles.input} placeholder="اسم القائمة" placeholderTextColor={colors.textFaint} value={name} onChangeText={setName} maxLength={80} />
          <Pressable style={styles.descriptionToggle} onPress={() => setDescriptionOpen((v) => !v)}>
            <Text style={styles.descriptionToggleText}>{descriptionOpen ? 'إخفاء الوصف' : 'إضافة وصف'}</Text>
            <Ionicons name={descriptionOpen ? 'chevron-up' : 'add'} size={16} color={colors.textDim} />
          </Pressable>
          {descriptionOpen ? <TextInput style={[styles.input, styles.descriptionInput]} placeholder="الوصف (اختياري)" placeholderTextColor={colors.textFaint} value={desc} onChangeText={setDesc} maxLength={240} multiline /> : null}
          <View style={styles.visibilityRow}>
            <Text style={styles.rowSubtitle}>خصوصية القائمة</Text>
            <Pressable style={[styles.visibilityChoice, visibility === 'public' && styles.visibilityActive]} onPress={() => setVisibility('public')}><Ionicons name="globe-outline" size={15} color={visibility === 'public' ? colors.accent : colors.textDim} /><Text style={styles.visibilityText}>عامة</Text></Pressable>
            <Pressable style={[styles.visibilityChoice, visibility === 'private' && styles.visibilityActive]} onPress={() => setVisibility('private')}><Ionicons name="lock-closed-outline" size={15} color={visibility === 'private' ? colors.accent : colors.textDim} /><Text style={styles.visibilityText}>خاصة</Text></Pressable>
          </View>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={17} color={colors.textFaint} />
            <TextInput style={styles.searchInput} placeholder="بحث" placeholderTextColor={colors.textFaint} value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />
            {query ? <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={17} color={colors.textFaint} /></Pressable> : null}
          </View>
          <View style={styles.selectionLine}>
            <Text style={styles.selectionCount}>{selected.length.toLocaleString('ar')} / 3</Text>
            <Text style={styles.rowSubtitle}>الأعمال المختارة</Text>
          </View>
          {query.trim().length >= 2 ? (
            !searchEnabled || tmdbQuery.isLoading || booksQuery.isLoading ? <Text style={styles.searchState}>جارٍ البحث…</Text> :
            tmdbQuery.isError && booksQuery.isError ? <Text style={styles.searchState}>تعذر البحث الآن. حاول مجددًا.</Text> :
            searchRows.length === 0 ? <Text style={styles.searchState}>لا توجد نتائج مطابقة.</Text> : (
              <>
                {renderSearchGroup('كتب', groupedResults.books)}
                {renderSearchGroup('أفلام', groupedResults.movies)}
                {renderSearchGroup('مسلسلات', groupedResults.shows)}
              </>
            )
          ) : query.trim().length === 1 ? <Text style={styles.searchState}> </Text> : null}
          <Pressable style={[styles.createBtn, (!name.trim() || selected.length === 0) && styles.createBtnDisabled]} onPress={handleCreate} disabled={!name.trim() || selected.length === 0}>
            <Text style={styles.createBtnText}>{selected.length >= 3 ? 'إنشاء القائمة' : 'حفظ كمسودة خاصة'}</Text>
          </Pressable>
        </ScrollView>
      ) : (
        lib.lists.length === 0 ? <EmptyState icon="list-outline" title="لا توجد قوائم بعد" message="أنشئ قائمتك الأولى وأضف إليها الكتب والأفلام والمسلسلات." /> : (
          <FlatList
            data={lib.lists} keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
            renderItem={({ item }) => (
              <Pressable style={styles.card} onPress={() => navigation.navigate('ListDetail', { listId: item.id })} onLongPress={() => handleDelete(item)}>
                <View style={styles.coverRow}>
                  {item.items.slice(0, 4).map((it, idx) => <Image key={`${it.mediaType}-${it.mediaId}`} source={{ uri: catalogPosterUrl(it.mediaType, it.posterPath, 'w200') ?? undefined }} style={[styles.cover, { marginLeft: idx === 0 ? 0 : -20 }]} contentFit="cover" />)}
                  {item.items.length === 0 ? <View style={[styles.cover, styles.coverEmpty]}><Ionicons name="film-outline" size={22} color={colors.textFaint} /></View> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listName} numberOfLines={1}>{item.name}</Text>
                  {!!item.description && <Text style={styles.listDesc} numberOfLines={1}>{item.description}</Text>}
                  <Text style={styles.listCount}>{item.items.length.toLocaleString('ar')} عمل{item.items.length < 3 ? ' · مسودة' : ''}</Text>
                </View>
                <Pressable onPress={() => {
                  const nextVisibility = item.visibility === 'private' ? 'public' : 'private';
                  if (nextVisibility === 'public' && item.items.length < 3) {
                    Alert.alert('القائمة غير جاهزة للنشر', 'أضف ثلاثة أعمال على الأقل قبل جعل القائمة عامة.');
                    return;
                  }
                  lib.setListVisibility(item.id, nextVisibility);
                  void syncListMutation.mutateAsync({ listKey: item.id, name: item.name, description: item.description, itemsJson: JSON.stringify(item.items), visibility: nextVisibility }).catch(() => {});
                }} hitSlop={8} style={{ padding: 6 }} accessibilityLabel={item.visibility === 'private' ? 'جعل القائمة عامة' : 'جعل القائمة خاصة'}>
                  <Ionicons name={item.visibility === 'private' ? 'lock-closed-outline' : 'globe-outline'} size={18} color={item.visibility === 'private' ? colors.accent : colors.textFaint} />
                </Pressable>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </Pressable>
            )}
          />
        )
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  header: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800' },
  addBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  createContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, color: colors.text, borderWidth: 1, borderColor: colors.border, textAlign: 'right' },
  descriptionToggle: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 5 },
  descriptionToggleText: { color: colors.textDim, fontSize: fontSizes.xs, fontWeight: '700' },
  descriptionInput: { minHeight: 70, textAlignVertical: 'top' },
  visibilityRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  visibilityChoice: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  visibilityActive: { borderColor: colors.accent, backgroundColor: 'rgba(51,214,166,0.08)' },
  visibilityText: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '700' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, minHeight: 44, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, color: colors.text, textAlign: 'right', paddingVertical: spacing.sm, fontSize: fontSizes.sm },
  selectionLine: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  selectionCount: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '900' },
  searchState: { color: colors.textDim, fontSize: fontSizes.xs, textAlign: 'center', paddingVertical: spacing.md },
  group: { marginTop: spacing.sm },
  groupTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900', textAlign: 'right', paddingVertical: spacing.xs },
  resultRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  resultPoster: { width: 42, height: 60, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  resultCopy: { flex: 1, alignItems: 'flex-end' },
  resultTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', textAlign: 'right' },
  rowSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs },
  createBtn: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: spacing.md, alignItems: 'center', marginTop: spacing.sm },
  createBtnDisabled: { opacity: 0.45 },
  createBtnText: { color: '#04120C', fontWeight: '900' },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  coverRow: { flexDirection: 'row' },
  cover: { width: 44, height: 64, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh, borderWidth: 2, borderColor: colors.bg },
  coverEmpty: { alignItems: 'center', justifyContent: 'center' },
  listName: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  listDesc: { color: colors.textDim, fontSize: fontSizes.xs, marginTop: 2 },
  listCount: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
});
