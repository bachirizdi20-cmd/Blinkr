import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { ContentStackParamList } from '../navigation/types';
import { getHistoricalPerson, HistoricalPerson } from '../lib/historical-people';
import { useAuth } from '../hooks/use-auth';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';

type RouteT = RouteProp<ContentStackParamList, 'HistoricalPerson'>;

export default function HistoricalPersonScreen() {
  const route = useRoute<RouteT>();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const [person, setPerson] = useState<HistoricalPerson | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const favoriteQuery = trpc.historicalPeople.isFavorite.useQuery({ personSlug: route.params.slug }, { enabled: Boolean(user?.id) });
  const opinionsQuery = trpc.historicalPeople.opinions.useQuery({ personSlug: route.params.slug });
  const favoriteMutation = trpc.historicalPeople.toggleFavorite.useMutation({ onSuccess: () => { void favoriteQuery.refetch(); } });
  const recordViewMutation = trpc.historicalPeople.recordView.useMutation();
  const favorite = favoriteQuery.data ?? false;

  useEffect(() => {
    if (user?.id && person?.slug === route.params.slug) recordViewMutation.mutate({ personSlug: person.slug, personName: person.name });
  }, [route.params.slug, user?.id, person?.name]);

  useEffect(() => {
    let active = true;
    getHistoricalPerson(route.params.slug).then((value) => { if (active) setPerson(value); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'تعذر تحميل الشخصية.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [route.params.slug]);

  const toggleFavorite = () => {
    if (!user?.id || !person || favoriteMutation.isPending) return;
    favoriteMutation.mutate({ personSlug: person.slug, personName: person.name, imageUrl: person.imageUrl ?? null });
  };

  const years = person ? [person.birthYear, person.deathYear].filter((v) => v !== null && v !== undefined && String(v).length).join(' — ') : '';
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}><Pressable onPress={() => navigation.goBack()}><Ionicons name="arrow-back" size={23} color={colors.text} /></Pressable><Text style={styles.topTitle}>الشخصية</Text><View style={{ width: 24 }} /></View>
      {loading ? <View style={styles.center}><ActivityIndicator color={colors.accent} /><Text style={styles.muted}>جارٍ تحميل السيرة…</Text></View> : error && !person ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={() => { setLoading(true); setError(''); getHistoricalPerson(route.params.slug).then(setPerson).catch((e) => setError(e.message)).finally(() => setLoading(false)); }}><Text style={styles.retry}>إعادة المحاولة</Text></Pressable></View> : person ? (
        <ScrollView contentContainerStyle={styles.content}>
          {person.imageUrl && person.imageCredit ? <Image source={{ uri: person.imageUrl }} style={styles.hero} resizeMode="cover" /> : <View style={[styles.hero, styles.imageFallback]}><Ionicons name="person-outline" size={52} color={colors.textFaint} /></View>}
          <Text style={styles.name}>{person.name}</Text>
          {!!person.imageCredit && <Text style={styles.attribution}>الصورة: {person.imageCredit}</Text>}
          {!!years && <Text style={styles.meta}>{years}</Text>}
          {!!person.occupation && <Text style={styles.meta}>{person.occupation}</Text>}
          <View style={styles.actionBar}>
            <Pressable style={styles.action} onPress={() => navigation.navigate('HistoricalOpinion', { slug: person.slug, name: person.name })}><Ionicons name="create-outline" size={24} color={colors.text} /><Text style={styles.actionLabel}>وجهة نظر</Text></Pressable>
            <Pressable style={styles.action} onPress={toggleFavorite}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={25} color={favorite ? colors.accent : colors.text} /><Text style={[styles.actionLabel, favorite && { color: colors.accent }]}>مفضل</Text></Pressable>
          </View>
          {!!person.summary && <Section title="نبذة"><Text style={styles.body}>{person.summary}</Text></Section>}
          {!!person.description && person.description !== person.summary && <Section title="السيرة"><Text style={styles.body}>{person.description}</Text></Section>}
          {person.facts?.length ? <Section title="حقائق"><Text style={styles.body}>{person.facts.map((fact: any) => typeof fact === 'string' ? fact : fact.text ?? fact.value ?? '').filter(Boolean).join('\n\n')}</Text></Section> : null}
          {person.sectionHeadings?.length ? <Section title="محاور السيرة"><Text style={styles.body}>{person.sectionHeadings.join(' • ')}</Text></Section> : null}
          {person.sections?.map((section: any, index) => <Section key={index} title={section.title ?? section.heading ?? 'تفاصيل'}><Text style={styles.body}>{section.content ?? section.text ?? ''}</Text></Section>)}
          {person.sources?.length ? <Section title="المصادر والمراجع"><Text style={styles.body}>{person.sources.map((source: any, index) => typeof source === 'string' ? (index + 1) + '. ' + source : (index + 1) + '. ' + (source.title ?? source.name ?? source.url ?? '')).join('\n')}</Text></Section> : null}
          {opinionsQuery.data?.length ? <Section title="وجهات نظر المجتمع">{opinionsQuery.data.map((opinion) => <View key={opinion.id} style={styles.opinion}><Text style={styles.opinionAuthor}>{opinion.displayName || opinion.username || 'عضو Blinkr'}</Text><Text style={styles.body}>{opinion.text}</Text></View>)}</Section> : null}
          <Text style={styles.attribution}>المعلومات من Humans of History. تُعرض الصور وفق بيانات المصدر وحقوق أصحابها.</Text>
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) { return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text>{children}</View>; }
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg }, top: { height: 50, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, topTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  content: { paddingBottom: 44 }, hero: { width: '100%', height: 310, backgroundColor: colors.surface }, imageFallback: { alignItems: 'center', justifyContent: 'center' }, name: { color: colors.text, fontSize: 28, lineHeight: 36, fontWeight: '900', textAlign: 'right', paddingHorizontal: spacing.lg, marginTop: spacing.lg }, meta: { color: colors.textDim, fontSize: 13, textAlign: 'right', paddingHorizontal: spacing.lg, marginTop: 5 },
  actionBar: { marginHorizontal: spacing.lg, marginTop: spacing.lg, minHeight: 78, padding: spacing.sm, borderRadius: 18, backgroundColor: '#050607', flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-around' }, action: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 7 }, actionLabel: { color: colors.textDim, fontSize: 10, fontWeight: '700' },
  opinion: { paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.xs }, opinionAuthor: { color: colors.text, fontSize: 12, fontWeight: '800', textAlign: 'right' }, section: { marginTop: spacing.xl, paddingHorizontal: spacing.lg }, sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', textAlign: 'right', marginBottom: spacing.sm }, body: { color: colors.textDim, fontSize: 14, lineHeight: 25, textAlign: 'right' }, attribution: { color: colors.textFaint, fontSize: 11, textAlign: 'center', margin: spacing.lg, lineHeight: 18 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg }, muted: { color: colors.textDim }, error: { color: colors.textDim, textAlign: 'center' }, retry: { color: colors.accent, fontWeight: '800' },
});
