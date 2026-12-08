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



export function PeopleListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md }} accessibilityLabel="Loading people">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Skeleton width={46} height={46} radiusValue={23} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton width={index % 2 === 0 ? '48%' : '36%'} height={13} />
            <Skeleton width="72%" height={10} />
          </View>
          <Skeleton width={64} height={30} radiusValue={radius.pill} />
        </View>
      ))}
    </View>
  );
}


export function ChatListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <View style={{ paddingTop: spacing.sm }} accessibilityLabel="Loading conversations">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
          <Skeleton width={52} height={52} radiusValue={26} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md }}>
              <Skeleton width={index % 2 === 0 ? '42%' : '34%'} height={14} />
              <Skeleton width={38} height={10} />
            </View>
            <Skeleton width={index % 2 === 0 ? '76%' : '58%'} height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ChatMessagesSkeleton() {
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, gap: spacing.md }} accessibilityLabel="Loading messages">
      <View style={{ alignSelf: 'flex-start', width: '72%', gap: spacing.sm }}>
        <Skeleton height={42} radiusValue={radius.lg} />
        <Skeleton width="34%" height={9} />
      </View>
      <View style={{ alignSelf: 'flex-end', width: '64%', gap: spacing.sm }}>
        <Skeleton height={54} radiusValue={radius.lg} />
        <Skeleton width="28%" height={9} style={{ alignSelf: 'flex-end' }} />
      </View>
      <View style={{ alignSelf: 'flex-start', width: '58%', gap: spacing.sm }}>
        <Skeleton height={38} radiusValue={radius.lg} />
        <Skeleton width="38%" height={9} />
      </View>
      <View style={{ alignSelf: 'flex-end', width: '76%', gap: spacing.sm }}>
        <Skeleton height={48} radiusValue={radius.lg} />
        <Skeleton width="25%" height={9} style={{ alignSelf: 'flex-end' }} />
      </View>
    </View>
  );
}


export function DetailPageSkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.lg }} accessibilityLabel="Loading details">
      <Skeleton height={230} radiusValue={radius.lg} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Skeleton width={92} height={132} radiusValue={radius.md} />
        <View style={{ flex: 1, gap: spacing.sm }}>
          <Skeleton width="84%" height={19} />
          <Skeleton width="56%" height={12} />
          <Skeleton width="68%" height={12} />
          <Skeleton width="42%" height={12} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Skeleton height={42} radiusValue={radius.md} />
        <Skeleton height={42} radiusValue={radius.md} />
        <Skeleton height={42} radiusValue={radius.md} />
      </View>
      <Skeleton width="34%" height={17} />
      <Skeleton height={12} />
      <Skeleton height={12} width="94%" />
      <Skeleton height={12} width="72%" />
      <Skeleton width="38%" height={17} />
      <PosterSkeletonRow count={3} />
    </View>
  );
}

export function PosterGridSkeleton({ count = 9, columns = 3 }: { count?: number; columns?: number }) {
  const rows = Math.ceil(count / columns);
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg }} accessibilityLabel="Loading content">
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row', gap: spacing.md }}>
          {Array.from({ length: columns }, (_, col) => (
            <View key={col} style={{ flex: 1, gap: spacing.sm }}>
              <Skeleton height={150} radiusValue={radius.md} />
              <Skeleton height={12} width="88%" />
              <Skeleton height={10} width="58%" />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function ReviewListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md }} accessibilityLabel="Loading reviews">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Skeleton width={38} height={38} radiusValue={19} />
            <View style={{ flex: 1, gap: 5 }}><Skeleton width="42%" height={12} /><Skeleton width="24%" height={9} /></View>
            <Skeleton width={48} height={11} />
          </View>
          <Skeleton height={12} />
          <Skeleton width="92%" height={12} />
          <Skeleton width="64%" height={12} />
        </View>
      ))}
    </View>
  );
}


export function NotificationListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md }} accessibilityLabel="Loading notifications">
      {[...Array(count)].map((_, index) => (
        <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}>
          <Skeleton width={46} height={46} radiusValue={23} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton width={index % 2 === 0 ? '82%' : '68%'} height={13} />
            <Skeleton width={index % 2 === 0 ? '54%' : '42%'} height={11} />
            <Skeleton width="24%" height={9} />
          </View>
          <Skeleton width={38} height={54} radiusValue={radius.sm} />
        </View>
      ))}
    </View>
  );
}


