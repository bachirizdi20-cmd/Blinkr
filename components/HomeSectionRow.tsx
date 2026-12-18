import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Text, FlatList, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import SectionHeader from './SectionHeader';
import HomePosterCard from './HomePosterCard';
import { NormalizedItem } from '../types/tmdb';
import { colors, fontSizes, spacing, radius } from '../lib/theme';
import { Skeleton } from './HomeSkeletons';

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
  const firstBatchKey = useMemo(
    () => data.slice(0, columns).map((item) => `${item.mediaType}-${item.id}`).join('|'),
    [data],
  );
  const [settledFirstBatch, setSettledFirstBatch] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setSettledFirstBatch(new Set());
  }, [firstBatchKey]);

  const firstBatchReady = data.length > 0
    && settledFirstBatch.size >= Math.min(columns, data.length);

  const markImageSettled = (key: string) => {
    setSettledFirstBatch((current) => {
      if (current.has(key)) return current;
      const next = new Set(current);
      next.add(key);
      return next;
    });
  };

  return (
    <View style={styles.container}>
      <SectionHeader title={title} subtitle={subtitle} onSeeAll={onSeeAll} />
      {loading && data.length === 0 ? (
        <PosterBatchSkeleton count={columns} width={cardWidth} />
      ) : data.length === 0 ? (
        <View style={[styles.carouselContent, styles.empty]}><Ionicons name="cloud-offline-outline" size={18} color={colors.textFaint} /><Text style={styles.emptyText}>لا توجد بيانات محفوظة لهذا القسم بعد.</Text></View>
      ) : (
        <View>
          <FlatList
            horizontal
            data={data}
            keyExtractor={(item) => `${item.mediaType}-${item.id}`}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carouselContent}
            ItemSeparatorComponent={() => <View style={{ width: gap }} />}
            initialNumToRender={columns}
            renderItem={({ item, index }) => {
              const itemKey = `${item.mediaType}-${item.id}`;
              return (
                <View style={{ width: cardWidth }}>
                  <HomePosterCard
                    item={item}
                    onPress={() => onItemPress(item)}
                    width={cardWidth}
                    onImageSettled={index < columns ? () => markImageSettled(itemKey) : undefined}
                  />
                </View>
              );
            }}
            style={!firstBatchReady ? styles.hiddenUntilBatchReady : undefined}
          />
          {!firstBatchReady ? (
            <View pointerEvents="none" style={styles.skeletonOverlay}>
              <PosterBatchSkeleton count={Math.min(columns, data.length)} width={cardWidth} />
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

function PosterBatchSkeleton({ count, width }: { count: number; width: number }) {
  return (
    <View style={[styles.carouselContent, styles.skeletonRow]}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width, gap: spacing.sm }}>
          <Skeleton width={width} height={width * 1.5} radiusValue={radius.md} />
          <Skeleton width="92%" height={13} />
          <Skeleton width="65%" height={11} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  carouselContent: { paddingHorizontal: spacing.lg },
  empty: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  emptyText: { color: colors.textFaint, fontSize: fontSizes.xs },
  skeletonRow: { flexDirection: 'row', gap: spacing.sm },
  hiddenUntilBatchReady: { opacity: 0 },
  skeletonOverlay: { position: 'absolute', top: 0, left: 0, right: 0 },
});
