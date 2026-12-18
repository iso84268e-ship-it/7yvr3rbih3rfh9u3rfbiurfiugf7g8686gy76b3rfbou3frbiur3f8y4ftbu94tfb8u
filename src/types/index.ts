export type UserRole = 'owner' | 'reader' | 'listener';

export type AppTab =
  | 'player'
  | 'surahs'
  | 'prayer'
  | 'azkar'
  | 'more'
  | 'masbaha'
  | 'about'
  | 'settings'
  | 'mihrab'
  | 'diwan';

export type SakinaThemeMode = 'system' | 'light' | 'dark' | 'oled' | 'sunset' | 'emerald';

export type LegacyThemeId =
  | 'dawn_manuscript'
  | 'mihrab_night'
  | 'emerald_garden'
  | 'living_horizon';

export type ThemeId = SakinaThemeMode | LegacyThemeId;
export type DigitsMode = 'arabic' | 'latin';
export type RecitationReadingMode = 'flow' | 'pages' | 'ayah' | 'mushaf';

export interface BookmarkItem {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName?: string;
  note?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface HistoryItem {
  surahNumber: number;
  recitationId?: string;
  ayahNumber?: number;
  positionSec: number;
  durationSec: number;
  updatedAt: number;
}

export interface SleepTimerState {
  mode: 'minutes' | 'end_of_surah' | null;
  minutes: number | null;
  endsAtEpochMs: number | null;
  fadeOutSeconds: number;
}

export interface AbLoopState {
  enabled: boolean;
  startSec: number | null;
  endSec: number | null;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  role: UserRole;
  createdAt?: number;
  emailVerified?: boolean;
  providerId?: string;
}

export interface VerseTiming {
  ayahNumber: number;
  startTime: number; // seconds
  endTime: number;   // seconds
}

export interface WordTiming {
  wordIndex: number;
  startMs: number;
  endMs: number;
  confidence?: number;
}

export type TimingSegmentKind = 'istiazah' | 'basmalah' | 'ayah' | 'pause' | 'outro';
export type TimingSource =
  | 'manual'
  | 'whisperx'
  | 'wav2vec2'
  | 'mfa'
  | 'silence_assisted'
  | 'legacy_migrated';

export interface TimingSegment {
  id: string;
  kind: TimingSegmentKind;
  ayahNumber?: number;
  startMs: number;
  endMs: number;
  confidence: number;
  source: TimingSource;
  words?: WordTiming[];
}

export interface RecitationTiming {
  version: 2 | 3;
  recitationId: string;
  surahNumber: number;
  quranVersion: string;
  timingMode: 'word' | 'verse' | 'none';
  source: 'manual' | 'aligned' | 'hybrid' | 'legacy_migrated';
  confidenceAvg: number;
  segments: TimingSegment[];
  updatedAt: number;
  updatedBy?: string;
}

export interface OrphanAssetRecord {
  id: string;
  storagePath: string;
  recitationId: string;
  surahNumber: number;
  reason: 'replaced' | 'deleted';
  actorUid: string;
  createdAt: number;
}

export interface AlignmentJobRecord {
  id: string;
  recitationId: string;
  surahNumber: number;
  status: 'queued' | 'running' | 'completed' | 'failed';
  message?: string;
  createdAt: number;
  updatedAt: number;
  actorUid?: string;
}

export interface Recitation {
  id: string;
  surahNumber: number;
  surahName: string;
  rewaya: string;
  audioUrl: string;
  storagePath?: string;
  format?: 'mp3' | 'm4a' | 'ogg' | 'opus' | 'wav';
  sha256?: string;
  duration: number; // seconds
  durationMs?: number;
  waveformPeaks?: number[];
  status?: 'draft' | 'needs_review' | 'published';
  quranVersion?: string;
  listenCount?: number;
  createdAt?: number;
  updatedAt?: number;
  verseTimings?: VerseTiming[];
  timing?: RecitationTiming;
}

export interface SurahMeta {
  number: number;
  name: string;
  transliteration: string;
  revelationType: 'مكية' | 'مدنية';
  ayahCount: number;
  startPage: number;
  endPage: number;
  startJuz: number;
  endJuz: number;
  hasBasmalahHeader: boolean;
  sajdahAyahs: number[];
}

export interface QuranVerse {
  id: number;
  text: string;
  page: number;
  juz: number;
  hizbQuarter: number;
  sajdah: boolean;
  words: string[];
}

export interface ReciterProfile {
  name: string;
  bio: string;
  avatarUrl: string;
  socialLinks: {
    youtube?: string;
    instagram?: string;
    facebook?: string;
    telegram?: string;
    whatsapp?: string;
    x?: string;
    website?: string;
  };
  portraitFocalPoint?: { x: number; y: number };
}

export type MakerPlatform =
  | 'email'
  | 'telegram'
  | 'whatsapp'
  | 'youtube'
  | 'instagram'
  | 'x'
  | 'facebook'
  | 'github'
  | 'website';

export interface MakerChannel {
  id: string;
  platform: MakerPlatform;
  label: string;
  value: string;
  visible: boolean;
  order: number;
}

export interface AppMakerConfig {
  makerTitle: string;
  makerName: string;
  copyrightText: string;
  introCreditSubtext?: string;
  dedicationEnabled?: boolean;
  dedicationText?: string;
  dedicationSubtext?: string;
  dedicationDurationMs?: number;
  dedicationSubtextDurationMs?: number;
  dedicationSubtextHoldMs?: number;
  penWriteDurationMs?: number;
  makerHoldDurationMs?: number;
  makerSlideDurationMs?: number;
  reciterDurationMs?: number;
  channels: MakerChannel[];
  updatedAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  action: string;
  target: string;
  summary: string;
  timestamp: number;
}

export interface SettingsState {
  version: 2;
  theme: ThemeId;
  fontSizeScale: number;
  readingMode: RecitationReadingMode;
  digitsMode: DigitsMode;
  hapticsEnabled: boolean;
  masbahaSoundEnabled: boolean;
  syncOffsetMs: number;
  tapReactionLatencyMs: number;
  downloadWifiOnly: boolean;
  notifNewRecitations: boolean;
  notifAdhan: boolean;
  notifAzkarMorning: boolean;
  notifAzkarEvening: boolean;
  autoPlayNextSurah: boolean;
  autoScrollToAyah: boolean;
  playbackRate: number;
  volume: number;
  repeatOne: boolean;
  introShortAfterFirst: boolean;
  onboardingCompleted?: boolean;
}

export interface AzkarItem {
  id: string;
  text: string;
  count: number;
  fadl?: string;
}

export interface AzkarCategory {
  id: string;
  title: string;
  icon: string;
  items: AzkarItem[];
}

export type AdhanCategory =
  | 'haramain'
  | 'egypt'
  | 'aqsa'
  | 'gulf'
  | 'maghreb'
  | 'custom';

export interface AdhanVoice {
  id: string;
  name: string;
  muezzin?: string;
  location?: string;
  category: AdhanCategory;
  audioUrl: string;
  storagePath?: string;
  enabled: boolean;
  isDefault?: boolean;
  isBuiltIn?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

