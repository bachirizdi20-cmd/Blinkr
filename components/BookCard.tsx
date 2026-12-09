import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { bookCoverUrl } from '../lib/book-utils';
import { BookSummary } from '../types/books';

export default function BookCard({ book, onPress, width = 108 }: { book: BookSummary; onPress: () => void; width?: number }) {
  const author = book.authorNames.slice(0, 2).join('، ');
  const coverUrl = bookCoverUrl(book.coverUrl);
  const coverHeight = width * 1.5;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, { width, opacity: pressed ? 0.76 : 1 }]} accessibilityRole="button" accessibilityLabel={`عرض كتاب ${book.title}`}>
      <View style={[styles.coverWrap, { width, height: coverHeight }]}>
        {coverUrl ? <Image source={{ uri: coverUrl }} style={styles.cover} contentFit="cover" transition={0} cachePolicy="memory-disk" /> : <View style={[styles.cover, styles.fallback]}><Ionicons name="book-outline" size={30} color={colors.textFaint} /><Text style={styles.noCover}>لا يتوفر غلاف</Text></View>}
      </View>
      <Text style={styles.title} numberOfLines={2}>{book.title}</Text>
      {author ? <Text style={styles.author} numberOfLines={1}>{author}</Text> : null}
      {book.firstPublishYear ? <Text style={styles.year}>{book.firstPublishYear}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginRight: spacing.sm, flexShrink: 0, alignSelf: 'flex-start' },
  coverWrap: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, position: 'relative', flexShrink: 0 },
  cover: { width: '100%', height: '100%' },
  fallback: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm },
  noCover: { color: colors.textFaint, fontSize: 10, textAlign: 'center' },
  title: { color: colors.text, fontSize: fontSizes.sm, lineHeight: 17, fontWeight: '800', marginTop: spacing.xs, width: '100%' },
  author: { color: colors.textDim, fontSize: fontSizes.xs, lineHeight: 15, marginTop: 3, width: '100%' },
  year: { color: colors.textFaint, fontSize: fontSizes.xs, lineHeight: 15, marginTop: 2, width: '100%' },
});
