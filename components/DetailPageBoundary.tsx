import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, radius, spacing } from '../lib/theme';

type Props = {
  children: ReactNode;
  onBack?: () => void;
};

type State = {
  failed: boolean;
  attempt: number;
};

/**
 * A last-resort guard for detail pages. API failures should be handled by each
 * screen's query state; this boundary catches unexpected render-time failures
 * so a broken provider response can never leave the user with a blank screen.
 */
export default class DetailPageBoundary extends Component<Props, State> {
  state: State = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Blinkr] Detail page render failed:', error, info.componentStack);
  }

  private retry = () => {
    this.setState((state) => ({ failed: false, attempt: state.attempt + 1 }));
  };

  render() {
    if (this.state.failed) {
      return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <Pressable onPress={this.props.onBack} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="رجوع">
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
            <Text style={styles.headerTitle}>تفاصيل المحتوى</Text>
            <View style={styles.iconButton} />
          </View>
          <View style={styles.state}>
            <View style={styles.iconWrap}>
              <Ionicons name="alert-circle-outline" size={34} color={colors.accent} />
            </View>
            <Text style={styles.title}>تعذر عرض هذه الصفحة</Text>
            <Text style={styles.message}>حدث خطأ غير متوقع أثناء تجهيز التفاصيل. لم نفقد بياناتك؛ يمكنك إعادة المحاولة أو الرجوع.</Text>
            <Pressable onPress={this.retry} style={styles.retry} accessibilityRole="button">
              <Ionicons name="refresh" size={17} color={colors.bg} />
              <Text style={styles.retryText}>إعادة المحاولة</Text>
            </Pressable>
            <Pressable onPress={this.props.onBack} style={styles.back} accessibilityRole="button">
              <Text style={styles.backText}>العودة</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      );
    }

    return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { minHeight: 54, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  headerTitle: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 15, fontWeight: '800' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  iconWrap: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', borderRadius: 34, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.text, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  message: { maxWidth: 320, color: colors.textDim, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  retry: { minHeight: 46, paddingHorizontal: spacing.xl, borderRadius: radius.md, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.sm },
  retryText: { color: colors.bg, fontSize: 14, fontWeight: '900' },
  back: { padding: spacing.sm },
  backText: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
});
