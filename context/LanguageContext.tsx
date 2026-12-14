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
type TranslationKey = 'chooseLanguage' | 'languageSubtitle' | 'continue' | 'searchLanguage' | 'language' | 'settings' | 'account' | 'preferences' | 'editProfile' | 'notifications' | 'home' | 'chats' | 'create' | 'profile' | 'back' | 'translationPending' | 'authLogin' | 'authRegister' | 'authForgot' | 'authLoginSubtitle' | 'authRegisterSubtitle' | 'authForgotSubtitle' | 'authName' | 'authEmail' | 'authPassword' | 'authConfirmPassword' | 'authForgotLink' | 'authNamePlaceholder' | 'authPasswordPlaceholder' | 'authConfirmPlaceholder' | 'authSubmitLogin' | 'authSubmitRegister' | 'authSubmitForgot' | 'authGoogle' | 'authGoogleBusy' | 'authOr' | 'authSwitchRegister' | 'authSwitchLogin' | 'authBackLogin' | 'authPasswordHint' | 'authTagline';
type LanguageContextValue = {
  language: LanguageCode;
  ready: boolean;
  hasChosenLanguage: boolean;
  isRTL: boolean;
  setLanguage: (language: LanguageCode) => Promise<void>;
  t: (key: TranslationKey) => string;
};

