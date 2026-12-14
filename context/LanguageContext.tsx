import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const LANGUAGE_STORAGE_KEY = '@blinkr/language';
const ONBOARDING_KEY = '@blinkr/language-selected';

export const APP_LANGUAGES = [
  { code: 'ar', name: 'العربية', nativeName: 'العربية' },
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'fr', name: 'Français', nativeName: 'Français' },
  { code: 'es', name: 'Español', nativeName: 'Español' },
  { code: 'pt', name: 'Português', nativeName: 'Português' },
  { code: 'de', name: 'Deutsch', nativeName: 'Deutsch' },
  { code: 'it', name: 'Italiano', nativeName: 'Italiano' },
  { code: 'nl', name: 'Nederlands', nativeName: 'Nederlands' },
  { code: 'tr', name: 'Türkçe', nativeName: 'Türkçe' },
  { code: 'ru', name: 'Русский', nativeName: 'Русский' },
  { code: 'uk', name: 'Українська', nativeName: 'Українська' },
  { code: 'pl', name: 'Polski', nativeName: 'Polski' },
  { code: 'cs', name: 'Čeština', nativeName: 'Čeština' },
  { code: 'sk', name: 'Slovenčina', nativeName: 'Slovenčina' },
  { code: 'hu', name: 'Magyar', nativeName: 'Magyar' },
  { code: 'ro', name: 'Română', nativeName: 'Română' },
  { code: 'el', name: 'Ελληνικά', nativeName: 'Ελληνικά' },
  { code: 'sv', name: 'Svenska', nativeName: 'Svenska' },
  { code: 'no', name: 'Norsk', nativeName: 'Norsk' },
  { code: 'da', name: 'Dansk', nativeName: 'Dansk' },
  { code: 'fi', name: 'Suomi', nativeName: 'Suomi' },
  { code: 'is', name: 'Íslenska', nativeName: 'Íslenska' },
  { code: 'he', name: 'עברית', nativeName: 'עברית' },
  { code: 'fa', name: 'فارسی', nativeName: 'فارسی' },
  { code: 'ur', name: 'اردو', nativeName: 'اردو' },
  { code: 'hi', name: 'हिन्दी', nativeName: 'हिन्दी' },
  { code: 'bn', name: 'বাংলা', nativeName: 'বাংলা' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'ta', name: 'தமிழ்', nativeName: 'தமிழ்' },
  { code: 'te', name: 'తెలుగు', nativeName: 'తెలుగు' },
  { code: 'mr', name: 'मराठी', nativeName: 'मराठी' },
  { code: 'gu', name: 'ગુજરાતી', nativeName: 'ગુજરાતી' },
  { code: 'id', name: 'Bahasa Indonesia', nativeName: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Bahasa Melayu', nativeName: 'Bahasa Melayu' },
  { code: 'th', name: 'ไทย', nativeName: 'ไทย' },
  { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt' },
  { code: 'zh', name: '中文', nativeName: '中文' },
  { code: 'zh-TW', name: '繁體中文', nativeName: '繁體中文' },
  { code: 'ja', name: '日本語', nativeName: '日本語' },
  { code: 'ko', name: '한국어', nativeName: '한국어' },
  { code: 'sw', name: 'Kiswahili', nativeName: 'Kiswahili' },
  { code: 'am', name: 'አማርኛ', nativeName: 'አማርኛ' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa' },
  { code: 'yo', name: 'Yorùbá', nativeName: 'Yorùbá' },
  { code: 'ig', name: 'Asụsụ Igbo', nativeName: 'Asụsụ Igbo' },
  { code: 'zu', name: 'isiZulu', nativeName: 'isiZulu' },
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans' },
  { code: 'sq', name: 'Shqip', nativeName: 'Shqip' },
  { code: 'sr', name: 'Српски', nativeName: 'Српски' },
  { code: 'hr', name: 'Hrvatski', nativeName: 'Hrvatski' },
  { code: 'bg', name: 'Български', nativeName: 'Български' },
  { code: 'mk', name: 'Македонски', nativeName: 'Македонски' },
  { code: 'sl', name: 'Slovenščina', nativeName: 'Slovenščina' },
  { code: 'lt', name: 'Lietuvių', nativeName: 'Lietuvių' },
  { code: 'lv', name: 'Latviešu', nativeName: 'Latviešu' },
  { code: 'et', name: 'Eesti', nativeName: 'Eesti' },
  { code: 'ka', name: 'ქართული', nativeName: 'ქართული' },
  { code: 'hy', name: 'Հայերեն', nativeName: 'Հայերեն' },
  { code: 'az', name: 'Azərbaycan', nativeName: 'Azərbaycan' },
  { code: 'kk', name: 'Қазақша', nativeName: 'Қазақша' },
  { code: 'uz', name: 'Oʻzbekcha', nativeName: 'Oʻzbekcha' },
  { code: 'ne', name: 'नेपाली', nativeName: 'नेपाली' },
  { code: 'si', name: 'සිංහල', nativeName: 'සිංහල' },
  { code: 'km', name: 'ខ្មែរ', nativeName: 'ខ្មែរ' },
  { code: 'lo', name: 'ລາວ', nativeName: 'ລາວ' },
  { code: 'my', name: 'မြန်မာ', nativeName: 'မြန်မာ' },
  { code: 'mn', name: 'Монгол', nativeName: 'Монгол' },
  { code: 'ca', name: 'Català', nativeName: 'Català' },
  { code: 'eu', name: 'Euskara', nativeName: 'Euskara' },
  { code: 'gl', name: 'Galego', nativeName: 'Galego' },
  { code: 'ga', name: 'Gaeilge', nativeName: 'Gaeilge' },
  { code: 'cy', name: 'Cymraeg', nativeName: 'Cymraeg' },
  { code: 'eo', name: 'Esperanto', nativeName: 'Esperanto' },
] as const;

export type LanguageCode = typeof APP_LANGUAGES[number]['code'];
type TranslationKey = 'chooseLanguage' | 'languageSubtitle' | 'continue' | 'searchLanguage' | 'language' | 'settings' | 'account' | 'preferences' | 'editProfile' | 'notifications' | 'home' | 'chats' | 'create' | 'profile' | 'back' | 'translationPending';
type LanguageContextValue = {
  language: LanguageCode;
  ready: boolean;
  hasChosenLanguage: boolean;
  isRTL: boolean;
  setLanguage: (language: LanguageCode) => Promise<void>;
  t: (key: TranslationKey) => string;
};

const dictionaries: Record<string, Partial<Record<TranslationKey, string>>> = {
  ar: {
    chooseLanguage: 'اختر لغتك', languageSubtitle: 'يمكنك تغيير اللغة لاحقاً من الإعدادات.', continue: 'متابعة',
    searchLanguage: 'ابحث عن لغة', language: 'اللغة', settings: 'الإعدادات', account: 'الحساب',
    preferences: 'التفضيلات', editProfile: 'تعديل الملف الشخصي', notifications: 'الإشعارات',
    home: 'الرئيسية', chats: 'المحادثات', create: 'إنشاء', profile: 'الملف الشخصي', back: 'رجوع',
    translationPending: 'ترجمة الواجهة لهذه اللغة لم تكتمل بعد',
  },
  en: {
    chooseLanguage: 'Choose your language', languageSubtitle: 'You can change this later in Settings.', continue: 'Continue',
    searchLanguage: 'Search languages', language: 'Language', settings: 'Settings', account: 'Account',
    preferences: 'Preferences', editProfile: 'Edit profile', notifications: 'Notifications',
    home: 'Home', chats: 'Chats', create: 'Create', profile: 'Profile', back: 'Back',
    translationPending: 'Interface translation for this language is not available yet',
  },
  fr: {
    chooseLanguage: 'Choisissez votre langue', languageSubtitle: 'Vous pourrez la modifier dans les paramètres.', continue: 'Continuer',
    searchLanguage: 'Rechercher une langue', language: 'Langue', settings: 'Paramètres', account: 'Compte',
    preferences: 'Préférences', editProfile: 'Modifier le profil', notifications: 'Notifications',
    home: 'Accueil', chats: 'Discussions', create: 'Créer', profile: 'Profil', back: 'Retour',
    translationPending: 'La traduction de l’interface dans cette langue est en cours',
  },
  es: {
    chooseLanguage: 'Elige tu idioma', languageSubtitle: 'Puedes cambiarlo más tarde en Ajustes.', continue: 'Continuar',
    searchLanguage: 'Buscar idiomas', language: 'Idioma', settings: 'Ajustes', account: 'Cuenta',
    preferences: 'Preferencias', editProfile: 'Editar perfil', notifications: 'Notificaciones',
    home: 'Inicio', chats: 'Chats', create: 'Crear', profile: 'Perfil', back: 'Volver',
    translationPending: 'La traducción de la interfaz a este idioma aún no está disponible',
  },
  pt: {
    chooseLanguage: 'Escolha seu idioma', languageSubtitle: 'Você pode alterar isso depois em Configurações.', continue: 'Continuar',
    searchLanguage: 'Pesquisar idiomas', language: 'Idioma', settings: 'Configurações', account: 'Conta',
    preferences: 'Preferências', editProfile: 'Editar perfil', notifications: 'Notificações',
    home: 'Início', chats: 'Conversas', create: 'Criar', profile: 'Perfil', back: 'Voltar',
    translationPending: 'A tradução da interface para este idioma ainda não está disponível',
  },
  de: {
    chooseLanguage: 'Sprache auswählen', languageSubtitle: 'Du kannst sie später in den Einstellungen ändern.', continue: 'Weiter',
    searchLanguage: 'Sprachen suchen', language: 'Sprache', settings: 'Einstellungen', account: 'Konto',
    preferences: 'Einstellungen', editProfile: 'Profil bearbeiten', notifications: 'Benachrichtigungen',
    home: 'Startseite', chats: 'Chats', create: 'Erstellen', profile: 'Profil', back: 'Zurück',
    translationPending: 'Die Übersetzung der Oberfläche für diese Sprache ist noch nicht verfügbar',
  },
};

const rtlLanguages = new Set(['ar', 'fa', 'ur', 'he', 'ps']);

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: React.PropsWithChildren) {
  const [language, setLanguageState] = useState<LanguageCode>('ar');
  const [ready, setReady] = useState(false);
  const [hasChosenLanguage, setHasChosenLanguage] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([AsyncStorage.getItem(LANGUAGE_STORAGE_KEY), AsyncStorage.getItem(ONBOARDING_KEY)])
      .then(([storedLanguage, completed]) => {
        if (!active) return;
        const valid = APP_LANGUAGES.some((item) => item.code === storedLanguage);
        if (valid) setLanguageState(storedLanguage as LanguageCode);
        setHasChosenLanguage(completed === '1' && valid);
      })
      .catch(() => {
        if (active) setHasChosenLanguage(false);
      })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const setLanguage = useCallback(async (nextLanguage: LanguageCode) => {
    await AsyncStorage.multiSet([[LANGUAGE_STORAGE_KEY, nextLanguage], [ONBOARDING_KEY, '1']]);
    setLanguageState(nextLanguage);
    setHasChosenLanguage(true);
  }, []);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    ready,
    hasChosenLanguage,
    isRTL: rtlLanguages.has(language),
    setLanguage,
    t: (key) => dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key,
  }), [language, ready, hasChosenLanguage, setLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
}

export function hasInterfaceTranslation(language: LanguageCode) {
  return Boolean(dictionaries[language]);
}
