import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bookmark,
  BookOpen,
  Check,
  Download,
  Heart,
  Loader2,
  MoreVertical,
  Pause,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getJuzMeta } from 'quran-meta/hafs';
import type { Recitation, SurahMeta } from '../types';
import { getSurahMeta, SURAHS_META } from '../data/quranData';
import { searchQuranAyahs, type QuranAyahSearchResult } from '../services/quranSearch';
import { checkWifiAllowed } from '../services/downloadManager';
import {
  formatArabicClock,
  normalizeArabicForSearch,
  toArabicDigits,
} from '../utils/arabicNumbers';
import { triggerHaptic } from '../platform';
import {
  Button,
  EmptyState,
  IconButton,
  ListGroup,
  ListRow,
  ScreenHeader,
  Segmented,
  Sheet,
  Surface,
} from '../design/ui';
import {
  useDownloadsStore,
  usePlayerStore,
  useUiStore,
  useUserDataStore,
} from '../stores';

interface QuranIndexPageProps {
  onSelectSurah: (surahNumber: number, autoPlay?: boolean, targetRoute?: 'now' | 'read') => void;
  onTogglePlayPause: () => void;
}

type IndexTab = 'surahs' | 'juz' | 'bookmarks' | 'downloads';

const JUZ_START_MAP = Array.from({ length: 30 }, (_, idx) => {
  const juzNum = idx + 1;
  const meta = getJuzMeta(juzNum as Parameters<typeof getJuzMeta>[0]);
  const [surahNumber, ayahNumber] = meta.first;
  return {
    juzNumber: juzNum,
    surahNumber,
    ayahNumber,
    surahName: getSurahMeta(surahNumber).name,
  };
});

function formatBytesArabic(bytes: number, digitsMode: 'arabic' | 'latin'): string {
  if (!bytes || bytes <= 0) return `${toArabicDigits(0, digitsMode)} م.ب`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${toArabicDigits(mb.toFixed(1), digitsMode)} م.ب`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${toArabicDigits(kb, digitsMode)} ك.ب`;
}

