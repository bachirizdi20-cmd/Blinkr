import React from 'react';
import AppRefreshControl from '../components/AppRefreshControl';
import { View, Text, StyleSheet, FlatList, Pressable } from 'react-native';
import { Image } from '../components/AppImage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import FiveStarRating from '../components/FiveStarRating';
import EmptyState from '../components/EmptyState';
import { ContentStackParamList } from '../navigation/types';
import { useLibrary, DiaryEntry } from '../context/LibraryContext';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Nav = NativeStackNavigationProp<ContentStackParamList>;

export default function DiaryScreen() {
  const navigation = useNavigation<Nav>();
  const lib = useLibrary();
  const entries = [...lib.diary].sort((a, b) => b.createdAt - a.createdAt);

  const renderItem = ({ item }: { item: DiaryEntry }) => (
    <Pressable
      style={styles.row}
      onPress={() =>
        navigation.navigate('ReviewModal', {
          mediaType: item.mediaType,
          mediaId: item.mediaId,
          title: item.title,
          posterPath: item.posterPath,
          genreIds: item.genreIds,
          entryId: item.id,
        })
      }
    >
      <Image source={{ uri: catalogPosterUrl(item.mediaType, item.posterPath, 'w200') ?? undefined }} style={styles.poster} contentFit="cover" />
      <View style={{ flex: 1 }}>
        <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.date}>{item.watchedDate}{item.rewatch ? (item.mediaType === 'book' ? '  •  إعادة قراءة' : '  •  إعادة مشاهدة') : ''}</Text>
        {!!item.rating && <FiveStarRating rating={item.rating} size={14} />}
        {!!item.review && <Text numberOfLines={2} style={styles.review}>{item.review}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Text style={styles.header}>اليوميات</Text>
      {entries.length === 0 ? (
        <EmptyState icon="book-outline" title="لا توجد إدخالات بعد" message="سجّل كتابًا أو فيلمًا أو مسلسلًا من صفحة التفاصيل لبدء يومياتك." />
      ) : (
        <FlatList refreshControl={<AppRefreshControl />}
          data={entries}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
          renderItem={renderItem}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm },
  poster: { width: 50, height: 72, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  title: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  date: { color: colors.textFaint, fontSize: 11, marginTop: 2, marginBottom: 4 },
  review: { color: colors.textDim, fontSize: fontSizes.xs, marginTop: 4, lineHeight: 16 },
});
