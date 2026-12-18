import React from 'react';
import { View, FlatList, StyleSheet, Dimensions } from 'react-native';
import SectionHeader from './SectionHeader';
import PosterCard from './PosterCard';
import { NormalizedItem } from '../types/tmdb';
import { spacing, radius } from '../lib/theme';
import { Skeleton } from './Skeleton';

const CARD_WIDTH = Math.max(76, (Dimensions.get('window').width - spacing.lg * 2 - spacing.md * 3) / 4);

interface Props {
  title: string;
  subtitle?: string;
  data: NormalizedItem[];
  loading?: boolean;
  onSeeAll?: () => void;
  onItemPress: (item: NormalizedItem) => void;
}

export default function SectionRow({ title, subtitle, data, loading, onSeeAll, onItemPress }: Props) {
  // Never leave an empty section shell after a feed has failed or returned no items.
  if (!loading && data.length === 0) return null;

  return (
    <View style={styles.container}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={onSeeAll} />
      {loading && data.length === 0 ? (
        <View style={styles.loadingRow}>
          {[0, 1, 2, 3].map((item) => <View key={item} style={{ width: CARD_WIDTH, gap: spacing.xs }}><Skeleton height={168} radiusValue={radius.md} /><Skeleton height={10} /><Skeleton width="58%" height={9} /></View>)}
        </View>
      ) : (
        <FlatList
          data={data}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => `${item.mediaType}-${item.id}`}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={styles.cardWrap}>
              <PosterCard item={item} onPress={() => onItemPress(item)} width={CARD_WIDTH} showRating={false} />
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
  cardWrap: {},
  loadingRow: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
});
