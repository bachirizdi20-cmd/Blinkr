import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import PosterCard from './PosterCard';
import EmptyState from './EmptyState';
import { ProfileMediaItem } from '../lib/profile-media';
import { spacing } from '../lib/theme';

export function ProfileMediaGrid({
  items,
  onOpen,
  emptyTitle,
  emptyMessage,
  emptyIcon = 'bookmark-outline',
}: {
  items: ProfileMediaItem[];
  onOpen: (item: ProfileMediaItem) => void;
  emptyTitle: string;
  emptyMessage: string;
  emptyIcon?: React.ComponentProps<typeof EmptyState>['icon'];
}) {
  const [containerWidth, setContainerWidth] = useState(0);
  const columns = containerWidth >= 1280 ? 6 : 4;
  const gap = spacing.md;
  // Measure the actual grid container instead of assuming it is as wide as the screen.
  // This prevents the final card from wrapping to another row while space remains.
  const cardWidth = containerWidth > 0
    ? Math.max(1, (containerWidth - gap * (columns - 1)) / columns)
    : 1;

  if (!items.length) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} message={emptyMessage} />;
  }

  return (
    <View
      onLayout={({ nativeEvent }) => {
        const nextWidth = Math.round(nativeEvent.layout.width);
        if (nextWidth > 0) setContainerWidth((current) => current === nextWidth ? current : nextWidth);
      }}
      style={[styles.grid, { gap }]}
    >
      {containerWidth > 0 ? items.map((item, index) => (
        <View key={`${item.mediaType}-${item.mediaId}-${index}`} style={{ width: cardWidth }}>
          <PosterCard
            item={{
              id: item.mediaId,
              mediaType: item.mediaType,
              title: item.title,
              posterPath: item.posterPath,
              date: item.date ?? undefined,
              voteAverage: item.voteAverage ?? undefined,
            }}
            width={cardWidth}
            onPress={() => onOpen(item)}
          />
        </View>
      )) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    width: '100%',
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
  },
});
