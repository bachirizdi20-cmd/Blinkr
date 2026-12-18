import React, { useEffect } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, { FadeIn, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { colors, radius, spacing } from '../lib/theme';

type SkeletonProps = ViewProps & { width?: number | `${number}%`; height?: number; radiusValue?: number };

export function Skeleton({ width = '100%', height = 14, radiusValue = radius.sm, style, ...props }: SkeletonProps) {
  const pulse = useSharedValue(0.58);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(1, { duration: 850 }), withTiming(0.52, { duration: 850 })),
      -1,
      false
    );
    return () => cancelAnimation(pulse);
  }, [pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={[{ width, height, borderRadius: radiusValue, backgroundColor: colors.surfaceHigh }, pulseStyle, style]}
      {...props}
    />
  );
}

export function PosterGridSkeleton({ count = 9, columns = 3 }: { count?: number; columns?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingTop: spacing.md, rowGap: spacing.lg }} accessibilityLabel="Loading content">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ width: `${100 / columns - 2}%`, gap: spacing.xs }}>
          <Skeleton height={154} radiusValue={radius.md} />
          <Skeleton width="88%" height={11} />
          <Skeleton width="54%" height={9} />
        </View>
      ))}
    </View>
  );
}

export function ScreenSkeleton() {
  return (
    <View style={{ flex: 1, padding: spacing.lg, gap: spacing.lg, backgroundColor: colors.bg }} accessibilityLabel="Loading screen">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Skeleton width="38%" height={22} />
        <Skeleton width={38} height={38} radiusValue={19} />
      </View>
      <Skeleton height={174} radiusValue={radius.lg} />
      <View style={{ gap: spacing.sm }}>
        <Skeleton width="42%" height={17} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {[0, 1, 2, 3].map((item) => <View key={item} style={{ flex: 1, gap: spacing.xs }}><Skeleton height={132} radiusValue={radius.md} /><Skeleton height={10} /><Skeleton width="62%" height={9} /></View>)}
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Skeleton width="34%" height={17} />
        {[0, 1, 2].map((item) => <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}><Skeleton width={42} height={42} radiusValue={21} /><View style={{ flex: 1, gap: spacing.xs }}><Skeleton width="58%" height={11} /><Skeleton height={9} /></View></View>)}
      </View>
    </View>
  );
}

export function DetailSkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} accessibilityLabel="Loading details">
      <Skeleton height={250} radiusValue={0} />
      <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.lg, marginTop: -30 }}>
        <Skeleton width={112} height={164} radiusValue={radius.md} />
        <View style={{ flex: 1, gap: spacing.sm, paddingTop: spacing.lg }}>
          <Skeleton width="88%" height={20} />
          <Skeleton width="62%" height={12} />
          <Skeleton width="48%" height={12} />
          <Skeleton width="72%" height={12} />
        </View>
      </View>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        <Skeleton width="32%" height={17} />
        <Skeleton height={12} />
        <Skeleton height={12} width="92%" />
        <Skeleton height={12} width="76%" />
        <Skeleton width="40%" height={17} />
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>{[0, 1, 2, 3].map((item) => <Skeleton key={item} width={92} height={132} radiusValue={radius.md} />)}</View>
      </View>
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