export function ContentDetailSkeleton({ kind }: { kind: 'book' | 'comic' }) {
  const isBook = kind === 'book';
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} accessibilityLabel={isBook ? 'Loading book details' : 'Loading comic details'}>
      <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Skeleton width={40} height={40} radiusValue={20} />
        <Skeleton width={isBook ? 112 : 118} height={16} />
        <Skeleton width={40} height={40} radiusValue={20} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ padding: spacing.lg, paddingBottom: spacing.xl * 2 }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.md, minHeight: 184 }}>
            <Skeleton width={124} height={184} radiusValue={radius.md} />
            <View style={{ flex: 1, alignItems: 'flex-end', gap: spacing.sm, paddingTop: 2 }}>
              <Skeleton width="88%" height={19} />
              <Skeleton width="66%" height={19} />
              <Skeleton width="54%" height={13} />
              <Skeleton width="76%" height={12} />
              <Skeleton width="48%" height={12} />
              <Skeleton width="62%" height={12} />
              <Skeleton width="72%" height={11} />
            </View>
          </View>
          <View style={{ marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: spacing.md }}>
            <View style={{ flexDirection: 'row-reverse', gap: spacing.xs }}>
              {[0, 1, 2].map((item) => <View key={item} style={{ flex: 1, minHeight: 78, padding: 4, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.md, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.borderLight }}><Skeleton width={25} height={25} radiusValue={13} /><Skeleton width="82%" height={10} /></View>)}
            </View>
            <View style={{ alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View style={{ flexDirection: 'row', gap: 7 }}>{[0,1,2,3,4].map((item) => <Skeleton key={item} width={22} height={22} radiusValue={11} />)}</View>
            </View>
            <Skeleton height={42} radiusValue={radius.md} />
          </View>
          <View style={{ marginTop: spacing.lg, padding: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, gap: spacing.sm }}>
            <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}><Skeleton width="26%" height={16} /><Skeleton width="34%" height={13} /></View>
            <Skeleton width="96%" height={12} />
            <Skeleton width="72%" height={12} />
          </View>
          <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
            <Skeleton width="24%" height={18} style={{ alignSelf: 'flex-end' }} />
            <Skeleton height={13} />
            <Skeleton width="96%" height={13} />
            <Skeleton width="78%" height={13} />
          </View>
          {isBook ? <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
            <Skeleton width="30%" height={18} style={{ alignSelf: 'flex-end' }} />
            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.xs }}>
              {[0,1,2,3,4].map((item) => <Skeleton key={item} width={item % 2 ? 74 : 92} height={28} radiusValue={radius.pill} />)}
            </View>
          </View> : null}
          <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
            <Skeleton width="34%" height={18} style={{ alignSelf: 'flex-end' }} />
            <PosterSkeletonRow count={3} />
          </View>
        </View>
      </View>
    </View>
  );
}


export function SearchAllSkeleton() {
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.xl }} accessibilityLabel="Loading search results">
      <View style={{ gap: spacing.md }}>
        <Skeleton width="24%" height={17} style={{ alignSelf: 'flex-end' }} />
        {[0, 1].map((item) => <View key={item} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md }}>
          <Skeleton width={42} height={42} radiusValue={21} />
          <View style={{ flex: 1, alignItems: 'flex-end', gap: spacing.sm }}><Skeleton width={item ? '42%' : '56%'} height={13} /><Skeleton width="72%" height={10} /></View>
        </View>)}
      </View>
      {[0, 1].map((section) => <View key={section} style={{ gap: spacing.md }}>
        <Skeleton width="30%" height={17} style={{ alignSelf: 'flex-end' }} />
        <View style={{ flexDirection: 'row-reverse', gap: spacing.md }}>
          {[0, 1, 2].map((item) => <View key={item} style={{ flex: 1, gap: spacing.sm }}><Skeleton height={142} radiusValue={radius.md} /><Skeleton width="90%" height={11} /><Skeleton width="62%" height={9} /></View>)}
        </View>
      </View>)}
      <ReviewsSkeleton />
    </View>
  );
}

