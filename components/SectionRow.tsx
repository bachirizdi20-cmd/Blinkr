import React from 'react';
import { View, FlatList, StyleSheet } from 'react-native';
import SectionHeader from './SectionHeader';
import PosterCard from './PosterCard';
import { NormalizedItem } from '../types/tmdb';
import { spacing } from '../lib/theme';
import { PosterRailSkeleton } from './Skeleton';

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
        <PosterRailSkeleton count={4} width={112} height={168} />
      ) : (
        <FlatList
          data={data}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => `${item.mediaType}-${item.id}`}
          contentContainerStyle={styles.listContent}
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

});
