import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { ContentStackParamList } from '../navigation/types';
import { trpc } from '../lib/trpc';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import ApiErrorState from '../components/ApiErrorState';

type RouteT = RouteProp<ContentStackParamList, 'HistoryPerson'>;
const FAVORITES_KEY = '@blinkr/history-favorites';
const REVIEWS_KEY = '@blinkr/history-reviews';

function displayValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join('، ');
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    const label = item.label ?? item.name ?? item.title ?? item.value;
    const detail = item.value ?? item.description;
    if (typeof label === 'string' && typeof detail === 'string' && label !== detail) return label + ': ' + detail;
    if (typeof label === 'string') return label;
    return Object.entries(item).slice(0, 5).map(([key, entry]) => key + ': ' + displayValue(entry)).join(' · ');
  }
  return '';
}

export default function HistoryPersonScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteT>();
  const { slug } = route.params;
  const personQuery = trpc.history.person.useQuery({ slug }, { retry: 1 });
  const person = personQuery.data as any;
  const [favorite, setFavorite] = useState(false);
  const [review, setReview] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([AsyncStorage.getItem(FAVORITES_KEY), AsyncStorage.getItem(REVIEWS_KEY)]).then(([favoritesRaw, reviewsRaw]) => {
      if (!active) return;
      try {
        const favorites = favoritesRaw ? JSON.parse(favoritesRaw) : [];
        setFavorite(Array.isArray(favorites) && favorites.includes(slug));
      } catch { setFavorite(false); }
      try {
        const reviews = reviewsRaw ? JSON.parse(reviewsRaw) : {};
        if (reviews && typeof reviews[slug] === 'string') setReview(reviews[slug]);
      } catch { setReview(''); }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [slug]);

  const facts = useMemo(() => {
    const raw = person?.facts ?? person?.infobox ?? [];
    if (Array.isArray(raw)) return raw.map(displayValue).filter(Boolean);
    if (raw && typeof raw === 'object') return Object.entries(raw).map(([key, value]) => key + ': ' + displayValue(value));
    return [];
  }, [person]);
  const sections = Array.isArray(person?.sections) ? person.sections : [];
  const sources = Array.isArray(person?.sources) ? person.sources : Array.isArray(person?.source_list) ? person.source_list : [];

  const toggleFavorite = async () => {
    try {
      const raw = await AsyncStorage.getItem(FAVORITES_KEY);
      const current: string[] = raw ? JSON.parse(raw) : [];
      const next = current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug];
      await AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      setFavorite(next.includes(slug));
    } catch { /* Local storage may be unavailable on this device. */ }
  };

  const saveReview = async () => {
    try {
      const raw = await AsyncStorage.getItem(REVIEWS_KEY);
      const current = raw ? JSON.parse(raw) : {};
      const next = current && typeof current === 'object' ? current : {};
      if (review.trim()) next[slug] = review.trim();
      else delete next[slug];
      await AsyncStorage.setItem(REVIEWS_KEY, JSON.stringify(next));
      setSaved(true);
    } catch { setSaved(false); }
  };

  if (personQuery.isLoading) return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator size="large" color={colors.accent} /><Text style={styles.muted}>جارٍ تحميل السيرة التاريخية…</Text></View></SafeAreaView>;
  if (personQuery.isError || !person) return <SafeAreaView style={styles.safe}><View style={styles.topBar}><Pressable onPress={() => navigation.goBack()}><Ionicons name="arrow-back" size={24} color={colors.text} /></Pressable><Text style={styles.topTitle}>الشخصية التاريخية</Text><View style={{ width: 24 }} /></View><ApiErrorState message="تعذر تحميل بيانات الشخصية من الأرشيف." onRetry={() => void personQuery.refetch()} /></SafeAreaView>;

  const portrait = typeof person.portrait === 'string' ? person.portrait : typeof person.image === 'string' ? person.image : null;
  const imageAttribution = typeof person.imageAttribution === 'string' ? person.imageAttribution : '';
  const imageLicense = typeof person.imageLicense === 'string' ? person.imageLicense : '';
  const name = person.name ?? person.title ?? 'شخصية تاريخية';
  const summary = person.summary ?? person.description ?? person.articleSummary ?? '';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}><Ionicons name="arrow-back" size={24} color={colors.text} /></Pressable>
        <Text style={styles.topTitle}>الأرشيف التاريخي</Text>
        <Pressable onPress={toggleFavorite} hitSlop={8} accessibilityLabel={favorite ? 'إزالة من المحفوظات' : 'حفظ الشخصية'}><Ionicons name={favorite ? 'heart' : 'heart-outline'} size={23} color={favorite ? colors.accent : colors.text} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {portrait ? <Image source={{ uri: portrait }} style={styles.portrait} contentFit="cover" /> : <View style={[styles.portrait, styles.portraitFallback]}><Ionicons name="person-outline" size={44} color={colors.textFaint} /></View>}
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.sourceLabel}>WIKIDATA · WIKIPEDIA</Text>
        {portrait && (imageAttribution || imageLicense) ? <Text style={styles.muted}>نسبة الصورة: {imageAttribution || "مساهمو Wikimedia Commons"}{imageLicense ? " · " + imageLicense : ""}</Text> : null}
        {person.era || person.occupation ? <Text style={styles.meta}>{[person.era, displayValue(person.occupation)].filter(Boolean).join(' · ')}</Text> : null}
        {summary ? <Text style={styles.summary}>{summary}</Text> : null}
        {facts.length > 0 ? <View style={styles.section}><Text style={styles.sectionTitle}>معلومات أساسية</Text>{facts.map((fact: string, index: number) => <Text key={index} style={styles.fact}>• {fact}</Text>)}</View> : null}
        {sections.length > 0 ? <View style={styles.section}><Text style={styles.sectionTitle}>من السيرة</Text>{sections.map((section: any, index: number) => {
          const heading = section.heading ?? section.title ?? section.name;
          const body = section.text ?? section.content ?? section.body;
          return <View key={index} style={styles.articleSection}>{heading ? <Text style={styles.articleHeading}>{displayValue(heading)}</Text> : null}{body ? <Text style={styles.articleText}>{displayValue(body)}</Text> : null}</View>;
        })}</View> : null}
        {sources.length > 0 ? <View style={styles.section}><Text style={styles.sectionTitle}>المصادر والمراجع</Text>{sources.map((source: any, index: number) => {
          const url = typeof source === 'string' ? source : source.url ?? source.href;
          const label = typeof source === 'string' ? source : source.title ?? source.name ?? source.citation ?? url ?? displayValue(source);
          return <Pressable key={index} onPress={() => typeof url === 'string' ? void Linking.openURL(url) : undefined}><Text style={styles.sourceLink}>{index + 1}. {displayValue(label)}</Text></Pressable>;
        })}</View> : null}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>مراجعتك عن الشخصية</Text>
          <Text style={styles.muted}>تُحفظ هذه المراجعة على جهازك حالياً، ولا تُنشر للآخرين.</Text>
          <TextInput value={review} onChangeText={(value) => { setReview(value.slice(0, 1500)); setSaved(false); }} placeholder="اكتب مراجعتك..." placeholderTextColor={colors.textFaint} multiline textAlignVertical="top" style={styles.reviewInput} />
          <Pressable onPress={saveReview} style={styles.saveButton}><Ionicons name="bookmark-outline" size={17} color={colors.bg} /><Text style={styles.saveText}>{saved ? 'تم الحفظ' : 'حفظ المراجعة'}</Text></Pressable>
        </View>
        <Pressable onPress={() => person.url ? void Linking.openURL(person.url) : void Linking.openURL("https://www.wikidata.org")} style={styles.originalLink}><Text style={styles.originalLinkText}>فتح المقال الأصلي والمصدر</Text><Ionicons name="open-outline" size={16} color={colors.accent} /></Pressable>
        <Text style={styles.disclaimer}>تُجمع المعلومات من Wikidata وWikipedia. صور Wikimedia Commons قد تخضع لتراخيص مختلفة؛ راجع صفحة مصدر الصورة وشروط الترخيص قبل إعادة استخدامها.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  topTitle: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800' },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  portrait: { width: 132, height: 132, borderRadius: 66, alignSelf: 'center', marginBottom: spacing.lg, backgroundColor: colors.surface },
  portraitFallback: { alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '900', textAlign: 'center' },
  sourceLabel: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, textAlign: 'center', marginTop: spacing.sm },
  meta: { color: colors.textDim, fontSize: fontSizes.sm, textAlign: 'center', marginTop: spacing.sm },
  summary: { color: colors.text, fontSize: fontSizes.md, lineHeight: 25, marginTop: spacing.xl, textAlign: 'left' },
  section: { marginTop: spacing.xl, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  sectionTitle: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', marginBottom: spacing.md },
  fact: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 22, marginBottom: spacing.xs },
  articleSection: { marginBottom: spacing.lg },
  articleHeading: { color: colors.text, fontSize: fontSizes.md, fontWeight: '800', marginBottom: spacing.xs },
  articleText: { color: colors.textDim, fontSize: fontSizes.sm, lineHeight: 23 },
  sourceLink: { color: colors.accent3, fontSize: fontSizes.xs, lineHeight: 20, marginBottom: spacing.sm },
  muted: { color: colors.textDim, fontSize: fontSizes.xs, lineHeight: 19, marginBottom: spacing.sm },
  reviewInput: { minHeight: 130, color: colors.text, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, fontSize: fontSizes.sm, marginTop: spacing.sm },
  saveButton: { minHeight: 44, marginTop: spacing.md, borderRadius: radius.pill, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  saveText: { color: colors.bg, fontWeight: '900', fontSize: fontSizes.sm },
  originalLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  originalLinkText: { color: colors.accent, fontWeight: '800', fontSize: fontSizes.sm },
  disclaimer: { color: colors.textFaint, fontSize: 10, textAlign: 'center', lineHeight: 16 },
});
