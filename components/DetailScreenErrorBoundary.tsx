import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fontSizes, spacing } from '../lib/theme';
import ApiErrorState from './ApiErrorState';

type Props = React.PropsWithChildren;
type State = { error: Error | null; attempt: number };

export default class DetailScreenErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[DetailScreenErrorBoundary] detail screen crashed', error, info.componentStack);
  }

  retry = () => {
    this.setState((state) => ({ error: null, attempt: state.attempt + 1 }));
  };

  render() {
    if (this.state.error) {
      const message = this.state.error.message?.trim() || 'حدث خطأ غير معروف أثناء بناء واجهة التفاصيل.';
      return (
        <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
          <View style={styles.content}>
            <ApiErrorState
              message={`توقّف عرض صفحة التفاصيل بسبب خطأ برمجي أثناء تشغيل الواجهة. السبب: ${message}`}
              onRetry={this.retry}
            />
            {__DEV__ && this.state.error.stack ? (
              <Text selectable style={styles.debug}>{this.state.error.stack}</Text>
            ) : null}
          </View>
        </SafeAreaView>
      );
    }

    return <React.Fragment key={this.state.attempt}>{this.props.children}</React.Fragment>;
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  debug: {
    color: colors.textFaint,
    fontSize: fontSizes.xs,
    lineHeight: 16,
    textAlign: 'left',
    marginTop: spacing.md,
  },
});
