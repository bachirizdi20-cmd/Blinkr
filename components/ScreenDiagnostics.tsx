import React from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { colors, fontSizes, spacing } from '../lib/theme';

type Props = React.PropsWithChildren<{ screenName: string }>;
type State = { error: Error | null };

class ScreenRuntimeErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(
      '[BlinkrScreenDiagnostic] render-error',
      JSON.stringify({ screen: this.props.screenName, message: error.message, stack: error.stack, componentStack: info.componentStack }),
    );
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.error}>
          <Text style={styles.errorTitle}>تعذر عرض هذه الصفحة</Text>
          <Text selectable style={styles.errorMessage}>
            {this.state.error.message || 'Unknown render error'}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function ScreenDiagnostics({ screenName, children }: Props) {
  const handleLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width, height, x, y } = event.nativeEvent.layout;
    console.info(
      '[BlinkrScreenDiagnostic] layout',
      JSON.stringify({ screen: screenName, width, height, x, y, visible: width > 0 && height > 0 }),
    );
  }, [screenName]);

  return (
    <ScreenRuntimeErrorBoundary screenName={screenName}>
      <View collapsable={false} onLayout={handleLayout} style={styles.container}>
        {children}
      </View>
    </ScreenRuntimeErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 0, width: '100%' },
  error: { flex: 1, minHeight: 0, justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.bg },
  errorTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '800', textAlign: 'center' },
  errorMessage: { color: colors.textMuted, fontSize: fontSizes.sm, marginTop: spacing.md, textAlign: 'center' },
});
