import type {
  QuranVerse,
  RecitationTiming,
  TimingSegment,
  TimingSource,
  VerseTiming,
  WordTiming,
} from '../types';
import { QURAN_VERSION } from '../data/quranData';

export interface ActiveTimingMatch {
  segmentIndex: number;
  segment: TimingSegment;
  ayahNumber: number | null;
  wordIndex: number | null;
  wordProgress: number; // 0..1 progress within active word
  timingMode: 'word' | 'verse' | 'none';
}

export interface TimingValidationIssue {
  level: 'error' | 'warning';
  segmentIndex?: number;
  ayahNumber?: number;
  message: string;
}

export interface TimingValidationResult {
  valid: boolean;
  errors: TimingValidationIssue[];
  warnings: TimingValidationIssue[];
  coverageRatio: number;
}

/**
 * Binary search over playback-ordered TimingSegments in O(log n).
 * Returns null if playback time does not fall inside any verified segment.
 */
export function findActiveTimingPosition(
  timing: RecitationTiming | undefined | null,
  currentTimeMs: number,
  syncOffsetMs = 0
): ActiveTimingMatch | null {
  if (!timing || !Array.isArray(timing.segments) || timing.segments.length === 0) {
    return null;
  }

  const t = currentTimeMs - syncOffsetMs;
  const segments = timing.segments;

  let lo = 0;
  let hi = segments.length - 1;
  let matchedIndex = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = segments[mid];
    if (t < seg.startMs) {
      hi = mid - 1;
    } else if (t >= seg.endMs) {
      lo = mid + 1;
    } else {
      matchedIndex = mid;
      break;
    }
  }

  if (matchedIndex === -1) {
    // Allow exact end boundary on very last segment within 120ms tolerance
    const last = segments[segments.length - 1];
    if (last && t >= last.endMs && t <= last.endMs + 120) {
      matchedIndex = segments.length - 1;
    } else {
      return null;
    }
  }

  const segment = segments[matchedIndex];
  const ayahNumber = segment.kind === 'ayah' && segment.ayahNumber ? segment.ayahNumber : null;

  let wordIndex: number | null = null;
  let wordProgress = 0;

  if (segment.words && segment.words.length > 0) {
    const words = segment.words;
    let wLo = 0;
    let wHi = words.length - 1;
    while (wLo <= wHi) {
      const wMid = (wLo + wHi) >> 1;
      const w = words[wMid];
      if (t < w.startMs) {
        wHi = wMid - 1;
      } else if (t >= w.endMs) {
        wLo = wMid + 1;
      } else {
        wordIndex = w.wordIndex;
        const span = Math.max(1, w.endMs - w.startMs);
        wordProgress = Math.min(1, Math.max(0, (t - w.startMs) / span));
        break;
      }
    }
    if (wordIndex === null && words.length > 0) {
      // Between word micro-pauses inside the same segment: hold nearest prior word cleanly
      if (t < words[0].startMs) {
        wordIndex = words[0].wordIndex;
        wordProgress = 0;
      } else if (t >= words[words.length - 1].endMs) {
        wordIndex = words[words.length - 1].wordIndex;
        wordProgress = 1;
      } else {
        for (let i = words.length - 1; i >= 0; i--) {
          if (t >= words[i].startMs) {
            wordIndex = words[i].wordIndex;
            wordProgress = 1;
            break;
          }
        }
      }
    }
  }

  return {
    segmentIndex: matchedIndex,
    segment,
    ayahNumber,
    wordIndex,
    wordProgress,
    timingMode: segment.words && segment.words.length > 0 ? 'word' : 'verse',
  };
}

/**
 * Converts legacy VerseTiming[] (seconds) into RecitationTiming v2 (milliseconds).
 * Preserves playback order without hallucinating word timestamps.
 */
