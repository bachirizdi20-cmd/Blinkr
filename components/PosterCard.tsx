import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import CompleteImage from './CompleteImage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { catalogPosterUrl } from '../lib/catalog-navigation';
import { colors, radius, fontSizes, spacing } from '../lib/theme';
import { ReviewMediaType } from '../types/tmdb';

interface PosterItem {
  id: number;
  mediaType: ReviewMediaType;
  title: string;
  posterPath: string | null;
  date?: string;
  voteAverage?: number;
  isAnime?: boolean;
}

interface Props {
  item: PosterItem;
  onPress: () => void;
  width?: number;
  showRating?: boolean;
  uniform?: boolean;
  showMetadata?: boolean;
}


export default function PosterCard({ item, onPress, width, uniform = false, showMetadata = true }: Props) {
  const cardWidth = width ?? 108;
  const uri = catalogPosterUrl(item.mediaType, item.posterPath, 'w342');
  const year = item.date ? item.date.slice(0, 4) : '';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.title}
      style={({ pressed }) => [{ width: cardWidth, minWidth: cardWidth, maxWidth: cardWidth, flexShrink: 0, opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={[styles.posterWrap, { width: cardWidth, height: cardWidth * 1.5 }]}>
        {uri ? (
          <CompleteImage source={{ uri }} style={styles.poster} contentFit="cover" />
        ) : (
          <View style={[styles.poster, styles.posterFallback]}>
            <Ionicons name={item.mediaType === 'book' ? 'book-outline' : 'film-outline'} size={28} color={colors.textFaint} />
          </View>
        )}
      </View>
      {showMetadata ? (
        <>
          <Text numberOfLines={2} style={[styles.title, { width: cardWidth }, uniform && styles.uniformTitle]}>
            {item.title}
          </Text>
          {!!year || uniform ? <Text numberOfLines={1} style={[styles.year, uniform && styles.uniformYear]}>{year || ' '}</Text> : null}
        </>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  posterWrap: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    position: 'relative',
  },
  poster: { width: '100%', height: '100%' },
  posterFallback: { alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '700', marginTop: spacing.xs, lineHeight: 18 },
  uniformTitle: { minHeight: 36, textAlign: 'center' },
  year: { color: colors.textDim, fontSize: 12, lineHeight: 16, marginTop: 1 },
  uniformYear: { minHeight: 17, textAlign: 'center' },
});
