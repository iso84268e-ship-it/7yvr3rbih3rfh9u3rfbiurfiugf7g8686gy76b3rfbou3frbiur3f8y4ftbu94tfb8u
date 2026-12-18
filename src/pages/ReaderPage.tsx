import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pause,
  Play,
  Share2,
} from 'lucide-react';
import type { QuranVerse, RecitationReadingMode } from '../types';
import { BASMALAH_TEXT, getSurahMeta, getSurahVerses } from '../data/quranData';
import { syncEngine } from '../engines';
import { triggerHaptic } from '../platform';
import { toArabicDigits } from '../utils/arabicNumbers';
import {
  Button,
  IconButton,
  ScreenHeader,
  Segmented,
  Sheet,
  Slider,
  Surface,
  Switch,
} from '../design/ui';
import { ShareCardModal, type ShareVerseInput } from '../components/ShareCardModal';
import {
  usePlayerStore,
  useUiStore,
  useUserDataStore,
} from '../stores';

interface ReaderPageProps {
  onSelectSurah: (surahNumber: number, autoPlay?: boolean) => void;
  onTogglePlayPause: () => void;
  onSeekSec: (sec: number) => void;
}

type ReaderMode = 'flow' | 'pages' | 'ayah';

function normalizeReaderMode(mode: RecitationReadingMode): ReaderMode {
  if (mode === 'mushaf' || mode === 'pages') return 'pages';
  if (mode === 'ayah') return 'ayah';
  return 'flow';
}

