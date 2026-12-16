import React, { ReactNode } from 'react';
import { Image } from './AppImage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Props = {
  title: string;
  imageUri?: string | null;
  fallbackIcon: React.ComponentProps<typeof Ionicons>['name'];
  metadata?: Array<string | null | undefined>;
  scoreText?: string | null;
  scoreLabel?: string;
  children?: ReactNode;
};

export default function ContentDetailHero({ title, imageUri, fallbackIcon, metadata = [], scoreText, scoreLabel, children }: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.artworkFrame}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.artwork} contentFit="cover" transition={180} />
        ) : (
          <View style={[styles.artwork, styles.fallback]}>
            <Ionicons name={fallbackIcon} size={38} color={colors.textFaint} />
          </View>
        )}
      </View>
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={3}>{title}</Text>
        {children}
        {metadata.filter((item): item is string => Boolean(item)).map((item, index) => (
          <View key={`${index}-${item}`} style={styles.metaChip}>
            <Text style={styles.meta} numberOfLines={2}>{item}</Text>
          </View>
        ))}
        {scoreText ? (
          <View style={styles.scorePill}>
            <Ionicons name="star" size={14} color={colors.gold} />
            <Text style={styles.score}>{scoreText}</Text>
            {scoreLabel ? <Text style={styles.scoreLabel}>{scoreLabel}</Text> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 174,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  artworkFrame: {
    width: 112,
    height: 168,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  artwork: { width: '100%', height: '100%' },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, alignItems: 'flex-end', gap: spacing.sm, paddingVertical: spacing.xs },
  title: {
    color: colors.text,
    fontSize: fontSizes.xl,
    lineHeight: 29,
    fontWeight: '900',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  metaChip: {
    alignSelf: 'flex-end',
    maxWidth: '100%',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  meta: { color: colors.textDim, fontSize: fontSizes.xs, lineHeight: 17, textAlign: 'right', writingDirection: 'rtl' },
  scorePill: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,201,77,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,201,77,0.22)',
  },
  score: { color: colors.text, fontSize: fontSizes.sm, fontWeight: '900' },
  scoreLabel: { color: colors.textFaint, fontSize: fontSizes.xs, fontWeight: '700' },
});
