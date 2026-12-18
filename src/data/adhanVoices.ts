import type { AdhanCategory, AdhanVoice } from '../types';

export const ADHAN_PREF_STORAGE_KEY = 'fareed_adhan_voice_pref_v1';

export const ADHAN_CATEGORY_LABELS: Record<AdhanCategory, string> = {
  haramain: 'الحرمان الشريفان',
  egypt: 'مدرسة مصر',
  aqsa: 'المسجد الأقصى',
  gulf: 'الخليج العربي',
  maghreb: 'المغرب العربي',
  custom: 'مضاف من الإدارة',
};

export const DEFAULT_ADHAN_VOICES: AdhanVoice[] = [
  {
    id: 'alafasy_fajr',
    name: 'الشيخ مشاري راشد العفاسي — أذان الفجر',
    muezzin: 'مشاري راشد العفاسي',
    location: 'الكويت · أذان الفجر',
    category: 'gulf',
    audioUrl:
      'https://archive.org/download/adhan.notifications/Mishary_Rashid_al_Afasy_Fajr_Adhan.mp3',
    enabled: true,
    isDefault: true,
    isBuiltIn: true,
  },
  {
    id: 'minshawi',
    name: 'الشيخ محمد صديق المنشاوي',
    muezzin: 'محمد صديق المنشاوي',
    location: 'مصر · المسجد الأموي بدمشق',
    category: 'egypt',
    audioUrl: `https://archive.org/download/Athanlelmenshawy/${encodeURIComponent(
      'أذان الشيخ محمد صديق المنشاوي.mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'qatami',
    name: 'الشيخ ناصر القطامي',
    muezzin: 'ناصر القطامي',
    location: 'الرياض · السعودية',
    category: 'gulf',
    audioUrl: 'https://archive.org/download/adhan.notifications/Nasser_al_Qatami_Adhan.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'makkah_fajr',
    name: 'المسجد الحرام — أذان الفجر',
    muezzin: 'أذان الحرم المكي',
    location: 'مكة المكرمة · المسجد الحرام',
    category: 'haramain',
    audioUrl: 'https://archive.org/download/AlharamAlmakki_20150913/AdhanAlfajr29-11-1436.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'farooq_hadrawi',
    name: 'الشيخ فاروق حضراوي — المسجد الحرام',
    muezzin: 'فاروق حضراوي',
    location: 'مكة المكرمة · إصدار قديم نادر',
    category: 'haramain',
    audioUrl: `https://archive.org/download/Makkah-Azan/${encodeURIComponent(
      'yt5s.com - █◄الإصدار الصوتي الرابع قديـم►█ من جنبات المسجد الحرام أذان رهيب للشيخ أبوخالد فاروق حضراوي (128 kbps).mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'hassan_zubaidi',
    name: 'الشيخ حسان زبيدي — المسجد الحرام',
    muezzin: 'حسان زبيدي',
    location: 'مكة المكرمة · تسجيل تاريخي',
    category: 'haramain',
    audioUrl: `https://archive.org/download/Makkah-Azan/${encodeURIComponent(
      'yt5s.com - █◄الإصدار الصوتي الرابع قديـم►█ أذان تاريخي قمة في الروعة للشيخ حسان زبيدي (128 kbps).mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'majed_abbas',
    name: 'الشيخ ماجد العباس — المسجد الحرام',
    muezzin: 'ماجد العباس',
    location: 'مكة المكرمة · أذان نادر',
    category: 'haramain',
    audioUrl: `https://archive.org/download/Makkah-Azan/${encodeURIComponent(
      'yt5s.com - █◄الإصدار الصوتي الرابع قديـم►█ أذان نادر ورائع للمؤذن ماجد العباس (128 kbps).mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'faisal_noman',
    name: 'الشيخ فيصل بن عبد الملك النعمان',
    muezzin: 'فيصل النعمان',
    location: 'المدينة المنورة · المسجد النبوي',
    category: 'haramain',
    audioUrl:
      'https://archive.org/download/20230126_20230126_0359/020-fisal-alnoman__up_by_muslem.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'surayhi',
    name: 'الشيخ عبد المجيد السريحي — المسجد النبوي',
    muezzin: 'عبد المجيد السريحي',
    location: 'المدينة المنورة · أذان العشاء',
    category: 'haramain',
    audioUrl: `https://archive.org/download/20250408_20250408_1015/${encodeURIComponent(
      'أذان العشاء للمؤذن #عبدالمجيد_السريحي  - الاثنين ٢ شوال ١٤٤٦هـ.mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'issam_bukhari',
    name: 'الشيخ عصام البخاري — المسجد النبوي',
    muezzin: 'عصام البخاري',
    location: 'المدينة المنورة · أذان الفجر التراثي',
    category: 'haramain',
    audioUrl: 'https://archive.org/download/adhan-past/AZHAN_M1.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'ali_suwaisi',
    name: 'الشيخ علي حجاج السويسي',
    muezzin: 'علي حجاج السويسي',
    location: 'مصر · المدرسة المصرية الكلاسيكية',
    category: 'egypt',
    audioUrl: `https://archive.org/download/VlcRecord2018092819h25m15sALQuranALKaremNoevent201809281503041.mpg/${encodeURIComponent(
      'vlc-record-2018-09-28-19h25m15s-AL-Quran AL_Karem noevent 20180928_150304 #1.mpg-.mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'aqsa_qadmani',
    name: 'الشيخ عادل القضماني — المسجد الأقصى',
    muezzin: 'عادل القضماني',
    location: 'القدس الشريف · المسجد الأقصى المبارك',
    category: 'aqsa',
    audioUrl: `https://archive.org/download/25-1445-10-10-2023/${encodeURIComponent(
      'أذان العشاء يرفعه عادل القضماني من المسجد الأقصى المبارك  الأحد 23 ربيع الأول 1445هجري 8 10 2023م.mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'aqsa_qazzaz',
    name: 'الشيخ ناجي القزاز — المسجد الأقصى',
    muezzin: 'ناجي القزاز',
    location: 'القدس الشريف · المسجد الأقصى المبارك',
    category: 'aqsa',
    audioUrl: `https://archive.org/download/25-1445-10-10-2023/${encodeURIComponent(
      'أذان العشاء يرفعه ناجي القزاز من المسجد الأقصى المبارك  الإثنين 24 ربيع الأول 1445هجري 9 10 2023م.mp3'
    )}`,
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'imadi',
    name: 'الشيخ أحمد العمادي',
    muezzin: 'أحمد العمادي',
    location: 'قطر · الخليج العربي',
    category: 'gulf',
    audioUrl: 'https://archive.org/download/adhan.notifications/Ahmed_al_Imadi_Adhan.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'hamathani',
    name: 'الشيخ ماجد الهمذاني',
    muezzin: 'ماجد الهمذاني',
    location: 'دبي · الإمارات العربية المتحدة',
    category: 'gulf',
    audioUrl: 'https://archive.org/download/adhan.notifications/Majed_al_Hamathani_Adhan.mp3',
    enabled: true,
    isBuiltIn: true,
  },
  {
    id: 'slimane',
    name: 'الشيخ مختار حاج سليمان',
    muezzin: 'مختار حاج سليمان',
    location: 'الجزائر · المغرب العربي',
    category: 'maghreb',
    audioUrl: 'https://archive.org/download/adhan.notifications/Mokhtar_Hadj_Slimane_Adhan.mp3',
    enabled: true,
    isBuiltIn: true,
  },
];

export function isValidAdhanAudioUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function mergeAdhanVoices(cloudVoices: AdhanVoice[]): AdhanVoice[] {
  const cloudById = new Map<string, AdhanVoice>();
  cloudVoices.forEach((v) => {
    if (v && v.id && v.name && isValidAdhanAudioUrl(v.audioUrl)) {
      cloudById.set(v.id, v);
    }
  });

  const hasCloudDefault = Array.from(cloudById.values()).some(
    (v) => v.isDefault && v.enabled !== false
  );

  const builtIns = DEFAULT_ADHAN_VOICES.map((base) => {
    const override = cloudById.get(base.id);
    if (!override) {
      return hasCloudDefault ? { ...base, isDefault: false } : base;
    }
    cloudById.delete(base.id);
    return {
      ...base,
      ...override,
      id: base.id,
      audioUrl: override.audioUrl || base.audioUrl,
      isBuiltIn: true,
      enabled: override.enabled !== false,
      isDefault: Boolean(override.isDefault),
    };
  });

  const customs = Array.from(cloudById.values())
    .map((v) => ({
      ...v,
      category: v.category || 'custom',
      enabled: v.enabled !== false,
      isBuiltIn: false,
      isDefault: Boolean(v.isDefault),
    }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return [...customs, ...builtIns];
}

export function getSelectedAdhanVoiceId(): string | null {
  try {
    const raw = localStorage.getItem(ADHAN_PREF_STORAGE_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function setSelectedAdhanVoiceId(voiceId: string): void {
  try {
    localStorage.setItem(ADHAN_PREF_STORAGE_KEY, voiceId);
  } catch {
    // ignore storage errors
  }
}

export function resolveActiveAdhanVoice(
  voices: AdhanVoice[],
  preferredId?: string | null
): AdhanVoice {
  const enabledVoices = voices.filter((v) => v.enabled !== false);
  const pool = enabledVoices.length > 0 ? enabledVoices : DEFAULT_ADHAN_VOICES;

  const targetId = preferredId ?? getSelectedAdhanVoiceId();
  if (targetId) {
    const match = pool.find((v) => v.id === targetId);
    if (match) return match;
  }
  const cloudDefault = pool.find((v) => v.isDefault);
  return cloudDefault || pool[0] || DEFAULT_ADHAN_VOICES[0];
}