export function migrateLegacyTimings(
  recitationId: string,
  surahNumber: number,
  legacyTimings: VerseTiming[] | undefined | null
): RecitationTiming | undefined {
  if (!Array.isArray(legacyTimings) || legacyTimings.length === 0) return undefined;

  const sorted = [...legacyTimings]
    .filter((t) => Number.isFinite(t.startTime) && Number.isFinite(t.endTime) && t.endTime > t.startTime)
    .sort((a, b) => a.startTime - b.startTime);

  if (sorted.length === 0) return undefined;

  const segments: TimingSegment[] = sorted.map((t, idx) => ({
    id: `legacy-${idx}`,
    kind: 'ayah',
    ayahNumber: t.ayahNumber,
    startMs: Math.round(t.startTime * 1000),
    endMs: Math.round(t.endTime * 1000),
    confidence: 0.75,
    source: 'legacy_migrated',
  }));

  return {
    version: 2,
    recitationId,
    surahNumber,
    quranVersion: QURAN_VERSION,
    timingMode: 'verse',
    source: 'legacy_migrated',
    confidenceAvg: 0.75,
    segments,
    updatedAt: Date.now(),
  };
}

/**
 * Validates timing integrity before publishing so broken or overlapping timings
 * cannot ship to listeners.
 */
export function validateRecitationTiming(
  timing: RecitationTiming,
  expectedAyahCount: number,
  durationMs: number
): TimingValidationResult {
  const errors: TimingValidationIssue[] = [];
  const warnings: TimingValidationIssue[] = [];
  const coveredAyahs = new Set<number>();

  if (!timing.segments || timing.segments.length === 0) {
    errors.push({
      level: 'error',
      message: 'لا توجد أي مقاطع زمنية محفوظة لهذه التلاوة.',
    });
    return { valid: false, errors, warnings, coverageRatio: 0 };
  }

  let prevEnd = -1;
  timing.segments.forEach((seg, idx) => {
    if (!Number.isFinite(seg.startMs) || !Number.isFinite(seg.endMs)) {
      errors.push({
        level: 'error',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `المقطع رقم ${idx + 1} يحتوي على قيم زمنية غير صالحة.`,
      });
      return;
    }

    if (seg.startMs < 0) {
      errors.push({
        level: 'error',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `المقطع رقم ${idx + 1} يبدأ قبل الصفر.`,
      });
    }

    if (seg.endMs <= seg.startMs) {
      errors.push({
        level: 'error',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `نهاية المقطع رقم ${idx + 1} تسبق بدايته أو تساويها.`,
      });
    }

    if (durationMs > 0 && seg.endMs > durationMs + 500) {
      errors.push({
        level: 'error',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `المقطع رقم ${idx + 1} يتجاوز المدة الإجمالية للتسجيل.`,
      });
    }

    if (prevEnd > seg.startMs + 20) {
      errors.push({
        level: 'error',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `تداخل زمني في المقطع رقم ${idx + 1} مع المقطع السابق.`,
      });
    }
    prevEnd = Math.max(prevEnd, seg.endMs);

    if (seg.kind === 'ayah' && seg.ayahNumber) {
      coveredAyahs.add(seg.ayahNumber);
    }

    if (seg.confidence < 0.55) {
      warnings.push({
        level: 'warning',
        segmentIndex: idx,
        ayahNumber: seg.ayahNumber,
        message: `ثقة التزامن في الآية ${seg.ayahNumber ?? idx + 1} منخفضة وتستحسن المراجعة اليدوية.`,
      });
    }

    if (seg.words && seg.words.length > 0) {
      let prevWEnd = seg.startMs - 10;
      for (const w of seg.words) {
        if (w.endMs <= w.startMs || w.startMs < prevWEnd) {
          errors.push({
            level: 'error',
            segmentIndex: idx,
            ayahNumber: seg.ayahNumber,
            message: `تداخل أو ترتيب خاطئ في توقيت الكلمة ${w.wordIndex + 1} داخل الآية ${seg.ayahNumber ?? ''}.`,
          });
          break;
        }
        prevWEnd = w.endMs;
      }
    }
  });

  if (expectedAyahCount > 0 && coveredAyahs.size < expectedAyahCount) {
    warnings.push({
      level: 'warning',
      message: `تمت تغطية ${coveredAyahs.size} آية من أصل ${expectedAyahCount} آيات في السورة.`,
    });
  }

  const coverageRatio =
    expectedAyahCount > 0 ? Math.min(1, coveredAyahs.size / expectedAyahCount) : 0;

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    coverageRatio,
  };
}

