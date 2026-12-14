import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Image } from '../components/AppImage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import FiveStarRating from '../components/FiveStarRating';
import EmptyState from '../components/EmptyState';
import AppRefreshControl from '../components/AppRefreshControl';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary, DiaryEntry } from '../context/LibraryContext';
import { catalogPosterUrl, openCatalogItem } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Nav = NativeStackNavigationProp<ContentStackParamList>;

export default function ReviewsScreen() {
  const navigation = useNavigation<Nav>();
  const lib = useLibrary();
  const entries = lib.diary.filter((e) => !!e.review).sort((a, b) => b.createdAt - a.createdAt);

  const renderItem = ({ item }: { item: DiaryEntry }) => (
    <Pressable style={styles.card} onPress={() => openCatalogItem(navigation, item)}>
      <View style={styles.cardHeader}>
        <Image source={{ uri: catalogPosterUrl(item.mediaType, item.posterPath, 'w200') ?? undefined }} style={styles.poster} contentFit="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
          <Text style={styles.date}>{item.watchedDate}</Text>
          {!!item.rating && <FiveStarRating rating={item.rating} size={14} />}
        </View>
      </View>
      <Text style={styles.review}>{item.review}</Text>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Text style={styles.header}>المراجعات</Text>
      <FlatList
        data={entries}
        refreshControl={<AppRefreshControl />}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, entries.length === 0 && styles.emptyList]}
        ListEmptyComponent={<EmptyState icon="chatbox-ellipses-outline" title="لا توجد مراجعات بعد" message="اكتب مراجعة عند تسجيل كتاب أو عنوان تشاهده." />}
        renderItem={renderItem}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  list: { padding: spacing.lg, gap: spacing.md },
  emptyList: { flexGrow: 1 },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  cardHeader: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.sm },
  poster: { width: 46, height: 66, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  title: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  date: { color: colors.textFaint, fontSize: 11, marginTop: 2, marginBottom: 4 },
  review: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 20 },
});
