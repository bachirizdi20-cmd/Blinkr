import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { ContentStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/use-auth';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type RouteT = RouteProp<ContentStackParamList, 'HistoricalOpinion'>;
export default function HistoricalOpinionScreen() {
  const route = useRoute<RouteT>(); const navigation = useNavigation<any>(); const { user } = useAuth();
  const [text, setText] = useState(''); const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!user?.id || !text.trim()) return;
    setSaving(true);
    try {
      const key = `@blinkr/historical-opinions/${user.id}`;
      const raw = await AsyncStorage.getItem(key); const rows = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(key, JSON.stringify([{ slug: route.params.slug, name: route.params.name, text: text.trim(), createdAt: Date.now() }, ...rows]));
      Alert.alert('تم الحفظ', 'حُفظت وجهة نظرك على هذا الجهاز.');
      navigation.goBack();
    } catch { Alert.alert('تعذر الحفظ', 'حاول مرة أخرى.'); } finally { setSaving(false); }
  };
  return <SafeAreaView style={styles.safe}><View style={styles.top}><Pressable onPress={() => navigation.goBack()}><Ionicons name="close" size={24} color={colors.text} /></Pressable><Text style={styles.title}>وجهة نظر</Text><View style={{ width: 24 }} /></View><Text style={styles.person}>{route.params.name}</Text><TextInput value={text} onChangeText={setText} multiline textAlignVertical="top" placeholder="اكتب رأيك في سيرة الشخصية أو أفكارها أو أثرها التاريخي…" placeholderTextColor={colors.textFaint} style={styles.input} maxLength={2000} /><Pressable disabled={!text.trim() || saving} onPress={save} style={[styles.save, (!text.trim() || saving) && { opacity: .5 }]}><Text style={styles.saveText}>{saving ? 'جارٍ الحفظ…' : 'حفظ وجهة النظر'}</Text></Pressable><Text style={styles.note}>هذه النسخة تحفظ وجهة النظر محلياً على جهازك؛ لم نربطها بعد بمنشورات المجتمع.</Text></SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg }, top: { height: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900' }, person: { color: colors.textDim, fontSize: 14, textAlign: 'right', marginTop: spacing.lg }, input: { minHeight: 220, marginTop: spacing.md, borderRadius: radius.md, padding: spacing.md, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, textAlign: 'right', fontSize: 15, lineHeight: 24 }, save: { marginTop: spacing.lg, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }, saveText: { color: colors.bg, fontWeight: '900' }, note: { color: colors.textFaint, fontSize: 11, textAlign: 'center', marginTop: spacing.md, lineHeight: 17 } });
