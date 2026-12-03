import React from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useFonts } from "expo-font";
import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import RootTabNavigator from "@/navigation/RootTabNavigator";
import { LibraryProvider, useLibrary } from "@/context/LibraryContext";
import { MetadataProvider } from "@/context/MetadataContext";
import { SocialProvider } from "@/context/SocialContext";
import { trpc, createTRPCClient } from "@/lib/trpc";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { AuthPanel } from "@/components/AuthPanel";
import { colors, fontSizes, spacing } from "@/lib/theme";

type ErrorBoundaryState = { error: Error | null; componentStack: string; resetKey: number };

class AppErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, componentStack: "", resetKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Keep the production failure diagnosable without exposing tokens or user data.
    console.error("[Blinkr] Screen render failed:", error.message, error.stack, info.componentStack);
    this.setState({ componentStack: info.componentStack || error.stack || "No component stack available" });
  }

  render() {
    if (!this.state.error) {
      return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
    }
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
        <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: "800", textAlign: "center", writingDirection: "rtl" }}>حدث خطأ في عرض الصفحة</Text>
        <Text style={{ color: colors.textDim, fontSize: fontSizes.sm, textAlign: "center", marginTop: spacing.sm, writingDirection: "rtl" }}>لم نفقد بياناتك. أرسل رمز الخطأ الظاهر أدناه للدعم حتى نحدد السبب بدقة.</Text>
        <Text selectable style={{ color: colors.danger, fontSize: 12, textAlign: "center", marginTop: spacing.md, writingDirection: "ltr" }}>{this.state.error.message || "Unknown render error"}</Text>
        <ScrollView style={{ maxHeight: 180, width: "100%", marginTop: spacing.sm }} contentContainerStyle={{ padding: spacing.xs }}><Text selectable style={{ color: colors.textDim, fontSize: 9, lineHeight: 13, textAlign: "left" }}>{this.state.componentStack}</Text></ScrollView>
        <Pressable onPress={() => this.setState((state) => ({ error: null, componentStack: "", resetKey: state.resetKey + 1 }))} style={{ marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 10, backgroundColor: colors.accent }} accessibilityRole="button">
          <Text style={{ color: colors.bg, fontWeight: "800" }}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }
}

function FirstLaunchGate() {
  const { user, loading, error, refresh } = useAuth();

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={colors.accent} /></View>;
  }

  if (!user) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: colors.bg }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 16 : 0}
      >
        <ScrollView
          style={{ flex: 1, width: "100%" }}
          contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.lg }}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        >
          <View style={{ width: "100%", maxWidth: 460 }}>
            {error ? <Text style={{ color: colors.danger, fontSize: fontSizes.sm, textAlign: "center", marginBottom: spacing.md, writingDirection: "rtl" }}>{error.message}</Text> : null}
            <AuthPanel onAuthenticated={refresh} />
          </View>
          <Text style={{ color: colors.textFaint, fontSize: 12, marginTop: spacing.md, textAlign: "center", writingDirection: "rtl" }}>تسجيل آمن • الملف الشخصي عام</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <LibraryProvider key={user.openId} accountId={user.openId}>
      <AuthenticatedTabs />
    </LibraryProvider>
  );
}

function AuthenticatedTabs() {
  const { loaded, loadError, retryLoad } = useLibrary();
  const { logout } = useAuth();

  if (!loaded) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
        {loadError ? (
          <>
            <Text style={{ color: colors.text, fontSize: fontSizes.md, textAlign: "center", writingDirection: "rtl" }}>
              تعذّر تحميل بيانات مكتبتك بأمان. لم نحذفها؛ حاول مجددًا.
            </Text>
            <Pressable onPress={retryLoad} style={{ marginTop: spacing.md, padding: spacing.md }} accessibilityRole="button">
              <Text style={{ color: colors.accent, fontSize: fontSizes.sm, fontWeight: "700" }}>إعادة المحاولة</Text>
            </Pressable>
            <Pressable onPress={() => void logout()} style={{ padding: spacing.sm }} accessibilityRole="button">
              <Text style={{ color: colors.textDim, fontSize: fontSizes.sm }}>تسجيل الخروج</Text>
            </Pressable>
          </>
        ) : <ActivityIndicator size="large" color={colors.accent} />}
      </View>
    );
  }

  return <RootTabNavigator />;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ ...Ionicons.font, ...MaterialIcons.font });
  const [queryClient] = React.useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000,
        gcTime: 24 * 60 * 60 * 1000,
        refetchOnMount: false,
        refetchOnReconnect: true,
        retry: 1,
      },
    },
  }));
  const [trpcClient] = React.useState(() => createTRPCClient());

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <trpc.Provider client={trpcClient} queryClient={queryClient}>
            <AuthProvider>
              <MetadataProvider>
                <SocialProvider>
                  <StatusBar style="light" />
                  <AppErrorBoundary>
                    <FirstLaunchGate />
                  </AppErrorBoundary>
                </SocialProvider>
              </MetadataProvider>
            </AuthProvider>
          </trpc.Provider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
