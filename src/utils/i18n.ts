import type { LanguageCode } from '../types';

export interface LanguageMeta {
  code: LanguageCode;
  nativeLabel: string;
  englishLabel: string;
  speechLang: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English', speechLang: 'en-US', dir: 'ltr' },
  { code: 'ur', nativeLabel: 'اردو', englishLabel: 'Urdu', speechLang: 'ur-PK', dir: 'rtl' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', speechLang: 'hi-IN', dir: 'ltr' },
];

export const UI_COPY: Record<
  LanguageCode,
  {
    greeting: string;
    subtitle: string;
    composerPlaceholder: string;
    newChat: string;
    chatTab: string;
    createTab: string;
    imageTab: string;
    historyTab: string;
    listen: string;
    stop: string;
    copy: string;
    copied: string;
    share: string;
    shared: string;
    voiceMode: string;
    searchHistory: string;
    noHistory: string;
    suggestions: string[];
  }
> = {
  en: {
    greeting: 'How can I help you today?',
    subtitle: 'Ask anything, write stories or essays, generate code, or speak in English, Urdu, or Hindi.',
    composerPlaceholder: 'Message MAHEER AI…',
    newChat: 'New Chat',
    chatTab: 'Chat',
    createTab: 'Create',
    imageTab: 'Art Studio',
    historyTab: 'History',
    listen: 'Listen',
    stop: 'Stop',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Share',
    shared: 'Shared',
    voiceMode: 'Voice Chat',
    searchHistory: 'Search conversations…',
    noHistory: 'No saved conversations yet.',
    suggestions: [
      'Explain black holes simply',
      'Write a short story about rain in Lahore',
      'Build a responsive React navbar in TypeScript',
      'Draft an essay on artificial intelligence in education',
    ],
  },
  ur: {
    greeting: 'آج میں آپ کی کیا مدد کر سکتا ہوں؟',
    subtitle: 'کچھ بھی پوچھیں، کہانیاں یا مضامین لکھیں، کوڈ بنائیں، یا اردو، ہندی اور انگریزی میں بات کریں۔',
    composerPlaceholder: 'MAHEER AI کو پیغام لکھیں…',
    newChat: 'نئی گفتگو',
    chatTab: 'گفتگو',
    createTab: 'تخلیق',
    imageTab: 'آرٹ اسٹوڈیو',
    historyTab: 'تاریخ',
    listen: 'سنیں',
    stop: 'روکیں',
    copy: 'کاپی',
    copied: 'کاپی ہو گیا',
    share: 'شیئر',
    shared: 'شیئر ہو گیا',
    voiceMode: 'آواز گفتگو',
    searchHistory: 'گفتگو تلاش کریں…',
    noHistory: 'ابھی کوئی محفوظ گفتگو نہیں ہے۔',
    suggestions: [
      'بلیک ہول کو آسان الفاظ میں سمجھائیں',
      'لاہور کی بارش پر ایک مختصر کہانی لکھیں',
      'تعلیم میں مصنوعی ذہانت پر مضمون لکھیں',
      'پائتھن میں کیلکولیٹر بنانے کا کوڈ لکھیں',
    ],
  },
  hi: {
    greeting: 'आज मैं आपकी क्या मदद कर सकता हूँ?',
    subtitle: 'कुछ भी पूछें, कहानियाँ या निबंध लिखें, कोड बनाएं, या अंग्रेज़ी, उर्दू और हिंदी में बात करें।',
    composerPlaceholder: 'MAHEER AI को संदेश लिखें…',
    newChat: 'नई चैट',
    chatTab: 'चैट',
    createTab: 'रचना',
    imageTab: 'आर्ट स्टूडियो',
    historyTab: 'इतिहास',
    listen: 'सुनें',
    stop: 'रोकें',
    copy: 'कॉपी',
    copied: 'कॉपी हुआ',
    share: 'शेयर',
    shared: 'शेयर हुआ',
    voiceMode: 'वॉयस चैट',
    searchHistory: 'बातचीत खोजें…',
    noHistory: 'अभी कोई सहेजी गई बातचीत नहीं है।',
    suggestions: [
      'ब्लैक होल को सरल भाषा में समझाएँ',
      'बारिश की एक शाम पर छोटी कहानी लिखें',
      'शिक्षा में आर्टिफिशियल इंटेलिजेंस पर निबंध लिखें',
      'TypeScript में एक आधुनिक टू-डू ऐप का कोड दें',
    ],
  },
};

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}
