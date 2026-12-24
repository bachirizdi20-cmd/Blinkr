import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, spacing } from '../lib/theme';

type Props = {
  completed: boolean;
  inList: boolean;
  isFavorite?: boolean;
  showFavorite?: boolean;
  rating?: number;
  onRatingChange?: (value: number) => void;
  completionLabel: string;
  listLabel: string;
  onReview: () => void;
  onAddToList?: () => void;
  onToggleList: () => void;
  onToggleCompleted: () => void;
  onToggleFavorite: () => void;
};

export default function DetailActionBar({
  completed, inList, isFavorite = false, showFavorite = false, completionLabel, listLabel,
  onReview, onAddToList, onToggleList, onToggleCompleted, onToggleFavorite,
}: Props) {
  return (
    <View style={styles.bar}>
      <Action icon="create-outline" label="تسجيل مراجعة" onPress={onReview} />
      {onAddToList ? <Action icon="list-outline" label="إضافة لقائمة" onPress={onAddToList} /> : null}
      <Action icon={inList ? 'bookmark' : 'bookmark-outline'} label={listLabel} active={inList} onPress={onToggleList} />
      <Action icon={completed ? 'checkmark-circle' : 'checkmark-circle-outline'} label={completionLabel} active={completed} onPress={onToggleCompleted} />
      {showFavorite && onToggleFavorite ? <Action icon={isFavorite ? 'heart' : 'heart-outline'} label="مفضل" active={isFavorite} onPress={onToggleFavorite} iconSize={29} /> : null}
    </View>
  );
}

function Action({ icon, label, active, onPress, iconSize = 25 }: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  active?: boolean;
  onPress: () => void;
  iconSize?: number;
}) {
  return (
    <Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: Boolean(active) }}>
      <Ionicons name={icon} size={iconSize} color={active ? colors.accent : colors.text} />
      <Text style={[styles.label, active && styles.activeLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { marginTop: spacing.lg, minHeight: 78, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: 18, backgroundColor: '#050607', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-around' },
  action: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 2 },
  label: { color: colors.textDim, fontSize: 10, lineHeight: 15, textAlign: 'center', fontWeight: '700', writingDirection: 'rtl' },
  activeLabel: { color: colors.accent },
  pressed: { opacity: 0.65 },
});
