import "../global.css";
import React from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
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
import WebPullToRefresh from "@/components/WebPullToRefresh";
import { Skeleton, HeroSkeleton, PosterSkeletonRow } from "@/components/Skeleton";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { LanguagePickerView } from "@/screens/LanguagePickerScreen";

type ErrorBoundaryState = { error: Error | null };

function StartupLoading() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: spacing.xl, gap: spacing.xl }}>
      <View style={{ paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Skeleton width={28} height={28} radiusValue={14} />
        <Skeleton width={92} height={16} />
        <View style={{ flex: 1 }} />
        <Skeleton width={28} height={28} radiusValue={14} />
      </View>
      <HeroSkeleton />
      <View style={{ gap: spacing.md }}>
        <View style={{ paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Skeleton width={112} height={16} />
          <Skeleton width={42} height={12} />
        </View>
        <PosterSkeletonRow count={3} />
      </View>
      <View style={{ gap: spacing.md }}>
        <View style={{ paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Skeleton width={96} height={16} />
          <Skeleton width={42} height={12} />
        </View>
        <PosterSkeletonRow count={3} />
      </View>
    </View>
  );
}

class AppErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", padding: spacing.lg }}>
        <Text style={{ color: colors.text, fontSize: fontSizes.lg, fontWeight: "800", textAlign: "center", writingDirection: "rtl" }}>حدث خطأ في عرض الصفحة</Text>
        <Text style={{ color: colors.textDim, fontSize: fontSizes.sm, textAlign: "center", marginTop: spacing.sm, writingDirection: "rtl" }}>لم نفقد بياناتك. اضغط لإعادة فتح الصفحة.</Text>
        {__DEV__ ? <Text selectable style={{ color: colors.danger, fontSize: 11, textAlign: "center", marginTop: spacing.sm }}>{this.state.error.message}</Text> : null}
        <Pressable onPress={() => this.setState({ error: null })} style={{ marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: 10, backgroundColor: colors.accent }} accessibilityRole="button">
          <Text style={{ color: colors.bg, fontWeight: "800" }}>إعادة المحاولة</Text>
        </Pressable>
      </View>
    );
  }
}

function FirstLaunchGate() {
  const { user, loading, error, refresh } = useAuth();
  const { ready: languageReady, hasChosenLanguage } = useLanguage();

  if (!languageReady) return <StartupLoading />;
  if (!hasChosenLanguage) return <LanguagePickerView firstLaunch />;

  if (loading) {
    return <StartupLoading />;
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

function LanguageDirectionRoot({ children }: React.PropsWithChildren) {
  const { isRTL } = useLanguage();
  return <View style={{ flex: 1, direction: isRTL ? "rtl" : "ltr" }}>{children}</View>;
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
        ) : <StartupLoading /> }
      </View>
    );
  }

  return <RootTabNavigator />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, ...MaterialIcons.font });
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

  // A font download failure must not leave the entire app permanently blank.
  if (!fontsLoaded && !fontError) return <StartupLoading />;
  if (fontError) console.warn('[RootLayout] Icon fonts failed to load; continuing with the app UI.', fontError);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <trpc.Provider client={trpcClient} queryClient={queryClient}>
            <WebPullToRefresh />
            <LanguageProvider>
              <LanguageDirectionRoot>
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
              </LanguageDirectionRoot>
            </LanguageProvider>
          </trpc.Provider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