export const QuranIndexPage: React.FC<QuranIndexPageProps> = ({
  onSelectSurah,
  onTogglePlayPause,
}) => {
  const navigate = useNavigate();

  const recitations = usePlayerStore((s) => s.recitations);
  const selectedSurahNumber = usePlayerStore((s) => s.selectedSurahNumber);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const setDeepLinkAyah = usePlayerStore((s) => s.setDeepLinkAyah);

  const settings = useUserDataStore((s) => s.settings);
  const favorites = useUserDataStore((s) => s.favorites);
  const bookmarks = useUserDataStore((s) => s.bookmarks);
  const toggleFavorite = useUserDataStore((s) => s.toggleFavorite);
  const removeBookmark = useUserDataStore((s) => s.removeBookmark);

  const downloadedMap = useDownloadsStore((s) => s.downloadedMap);
  const downloadedCount = useDownloadsStore((s) => s.downloadedCount);
  const totalBytes = useDownloadsStore((s) => s.totalBytes);
  const tasks = useDownloadsStore((s) => s.tasks);
  const enqueueDownload = useDownloadsStore((s) => s.enqueueDownload);
  const cancelDownload = useDownloadsStore((s) => s.cancelDownload);
  const removeDownload = useDownloadsStore((s) => s.removeDownload);
  const clearAllDownloads = useDownloadsStore((s) => s.clearAllDownloads);
  const refreshStats = useDownloadsStore((s) => s.refreshStats);

  const showToast = useUiStore((s) => s.showToast);

  const [tab, setTab] = useState<IndexTab>('surahs');
  const [searchQuery, setSearchQuery] = useState('');
  const [ayahHits, setAyahHits] = useState<QuranAyahSearchResult[]>([]);
  const [searchingAyahs, setSearchingAyahs] = useState(false);
  const [actionSurah, setActionSurah] = useState<SurahMeta | null>(null);

  const recitationBySurah = useMemo(() => {
    const map = new Map<number, Recitation>();
    for (const r of recitations) {
      if (r.status === 'draft') continue;
      if (!map.has(r.surahNumber)) {
        map.set(r.surahNumber, r);
      }
    }
    return map;
  }, [recitations]);

  const publishedRecitations = useMemo(
    () => Array.from(recitationBySurah.values()).sort((a, b) => a.surahNumber - b.surahNumber),
    [recitationBySurah]
  );

  // Run Web Worker full-Quran search when query >= 2 chars
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setAyahHits([]);
      setSearchingAyahs(false);
      return;
    }

    let cancelled = false;
    setSearchingAyahs(true);
    const timer = window.setTimeout(() => {
      searchQuranAyahs(q, 18)
        .then((hits) => {
          if (!cancelled) {
            setAyahHits(hits);
            setSearchingAyahs(false);
          }
        })
        .catch(() => {
          if (!cancelled) setSearchingAyahs(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const filteredSurahs = useMemo(() => {
    const q = normalizeArabicForSearch(searchQuery);
    if (!q) return SURAHS_META;
    return SURAHS_META.filter((s) => {
      const nameNorm = normalizeArabicForSearch(s.name);
      const transNorm = s.transliteration.toLowerCase();
      return (
        nameNorm.includes(q) ||
        transNorm.includes(q) ||
        String(s.number) === q
      );
    });
  }, [searchQuery]);

  const handleEnqueueDownload = async (rec: Recitation) => {
    const allowed = await checkWifiAllowed(settings.downloadWifiOnly);
    if (!allowed) {
      showToast('التنزيل مقيّد بشبكة Wi-Fi من الإعدادات', 'warning');
      return;
    }
    enqueueDownload(rec);
    showToast(`أُضيفت سورة ${getSurahMeta(rec.surahNumber).name} إلى قائمة التنزيل`, 'info');
  };

  const handleRemoveCached = async (rec: Recitation) => {
    await removeDownload(rec.id, rec.audioUrl);
    await refreshStats(publishedRecitations.map((r) => r.audioUrl));
    showToast(`تم حذف التلاوة المحلية لسورة ${getSurahMeta(rec.surahNumber).name}`, 'info');
  };

  const activeTasks = useMemo(
    () =>
      Object.values(tasks).filter(
        (t) => t.status === 'queued' || t.status === 'downloading'
      ),
    [tasks]
  );

  const actionRec = actionSurah ? recitationBySurah.get(actionSurah.number) || null : null;
  const actionCached = Boolean(actionRec?.audioUrl && downloadedMap[actionRec.audioUrl]);
  const actionFav = actionSurah ? favorites.includes(actionSurah.number) : false;

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader title="المصحف الشريف" />

      {/* Compact Sticky Controls (~96px total so >= 9 surah rows remain visible at 390x844) */}
      <div className="max-w-4xl w-full mx-auto px-4 pt-2.5 pb-2 space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ink-2)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم السورة، آية، أو ٢:٢٥٥..."
            aria-label="البحث في السور والآيات"
            className="w-full h-10 ps-9 pe-9 rounded-sm bg-[var(--surface)] border border-[var(--line)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-2)] focus:border-[var(--primary)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="absolute end-2 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <Segmented
          value={tab}
          onChange={(val) => {
            triggerHaptic('light', settings.hapticsEnabled);
            setTab(val);
          }}
          ariaLabel="أقسام فهرس المصحف"
          className="w-full"
          options={[
            { value: 'surahs', label: 'السور' },
            { value: 'juz', label: 'الأجزاء' },
            { value: 'bookmarks', label: 'العلامات' },
            { value: 'downloads', label: 'التنزيلات' },
          ]}
        />
      </div>

      <div className="max-w-4xl w-full mx-auto px-4 pb-6 space-y-4">
        {/* Search Ayah Results Banner when searching */}
        {searchQuery.trim().length >= 2 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
              <span>نتائج الآيات في القرآن الكريم</span>
              {searchingAyahs && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            </div>
            {ayahHits.length > 0 && (
              <ListGroup>
                {ayahHits.map((hit) => (
                  <ListRow
                    key={`${hit.surahNumber}:${hit.ayahNumber}`}
                    title={`سورة ${hit.surahName} · الآية ${toArabicDigits(hit.ayahNumber, settings.digitsMode)}`}
                    subtitle={hit.text}
                    onClick={() => {
                      setDeepLinkAyah(hit.ayahNumber);
                      navigate(`/read/${hit.surahNumber}`);
                    }}
                  />
                ))}
              </ListGroup>
            )}
          </div>
        )}

        {/* TAB 1: Surahs List (Virtualized 60px hairline rows -> >= 9 rows visible in 390x844) */}
        {tab === 'surahs' && (
          filteredSurahs.length === 0 ? (
            <EmptyState
              title="لم يُعثر على سورة مطابقة"
              description="جرّب البحث باسم السورة أو جزء من نص الآية الكريمة"
            />
          ) : (
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-md overflow-hidden divide-y divide-[var(--line)]">
              {filteredSurahs.map((s) => {
                const rec = recitationBySurah.get(s.number);
                const isActive = selectedSurahNumber === s.number && isPlaying;
                const isFav = favorites.includes(s.number);
                const isDl = Boolean(rec?.audioUrl && downloadedMap[rec.audioUrl]);
                return (
                  <div
                    key={s.number}
                    className="surah-row-virt h-[60px] px-3 flex items-center justify-between gap-2 hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSurah(s.number, false, 'read')}
                      className="flex-1 min-w-0 h-full flex items-center gap-3 text-start cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-sm bg-[var(--surface-2)] text-xs font-semibold text-[var(--primary)] flex items-center justify-center shrink-0 tabular-nums">
                        {toArabicDigits(s.number, settings.digitsMode)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-amiri text-base font-bold text-[var(--ink)] leading-tight truncate flex items-center gap-1.5">
                          <span>سورة {s.name}</span>
                          {isFav && <Heart className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />}
                          {isDl && <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />}
                        </div>
                        <div className="text-xs text-[var(--ink-2)] leading-tight truncate">
                          {s.revelationType} · {toArabicDigits(s.ayahCount, settings.digitsMode)} آية
                          {rec ? ` · ${formatArabicClock(rec.duration || 0, settings.digitsMode)}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {rec && (
                        <IconButton
                          label={isActive ? `إيقاف سورة ${s.name}` : `تشغيل سورة ${s.name}`}
                          variant={isActive ? 'primary' : 'ghost'}
                          onClick={() => {
                            if (selectedSurahNumber === s.number) {
                              onTogglePlayPause();
                            } else {
                              onSelectSurah(s.number, true, 'read');
                            }
                          }}
                        >
                          {isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </IconButton>
                      )}

                      <IconButton
                        label={`خيارات سورة ${s.name}`}
                        variant="ghost"
                        onClick={() => setActionSurah(s)}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </IconButton>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* TAB 2: Juz (30 parts) */}
        {tab === 'juz' && (
          <ListGroup>
            {JUZ_START_MAP.map((j) => (
              <ListRow
                key={j.juzNumber}
                leading={
                  <span className="w-8 h-8 rounded-sm bg-[var(--primary-tint)] text-[var(--primary)] text-xs font-semibold flex items-center justify-center tabular-nums">
                    {toArabicDigits(j.juzNumber, settings.digitsMode)}
                  </span>
                }
                title={`الجزء ${toArabicDigits(j.juzNumber, settings.digitsMode)}`}
                subtitle={`يبدأ من سورة ${j.surahName} · الآية ${toArabicDigits(j.ayahNumber, settings.digitsMode)}`}
                onClick={() => {
                  setDeepLinkAyah(j.ayahNumber);
                  navigate(`/read/${j.surahNumber}`);
                }}
              />
            ))}
          </ListGroup>
        )}

        {/* TAB 3: Bookmarks */}
        {tab === 'bookmarks' && (
          bookmarks.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="w-7 h-7" />}
              title="لا توجد علامات مرجعية بعد"
              description="انقر على أي آية أثناء قراءة السورة لحفظ علامة مرجعية والعودة إليها"
            />
          ) : (
            <ListGroup>
              {bookmarks.map((b) => {
                const surahName = b.surahName || getSurahMeta(b.surahNumber).name;
                return (
                  <ListRow
                    key={b.id}
                    leading={<Bookmark className="w-4 h-4 text-[var(--gold)]" />}
                    title={`سورة ${surahName} · الآية ${toArabicDigits(b.ayahNumber, settings.digitsMode)}`}
                    subtitle={b.note || 'اضغط للانتقال إلى موضع الآية'}
                    onClick={() => {
                      setDeepLinkAyah(b.ayahNumber);
                      navigate(`/read/${b.surahNumber}`);
                    }}
                    trailing={
                      <IconButton
                        label="حذف العلامة"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeBookmark(b.id);
                          showToast('تمت إزالة العلامة المرجعية', 'info');
                        }}
                      >
                        <Trash2 className="w-4 h-4 text-[var(--danger)]" />
                      </IconButton>
                    }
                  />
                );
              })}
            </ListGroup>
          )
        )}

        {/* TAB 4: Download Manager */}
        {tab === 'downloads' && (
          <div className="space-y-4">
            <Surface padding="md" className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[var(--ink)]">
                  التلاوات المحفوظة دون اتصال
                </div>
                <div className="text-xs text-[var(--ink-2)] mt-0.5">
                  {toArabicDigits(downloadedCount, settings.digitsMode)} تلاوة · المساحة:{' '}
                  {formatBytesArabic(totalBytes, settings.digitsMode)}
                </div>
              </div>
              {downloadedCount > 0 && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    clearAllDownloads();
                    showToast('تم مسح جميع التنزيلات المحلية', 'info');
                  }}
                >
                  حذف الكل
                </Button>
              )}
            </Surface>

            {activeTasks.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[var(--ink-2)]">جاري التنزيل</h3>
                <ListGroup>
                  {activeTasks.map((t) => (
                    <ListRow
                      key={t.recitationId}
                      title={`سورة ${getSurahMeta(t.surahNumber).name}`}
                      subtitle={`${t.status === 'queued' ? 'في الانتظار' : 'جاري التنزيل'} · ${toArabicDigits(t.progressPct, settings.digitsMode)}%`}
                      trailing={
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => cancelDownload(t.recitationId)}
                        >
                          إلغاء
                        </Button>
                      }
                    />
                  ))}
                </ListGroup>
              </div>
            )}

            {publishedRecitations.length === 0 ? (
              <EmptyState
                icon={<Download className="w-7 h-7" />}
                title="لا توجد تلاوات صوتية منشورة بعد"
                description="عند نشر التلاوات الصوتية يمكنك تنزيلها هنا للاستماع دون إنترنت"
              />
            ) : (
              <ListGroup>
                {publishedRecitations.map((rec) => {
                  const meta = getSurahMeta(rec.surahNumber);
                  const isCached = Boolean(downloadedMap[rec.audioUrl]);
                  const activeTask = tasks[rec.id];
                  const isBusy =
                    activeTask?.status === 'downloading' || activeTask?.status === 'queued';
                  return (
                    <ListRow
                      key={rec.id}
                      title={`سورة ${meta.name}`}
                      subtitle={`${rec.rewaya} · ${formatArabicClock(rec.duration || 0, settings.digitsMode)}`}
                      trailing={
                        isBusy ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => cancelDownload(rec.id)}
                          >
                            {toArabicDigits(activeTask.progressPct, settings.digitsMode)}% · إلغاء
                          </Button>
                        ) : isCached ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<Trash2 className="w-4 h-4 text-[var(--danger)]" />}
                            onClick={() => handleRemoveCached(rec)}
                          >
                            حذف
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<Download className="w-4 h-4" />}
                            onClick={() => handleEnqueueDownload(rec)}
                          >
                            تنزيل
                          </Button>
                        )
                      }
                    />
                  );
                })}
              </ListGroup>
            )}
          </div>
        )}
      </div>

      {/* Row Action Sheet */}
      <Sheet
        open={Boolean(actionSurah)}
        onClose={() => setActionSurah(null)}
        title={actionSurah ? `سورة ${actionSurah.name}` : ''}
      >
        {actionSurah && (
          <div className="space-y-2">
            <Button
              variant="primary"
              fullWidth
              icon={<BookOpen className="w-4 h-4" />}
              onClick={() => {
                const n = actionSurah.number;
                setActionSurah(null);
                onSelectSurah(n, false, 'read');
              }}
            >
              قراءة السورة في المصحف
            </Button>

            {actionRec && (
              <Button
                variant="secondary"
                fullWidth
                icon={<Play className="w-4 h-4" />}
                onClick={() => {
                  const n = actionSurah.number;
                  setActionSurah(null);
                  onSelectSurah(n, true, 'now');
                }}
              >
                تشغيل في المشغّل الآن
              </Button>
            )}

            <Button
              variant="secondary"
              fullWidth
              icon={<Heart className="w-4 h-4" />}
              onClick={() => {
                toggleFavorite(actionSurah.number);
                showToast(
                  actionFav ? 'تمت الإزالة من المفضلة' : 'تمت الإضافة إلى المفضلة',
                  'info'
                );
                setActionSurah(null);
              }}
            >
              {actionFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            </Button>

            {actionRec && (
              <Button
                variant="secondary"
                fullWidth
                icon={actionCached ? <Trash2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                onClick={() => {
                  const target = actionRec;
                  setActionSurah(null);
                  if (actionCached) {
                    handleRemoveCached(target);
                  } else {
                    handleEnqueueDownload(target);
                  }
                }}
              >
                {actionCached ? 'حذف التنزيل المحلي' : 'تنزيل للاستماع دون اتصال'}
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
};
