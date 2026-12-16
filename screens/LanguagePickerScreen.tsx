import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { APP_LANGUAGES, hasInterfaceTranslation, useLanguage } from '../context/LanguageContext';
import { ContentStackParamList } from '../navigation/types';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Props = { onDone?: () => void; firstLaunch?: boolean };

export function LanguagePickerView({ onDone, firstLaunch = false }: Props) {
  const { language, setLanguage, t } = useLanguage();
  const [selectedLanguage, setSelectedLanguage] = useState(language);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const filtered = useMemo(() => {
    const value = query.trim().toLocaleLowerCase();
    if (!value) return APP_LANGUAGES;
    return APP_LANGUAGES.filter((item) =>
      item.name.toLocaleLowerCase().includes(value) ||
      item.nativeName.toLocaleLowerCase().includes(value) ||
      item.code.toLocaleLowerCase().includes(value)
    );
  }, [query]);

  const choose = async () => {
    setSaving(true);
    try {
      await setLanguage(selectedLanguage);
      onDone?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.brandMark}><Text style={styles.brandLetter}>B</Text></View>
        <Text style={styles.brand}>Blinkr</Text>
      </View>
      <View style={styles.intro}>
        <Text style={styles.title}>{t('chooseLanguage')}</Text>
        <Text style={styles.subtitle}>{t('languageSubtitle')}</Text>
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={19} color={colors.textDim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchLanguage')}
          placeholderTextColor={colors.textFaint}
          style={styles.searchInput}
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel={t('searchLanguage')}
        />
        {query.length > 0 ? <Pressable onPress={() => setQuery('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.textDim} /></Pressable> : null}
      </View>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
        {filtered.map((item) => {
          const selected = selectedLanguage === item.code;
          return (
            <Pressable key={item.code} onPress={() => setSelectedLanguage(item.code)} style={[styles.languageRow, selected && styles.languageRowSelected]}>
              <View style={styles.languageCopy}>
                <Text style={styles.languageName}>{item.nativeName}</Text>
                {item.name !== item.nativeName ? <Text style={styles.languageEnglish}>{item.name}</Text> : null}
              </View>
              <View style={styles.languageMeta}>
                {!hasInterfaceTranslation(item.code) ? <View style={styles.pendingDot} /> : null}
                {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : <View style={styles.radio} />}
              </View>
            </Pressable>
          );
        })}
        {filtered.length === 0 ? <Text style={styles.empty}>{t('searchLanguage')}</Text> : null}
      </ScrollView>
      <View style={styles.footer}>
        {!hasInterfaceTranslation(selectedLanguage) ? <Text style={styles.pendingText}>{t('translationPending')}</Text> : null}
        <Pressable onPress={() => void choose()} disabled={saving} style={({ pressed }) => [styles.continueButton, pressed && styles.pressed, saving && styles.disabled]}>
          {saving ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.continueText}>{t('continue')}</Text>}
        </Pressable>
        {!firstLaunch && onDone ? <Pressable onPress={onDone} style={styles.cancelButton}><Text style={styles.cancelText}>{t('back')}</Text></Pressable> : null}
      </View>
    </View>
  );
}

export default function LanguagePickerScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ContentStackParamList>>();
  return <LanguagePickerView onDone={() => navigation.goBack()} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg, paddingTop: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  brandMark: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { color: colors.bg, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.text, fontSize: fontSizes.lg, fontWeight: '900', letterSpacing: 0.3 },
  intro: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: spacing.md, alignItems: 'center' },
  title: { color: colors.text, fontSize: 25, fontWeight: '900', textAlign: 'center' },
  subtitle: { color: colors.textDim, fontSize: fontSizes.sm, marginTop: spacing.sm, textAlign: 'center' },
  searchBox: { marginHorizontal: spacing.lg, minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  searchInput: { flex: 1, color: colors.text, fontSize: fontSizes.md, paddingVertical: spacing.sm, textAlign: 'left' },
  list: { flex: 1, marginTop: spacing.md },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  languageRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  languageRowSelected: { backgroundColor: colors.surface, borderRadius: radius.md, borderBottomColor: 'transparent' },
  languageCopy: { flex: 1 },
  languageName: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700' },
  languageEnglish: { color: colors.textDim, fontSize: fontSizes.xs, marginTop: 2 },
  languageMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textFaint },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: colors.textFaint },
  empty: { color: colors.textDim, textAlign: 'center', padding: spacing.xl },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm },
  pendingText: { color: colors.textFaint, fontSize: 11, textAlign: 'center' },
  continueButton: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  continueText: { color: colors.bg, fontSize: fontSizes.md, fontWeight: '900' },
  cancelButton: { alignItems: 'center', padding: spacing.xs },
  cancelText: { color: colors.textDim, fontSize: fontSizes.sm, fontWeight: '700' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.6 },
});
