import React from 'react';
import { View, StyleSheet, Text, FlatList, useWindowDimensions } from 'react-native';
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
  const { width: windowWidth } = useWindowDimensions();
  const columns = 4;
  const gap = spacing.sm;
  const cardWidth = (windowWidth - spacing.lg * 2 - gap * (columns - 1)) / columns;

  return (
    <View style={styles.container}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={onSeeAll} />
      {loading && data.length === 0 ? (
        <PosterSkeletonRow count={4} />
      ) : data.length === 0 ? (
        <View style={[styles.carouselContent, styles.empty]}><Ionicons name="cloud-offline-outline" size={18} color={colors.textFaint} /><Text style={styles.emptyText}>لا توجد بيانات محفوظة لهذا القسم بعد.</Text></View>
      ) : (
        <FlatList
          horizontal
          inverted
          data={data}
          keyExtractor={(item) => `${item.mediaType}-${item.id}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselContent}
          ItemSeparatorComponent={() => <View style={{ width: gap }} />}
          renderItem={({ item }) => (
            <View style={{ width: cardWidth }}>
              <PosterCard item={item} onPress={() => onItemPress(item)} width={cardWidth} />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  carouselContent: { paddingHorizontal: spacing.lg },
  empty: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  emptyText: { color: colors.textFaint, fontSize: fontSizes.xs },
});
