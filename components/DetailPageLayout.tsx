import React, { ReactNode } from 'react';
import { Pressable, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AppRefreshControl from './AppRefreshControl';
import { colors, fontSizes, spacing } from '../lib/theme';

type HeaderProps = {
  title: string;
  onBack: () => void;
  rightAction?: ReactNode;
};

export function DetailPageHeader({ title, onBack, rightAction }: HeaderProps) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="رجوع">
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      {rightAction ?? <View style={styles.iconButton} />}
    </View>
  );
}

type ScrollProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  bounces?: boolean;
};

/** Shared scroll behaviour for every media detail page. */
export function DetailPageScroll({
  children,
  style,
  contentContainerStyle,
  showsVerticalScrollIndicator = false,
  bounces = true,
}: ScrollProps) {
  return (
    <ScrollView
      style={[styles.scroll, style]}
      contentContainerStyle={[styles.content, contentContainerStyle]}
      refreshControl={<AppRefreshControl />}
      showsVerticalScrollIndicator={showsVerticalScrollIndicator}
      bounces={bounces}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 54, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: fontSizes.md, fontWeight: '800', paddingHorizontal: spacing.sm },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  scroll: { flex: 1, minHeight: 0, width: '100%' },
  content: { flexGrow: 1, paddingBottom: spacing.xl * 2 },
});