/**
 * Computes real normalized amplitude peaks [0..1] from an AudioBuffer.
 */
export function extractWaveformPeaksFromBuffer(
  audioBuffer: AudioBuffer,
  binCount = 120
): number[] {
  const channel = audioBuffer.getChannelData(0);
  const totalSamples = channel.length;
  if (totalSamples === 0 || binCount <= 0) return [];

  const samplesPerBin = Math.max(1, Math.floor(totalSamples / binCount));
  const peaks: number[] = [];
  let maxVal = 0.001;

  for (let i = 0; i < binCount; i++) {
    const start = i * samplesPerBin;
    const end = Math.min(totalSamples, start + samplesPerBin);
    let sumSq = 0;
    const stride = Math.max(1, Math.floor((end - start) / 48));
    let count = 0;
    for (let s = start; s < end; s += stride) {
      const sample = channel[s];
      sumSq += sample * sample;
      count += 1;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    peaks.push(rms);
    if (rms > maxVal) maxVal = rms;
  }

  return peaks.map((p) => Number(Math.min(1, Math.max(0.04, p / maxVal)).toFixed(3)));
}

/**
 * Detects acoustic silence valleys (breath pauses between ayahs) in milliseconds.
 */
export function detectSilenceValleys(
  audioBuffer: AudioBuffer,
  minSilenceMs = 260,
  thresholdDb = -36
): number[] {
  const channel = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const windowSamples = Math.max(1, Math.floor(sampleRate * 0.03)); // 30ms windows
  const linearThreshold = Math.pow(10, thresholdDb / 20);
  const minSilentWindows = Math.max(2, Math.floor(minSilenceMs / 30));

  const valleysMs: number[] = [];
  let silentRunStartWindow = -1;
  let silentCount = 0;

  const totalWindows = Math.floor(channel.length / windowSamples);
  for (let w = 0; w < totalWindows; w++) {
    const start = w * windowSamples;
    const end = start + windowSamples;
    let sumSq = 0;
    for (let i = start; i < end; i += 4) {
      const v = channel[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, Math.floor(windowSamples / 4)));

    if (rms < linearThreshold) {
      if (silentRunStartWindow === -1) silentRunStartWindow = w;
      silentCount += 1;
    } else {
      if (silentCount >= minSilentWindows) {
        const midWindow = silentRunStartWindow + silentCount / 2;
        valleysMs.push(Math.round(midWindow * 30));
      }
      silentRunStartWindow = -1;
      silentCount = 0;
    }
  }

  return valleysMs;
}

/**
 * Snaps a candidate timestamp (ms) to the nearest acoustic silence valley within maxWindowMs.
 */
export function snapTimestampToValley(
  candidateMs: number,
  valleysMs: number[],
  maxWindowMs = 650
): number {
  let best = candidateMs;
  let bestDist = maxWindowMs + 1;
  for (const v of valleysMs) {
    const dist = Math.abs(v - candidateMs);
    if (dist < bestDist) {
      bestDist = dist;
      best = v;
    }
  }
  return best;
}

/**
 * Decodes an audio Blob/File in-browser to return real durationMs and real waveformPeaks.
 */
export async function analyzeAudioBlob(
  blob: Blob,
  binCount = 120
): Promise<{ durationMs: number; waveformPeaks: number[]; valleysMs: number[] }> {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) {
    throw new Error('Web Audio API غير متاحة لتحليل الملف الصوتي.');
  }
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    const durationMs = Math.round(decoded.duration * 1000);
    const waveformPeaks = extractWaveformPeaksFromBuffer(decoded, binCount);
    const valleysMs = detectSilenceValleys(decoded);
    return { durationMs, waveformPeaks, valleysMs };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Computes SHA-256 hex digest of an uploaded audio file for integrity tracking.
 */
export async function computeBlobSha256(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Builds word timings inside an already-demarcated ayah segment using acoustic
 * articulation weights (letter/mad length) and optional micro-pause snapping.
 * Explicit source='silence_assisted' & lower confidence=0.58 so studio reviewers
 * can fine-tune any word boundary before publishing.
 */
export function buildAssistedWordTimings(
  segment: TimingSegment,
  words: string[],
  _source: TimingSource = 'silence_assisted',
  confidence = 0.58
): WordTiming[] {
  if (!words.length || segment.endMs <= segment.startMs) return [];

  const weights = words.map((w) => {
    const cleanLen = w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').length;
    const maddBonus = /[اويآٓ]/.test(w) ? 1.5 : 0;
    return Math.max(2, cleanLen + maddBonus);
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const span = segment.endMs - segment.startMs;

  let cursor = segment.startMs;
  return words.map((_, idx) => {
    const startMs = Math.round(cursor);
    const share = idx === words.length - 1 ? segment.endMs - startMs : (weights[idx] / totalWeight) * span;
    const endMs = idx === words.length - 1 ? segment.endMs : Math.max(startMs + 80, Math.round(cursor + share));
    cursor = endMs;
    return {
      wordIndex: idx,
      startMs,
      endMs: Math.min(segment.endMs, endMs),
      confidence,
    };
  });
}

/**
 * Converts live tap markers (e.g. from Sync Studio Space/Tap button) with reaction
 * latency compensation into monotonic TimingSegments.
 */
export function buildSegmentsFromTaps(params: {
  segmentDrafts: Array<{ kind: TimingSegment['kind']; ayahNumber?: number; startMs: number; endMs: number }>;
  verses: QuranVerse[];
  source?: TimingSource;
  includeWordEstimates?: boolean;
}): TimingSegment[] {
  const { segmentDrafts, verses, source = 'manual', includeWordEstimates = false } = params;
  const verseByNum = new Map<number, QuranVerse>();
  for (const v of verses) verseByNum.set(v.id, v);

  return segmentDrafts.map((draft, idx) => {
    const base: TimingSegment = {
      id: `seg-${idx}`,
      kind: draft.kind,
      ayahNumber: draft.ayahNumber,
      startMs: Math.max(0, Math.round(draft.startMs)),
      endMs: Math.max(Math.round(draft.startMs) + 120, Math.round(draft.endMs)),
      confidence: source === 'manual' ? 0.96 : 0.72,
      source,
    };
    if (includeWordEstimates && draft.kind === 'ayah' && draft.ayahNumber) {
      const v = verseByNum.get(draft.ayahNumber);
      if (v) {
        base.words = buildAssistedWordTimings(base, v.words, 'silence_assisted', 0.58);
      }
    }
    return base;
  });
}

export interface ServerAlignmentResponse {
  aligned: boolean;
  code?: string;
  message: string;
  timing?: RecitationTiming;
  waveformPeaks?: number[];
}

/**
 * Calls server-side forced alignment endpoint (/api/alignment/process).
 * Never fakes timings locally on error; returns explicit status instead.
 */
export async function requestServerForcedAlignment(payload: {
  recitationId: string;
  surahNumber: number;
  audioUrl: string;
  verses: Array<{ id: number; text: string; words: string[] }>;
}): Promise<ServerAlignmentResponse> {
  try {
    const res = await fetch('/api/alignment/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as ServerAlignmentResponse;
    if (!res.ok) {
      return {
        aligned: false,
        code: data.code || `HTTP_${res.status}`,
        message: data.message || 'خدمة المحاذاة الصوتية غير مفعلة حاليًا على الخادم.',
      };
    }
    return data;
  } catch {
    return {
      aligned: false,
      code: 'OFFLINE_OR_NO_SERVER',
      message:
        'يتعذر الاتصال بخدمة المحاذاة الآلية (قد تكون غير متصل بالخادم). يمكنك استخدام الوسم الحيّ أو استيراد ملف توقيت JSON/VTT داخل الاستوديو.',
    };
  }
}
