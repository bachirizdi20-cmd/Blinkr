import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import PosterCard from './PosterCard';
import { MediaRef } from '../context/LibraryContext';
import { colors, radius, spacing } from '../lib/theme';

type Props = {
  items: (MediaRef | null)[];
  onSelect: (index: number) => void;
};

export function ProfileFavoriteSlots({ items, onSelect }: Props) {
  const { width } = useWindowDimensions();
  const availableWidth = Math.max(0, width - spacing.lg * 2);
  const cardWidth = Math.max(42, Math.floor((availableWidth - spacing.xs * 4) / 5));
  const slots = Array.from({ length: 5 }, (_, index) => items[index] ?? null);

  return (
    <View style={styles.rail}>
      {slots.map((item, index) => (
        <View key={index} style={{ width: cardWidth }}>
          {item ? (
            <PosterCard
              item={{
                id: item.mediaId,
                mediaType: item.mediaType,
                title: item.title,
                posterPath: item.posterPath,
                date: item.date,
                voteAverage: item.voteAverage,
              }}
              width={cardWidth}
              onPress={() => onSelect(index)}
              showRating={false}
              showMetadata={false}
            />
          ) : (
            <Pressable
              onPress={() => onSelect(index)}
              accessibilityRole="button"
              accessibilityLabel="إضافة عمل إلى المفضلات"
              style={({ pressed }) => [styles.emptySlot, { width: cardWidth, height: cardWidth * 1.5 }, pressed && styles.pressed]}
            >
              <View style={styles.plusButton}><Ionicons name="add" size={23} color={colors.bg} /></View>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'flex-start' },
  emptySlot: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surface },
  plusButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  pressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
});
