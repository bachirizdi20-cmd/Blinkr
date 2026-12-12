import React from 'react';
import { View, FlatList, StyleSheet, Text } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import SectionHeader from './SectionHeader';
import PosterCard from './PosterCard';
import { NormalizedItem } from '../types/tmdb';
import { colors, fontSizes, spacing } from '../lib/theme';
import { PosterSkeletonRow } from './Skeleton';

interface Props {
  title: string;
  subtitle?: string;
  data: NormalizedItem[];
  loading?: boolean;
  onSeeAll?: () => void;
  onItemPress: (item: NormalizedItem) => void;
}

export default function SectionRow({ title, subtitle, data, loading, onSeeAll, onItemPress }: Props) {
  return (
    <View style={styles.container}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={onSeeAll} />
      {loading && data.length === 0 ? (
        <PosterSkeletonRow />
      ) : (
        <FlatList
          data={data}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => `${item.mediaType}-${item.id}`}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<View style={styles.empty}><Ionicons name="cloud-offline-outline" size={18} color={colors.textFaint} /><Text style={styles.emptyText}>لا توجد بيانات محفوظة لهذا القسم بعد.</Text></View>}
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <PosterCard item={item} onPress={() => onItemPress(item)} width={112} />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  listContent: { paddingHorizontal: spacing.lg, gap: spacing.md },
  cardWrap: { marginRight: spacing.sm },
  empty: { minHeight: 72, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  emptyText: { color: colors.textFaint, fontSize: fontSizes.xs },
});
