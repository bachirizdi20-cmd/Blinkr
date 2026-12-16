import React, { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused, useRoute } from '@react-navigation/native';

type Props = React.PropsWithChildren<{ label?: string }>;
type State = { error: Error | null };

class DiagnosticErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[BLINKR_SCREEN_DIAGNOSTIC] render-error', {
      screen: this.props.label ?? 'unknown',
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
    });
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.error}>
          <Text style={styles.errorTitle}>تعذر عرض هذه الشاشة</Text>
          <Text selectable style={styles.errorMessage}>
            {this.state.error.message || 'Unknown rendering error'}
          </Text>
          <Text style={styles.errorHint}>
            أرسل نص الخطأ الظاهر إلى فريق التطوير لتحديد السبب.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function ScreenDiagnosticProbe({ children, label }: Props) {
  const route = useRoute();
  const focused = useIsFocused();
  const window = useWindowDimensions();
  const screen = label ?? route.name;
  const params = route.params as Record<string, unknown> | undefined;

  useEffect(() => {
    console.info('[BLINKR_SCREEN_DIAGNOSTIC] mounted', {
      screen,
      route: route.name,
      paramKeys: params ? Object.keys(params) : [],
      window: { width: window.width, height: window.height },
      platform: typeof document !== 'undefined' ? 'web' : 'native',
    });
    return () => {
      console.info('[BLINKR_SCREEN_DIAGNOSTIC] unmounted', { screen });
    };
  }, [screen, route.name]);

  useEffect(() => {
    console.info('[BLINKR_SCREEN_DIAGNOSTIC] focus', { screen, focused });
  }, [screen, focused]);

  const onLayout = (event: { nativeEvent: { layout: { width: number; height: number; x: number; y: number } } }) => {
    const { width, height, x, y } = event.nativeEvent.layout;
    console.info('[BLINKR_SCREEN_DIAGNOSTIC] scene-layout', {
      screen,
      width,
      height,
      x,
      y,
      viewport: { width: window.width, height: window.height },
    });
  };

  return (
    <>
      <DiagnosticErrorBoundary label={screen}>{children}</DiagnosticErrorBoundary>
      <View pointerEvents="none" collapsable={false} onLayout={onLayout} style={styles.probe} />
    </>
  );
}

const styles = StyleSheet.create({
  probe: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0,
  },
  error: {
    flex: 1,
    minHeight: 0,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: '#101010',
  },
  errorTitle: { color: '#ffffff', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  errorMessage: { color: '#ffb4a8', fontSize: 13, marginTop: 12, textAlign: 'left' },
  errorHint: { color: '#c7c7c7', fontSize: 12, marginTop: 12, textAlign: 'center' },
});
