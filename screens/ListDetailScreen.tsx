import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Skeleton } from '../components/Skeleton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import PosterCard from '../components/PosterCard';
import EmptyState from '../components/EmptyState';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary, MediaRef } from '../context/LibraryContext';
import { openCatalogItem } from '../lib/catalog-navigation';
import { searchMulti } from '../lib/tmdb';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { PlatformAlert as Alert } from '../lib/platform-alert';
import { trpc } from '../lib/trpc';

type Nav = NativeStackNavigationProp<ContentStackParamList>;
type RouteT = RouteProp<ContentStackParamList, 'ListDetail'>;

const { width } = Dimensions.get('window');
const NUM_COLUMNS = 4;
const GUTTER = spacing.md;
const CARD_WIDTH = (width - spacing.lg * 2 - GUTTER * (NUM_COLUMNS - 1)) / NUM_COLUMNS;

export default function ListDetailScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteT>();
  const lib = useLibrary();
  const syncListMutation = trpc.social.syncList.useMutation();
  const deleteListMutation = trpc.social.deleteList.useMutation();
  const list = lib.lists.find((l) => l.id === route.params.listId);

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [results, setResults] = useState<MediaRef[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [retryNumber, setRetryNumber] = useState(0);
  const booksQuery = trpc.books.search.useQuery({ query: debouncedQuery, page: 1, limit: 12 }, { enabled: debouncedQuery.length >= 2, retry: 1 });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    if (debouncedQuery.length < 2) {
      setResults([]);
      setSearching(false);
      setSearchError(false);
      return () => { active = false; };
    }
    setSearching(true);
    setSearchError(false);
    void searchMulti(debouncedQuery, 1)
      .then((data) => { if (active) setResults(data.results.map((item) => ({ mediaType: item.mediaType, mediaId: item.mediaId, title: item.title, posterPath: item.posterPath, genreIds: item.genreIds, date: item.date, voteAverage: item.voteAverage }))); })
      .catch(() => { if (active) { setResults([]); setSearchError(true); } })
      .finally(() => { if (active) setSearching(false); });
    return () => { active = false; };
  }, [debouncedQuery, retryNumber]);

  useEffect(() => {
    if (debouncedQuery.length < 2 || !booksQuery.data) return;
    const books: MediaRef[] = booksQuery.data.results.filter((book) => Boolean(book.coverUrl)).map((book) => ({ mediaType: 'book', mediaId: book.workId, title: book.title, posterPath: book.coverUrl, date: book.firstPublishDate ?? (book.firstPublishYear ? String(book.firstPublishYear) : undefined) }));
    setResults((current) => [...current.filter((item) => item.mediaType !== 'book'), ...books]);
  }, [booksQuery.data, debouncedQuery]);

  if (!list) {
    return (
      <SafeAreaView style={styles.safe}>
        <EmptyState icon="alert-circle-outline" title="القائمة غير موجودة" />
      </SafeAreaView>
    );
  }

  const handleDeleteList = () => {
    Alert.alert('حذف القائمة', `هل تريد حذف «${list.name}»؟`, [
      { text: 'إلغاء', style: 'cancel' },
      { text: 'حذف', style: 'destructive', onPress: () => { lib.deleteList(list.id); void deleteListMutation.mutateAsync({ listKey: list.id }).catch(() => {}); navigation.goBack(); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          {editing ? (
            <View style={{ gap: spacing.xs }}>
              <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="اسم القائمة" placeholderTextColor={colors.textFaint} maxLength={100} />
              <TextInput style={styles.input} value={editDescription} onChangeText={setEditDescription} placeholder="الوصف (اختياري)" placeholderTextColor={colors.textFaint} maxLength={500} />
              <View style={{ flexDirection: 'row-reverse', gap: spacing.sm }}>
                <Pressable onPress={() => {
                  const name = editName.trim();
                  if (!name) { Alert.alert('اسم القائمة مطلوب'); return; }
                  lib.renameList(list.id, name, editDescription.trim());
                  void syncListMutation.mutateAsync({ listKey: list.id, name, description: editDescription.trim(), itemsJson: JSON.stringify(list.items), visibility: list.visibility ?? 'public' }).catch(() => {});
                  setEditing(false);
                }}><Text style={styles.retryText}>حفظ</Text></Pressable>
                <Pressable onPress={() => setEditing(false)}><Text style={styles.searchMessage}>إلغاء</Text></Pressable>
              </View>
            </View>
          ) : (
            <>
              <Text style={styles.header} numberOfLines={1}>{list.name}</Text>
              {!!list.description && <Text style={styles.desc} numberOfLines={2}>{list.description}</Text>}
              <Text style={styles.count}>{list.items.length.toLocaleString('ar')} عنصر</Text>
            </>
          )}
        </View>
        <Pressable style={styles.iconBtn} onPress={() => { setEditName(list.name); setEditDescription(list.description); setEditing((value) => !value); }} accessibilityLabel="تعديل اسم القائمة ووصفها">
          <Ionicons name={editing ? 'close' : 'create-outline'} size={18} color={colors.text} />
        </Pressable>
        <Pressable
          style={styles.iconBtn}
          onPress={() => {
            const visibility = list.visibility === 'private' ? 'public' : 'private';
            if (visibility === 'public' && list.items.length < 3) { Alert.alert('القائمة غير جاهزة للنشر', 'أضف ثلاثة أعمال على الأقل قبل جعل القائمة عامة.'); return; }
            lib.setListVisibility(list.id, visibility);
            void syncListMutation.mutateAsync({ listKey: list.id, name: list.name, description: list.description, itemsJson: JSON.stringify(list.items), visibility }).catch(() => {});
          }}
          accessibilityLabel={list.visibility === 'private' ? 'جعل القائمة عامة' : 'جعل القائمة خاصة'}
        >
          <Ionicons name={list.visibility === 'private' ? 'lock-closed-outline' : 'globe-outline'} size={18} color={list.visibility === 'private' ? colors.accent : colors.textFaint} />
        </Pressable>
        <Pressable style={styles.iconBtn} onPress={() => setAdding((v) => !v)}>
          <Ionicons name={adding ? 'close' : 'add'} size={20} color={colors.text} />
        </Pressable>
        <Pressable style={styles.iconBtn} onPress={handleDeleteList}>
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
        </Pressable>
      </View>

      {adding && (
        <View style={styles.searchBox}>
          <TextInput
            style={styles.input}
            placeholder="ابحث لإضافة عناصر…"
            placeholderTextColor={colors.textFaint}
            value={query}
            onChangeText={(value) => { setQuery(value); setResults([]); setSearchError(false); }}
            autoFocus
          />
          {query.trim().length > 0 && (
            <View style={styles.resultsBox}>
              {query.trim().length < 2 ? <Text style={styles.searchMessage}>اكتب حرفين على الأقل لبدء البحث.</Text> : searchError && booksQuery.isError ? <View style={styles.searchMessageRow}><Text style={styles.searchError}>تعذر البحث الآن. تحقق من الاتصال وحاول مجددًا.</Text><Pressable onPress={() => setRetryNumber((value) => value + 1)}><Text style={styles.retryText}>إعادة المحاولة</Text></Pressable></View> : searching || booksQuery.isLoading || query.trim() !== debouncedQuery ? <View style={styles.searchMessageRow}><Skeleton width="72%" height={12} /></View> : results.length === 0 ? <Text style={styles.searchMessage}>لا توجد نتائج. جرّب كلمات أخرى.</Text> : results.slice(0, 18).map((item) => {
                const included = lib.isItemInList(list.id, item.mediaType, item.mediaId);
                return (
                  <Pressable
                    key={`${item.mediaType}-${item.mediaId}`}
                    style={styles.resultRow}
                    onPress={() => {
                      const mediaRef = {
                        mediaType: item.mediaType, mediaId: item.mediaId, title: item.title,
                        posterPath: item.posterPath, genreIds: item.genreIds,
                        voteAverage: item.voteAverage, date: item.date,
                      };
                      const existsNow = list.items.some((entry) => entry.mediaType === item.mediaType && entry.mediaId === item.mediaId);
                      const nextItems = existsNow
                        ? list.items.filter((entry) => !(entry.mediaType === item.mediaType && entry.mediaId === item.mediaId))
                        : [...list.items, mediaRef];
                      const nextVisibility = nextItems.length < 3 ? 'private' : (list.visibility ?? 'public');
                      lib.toggleItemInList(list.id, mediaRef);
                      if (nextVisibility !== (list.visibility ?? 'public')) lib.setListVisibility(list.id, nextVisibility);
                      void syncListMutation.mutateAsync({
                        listKey: list.id, name: list.name, description: list.description,
                        itemsJson: JSON.stringify(nextItems), visibility: nextVisibility,
                      }).catch(() => {});
                    }}
                  >
                    <Text style={styles.resultTitle} numberOfLines={1}>{item.title}</Text>
                    <Ionicons name={included ? 'checkmark-circle' : 'add-circle-outline'} size={20} color={included ? colors.accent : colors.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {list.items.length === 0 ? (
        <EmptyState icon="film-outline" title="القائمة فارغة" message="اضغط على + للبحث عن عناصر وإضافتها." />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(item) => `${item.mediaType}-${item.mediaId}`}
          numColumns={NUM_COLUMNS}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={{ gap: GUTTER }}
          ItemSeparatorComponent={() => <View style={{ height: spacing.lg }} />}
          renderItem={({ item }) => (
            <PosterCard
              item={{ id: item.mediaId, mediaType: item.mediaType, title: item.title, posterPath: item.posterPath, date: item.date, voteAverage: item.voteAverage }}
              width={CARD_WIDTH}
              onPress={() => openCatalogItem(navigation, item)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  header: { color: colors.text, fontSize: fontSizes.xl, fontWeight: '800' },
  desc: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: 2 },
  count: { color: colors.textFaint, fontSize: fontSizes.xs, marginTop: 4, fontWeight: '700' },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  searchBox: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, color: colors.text, borderWidth: 1, borderColor: colors.border },
  resultsBox: { backgroundColor: colors.surface, borderRadius: radius.md, marginTop: spacing.sm, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.border },
  resultTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '600', flex: 1, marginRight: spacing.sm },
  searchMessageRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  searchMessage: { color: colors.textDim, fontSize: fontSizes.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  searchError: { color: colors.danger, fontSize: fontSizes.sm, flex: 1 },
  retryText: { color: colors.accent, fontSize: fontSizes.sm, fontWeight: '800', padding: spacing.sm },
  grid: { padding: spacing.lg },
});
