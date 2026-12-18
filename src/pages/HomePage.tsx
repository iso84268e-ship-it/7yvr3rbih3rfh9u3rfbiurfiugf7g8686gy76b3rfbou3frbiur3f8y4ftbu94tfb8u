import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  BookOpen,
  ChevronLeft,
  Clock,
  Compass,
  Headphones,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type { Recitation } from '../types';
import { getSurahMeta, SURAHS_META } from '../data/quranData';
import { getResolvedPrayerTimesFromPrefs } from '../services/prayerTimes';
import { formatArabicClock, toArabicDigits } from '../utils/arabicNumbers';
import {
  Button,
  ListGroup,
  ListRow,
  Surface,
} from '../design/ui';
import { ReciterPortrait } from '../components/ReciterPortrait';
import { usePlayerStore, useUserDataStore } from '../stores';

interface HomePageProps {
  onSelectSurah: (surahNumber: number, autoPlay?: boolean, targetRoute?: 'now' | 'read') => void;
  onTogglePlayPause: () => void;
}

function getArabicGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 12) return 'صباح الطمأنينة';
  if (hour >= 12 && hour < 17) return 'طاب يومك بالقرآن';
  if (hour >= 17 && hour < 21) return 'مساء السكينة';
  return 'ليلة عامرة بالذكر';
}