export const ReaderPage: React.FC<ReaderPageProps> = ({
  onSelectSurah,
  onTogglePlayPause,
  onSeekSec,
}) => {
  const { surah } = useParams();
  const navigate = useNavigate();

  const parsedSurah = Number(surah);
  const surahNumber =
    Number.isInteger(parsedSurah) && parsedSurah >= 1 && parsedSurah <= 114
      ? parsedSurah
      : 1;

  const recitations = usePlayerStore((s) => s.recitations);
  const reciterProfile = usePlayerStore((s) => s.reciterProfile);
  const selectedSurahNumber = usePlayerStore((s) => s.selectedSurahNumber);
  const deepLinkAyah = usePlayerStore((s) => s.deepLinkAyah);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setSelectedSurahNumber = usePlayerStore((s) => s.setSelectedSurahNumber);
  const setDeepLinkAyah = usePlayerStore((s) => s.setDeepLinkAyah);

  const settings = useUserDataStore((s) => s.settings);
  const bookmarks = useUserDataStore((s) => s.bookmarks);
  const updateSettings = useUserDataStore((s) => s.updateSettings);
  const addBookmark = useUserDataStore((s) => s.addBookmark);
  const removeBookmark = useUserDataStore((s) => s.removeBookmark);
  const showToast = useUiStore((s) => s.showToast);

  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [loading, setLoading] = useState(true);
  const [displaySheetOpen, setDisplaySheetOpen] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState<QuranVerse | null>(null);
  const [shareVerse, setShareVerse] = useState<ShareVerseInput | null>(null);
  const [userScrolledAway, setUserScrolledAway] = useState(false);
  const [activeAyah, setActiveAyah] = useState<number | null>(null);

  const containerRef = useRef<HTMLElement | null>(null);

  const surahMeta = useMemo(() => getSurahMeta(surahNumber), [surahNumber]);
  const mode = normalizeReaderMode(settings.readingMode);

  const [activePage, setActivePage] = useState<number>(surahMeta.startPage);
  const [focusedAyahIdx, setFocusedAyahIdx] = useState<number>(0);

  const surahRecitation = useMemo(
    () =>
      recitations.find((r) => r.surahNumber === surahNumber && r.status !== 'draft') ||
      null,
    [recitations, surahNumber]
  );

  const isCurrentPlayingSurah = selectedSurahNumber === surahNumber;
  const hasWordTiming = Boolean(
    isCurrentPlayingSurah && surahRecitation?.timing?.timingMode === 'word'
  );

  const bookmarkedAyahSet = useMemo(() => {
    const set = new Set<number>();
    for (const b of bookmarks) {
      if (b.surahNumber === surahNumber) set.add(b.ayahNumber);
    }
    return set;
  }, [bookmarks, surahNumber]);

  // Keep player store's selectedSurahNumber synced if audio is currently idle
  useEffect(() => {
    if (!isPlaying && selectedSurahNumber !== surahNumber) {
      setSelectedSurahNumber(surahNumber);
    }
  }, [surahNumber, isPlaying, selectedSurahNumber, setSelectedSurahNumber]);

  // Load verified Quran verses for this surah
  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelectedVerse(null);
    getSurahVerses(surahNumber)
      .then((loaded) => {
        if (!active) return;
        setVerses(loaded);
        setLoading(false);
        const targetAyah = deepLinkAyah
          ? loaded.find((v) => v.id === deepLinkAyah)
          : loaded[0];
        if (targetAyah) {
          setActivePage(targetAyah.page);
          setFocusedAyahIdx(Math.max(0, loaded.findIndex((v) => v.id === targetAyah.id)));
        } else {
          setActivePage(surahMeta.startPage);
          setFocusedAyahIdx(0);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [surahNumber, surahMeta.startPage, deepLinkAyah]);

  // Scroll to deep-linked ayah after verses render
  useEffect(() => {
    if (loading || !deepLinkAyah || !containerRef.current) return;
    const targetEl = containerRef.current.querySelector<HTMLElement>(
      `[data-ayah-el="${deepLinkAyah}"]`
    );
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setDeepLinkAyah(null);
    }
  }, [loading, deepLinkAyah, mode, activePage, setDeepLinkAyah]);

  // Attach syncEngine container ONLY when this surah is the active audio surah
  useEffect(() => {
    if (loading || !isCurrentPlayingSurah || !containerRef.current) {
      syncEngine.attachContainer(null);
      return undefined;
    }
    syncEngine.attachContainer(containerRef.current);
    return () => syncEngine.attachContainer(null);
  }, [loading, isCurrentPlayingSurah, mode, activePage, focusedAyahIdx]);

  // Watch active ayah + scroll-away state from syncEngine
  useEffect(() => {
    const unsubAyah = syncEngine.subscribeActiveAyah((ayah) => {
      setActiveAyah(isCurrentPlayingSurah ? ayah : null);
    });
    const unsubAway = syncEngine.subscribeScrollAway(setUserScrolledAway);
    return () => {
      unsubAyah();
      unsubAway();
    };
  }, [isCurrentPlayingSurah]);

  // Auto-advance page or single ayah view when activeAyah moves during playback
  useEffect(() => {
    if (!isCurrentPlayingSurah || !isPlaying || !activeAyah || !settings.autoScrollToAyah) {
      return;
    }
    const foundIdx = verses.findIndex((v) => v.id === activeAyah);
    if (foundIdx === -1) return;
    const v = verses[foundIdx];
    if (mode === 'pages' && v.page !== activePage) {
      setActivePage(v.page);
    } else if (mode === 'ayah' && foundIdx !== focusedAyahIdx) {
      setFocusedAyahIdx(foundIdx);
    }
  }, [
    activeAyah,
    isCurrentPlayingSurah,
    isPlaying,
    settings.autoScrollToAyah,
    verses,
    mode,
    activePage,
    focusedAyahIdx,
  ]);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let p = surahMeta.startPage; p <= surahMeta.endPage; p++) {
      pages.push(p);
    }
    return pages;
  }, [surahMeta.startPage, surahMeta.endPage]);

  const currentPageVerses = useMemo(() => {
    if (mode !== 'pages') return verses;
    return verses.filter((v) => v.page === activePage);
  }, [mode, verses, activePage]);

  const currentSingleVerse = verses[focusedAyahIdx] || verses[0] || null;

  const handleHeaderPlayToggle = () => {
    if (!surahRecitation?.audioUrl) {
      showToast('لا يوجد تسجيل صوتي منشور لهذه السورة حاليًا', 'info');
      return;
    }
    if (isCurrentPlayingSurah) {
      onTogglePlayPause();
    } else {
      onSelectSurah(surahNumber, true);
    }
  };

  const handlePlayFromVerse = (verse: QuranVerse) => {
    if (!surahRecitation?.audioUrl) {
      showToast('لا يتوفر تسجيل صوتي لهذه السورة', 'info');
      return;
    }
    if (!isCurrentPlayingSurah) {
      onSelectSurah(surahNumber, true);
    }
    const segStart = syncEngine.getSegmentStartSec(verse.id);
    if (segStart !== null) {
      onSeekSec(segStart);
      if (!isPlaying) onTogglePlayPause();
      showToast(`تشغيل من الآية ${toArabicDigits(verse.id, settings.digitsMode)}`, 'info');
    } else {
      if (!isPlaying) onTogglePlayPause();
      showToast('لا يتوفر توقيت تفصيلي لهذه السورة — تم تشغيل السورة من البداية', 'info');
    }
    setSelectedVerse(null);
  };

  const handleToggleBookmarkVerse = (verse: QuranVerse) => {
    const existing = bookmarks.find(
      (b) => b.surahNumber === surahNumber && b.ayahNumber === verse.id
    );
    if (existing) {
      removeBookmark(existing.id);
      showToast('تمت إزالة العلامة المرجعية', 'info');
    } else {
      addBookmark({
        surahNumber,
        ayahNumber: verse.id,
        surahName: surahMeta.name,
      });
      showToast(`تم حفظ علامة على الآية ${toArabicDigits(verse.id, settings.digitsMode)}`, 'success');
    }
    triggerHaptic('medium', settings.hapticsEnabled);
    setSelectedVerse(null);
  };

  const handleCopyVerse = async (verse: QuranVerse) => {
    const formatted = `﴿ ${verse.text} ﴾\n[سورة ${surahMeta.name}: ${toArabicDigits(verse.id, settings.digitsMode)}]`;
    try {
      await navigator.clipboard.writeText(formatted);
      showToast('تم نسخ الآية الكريمة', 'success');
    } catch {
      showToast('تعذّر النسخ إلى الحافظة', 'danger');
    }
    setSelectedVerse(null);
  };

  const renderVerseContent = (v: QuranVerse) => {
    // Keep DOM lightweight (< 1500 nodes on Al-Baqarah):
    // Only render individual [data-word-el] spans when word-level timing exists AND
    // either the surah is compact (<= 60 ayahs) or the verse is near the active ayah.
    const shouldRenderWords =
      hasWordTiming &&
      (verses.length <= 60 || Math.abs(v.id - (activeAyah ?? 1)) <= 8);

    if (!shouldRenderWords) {
      return `${v.text} `;
    }
    return v.words.map((word, wIdx) => (
      <React.Fragment key={wIdx}>
        <span data-word-el={`${v.id}-${wIdx}`} className="inline px-0.5">
          {word}
        </span>{' '}
      </React.Fragment>
    ));
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader
        title={`سورة ${surahMeta.name}`}
        backTo="/quran"
        action={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDisplaySheetOpen(true)}
              aria-label="إعدادات العرض والخط"
            >
              Aa
            </Button>
            {surahRecitation?.audioUrl && (
              <IconButton
                label={isCurrentPlayingSurah && isPlaying ? 'إيقاف التلاوة' : 'تشغيل التلاوة'}
                variant="primary"
                onClick={handleHeaderPlayToggle}
              >
                {isCurrentPlayingSurah && isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
              </IconButton>
            )}
          </>
        }
      />

      <div className="max-w-3xl w-full mx-auto px-4 py-4 space-y-4">
        {/* Reading Mode Switcher & Surah Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            value={mode}
            onChange={(next) => updateSettings({ readingMode: next })}
            ariaLabel="نمط عرض المصحف"
            options={[
              { value: 'flow', label: 'متصل' },
              { value: 'pages', label: 'صفحات' },
              { value: 'ayah', label: 'آية' },
            ]}
          />
          <span className="text-xs text-[var(--ink-2)]">
            {surahMeta.revelationType} · {toArabicDigits(surahMeta.ayahCount, settings.digitsMode)}{' '}
            آية · الجزء {toArabicDigits(surahMeta.startJuz, settings.digitsMode)}
          </span>
        </div>

        {/* Pages Navigation Strip in 'pages' mode */}
        {mode === 'pages' && pageNumbers.length > 1 && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[var(--surface)] border border-[var(--line)]">
            <IconButton
              label="الصفحة السابقة"
              variant="ghost"
              disabled={activePage <= surahMeta.startPage}
              onClick={() => setActivePage((p) => Math.max(surahMeta.startPage, p - 1))}
            >
              <ChevronRight className="w-5 h-5" />
            </IconButton>

            <span className="text-sm font-semibold text-[var(--ink)]">
              صفحة {toArabicDigits(activePage, settings.digitsMode)} من{' '}
              {toArabicDigits(surahMeta.endPage, settings.digitsMode)}
            </span>

            <IconButton
              label="الصفحة التالية"
              variant="ghost"
              disabled={activePage >= surahMeta.endPage}
              onClick={() => setActivePage((p) => Math.min(surahMeta.endPage, p + 1))}
            >
              <ChevronLeft className="w-5 h-5" />
            </IconButton>
          </div>
        )}

        {/* Main Quran Text Area */}
        {loading ? (
          <Surface padding="lg" className="text-center py-12 text-sm text-[var(--ink-2)]">
            جاري فتح المصحف الشريف...
          </Surface>
        ) : mode === 'ayah' && currentSingleVerse ? (
          <div className="space-y-4">
            <Surface variant="elevated" padding="lg" className="space-y-6">
              <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
                <span>
                  الآية {toArabicDigits(currentSingleVerse.id, settings.digitsMode)} من{' '}
                  {toArabicDigits(verses.length, settings.digitsMode)}
                </span>
                <span>
                  صفحة {toArabicDigits(currentSingleVerse.page, settings.digitsMode)} · الجزء{' '}
                  {toArabicDigits(currentSingleVerse.juz, settings.digitsMode)}
                </span>
              </div>

              <article
                ref={containerRef}
                className="font-quran text-center leading-[2.3] text-[var(--ink)] py-4"
                style={{ fontSize: `calc(1.6rem * ${settings.fontSizeScale})` }}
              >
                <span data-ayah-el={currentSingleVerse.id} className="px-2 py-1 inline">
                  {renderVerseContent(currentSingleVerse)}
                  <span className="font-amiri text-[0.8em] text-[var(--primary)]">
                    ﴿{toArabicDigits(currentSingleVerse.id, settings.digitsMode)}﴾
                  </span>
                </span>
              </article>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-[var(--line)]">
                {surahRecitation?.audioUrl && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Play className="w-4 h-4" />}
                    onClick={() => handlePlayFromVerse(currentSingleVerse)}
                  >
                    استماع
                  </Button>
                )}
                <Button
                  variant={bookmarkedAyahSet.has(currentSingleVerse.id) ? 'primary' : 'secondary'}
                  size="sm"
                  icon={<Bookmark className="w-4 h-4" />}
                  onClick={() => handleToggleBookmarkVerse(currentSingleVerse)}
                >
                  علامة
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Copy className="w-4 h-4" />}
                  onClick={() => handleCopyVerse(currentSingleVerse)}
                >
                  نسخ
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Share2 className="w-4 h-4" />}
                  onClick={() =>
                    setShareVerse({
                      surahNumber,
                      surahName: surahMeta.name,
                      ayahNumber: currentSingleVerse.id,
                      text: currentSingleVerse.text,
                    })
                  }
                >
                  مشاركة
                </Button>
              </div>
            </Surface>

            <div className="flex items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={focusedAyahIdx <= 0}
                onClick={() => setFocusedAyahIdx((i) => Math.max(0, i - 1))}
              >
                الآية السابقة
              </Button>
              <Button
                variant="secondary"
                disabled={focusedAyahIdx >= verses.length - 1}
                onClick={() => setFocusedAyahIdx((i) => Math.min(verses.length - 1, i + 1))}
              >
                الآية التالية
              </Button>
            </div>
          </div>
        ) : (
          <Surface variant="elevated" padding="md" className="space-y-5">
            {surahMeta.hasBasmalahHeader && (activePage === surahMeta.startPage || mode === 'flow') && (
              <p className="font-quran text-center text-xl text-[var(--primary)] pt-1">
                {BASMALAH_TEXT}
              </p>
            )}

            <article
              ref={containerRef}
              className="font-quran text-justify leading-[2.25] text-[var(--ink)] select-text"
              style={{ fontSize: `calc(1.38rem * ${settings.fontSizeScale})` }}
            >
              {(mode === 'pages' ? currentPageVerses : verses).map((v) => {
                const isMarked = bookmarkedAyahSet.has(v.id);
                return (
                  <span
                    key={v.id}
                    data-ayah-el={v.id}
                    onClick={() => setSelectedVerse(v)}
                    className="inline px-1 cursor-pointer transition-colors duration-150 hover:bg-[var(--surface-2)] rounded-sm"
                  >
                    {renderVerseContent(v)}
                    <span
                      className={`font-amiri text-[0.8em] mx-0.5 ${
                        isMarked ? 'text-[var(--gold)] font-semibold' : 'text-[var(--primary)]'
                      }`}
                    >
                      ﴿{toArabicDigits(v.id, settings.digitsMode)}﴾
                    </span>{' '}
                  </span>
                );
              })}
            </article>
          </Surface>
        )}

        {/* Next / Previous Surah Footer */}
        <div className="flex items-center justify-between gap-3 pt-2 pb-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={surahNumber <= 1}
            onClick={() => navigate(`/read/${Math.max(1, surahNumber - 1)}`)}
          >
            السورة السابقة
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={surahNumber >= 114}
            onClick={() => navigate(`/read/${Math.min(114, surahNumber + 1)}`)}
          >
            السورة التالية
          </Button>
        </div>
      </div>

      {/* Floating Return to Active Ayah Pill-less Button */}
      {userScrolledAway && isCurrentPlayingSurah && isPlaying && (
        <div className="fixed bottom-[calc(var(--bottom-chrome)+var(--miniplayer-height)+1rem)] lg:bottom-[calc(var(--miniplayer-height)+1.25rem)] inset-x-0 flex justify-center pointer-events-none z-20">
          <div className="pointer-events-auto">
            <Button
              variant="primary"
              size="sm"
              className="shadow-[var(--shadow-lg)]"
              onClick={() => syncEngine.scrollToCurrentAyah()}
            >
              العودة للآية الجارية
            </Button>
          </div>
        </div>
      )}

      {/* Single Aa Display Preferences Sheet */}
      <Sheet
        open={displaySheetOpen}
        onClose={() => setDisplaySheetOpen(false)}
        title="إعدادات قراءة المصحف"
      >
        <div className="space-y-5">
          <Surface variant="inset" padding="md" className="text-center">
            <p
              className="font-quran text-[var(--ink)] leading-[2.2]"
              style={{ fontSize: `calc(1.38rem * ${settings.fontSizeScale})` }}
            >
              {BASMALAH_TEXT}
            </p>
          </Surface>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
              <span>حجم الخط القرآني</span>
              <span className="tabular-nums font-semibold text-[var(--primary)]">
                {toArabicDigits(Math.round(settings.fontSizeScale * 100), settings.digitsMode)}%
              </span>
            </div>
            <Slider
              min={0.85}
              max={1.8}
              step={0.05}
              value={settings.fontSizeScale}
              ariaLabel="حجم الخط القرآني"
              onChange={(val) => updateSettings({ fontSizeScale: val })}
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs text-[var(--ink-2)]">شكل الأرقام</span>
            <Segmented
              value={settings.digitsMode}
              onChange={(val) => updateSettings({ digitsMode: val })}
              ariaLabel="شكل الأرقام"
              className="w-full"
              options={[
                { value: 'arabic', label: 'أرقام عربية (١٢٣)' },
                { value: 'latin', label: 'أرقام لاتينية (123)' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--line)]">
            <div className="min-w-0">
              <div className="text-sm font-medium text-[var(--ink)]">
                التمرير التلقائي للآية الجارية
              </div>
              <div className="text-xs text-[var(--ink-2)]">
                ينتقل العرض مع تقدم التلاوة الصوتية
              </div>
            </div>
            <Switch
              checked={settings.autoScrollToAyah}
              onChange={(checked) => updateSettings({ autoScrollToAyah: checked })}
              ariaLabel="التمرير التلقائي للآية الجارية"
            />
          </div>
        </div>
      </Sheet>

      {/* Tap-Ayah Action Sheet */}
      <Sheet
        open={Boolean(selectedVerse)}
        onClose={() => setSelectedVerse(null)}
        title={
          selectedVerse
            ? `سورة ${surahMeta.name} · الآية ${toArabicDigits(selectedVerse.id, settings.digitsMode)}`
            : ''
        }
      >
        {selectedVerse && (
          <div className="space-y-4">
            <Surface variant="inset" padding="md">
              <p className="font-quran text-lg leading-[2.1] text-[var(--ink)] text-center">
                ﴿ {selectedVerse.text} ﴾
              </p>
              <p className="text-xs text-[var(--ink-2)] text-center mt-2">
                صفحة {toArabicDigits(selectedVerse.page, settings.digitsMode)} · الجزء{' '}
                {toArabicDigits(selectedVerse.juz, settings.digitsMode)}
              </p>
            </Surface>

            <div className="grid grid-cols-1 gap-2">
              {surahRecitation?.audioUrl && (
                <Button
                  variant="primary"
                  fullWidth
                  icon={<Play className="w-4 h-4" />}
                  onClick={() => handlePlayFromVerse(selectedVerse)}
                >
                  تشغيل التلاوة من هذه الآية
                </Button>
              )}

              <Button
                variant="secondary"
                fullWidth
                icon={<Bookmark className="w-4 h-4" />}
                onClick={() => handleToggleBookmarkVerse(selectedVerse)}
              >
                {bookmarkedAyahSet.has(selectedVerse.id)
                  ? 'إزالة العلامة المرجعية'
                  : 'حفظ علامة مرجعية'}
              </Button>

              <Button
                variant="secondary"
                fullWidth
                icon={<Copy className="w-4 h-4" />}
                onClick={() => handleCopyVerse(selectedVerse)}
              >
                نسخ الآية الكريمة
              </Button>

              <Button
                variant="secondary"
                fullWidth
                icon={<Share2 className="w-4 h-4" />}
                onClick={() => {
                  const target = selectedVerse;
                  setSelectedVerse(null);
                  setShareVerse({
                    surahNumber,
                    surahName: surahMeta.name,
                    ayahNumber: target.id,
                    text: target.text,
                  });
                }}
              >
                مشاركة بطاقة الآية
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      {shareVerse && (
        <ShareCardModal
          verse={shareVerse}
          reciterName={reciterProfile.name}
          rewaya={surahRecitation?.rewaya}
          onClose={() => setShareVerse(null)}
        />
      )}
    </div>
  );
};
