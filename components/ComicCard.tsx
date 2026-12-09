import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { ComicSummary } from '../types/comics';

export default function ComicCard({ comic, onPress, width = 108 }: { comic: ComicSummary; onPress: () => void; width?: number }) {
  const coverHeight = width * 1.5;
  return <Pressable onPress={onPress} style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.76 : 1 }]} accessibilityRole="button" accessibilityLabel={`عرض كوميك ${comic.title}`}>
    <View style={[styles.coverWrap, { width, height: coverHeight }]}>
      {comic.coverUrl ? <Image source={{ uri: comic.coverUrl }} style={styles.cover} contentFit="cover" transition={150} /> : <View style={[styles.cover, styles.fallback]}><Ionicons name="color-wand-outline" size={30} color={colors.textFaint} /><Text style={styles.noCover}>لا يتوفر غلاف</Text></View>}
    </View>
    <Text style={styles.title} numberOfLines={2}>{comic.title}</Text>
    {comic.publisher ? <Text style={styles.meta} numberOfLines={1}>{comic.publisher}</Text> : comic.issueNumber ? <Text style={styles.meta}>العدد {comic.issueNumber}</Text> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { marginRight: spacing.sm, flexShrink: 0, alignSelf: 'flex-start' },
  coverWrap: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, position: 'relative', flexShrink: 0 },
  cover: { width: '100%', height: '100%' },
  fallback: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm },
  noCover: { color: colors.textFaint, fontSize: 10, textAlign: 'center' },
  title: { color: colors.text, fontSize: fontSizes.sm, lineHeight: 17, fontWeight: '800', marginTop: spacing.xs, width: '100%' },
  meta: { color: colors.textDim, fontSize: fontSizes.xs, lineHeight: 15, marginTop: 3, width: '100%' },
});
