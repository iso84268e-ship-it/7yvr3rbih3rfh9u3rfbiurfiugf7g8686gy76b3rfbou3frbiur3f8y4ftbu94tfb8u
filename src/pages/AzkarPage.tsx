import React, { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AUTHENTIC_AZKAR_LIST,
  AZKAR_CATEGORIES_LIST,
  type AuthenticDhikr,
} from '../data/azkarDatabase';
import {
  filterAzkar,
  getAzkarFavorites,
  getDailyProgress,
  saveDailyProgress,
  toggleAzkarFavorite,
  type DailyProgressState,
} from '../data/azkarService';
import { toArabicDigits } from '../utils/arabicNumbers';
import { triggerHaptic } from '../platform';
import {
  Button,
  EmptyState,
  IconButton,
  ListGroup,
  ListRow,
  ScreenHeader,
  Segmented,
  Surface,
} from '../design/ui';
import { useUiStore, useUserDataStore } from '../stores';

export const AzkarPage: React.FC = () => {
  const { categoryId } = useParams();
  const navigate = useNavigate();

  const settings = useUserDataStore((s) => s.settings);
  const updateSettings = useUserDataStore((s) => s.updateSettings);
  const showToast = useUiStore((s) => s.showToast);

  const [tab, setTab] = useState<'categories' | 'favorites'>('categories');
  const [searchQuery, setSearchQuery] = useState('');
  const [progress, setProgress] = useState<DailyProgressState>(() => getDailyProgress());
  const [favorites, setFavorites] = useState<string[]>(() => getAzkarFavorites());
  const [cardIdx, setCardIdx] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playGentleTap = () => {
    if (!settings.masbahaSoundEnabled) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.02);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.024);
    } catch {
      // ignore
    }
  };

  // Category Index Stats
  const categoryStats = useMemo(() => {
    return AZKAR_CATEGORIES_LIST.map((cat) => {
      const items = AUTHENTIC_AZKAR_LIST.filter((a) => a.categoryId === cat.id);
      const done = items.filter((a) => (progress.counts[a.id] || 0) >= a.count).length;
      return { cat, total: items.length, done };
    });
  }, [progress]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return categoryStats;
    return categoryStats.filter(
      (c) => c.cat.name.includes(q) || c.cat.description.includes(q)
    );
  }, [categoryStats, searchQuery]);

  const favoriteItems = useMemo(() => {
    return filterAzkar(null, searchQuery, true, 'default', progress.counts);
  }, [searchQuery, progress.counts]);

  // Session items when :categoryId is selected
  const sessionItems: AuthenticDhikr[] = useMemo(() => {
    if (!categoryId) return [];
    if (categoryId === 'favorites') {
      return filterAzkar(null, '', true, 'default', progress.counts);
    }
    return filterAzkar(categoryId, '', false, 'default', progress.counts);
  }, [categoryId, progress.counts]);

  const activeCategoryMeta = useMemo(
    () => AZKAR_CATEGORIES_LIST.find((c) => c.id === categoryId) || null,
    [categoryId]
  );

  // Render Fullscreen Session View when inside /azkar/:categoryId
  if (categoryId) {
    const safeIdx = Math.min(cardIdx, Math.max(0, sessionItems.length - 1));
    const current = sessionItems[safeIdx];

    if (!current) {
      return (
        <div className="min-h-dvh flex flex-col">
          <ScreenHeader title="الأذكار" backTo="/azkar" />
          <div className="p-6">
            <EmptyState
              title="لا توجد أذكار في هذا القسم"
              actionLabel="العودة للأقسام"
              onAction={() => navigate('/azkar')}
            />
          </div>
        </div>
      );
    }

    const doneCount = progress.counts[current.id] || 0;
    const isCompleted = doneCount >= current.count;
    const isFav = favorites.includes(current.id);
    const pct = Math.min(100, Math.round((doneCount / Math.max(1, current.count)) * 100));

    const handleCountTap = () => {
      if (isCompleted) return;
      const nextCount = doneCount + 1;
      const nextCounts = { ...progress.counts, [current.id]: nextCount };
      const completedSet = new Set(progress.completedIds);
      if (nextCount >= current.count) {
        completedSet.add(current.id);
      }
      const nextState: DailyProgressState = {
        ...progress,
        counts: nextCounts,
        completedIds: Array.from(completedSet),
      };
      setProgress(nextState);
      saveDailyProgress(nextState);

      playGentleTap();
      triggerHaptic(nextCount >= current.count ? 'heavy' : 'light', settings.hapticsEnabled);

      if (nextCount >= current.count && safeIdx < sessionItems.length - 1) {
        window.setTimeout(() => {
          setCardIdx((i) => Math.min(sessionItems.length - 1, i + 1));
        }, 280);
      }
    };

    const handleResetOne = () => {
      const nextCounts = { ...progress.counts, [current.id]: 0 };
      const nextState: DailyProgressState = {
        ...progress,
        counts: nextCounts,
        completedIds: progress.completedIds.filter((id) => id !== current.id),
      };
      setProgress(nextState);
      saveDailyProgress(nextState);
    };

    return (
      <div className="min-h-dvh flex flex-col">
        <ScreenHeader
          title={activeCategoryMeta?.name || 'الأذكار المفضلة'}
          backTo="/azkar"
          action={
            <IconButton
              label={settings.masbahaSoundEnabled ? 'كتم صوت النقر' : 'تفعيل صوت النقر'}
              variant="ghost"
              onClick={() =>
                updateSettings({ masbahaSoundEnabled: !settings.masbahaSoundEnabled })
              }
            >
              {settings.masbahaSoundEnabled ? (
                <Volume2 className="w-5 h-5 text-[var(--primary)]" />
              ) : (
                <VolumeX className="w-5 h-5 text-[var(--ink-2)]" />
              )}
            </IconButton>
          }
        />

        <div className="flex-1 max-w-2xl w-full mx-auto px-4 py-4 flex flex-col justify-between gap-4">
          {/* Progress header */}
          <div className="flex items-center justify-between text-xs text-[var(--ink-2)]">
            <span>
              الذكر {toArabicDigits(safeIdx + 1, settings.digitsMode)} من{' '}
              {toArabicDigits(sessionItems.length, settings.digitsMode)}
            </span>
            <span className="font-semibold text-[var(--primary)]">{current.grade}</span>
          </div>

          {/* Distraction-free Tap Card */}
          <Surface
            variant="elevated"
            padding="lg"
            className="flex-1 flex flex-col justify-between gap-5 cursor-pointer select-none"
            onClick={handleCountTap}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-amiri text-lg font-bold text-[var(--primary)]">
                {current.title}
              </h2>
              <div
                className="flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                <IconButton
                  label="حفظ في المفضلة"
                  variant="ghost"
                  onClick={() => setFavorites(toggleAzkarFavorite(current.id))}
                >
                  <Bookmark
                    className={`w-4 h-4 ${isFav ? 'text-[var(--gold)]' : 'text-[var(--ink-2)]'}`}
                  />
                </IconButton>
                <IconButton
                  label="نسخ الذكر"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(current.text);
                      showToast('تم نسخ الذكر', 'success');
                    } catch {
                      // ignore
                    }
                  }}
                >
                  <Copy className="w-4 h-4 text-[var(--ink-2)]" />
                </IconButton>
                <IconButton label="تصفير العداد" variant="ghost" onClick={handleResetOne}>
                  <RotateCcw className="w-4 h-4 text-[var(--ink-2)]" />
                </IconButton>
              </div>
            </div>

            <p className="font-amiri text-xl sm:text-2xl leading-[2.05] text-[var(--ink)] text-center py-2">
              {current.text}
            </p>

            <div className="space-y-3">
              {current.fadl && (
                <p className="text-xs text-[var(--ink-2)] text-center leading-relaxed">
                  {current.fadl} · <span className="text-[var(--ink-2)]">{current.source}</span>
                </p>
              )}

              <div className="h-1.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-[var(--primary)] transition-[width] duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex items-center justify-center">
                <span
                  className={`min-h-[48px] px-6 rounded-full flex items-center justify-center gap-2 text-sm font-semibold tabular-nums ${
                    isCompleted
                      ? 'bg-[var(--success-tint)] text-[var(--success)]'
                      : 'bg-[var(--primary)] text-[var(--on-primary)]'
                  }`}
                >
                  {isCompleted && <Check className="w-4 h-4" />}
                  {toArabicDigits(doneCount, settings.digitsMode)} /{' '}
                  {toArabicDigits(current.count, settings.digitsMode)}
                </span>
              </div>
            </div>
          </Surface>

          {/* Navigation Row */}
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={safeIdx <= 0}
              icon={<ChevronRight className="w-4 h-4" />}
              onClick={() => setCardIdx((i) => Math.max(0, i - 1))}
            >
              السابق
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={safeIdx >= sessionItems.length - 1}
              icon={<ChevronLeft className="w-4 h-4" />}
              onClick={() => setCardIdx((i) => Math.min(sessionItems.length - 1, i + 1))}
            >
              التالي
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Category Index View (/azkar)
  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader
        title="حصن المسلم والأذكار"
        action={
          <Button
            variant="secondary"
            size="sm"
            icon={<Sparkles className="w-4 h-4" />}
            onClick={() => navigate('/tasbeeh')}
          >
            المسبحة
          </Button>
        }
      />

      <div className="max-w-3xl w-full mx-auto px-4 py-4 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ink-2)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث في أبواب الأذكار..."
            aria-label="البحث في الأذكار"
            className="w-full h-10 ps-9 pe-3 rounded-sm bg-[var(--surface)] border border-[var(--line)] text-sm text-[var(--ink)]"
          />
        </div>

        <Segmented
          value={tab}
          onChange={setTab}
          ariaLabel="تصفية الأذكار"
          className="w-full"
          options={[
            { value: 'categories', label: 'الأبواب (٣٨)' },
            { value: 'favorites', label: `المفضلة (${toArabicDigits(favorites.length, settings.digitsMode)})` },
          ]}
        />

        {tab === 'categories' ? (
          <ListGroup>
            {filteredCategories.map(({ cat, total, done }) => (
              <ListRow
                key={cat.id}
                title={cat.name}
                subtitle={`${cat.description} · ${toArabicDigits(done, settings.digitsMode)}/${toArabicDigits(total, settings.digitsMode)}`}
                onClick={() => {
                  setCardIdx(0);
                  navigate(`/azkar/${cat.id}`);
                }}
              />
            ))}
          </ListGroup>
        ) : favoriteItems.length === 0 ? (
          <EmptyState
            icon={<Bookmark className="w-7 h-7" />}
            title="لا توجد أذكار مفضلة"
            description="اضغط على أيقونة العلامة أثناء قراءة الأذكار لإضافتها هنا"
          />
        ) : (
          <ListGroup>
            {favoriteItems.map((item) => (
              <ListRow
                key={item.id}
                title={item.title}
                subtitle={item.text}
                onClick={() => {
                  setCardIdx(0);
                  navigate(`/azkar/favorites`);
                }}
              />
            ))}
          </ListGroup>
        )}
      </div>
    </div>
  );
};