export function PersonFilmographySkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.lg }} accessibilityLabel="Loading person filmography">
      <View style={{ alignItems: 'center', gap: spacing.md }}>
        <Skeleton width={120} height={120} radiusValue={60} />
        <Skeleton width="48%" height={20} />
        <Skeleton width="88%" height={12} />
        <Skeleton width="72%" height={12} />
      </View>
      <Skeleton width="34%" height={18} />
      <PosterGridSkeleton count={9} columns={3} />
    </View>
  );
}

export function SeasonEpisodesSkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} accessibilityLabel="Loading season episodes">
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Skeleton width="42%" height={13} />
        <Skeleton width="62%" height={21} />
        <Skeleton width="94%" height={12} />
        <Skeleton width="76%" height={12} />
        <Skeleton width={148} height={34} radiusValue={radius.md} />
      </View>
      <View style={{ padding: spacing.lg, gap: spacing.md }}>
        {[0, 1, 2, 3, 4].map((item) => <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Skeleton width={100} height={62} radiusValue={radius.sm} />
          <View style={{ flex: 1, gap: spacing.sm }}><Skeleton width="34%" height={10} /><Skeleton width="82%" height={13} /><Skeleton width="46%" height={10} /></View>
          <Skeleton width={26} height={26} radiusValue={13} />
        </View>)}
      </View>
    </View>
  );
}


export function ListItemSearchSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={{ padding: spacing.md, gap: spacing.md }} accessibilityLabel="Loading list search results">
      {Array.from({ length: count }, (_, index) => <View key={index} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1, alignItems: 'flex-end', gap: spacing.sm }}>
          <Skeleton width={index % 2 ? '58%' : '72%'} height={13} />
          <Skeleton width="34%" height={10} />
        </View>
        <Skeleton width={22} height={22} radiusValue={11} />
      </View>)}
    </View>
  );
}

export function MediaDetailSkeleton() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} accessibilityLabel="Loading movie or series details">
      <Skeleton height={230} radiusValue={0} />
      <View style={{ padding: spacing.lg, gap: spacing.lg }}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-start', gap: spacing.md }}>
          <Skeleton width={124} height={184} radiusValue={radius.md} />
          <View style={{ flex: 1, alignItems: 'flex-end', gap: spacing.sm }}>
            <Skeleton width="88%" height={20} />
            <Skeleton width="54%" height={13} />
            <Skeleton width="68%" height={12} />
            <Skeleton width="42%" height={12} />
            <Skeleton width="62%" height={12} />
          </View>
        </View>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.xs }}>
          {[0,1,2,3].map((item) => <Skeleton key={item} width={item % 2 ? 72 : 88} height={26} radiusValue={radius.pill} />)}
        </View>
        <Skeleton width="48%" height={13} style={{ alignSelf: 'flex-end' }} />
        <View style={{ padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: spacing.md }}>
          <View style={{ flexDirection: 'row-reverse', gap: spacing.xs }}>{[0,1,2].map((item) => <View key={item} style={{ flex: 1, gap: spacing.sm, alignItems: 'center' }}><Skeleton width={24} height={24} radiusValue={12} /><Skeleton width="86%" height={10} /></View>)}</View>
          <View style={{ alignItems: 'center', paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}><View style={{ flexDirection: 'row', gap: 7 }}>{[0,1,2,3,4].map((item) => <Skeleton key={item} width={22} height={22} radiusValue={11} />)}</View></View>
        </View>
        <View style={{ gap: spacing.sm }}>
          <Skeleton width="26%" height={18} style={{ alignSelf: 'flex-end' }} />
          <Skeleton height={12} /><Skeleton width="94%" height={12} /><Skeleton width="76%" height={12} />
        </View>
        <View style={{ gap: spacing.md }}>
          <Skeleton width="30%" height={18} style={{ alignSelf: 'flex-end' }} />
          <View style={{ flexDirection: 'row-reverse', gap: spacing.md }}>{[0,1,2].map((item) => <View key={item} style={{ width: 72, gap: spacing.xs }}><Skeleton width={64} height={64} radiusValue={32} /><Skeleton width="100%" height={10} /></View>)}</View>
        </View>
        <View style={{ gap: spacing.md }}><Skeleton width="34%" height={18} style={{ alignSelf: 'flex-end' }} /><PosterSkeletonRow count={3} /></View>
      </View>
    </View>
  );
}
