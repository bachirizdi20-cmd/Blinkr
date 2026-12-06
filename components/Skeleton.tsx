import React from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { colors, radius, spacing } from '../lib/theme';

type SkeletonProps = ViewProps & { width?: number | `${number}%`; height?: number; radiusValue?: number };

export function Skeleton({ width = '100%', height = 14, radiusValue = radius.sm, style, ...props }: SkeletonProps) {
  const glow = useSharedValue(0.42);
  React.useEffect(() => {
    glow.value = withRepeat(
      withSequence(
        withTiming(0.82, { duration: 850, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.38, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [glow]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={[{ width, height, borderRadius: radiusValue, backgroundColor: colors.surfaceHigh }, glowStyle, style]}
      {...props}
    />
  );
}

export function PosterSkeletonRow({ count = 4 }: { count?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg }}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width: 112, gap: spacing.sm }}>
          <Skeleton height={164} radiusValue={radius.md} />
          <Skeleton width="92%" height={13} />
          <Skeleton width="65%" height={11} />
        </View>
      ))}
    </View>
  );
}

export function HeroSkeleton() {
  return (
    <View style={{ height: 220, marginHorizontal: spacing.lg, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface, padding: spacing.md, justifyContent: 'flex-end', gap: spacing.sm }}>
      <Skeleton width="32%" height={22} radiusValue={radius.pill} />
      <Skeleton width="58%" height={19} />
      <Skeleton width="38%" height={13} />
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View style={{ padding: spacing.lg, gap: spacing.lg }} accessibilityLabel="Loading profile">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Skeleton width={64} height={64} radiusValue={32} />
        <View style={{ flex: 1, gap: spacing.sm }}><Skeleton width="62%" height={18} /><Skeleton width="88%" height={12} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}><Skeleton height={64} /><Skeleton height={64} /><Skeleton height={64} /></View>
      <Skeleton height={18} width="34%" />
      {[1, 2, 3].map((item) => <View key={item} style={{ gap: spacing.sm }}><Skeleton height={70} radiusValue={radius.md} /><Skeleton width="70%" height={12} /></View>)}
    </View>
  );
}

export function ReviewsSkeleton() {
  return (
    <View style={{ gap: spacing.sm }} accessibilityLabel="Loading reviews">
      {[1, 2, 3].map((item) => (
        <View key={item} style={{ padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}><Skeleton width={34} height={34} radiusValue={17} /><View style={{ flex: 1, gap: 5 }}><Skeleton width="42%" height={12} /><Skeleton width="28%" height={10} /></View><Skeleton width={42} height={12} /></View>
          <Skeleton width="58%" height={15} />
          <Skeleton height={12} />
          <Skeleton width="82%" height={12} />
        </View>
      ))}
    </View>
  );
}
