import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import FiveStarRating from './FiveStarRating';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Props = {
  completed: boolean;
  inList: boolean;
  completionLabel: string;
  listLabel: string;
  onReview: () => void;
  onToggleList: () => void;
  onToggleCompleted: () => void;
  rating: number;
  onRatingChange: (value: number) => void;
  inProgress?: boolean;
  inProgressLabel?: string;
  startProgressLabel?: string;
  onToggleInProgress?: () => void;
};

export default function DetailActionBar({
  completed,
  inList,
  completionLabel,
  listLabel,
  onReview,
  onToggleList,
  onToggleCompleted,
  rating,
  onRatingChange,
  inProgress = false,
  inProgressLabel,
  startProgressLabel,
  onToggleInProgress,
}: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.ratingBlock}>
        <Text style={styles.ratingCaption}>تقييمك</Text>
        <FiveStarRating rating={rating} onChange={onRatingChange} size={25} />
      </View>

      <View style={styles.actionsRow}>
        <Action
          icon={completed ? 'checkmark-circle' : 'checkmark-circle-outline'}
          label={completionLabel}
          active={completed}
          onPress={onToggleCompleted}
        />
        {onToggleInProgress && inProgressLabel ? (
          <Action
            icon={inProgress ? 'play-circle' : 'play-circle-outline'}
            label={inProgress ? inProgressLabel : (startProgressLabel ?? inProgressLabel)}
            active={inProgress}
            onPress={onToggleInProgress}
          />
        ) : null}
        <Action
          icon={inList ? 'bookmark' : 'bookmark-outline'}
          label={listLabel}
          active={inList}
          onPress={onToggleList}
        />
      </View>

      <Pressable
        style={({ pressed }) => [styles.reviewButton, pressed && styles.pressed]}
        onPress={onReview}
        accessibilityRole="button"
        accessibilityLabel="اكتب مراجعة"
      >
        <Ionicons name="create-outline" size={21} color={colors.bg} />
        <Text style={styles.reviewButtonText}>اكتب مراجعة</Text>
      </Pressable>
    </View>
  );
}

function Action({
  icon,
  label,
  active,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.action, active && styles.actionActive, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={25} color={active ? colors.accent : colors.text} />
      <Text style={[styles.actionLabel, active && styles.actionLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ratingBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  ratingCaption: {
    color: colors.textDim,
    fontSize: fontSizes.xs,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row-reverse',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },
  action: {
    flex: 1,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 3,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.surfaceHigh,
  },
  actionActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(51,214,166,0.10)',
  },
  actionLabel: {
    color: colors.textDim,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    fontWeight: '800',
    writingDirection: 'rtl',
  },
  actionLabelActive: {
    color: colors.accent,
  },
  reviewButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  reviewButtonText: {
    color: colors.bg,
    fontSize: fontSizes.md,
    fontWeight: '900',
  },
  pressed: {
    opacity: 0.72,
  },
});
