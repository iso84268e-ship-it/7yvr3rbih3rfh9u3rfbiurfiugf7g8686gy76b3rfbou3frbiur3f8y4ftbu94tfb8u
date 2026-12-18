import React, { useRef, useState } from 'react';
import { Check, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { toArabicDigits } from '../utils/arabicNumbers';
import { triggerHaptic } from '../platform';
import {
  Button,
  IconButton,
  ListGroup,
  ListRow,
  ScreenHeader,
  Segmented,
  Sheet,
  Surface,
} from '../design/ui';
import { useUserDataStore } from '../stores';

const TASBEEH_PHRASES = [
  { text: 'سُبْحَانَ اللَّهِ', fadl: 'تُكتب له ألف حسنة أو يُحطّ عنه ألف خطيئة' },
  { text: 'الْحَمْدُ لِلَّهِ', fadl: 'تملأ الميزان يوم القيامة' },
  { text: 'لَا إِلَٰهَ إِلَّا اللَّهُ', fadl: 'أفضل الذكر وكلمة التوحيد الخالصة' },
  { text: 'اللَّهُ أَكْبَرُ', fadl: 'تملآن ما بين السماوات والأرض' },
  { text: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', fadl: 'سبب لمغفرة الذنوب وتفريج الهموم' },
  { text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', fadl: 'كنز من كنوز الجنة' },
  {
    text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ ، سُبْحَانَ اللَّهِ الْعَظِيمِ',
    fadl: 'كلمتان خفيفتان على اللسان ثقيلتان في الميزان',
  },
  { text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', fadl: 'من صلى عليَّ صلاة صلى الله عليه بها عشرًا' },
];

export const TasbeehPage: React.FC = () => {
  const settings = useUserDataStore((s) => s.settings);
  const updateSettings = useUserDataStore((s) => s.updateSettings);

  const [phraseIdx, setPhraseIdx] = useState(0);
  const [count, setCount] = useState(0);
  const [target, setTarget] = useState<'33' | '99' | 'open'>('33');
  const [lifetime, setLifetime] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('fareed_lifetime_tasbeeh') || 0);
    } catch {
      return 0;
    }
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const currentPhrase = TASBEEH_PHRASES[phraseIdx] || TASBEEH_PHRASES[0];
  const numericTarget = target === 'open' ? null : Number(target);
  const reachedTarget = numericTarget !== null && count >= numericTarget;

  const playClick = () => {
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
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.02);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.024);
    } catch {
      // ignore
    }
  };

  const handleTap = () => {
    const next = count + 1;
    const hitTarget = numericTarget !== null && next === numericTarget;
    if (numericTarget !== null && next > numericTarget) {
      setCount(1);
    } else {
      setCount(next);
    }
    const nextTotal = lifetime + 1;
    setLifetime(nextTotal);
    try {
      localStorage.setItem('fareed_lifetime_tasbeeh', String(nextTotal));
    } catch {
      // ignore
    }
    playClick();
    triggerHaptic(hitTarget ? 'heavy' : 'light', settings.hapticsEnabled);
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader
        title="المسبحة الإلكترونية"
        backTo="/more"
        action={
          <>
            <IconButton
              label={settings.masbahaSoundEnabled ? 'كتم الصوت' : 'صوت النقر'}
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
            <IconButton label="تصفير العداد" variant="ghost" onClick={() => setCount(0)}>
              <RotateCcw className="w-5 h-5" />
            </IconButton>
          </>
        }
      />

      <div className="flex-1 max-w-xl w-full mx-auto px-4 py-5 flex flex-col justify-between gap-5 text-center">
        <div className="space-y-3">
          <Segmented
            value={target}
            onChange={(val) => {
              setTarget(val);
              setCount(0);
            }}
            ariaLabel="هدف التسبيح"
            className="w-full"
            options={[
              { value: '33', label: toArabicDigits(33, settings.digitsMode) },
              { value: '99', label: toArabicDigits(99, settings.digitsMode) },
              { value: 'open', label: 'مفتوح' },
            ]}
          />

          <Button variant="secondary" fullWidth onClick={() => setPickerOpen(true)}>
            تغيير صيغة الذكر
          </Button>
        </div>

        {/* Main Tap Area */}
        <Surface
          variant="elevated"
          padding="lg"
          className="flex-1 flex flex-col items-center justify-center gap-6 cursor-pointer select-none"
          onClick={handleTap}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleTap();
            }
          }}
        >
          <p className="font-amiri text-2xl sm:text-3xl font-bold text-[var(--ink)] leading-relaxed">
            {currentPhrase.text}
          </p>

          <div
            className={`w-36 h-36 rounded-full border-2 flex flex-col items-center justify-center gap-1 transition-colors ${
              reachedTarget
                ? 'bg-[var(--success-tint)] border-[var(--success)] text-[var(--success)]'
                : 'bg-[var(--primary-tint)] border-[var(--primary)] text-[var(--primary)]'
            }`}
          >
            <span className="font-amiri text-4xl font-bold tabular-nums">
              {toArabicDigits(count, settings.digitsMode)}
            </span>
            {numericTarget !== null && (
              <span className="text-xs flex items-center gap-1">
                {reachedTarget && <Check className="w-3.5 h-3.5" />}
                من {toArabicDigits(numericTarget, settings.digitsMode)}
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--ink-2)] max-w-sm">{currentPhrase.fadl}</p>
        </Surface>

        <p className="text-xs text-[var(--ink-2)]">
          إجمالي التسبيحات المحفوظة: {toArabicDigits(lifetime, settings.digitsMode)}
        </p>
      </div>

      <Sheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="اختيار صيغة التسبيح"
      >
        <ListGroup>
          {TASBEEH_PHRASES.map((p, idx) => (
            <ListRow
              key={p.text}
              title={p.text}
              subtitle={p.fadl}
              onClick={() => {
                setPhraseIdx(idx);
                setCount(0);
                setPickerOpen(false);
              }}
            />
          ))}
        </ListGroup>
      </Sheet>
    </div>
  );
};