export const HomePage: React.FC<HomePageProps> = ({
  onSelectSurah,
  onTogglePlayPause,
}) => {
  const navigate = useNavigate();

  const recitations = usePlayerStore((s) => s.recitations);
  const reciterProfile = usePlayerStore((s) => s.reciterProfile);
  const selectedSurahNumber = usePlayerStore((s) => s.selectedSurahNumber);
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  const settings = useUserDataStore((s) => s.settings);
  const history = useUserDataStore((s) => s.history);

  const publishedRecitations = useMemo(
    () => recitations.filter((r) => r.status !== 'draft' && r.audioUrl),
    [recitations]
  );

  const { prefs, prayerTimes } = useMemo(
    () => getResolvedPrayerTimesFromPrefs(settings.digitsMode),
    [settings.digitsMode]
  );

  // Determine Continue target: last history entry -> active recitation -> first published -> Al-Fatihah
  const heroTarget = useMemo(() => {
    const latestHistory = history[0];
    if (latestHistory) {
      const rec =
        publishedRecitations.find((r) => r.surahNumber === latestHistory.surahNumber) || null;
      const meta = getSurahMeta(latestHistory.surahNumber);
      const pct =
        latestHistory.durationSec > 0
          ? Math.min(100, Math.round((latestHistory.positionSec / latestHistory.durationSec) * 100))
          : 0;
      return {
        surahNumber: latestHistory.surahNumber,
        surahName: meta.name,
        recitation: rec,
        positionSec: latestHistory.positionSec,
        durationSec: latestHistory.durationSec,
        progressPct: pct,
        isHistory: true,
      };
    }
    const fallbackRec =
      publishedRecitations.find((r) => r.surahNumber === selectedSurahNumber) ||
      publishedRecitations[0] ||
      null;
    const surahNum = fallbackRec?.surahNumber || selectedSurahNumber || 1;
    const meta = getSurahMeta(surahNum);
    return {
      surahNumber: surahNum,
      surahName: meta.name,
      recitation: fallbackRec,
      positionSec: 0,
      durationSec: fallbackRec?.duration || 0,
      progressPct: 0,
      isHistory: false,
    };
  }, [history, publishedRecitations, selectedSurahNumber]);

  const featuredRecitations: Recitation[] = useMemo(() => {
    const sorted = [...publishedRecitations].sort(
      (a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
    );
    return sorted.slice(0, 4);
  }, [publishedRecitations]);

  const isHeroPlaying = isPlaying && selectedSurahNumber === heroTarget.surahNumber;

  const handleHeroPlay = () => {
    if (!heroTarget.recitation) {
      navigate(`/read/${heroTarget.surahNumber}`);
      return;
    }
    if (selectedSurahNumber === heroTarget.surahNumber) {
      onTogglePlayPause();
    } else {
      onSelectSurah(heroTarget.surahNumber, true, 'now');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-safe-page pb-8 space-y-6">
      {/* Greeting + Next Prayer Summary */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--primary)]">{getArabicGreeting()}</p>
          <h1 className="font-amiri text-2xl sm:text-3xl font-bold text-[var(--ink)] mt-0.5 truncate">
            {reciterProfile.name || 'القارئ فريد حسين'}
          </h1>
        </div>

        <Link
          to="/prayer"
          className="shrink-0 min-h-[44px] px-3 py-2 rounded-md bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--primary)] flex items-center gap-2 text-start transition-colors"
        >
          <Clock className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span className="leading-tight">
            <span className="block text-xs font-semibold text-[var(--ink)]">
              {prayerTimes.nextPrayer} · {prayerTimes.nextPrayerTime}
            </span>
            <span className="block text-xs text-[var(--ink-2)]">
              {prefs.cityName} · بعد {prayerTimes.timeRemaining}
            </span>
          </span>
        </Link>
      </header>

      {/* Hero: Wide feathered reciter portrait seamlessly dissolving into the card */}
      <Surface variant="elevated" padding="none" className="overflow-hidden">
        <div className="relative h-56 sm:h-64 w-full bg-[var(--surface)]">
          <ReciterPortrait
            src={reciterProfile.avatarUrl}
            alt={reciterProfile.name || 'القارئ فريد حسين'}
            size="hero"
            fadeToSurface
            fadeTarget="surface"
            focalPoint={reciterProfile.portraitFocalPoint || { x: 50, y: 20 }}
            className="w-full h-full"
          />

          <div className="absolute top-3 start-3 z-10 text-xs font-semibold text-[var(--ink)] bg-[var(--glass)] backdrop-blur-sm border border-[var(--line)] px-3 py-1 rounded-full">
            {heroTarget.isHistory ? 'متابعة الاستماع' : 'المصحف المرتّل · حفص عن عاصم'}
          </div>

          <div className="absolute bottom-3 inset-x-4 z-10 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--gold)] truncate">
                {reciterProfile.name || 'القارئ فريد حسين'}
              </p>
              <h2 className="font-amiri text-2xl sm:text-3xl font-bold text-[var(--ink)] leading-snug truncate">
                سورة {heroTarget.surahName}
              </h2>
            </div>

            <div className="shrink-0 text-end text-xs text-[var(--ink-2)] leading-snug">
              <span className="block font-medium text-[var(--ink)]">
                {SURAHS_META[heroTarget.surahNumber - 1]?.revelationType || 'مكية'}
              </span>
              <span className="block tabular-nums">
                {heroTarget.recitation
                  ? formatArabicClock(heroTarget.durationSec, settings.digitsMode)
                  : `${toArabicDigits(SURAHS_META[heroTarget.surahNumber - 1]?.ayahCount || 7, settings.digitsMode)} آيات`}
              </span>
            </div>
          </div>
        </div>

        <div className="px-4 pb-4 pt-2 space-y-3">
          {heroTarget.progressPct > 0 && (
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-[var(--primary)] rounded-full"
                  style={{ width: `${heroTarget.progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[var(--ink-2)] tabular-nums">
                <span>{formatArabicClock(heroTarget.positionSec, settings.digitsMode)}</span>
                <span>{formatArabicClock(heroTarget.durationSec, settings.digitsMode)}</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <Button
              variant="primary"
              className="flex-1"
              icon={
                heroTarget.recitation ? (
                  isHeroPlaying ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )
                ) : (
                  <BookOpen className="w-4 h-4" />
                )
              }
              onClick={handleHeroPlay}
            >
              {heroTarget.recitation
                ? isHeroPlaying
                  ? 'إيقاف التلاوة'
                  : heroTarget.isHistory
                  ? 'متابعة التلاوة'
                  : 'استماع الآن'
                : 'فتح السورة'}
            </Button>

            <Button
              variant="secondary"
              icon={<BookOpen className="w-4 h-4" />}
              onClick={() => navigate(`/read/${heroTarget.surahNumber}`)}
            >
              المصحف
            </Button>
          </div>
        </div>
      </Surface>

      {/* Quick Actions (3 concise tiles to preserve low fold density) */}
      <div className="grid grid-cols-3 gap-2.5">
        <Link
          to="/quran"
          className="min-h-[72px] p-3 rounded-md bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--primary)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
        >
          <BookOpen className="w-5 h-5 text-[var(--primary)]" />
          <span className="text-xs font-semibold text-[var(--ink)]">فهرس المصحف</span>
        </Link>

        <Link
          to="/azkar"
          className="min-h-[72px] p-3 rounded-md bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--primary)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
        >
          <Compass className="w-5 h-5 text-[var(--primary)]" />
          <span className="text-xs font-semibold text-[var(--ink)]">الأذكار اليومية</span>
        </Link>

        <Link
          to="/tasbeeh"
          className="min-h-[72px] p-3 rounded-md bg-[var(--surface)] border border-[var(--line)] hover:border-[var(--primary)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
        >
          <Sparkles className="w-5 h-5 text-[var(--primary)]" />
          <span className="text-xs font-semibold text-[var(--ink)]">المسبحة</span>
        </Link>
      </div>

      {/* Published Recitations Section */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-amiri text-xl font-bold text-[var(--ink)]">
            التلاوات المنشورة
          </h2>
          <Link
            to="/quran"
            className="text-xs font-semibold text-[var(--primary)] flex items-center gap-0.5 py-1"
          >
            <span>كل السور</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {featuredRecitations.length > 0 ? (
          <ListGroup>
            {featuredRecitations.map((rec) => {
              const meta = getSurahMeta(rec.surahNumber);
              const active = selectedSurahNumber === rec.surahNumber && isPlaying;
              return (
                <ListRow
                  key={rec.id}
                  leading={
                    <span className="w-9 h-9 rounded-sm bg-[var(--primary-tint)] text-[var(--primary)] flex items-center justify-center text-xs font-semibold tabular-nums">
                      {toArabicDigits(rec.surahNumber, settings.digitsMode)}
                    </span>
                  }
                  title={`سورة ${meta.name}`}
                  subtitle={`${rec.rewaya} · ${formatArabicClock(rec.duration || 0, settings.digitsMode)}`}
                  trailing={
                    <span className="text-xs font-semibold text-[var(--primary)] flex items-center gap-1">
                      {active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </span>
                  }
                  onClick={() => {
                    if (selectedSurahNumber === rec.surahNumber) {
                      onTogglePlayPause();
                    } else {
                      onSelectSurah(rec.surahNumber, true, 'now');
                    }
                  }}
                />
              );
            })}
          </ListGroup>
        ) : (
          <Surface padding="md" className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Headphones className="w-5 h-5 text-[var(--primary)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--ink)]">
                  المصحف الشريف متاح كاملًا دون اتصال
                </p>
                <p className="text-xs text-[var(--ink-2)]">
                  تصفّح السور الـ ١١٤، احفظ العلامات، ورتّل وردك اليومي
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate('/quran')}>
              المصحف
            </Button>
          </Surface>
        )}
      </section>
    </div>
  );
};