const dictionaries: Record<string, Partial<Record<TranslationKey, string>>> = {
  "ar": {
    "chooseLanguage": "اختر لغتك",
    "languageSubtitle": "يمكنك تغيير اللغة لاحقاً من الإعدادات.",
    "continue": "متابعة",
    "searchLanguage": "ابحث عن لغة",
    "language": "اللغة",
    "settings": "الإعدادات",
    "account": "الحساب",
    "preferences": "التفضيلات",
    "editProfile": "تعديل الملف الشخصي",
    "notifications": "الإشعارات",
    "home": "الرئيسية",
    "chats": "المحادثات",
    "create": "إنشاء",
    "profile": "الملف الشخصي",
    "back": "رجوع",
    "translationPending": "ترجمة الواجهة لهذه اللغة لم تكتمل بعد",
    "authLogin": "تسجيل الدخول",
    "authRegister": "إنشاء حساب",
    "authForgot": "استعادة كلمة المرور",
    "authLoginSubtitle": "أدخل بيانات حسابك للمتابعة إلى Blinkr.",
    "authRegisterSubtitle": "أنشئ حسابك وابدأ بمشاركة عالمك السينمائي.",
    "authForgotSubtitle": "أدخل بريدك الإلكتروني وسنرسل لك رابطًا آمنًا لإعادة تعيين كلمة المرور.",
    "authName": "الاسم",
    "authEmail": "البريد الإلكتروني",
    "authPassword": "كلمة المرور",
    "authConfirmPassword": "تأكيد كلمة المرور",
    "authForgotLink": "نسيت كلمة المرور؟",
    "authNamePlaceholder": "اكتب اسمك",
    "authPasswordPlaceholder": "8 أحرف على الأقل",
    "authConfirmPlaceholder": "أعد كتابة كلمة المرور",
    "authSubmitLogin": "تسجيل الدخول",
    "authSubmitRegister": "إنشاء حساب",
    "authSubmitForgot": "إرسال رابط الاستعادة",
    "authGoogle": "المتابعة باستخدام Google",
    "authGoogleBusy": "جارٍ إكمال تسجيل Google…",
    "authOr": "أو",
    "authSwitchRegister": "مستخدم جديد؟ أنشئ حسابًا",
    "authSwitchLogin": "لديك حساب بالفعل؟ سجّل الدخول",
    "authBackLogin": "العودة إلى تسجيل الدخول",
    "authPasswordHint": "كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل.",
    "authTagline": "اكتشف • قيّم • شارك"
  },
  "en": {
    "chooseLanguage": "Choose your language",
    "languageSubtitle": "You can change this later in Settings.",
    "continue": "Continue",
    "searchLanguage": "Search languages",
    "language": "Language",
    "settings": "Settings",
    "account": "Account",
    "preferences": "Preferences",
    "editProfile": "Edit profile",
    "notifications": "Notifications",
    "home": "Home",
    "chats": "Chats",
    "create": "Create",
    "profile": "Profile",
    "back": "Back",
    "translationPending": "Interface translation for this language is not available yet",
    "authLogin": "Sign in",
    "authRegister": "Create account",
    "authForgot": "Reset password",
    "authLoginSubtitle": "Enter your account details to continue to Blinkr.",
    "authRegisterSubtitle": "Create an account and start sharing what you love.",
    "authForgotSubtitle": "Enter your email and we will send you a secure password reset link.",
    "authName": "Name",
    "authEmail": "Email address",
    "authPassword": "Password",
    "authConfirmPassword": "Confirm password",
    "authForgotLink": "Forgot password?",
    "authNamePlaceholder": "Enter your name",
    "authPasswordPlaceholder": "At least 8 characters",
    "authConfirmPlaceholder": "Re-enter your password",
    "authSubmitLogin": "Sign in",
    "authSubmitRegister": "Create account",
    "authSubmitForgot": "Send reset link",
    "authGoogle": "Continue with Google",
    "authGoogleBusy": "Completing Google sign-in…",
    "authOr": "OR",
    "authSwitchRegister": "New to Blinkr? Create an account",
    "authSwitchLogin": "Already have an account? Sign in",
    "authBackLogin": "Back to sign in",
    "authPasswordHint": "Your password must contain at least 8 characters.",
    "authTagline": "Discover • Rate • Share"
  },
  "fr": {
    "chooseLanguage": "Choisissez votre langue",
    "languageSubtitle": "Vous pourrez la modifier dans les paramètres.",
    "continue": "Continuer",
    "searchLanguage": "Rechercher une langue",
    "language": "Langue",
    "settings": "Paramètres",
    "account": "Compte",
    "preferences": "Préférences",
    "editProfile": "Modifier le profil",
    "notifications": "Notifications",
    "home": "Accueil",
    "chats": "Discussions",
    "create": "Créer",
    "profile": "Profil",
    "back": "Retour",
    "translationPending": "La traduction de l’interface dans cette langue est en cours",
    "authLogin": "Connexion",
    "authRegister": "Créer un compte",
    "authForgot": "Réinitialiser le mot de passe",
    "authLoginSubtitle": "Saisissez vos identifiants pour continuer sur Blinkr.",
    "authRegisterSubtitle": "Créez un compte et partagez ce que vous aimez.",
    "authForgotSubtitle": "Saisissez votre e-mail pour recevoir un lien sécurisé de réinitialisation.",
    "authName": "Nom",
    "authEmail": "Adresse e-mail",
    "authPassword": "Mot de passe",
    "authConfirmPassword": "Confirmer le mot de passe",
    "authForgotLink": "Mot de passe oublié ?",
    "authNamePlaceholder": "Saisissez votre nom",
    "authPasswordPlaceholder": "8 caractères minimum",
    "authConfirmPlaceholder": "Saisissez à nouveau le mot de passe",
    "authSubmitLogin": "Se connecter",
    "authSubmitRegister": "Créer un compte",
    "authSubmitForgot": "Envoyer le lien",
    "authGoogle": "Continuer avec Google",
    "authGoogleBusy": "Connexion Google en cours…",
    "authOr": "OU",
    "authSwitchRegister": "Nouveau sur Blinkr ? Créer un compte",
    "authSwitchLogin": "Vous avez déjà un compte ? Connexion",
    "authBackLogin": "Retour à la connexion",
    "authPasswordHint": "Votre mot de passe doit contenir au moins 8 caractères.",
    "authTagline": "Découvrez • Notez • Partagez"
  },
  "es": {
    "chooseLanguage": "Elige tu idioma",
    "languageSubtitle": "Puedes cambiarlo más tarde en Ajustes.",
    "continue": "Continuar",
    "searchLanguage": "Buscar idiomas",
    "language": "Idioma",
    "settings": "Ajustes",
    "account": "Cuenta",
    "preferences": "Preferencias",
    "editProfile": "Editar perfil",
    "notifications": "Notificaciones",
    "home": "Inicio",
    "chats": "Chats",
    "create": "Crear",
    "profile": "Perfil",
    "back": "Volver",
    "translationPending": "La traducción de la interfaz a este idioma aún no está disponible",
    "authLogin": "Iniciar sesión",
    "authRegister": "Crear cuenta",
    "authForgot": "Restablecer contraseña",
    "authLoginSubtitle": "Introduce tus datos para continuar en Blinkr.",
    "authRegisterSubtitle": "Crea una cuenta y empieza a compartir lo que te gusta.",
    "authForgotSubtitle": "Introduce tu correo y te enviaremos un enlace seguro para restablecer la contraseña.",
    "authName": "Nombre",
    "authEmail": "Correo electrónico",
    "authPassword": "Contraseña",
    "authConfirmPassword": "Confirmar contraseña",
    "authForgotLink": "¿Olvidaste tu contraseña?",
    "authNamePlaceholder": "Escribe tu nombre",
    "authPasswordPlaceholder": "Al menos 8 caracteres",
    "authConfirmPlaceholder": "Vuelve a escribir tu contraseña",
    "authSubmitLogin": "Iniciar sesión",
    "authSubmitRegister": "Crear cuenta",
    "authSubmitForgot": "Enviar enlace",
    "authGoogle": "Continuar con Google",
    "authGoogleBusy": "Completando inicio de sesión de Google…",
    "authOr": "O",
    "authSwitchRegister": "¿Nuevo en Blinkr? Crea una cuenta",
    "authSwitchLogin": "¿Ya tienes cuenta? Inicia sesión",
    "authBackLogin": "Volver al inicio de sesión",
    "authPasswordHint": "La contraseña debe tener al menos 8 caracteres.",
    "authTagline": "Descubre • Valora • Comparte"
  },
  "pt": {
    "chooseLanguage": "Escolha seu idioma",
    "languageSubtitle": "Você pode alterar isso depois em Configurações.",
    "continue": "Continuar",
    "searchLanguage": "Pesquisar idiomas",
    "language": "Idioma",
    "settings": "Configurações",
    "account": "Conta",
    "preferences": "Preferências",
    "editProfile": "Editar perfil",
    "notifications": "Notificações",
    "home": "Início",
    "chats": "Conversas",
    "create": "Criar",
    "profile": "Perfil",
    "back": "Voltar",
    "translationPending": "A tradução da interface para este idioma ainda não está disponível",
    "authLogin": "Entrar",
    "authRegister": "Criar conta",
    "authForgot": "Redefinir senha",
    "authLoginSubtitle": "Insira os dados da sua conta para continuar no Blinkr.",
    "authRegisterSubtitle": "Crie uma conta e compartilhe o que você gosta.",
    "authForgotSubtitle": "Digite seu e-mail para receber um link seguro de redefinição de senha.",
    "authName": "Nome",
    "authEmail": "E-mail",
    "authPassword": "Senha",
    "authConfirmPassword": "Confirmar senha",
    "authForgotLink": "Esqueceu a senha?",
    "authNamePlaceholder": "Digite seu nome",
    "authPasswordPlaceholder": "Pelo menos 8 caracteres",
    "authConfirmPlaceholder": "Digite a senha novamente",
    "authSubmitLogin": "Entrar",
    "authSubmitRegister": "Criar conta",
    "authSubmitForgot": "Enviar link",
    "authGoogle": "Continuar com Google",
    "authGoogleBusy": "Concluindo login do Google…",
    "authOr": "OU",
    "authSwitchRegister": "Novo no Blinkr? Crie uma conta",
    "authSwitchLogin": "Já tem uma conta? Entre",
    "authBackLogin": "Voltar para entrar",
    "authPasswordHint": "A senha deve conter pelo menos 8 caracteres.",
    "authTagline": "Descubra • Avalie • Compartilhe"
  },
  "de": {
    "chooseLanguage": "Sprache auswählen",
    "languageSubtitle": "Du kannst sie später in den Einstellungen ändern.",
    "continue": "Weiter",
    "searchLanguage": "Sprachen suchen",
    "language": "Sprache",
    "settings": "Einstellungen",
    "account": "Konto",
    "preferences": "Einstellungen",
    "editProfile": "Profil bearbeiten",
    "notifications": "Benachrichtigungen",
    "home": "Startseite",
    "chats": "Chats",
    "create": "Erstellen",
    "profile": "Profil",
    "back": "Zurück",
    "translationPending": "Die Übersetzung der Oberfläche für diese Sprache ist noch nicht verfügbar",
    "authLogin": "Anmelden",
    "authRegister": "Konto erstellen",
    "authForgot": "Passwort zurücksetzen",
    "authLoginSubtitle": "Gib deine Kontodaten ein, um bei Blinkr fortzufahren.",
    "authRegisterSubtitle": "Erstelle ein Konto und teile, was du magst.",
    "authForgotSubtitle": "Gib deine E-Mail-Adresse ein, um einen sicheren Link zum Zurücksetzen zu erhalten.",
    "authName": "Name",
    "authEmail": "E-Mail-Adresse",
    "authPassword": "Passwort",
    "authConfirmPassword": "Passwort bestätigen",
    "authForgotLink": "Passwort vergessen?",
    "authNamePlaceholder": "Gib deinen Namen ein",
    "authPasswordPlaceholder": "Mindestens 8 Zeichen",
    "authConfirmPlaceholder": "Passwort erneut eingeben",
    "authSubmitLogin": "Anmelden",
    "authSubmitRegister": "Konto erstellen",
    "authSubmitForgot": "Link senden",
    "authGoogle": "Mit Google fortfahren",
    "authGoogleBusy": "Google-Anmeldung wird abgeschlossen…",
    "authOr": "ODER",
    "authSwitchRegister": "Neu bei Blinkr? Konto erstellen",
    "authSwitchLogin": "Du hast bereits ein Konto? Anmelden",
    "authBackLogin": "Zurück zur Anmeldung",
    "authPasswordHint": "Dein Passwort muss mindestens 8 Zeichen enthalten.",
    "authTagline": "Entdecken • Bewerten • Teilen"
  }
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
