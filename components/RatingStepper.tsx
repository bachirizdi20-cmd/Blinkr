import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSizes, spacing } from '../lib/theme';

type Props = {
  rating: number;
  onChange: (value: number) => void;
  label?: string;
};

export default function RatingStepper({ rating, onChange }: Props) {
  // Review values remain stored on the legacy 0-10 scale; the interface is 0-5 stars.
  const value = Math.max(0, Math.min(5, (Number.isFinite(rating) ? rating : 0) / 2));
  const selected = Math.round(value);
  const valueLabel = value.toFixed(1).replace(/\\.0$/, '');

  return (
    <View style={styles.wrap}>
      <View style={styles.row} accessibilityLiveRegion="polite">
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            onPress={() => onChange(star * 2)}
            accessibilityRole="button"
            accessibilityLabel={`تقييم ${star} من 5`}
            accessibilityState={{ selected: selected === star }}
            hitSlop={5}
            style={({ pressed }) => [styles.starButton, pressed && styles.pressed]}
          >
            <Ionicons name={star <= selected ? 'star' : 'star-outline'} size={28} color={star <= selected ? colors.gold : colors.textFaint} />
          </Pressable>
        ))}
      </View>
      <Text style={styles.value}>{value > 0 ? `${valueLabel}/5` : '—/5'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  starButton: { padding: 2 },
  value: { color: colors.gold, fontSize: fontSizes.sm, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.65, transform: [{ scale: 0.94 }] },
});
