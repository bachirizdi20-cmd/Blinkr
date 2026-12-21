import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { ContentStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/use-auth';
import { colors, fontSizes, radius, spacing } from '../lib/theme';
import { trpc } from '../lib/trpc';

type RouteT = RouteProp<ContentStackParamList, 'HistoricalOpinion'>;
export default function HistoricalOpinionScreen() {
  const route = useRoute<RouteT>(); const navigation = useNavigation<any>(); const { user } = useAuth();
  const [text, setText] = useState('');
  const publishMutation = trpc.historicalPeople.publishOpinion.useMutation();
  const save = async () => {
    if (!user?.id || !text.trim() || publishMutation.isPending) return;
    try {
      await publishMutation.mutateAsync({ personSlug: route.params.slug, personName: route.params.name, text: text.trim() });
      Alert.alert('تم النشر', 'أصبحت وجهة نظرك محفوظة في Blinkr ومرتبطة بهذه الشخصية.');
      navigation.goBack();
    } catch { Alert.alert('تعذر النشر', 'تحقق من الاتصال ثم حاول مرة أخرى.'); }
  };
  return <SafeAreaView style={styles.safe}><View style={styles.top}><Pressable onPress={() => navigation.goBack()}><Ionicons name="close" size={24} color={colors.text} /></Pressable><Text style={styles.title}>وجهة نظر</Text><View style={{ width: 24 }} /></View><Text style={styles.person}>{route.params.name}</Text><TextInput value={text} onChangeText={setText} multiline textAlignVertical="top" placeholder="اكتب رأيك في سيرة الشخصية أو أفكارها أو أثرها التاريخي…" placeholderTextColor={colors.textFaint} style={styles.input} maxLength={2000} /><Pressable disabled={!text.trim() || publishMutation.isPending} onPress={save} style={[styles.save, (!text.trim() || publishMutation.isPending) && { opacity: .5 }]}><Text style={styles.saveText}>{publishMutation.isPending ? 'جارٍ الحفظ…' : 'حفظ وجهة النظر'}</Text></Pressable><Text style={styles.note}>ستظهر وجهة نظرك ضمن نقاشات هذه الشخصية.</Text></SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg }, top: { height: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { color: colors.text, fontSize: fontSizes.md, fontWeight: '900' }, person: { color: colors.textDim, fontSize: 14, textAlign: 'right', marginTop: spacing.lg }, input: { minHeight: 220, marginTop: spacing.md, borderRadius: radius.md, padding: spacing.md, color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, textAlign: 'right', fontSize: 15, lineHeight: 24 }, save: { marginTop: spacing.lg, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }, saveText: { color: colors.bg, fontWeight: '900' }, note: { color: colors.textFaint, fontSize: 11, textAlign: 'center', marginTop: spacing.md, lineHeight: 17 } });
