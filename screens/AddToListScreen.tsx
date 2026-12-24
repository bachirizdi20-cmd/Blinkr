import React, { useMemo, useState } from 'react';
import { useAuth } from '../hooks/use-auth';
import { trpc } from '../lib/trpc';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import EmptyState from '../components/EmptyState';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary } from '../context/LibraryContext';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type RouteT = RouteProp<ContentStackParamList, 'AddToList'>;

export default function AddToListScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteT>();
  const { mediaType, mediaId, title, posterPath, genreIds } = route.params;
  const lib = useLibrary();
  const { user } = useAuth();
  const syncListMutation = trpc.social.syncList.useMutation();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [query, setQuery] = useState('');

  const filteredLists = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    return value ? lib.lists.filter((list) => list.name.toLocaleLowerCase().includes(value)) : lib.lists;
  }, [lib.lists, query]);

  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    const id = lib.createList(name, newDescription.trim(), 'private');
    const currentItem = { mediaType, mediaId, title, posterPath, genreIds };
    lib.toggleItemInList(id, currentItem);
    void syncListMutation.mutateAsync({ listKey: id, name, description: newDescription.trim(), itemsJson: JSON.stringify([currentItem]), visibility: 'private' }).catch(() => {});
    setNewName('');
    setNewDescription('');
    setCreating(false);
  };

  const handleToggle = (listId: string) => {
    const currentItem = { mediaType, mediaId, title, posterPath, genreIds };
    const list = lib.lists.find((entry) => entry.id === listId);
    if (!list) return;
    const exists = list.items.some((entry) => entry.mediaType === mediaType && entry.mediaId === mediaId);
    const nextItems = exists
      ? list.items.filter((entry) => !(entry.mediaType === mediaType && entry.mediaId === mediaId))
      : [...list.items, currentItem];
    const nextVisibility = nextItems.length < 3 ? 'private' : (list.visibility ?? 'private');
    lib.toggleItemInList(listId, currentItem);
    if (nextVisibility !== (list.visibility ?? 'private')) lib.setListVisibility(listId, nextVisibility);
    if (user) {
      void syncListMutation.mutateAsync({
        listKey: list.id,
        name: list.name,
        description: list.description,
        itemsJson: JSON.stringify(nextItems),
        visibility: nextVisibility,
      }).catch(() => {});
    }
  };

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => navigation.goBack()} accessibilityLabel="إغلاق نافذة القوائم" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.headerTitle}>إضافة إلى القائمة</Text>
              <Text style={styles.headerSubtitle} numberOfLines={1}>{title}</Text>
            </View>
            <Pressable onPress={() => navigation.goBack()} style={styles.closeButton} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <Pressable style={styles.createRow} onPress={() => setCreating((value) => !value)}>
            <View style={styles.createIcon}><Ionicons name={creating ? 'close' : 'add'} size={23} color={colors.accent} /></View>
            <View style={styles.rowCopy}>
              <Text style={styles.createTitle}>{creating ? 'إلغاء إنشاء قائمة' : 'إنشاء قائمة جديدة'}</Text>
              <Text style={styles.rowSubtitle}>أنشئ قائمة وأضف إليها هذا العمل</Text>
            </View>
            <Ionicons name="chevron-back" size={18} color={colors.textFaint} />
          </Pressable>

          {creating ? (
            <View style={styles.createForm}>
              <TextInput
                style={styles.input}
                placeholder="اسم القائمة"
                placeholderTextColor={colors.textFaint}
                value={newName}
                onChangeText={setNewName}
                autoFocus
                maxLength={80}
                returnKeyType="done"
                onSubmitEditing={handleCreate}
              />
              <TextInput
                style={[styles.input, styles.descriptionInput]}
                placeholder="وصف اختياري"
                placeholderTextColor={colors.textFaint}
                value={newDescription}
                onChangeText={setNewDescription}
                maxLength={240}
              />
              <Pressable style={[styles.createButton, !newName.trim() && styles.createButtonDisabled]} onPress={handleCreate} disabled={!newName.trim()}>
                <Text style={styles.createButtonText}>إنشاء وإضافة العمل</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.textFaint} />
            <TextInput
              style={styles.searchInput}
              placeholder="ابحث في قوائمك"
              placeholderTextColor={colors.textFaint}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {!!query && <Pressable onPress={() => setQuery('')}><Ionicons name="close-circle" size={17} color={colors.textFaint} /></Pressable>}
          </View>

          <FlatList
            data={filteredLists}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={<EmptyState icon="list-outline" title={lib.lists.length ? 'لا توجد نتائج' : 'لا توجد قوائم بعد'} message={lib.lists.length ? 'جرّب اسماً آخر.' : 'أنشئ قائمتك الأولى من الخيار أعلاه.'} />}
            renderItem={({ item }) => {
              const included = lib.isItemInList(item.id, mediaType, mediaId);
              const cover = item.items[0];
              const coverUri = cover ? catalogPosterUrl(cover.mediaType, cover.posterPath, 'w200') : null;
              return (
                <Pressable style={styles.listRow} onPress={() => handleToggle(item.id)}>
                  {coverUri ? <Image source={{ uri: coverUri }} style={styles.listCover} contentFit="cover" /> : <View style={[styles.listCover, styles.coverFallback]}><Ionicons name="albums-outline" size={19} color={colors.textFaint} /></View>}
                  <View style={styles.rowCopy}>
                    <Text style={styles.listName} numberOfLines={1}>{item.name}</Text>
                    <Text style={styles.rowSubtitle}>{item.items.length.toLocaleString('ar')} عمل</Text>
                  </View>
                  <Ionicons name={included ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={included ? colors.accent : colors.textFaint} />
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.58)' },
  keyboard: { width: '100%', justifyContent: 'flex-end' },
  sheet: { flex: 1, maxHeight: '82%', minHeight: '48%', backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: spacing.sm, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.border, overflow: 'hidden' },
  handle: { alignSelf: 'center', width: 42, height: 4, borderRadius: 4, backgroundColor: colors.textFaint, opacity: 0.55, marginBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  headerCopy: { flex: 1, gap: 3, alignItems: 'flex-start' },
  headerTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900' },
  headerSubtitle: { color: colors.textDim, fontSize: fontSizes.xs, maxWidth: '96%' },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  createRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginHorizontal: spacing.lg, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface },
  createIcon: { width: 42, height: 42, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: 3 },
  createTitle: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
  rowSubtitle: { color: colors.textFaint, fontSize: fontSizes.xs },
  createForm: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  input: { color: colors.text, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 3, textAlign: 'right' },
  descriptionInput: { minHeight: 42 },
  createButton: { backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: spacing.md, alignItems: 'center' },
  createButtonDisabled: { opacity: 0.45 },
  createButtonText: { color: colors.bg, fontWeight: '900', fontSize: fontSizes.sm },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.md, marginBottom: spacing.xs, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, minHeight: 44 },
  searchInput: { flex: 1, color: colors.text, textAlign: 'right', paddingVertical: spacing.sm, fontSize: fontSizes.sm },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl, flexGrow: 1 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.border },
  listCover: { width: 42, height: 58, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  coverFallback: { alignItems: 'center', justifyContent: 'center' },
  listName: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '800' },
});
