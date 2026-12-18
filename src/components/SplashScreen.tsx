import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppMakerConfig, ReciterProfile } from '../types';
import { BrandMark, MakerSignature } from '../brand';
import { ReciterPortrait } from './ReciterPortrait';

export interface SplashScreenProps {
  onDismiss: () => void;
  makerConfig: AppMakerConfig;
  reciterProfile?: ReciterProfile;
  isRepeatVisit?: boolean;
  isPreview?: boolean;
}

type SplashStage =
  | 'dedication'
  | 'dedication_out'
  | 'maker_write'
  | 'maker_hold'
  | 'reciter';

/** Splits an Arabic dua into natural calligraphic phrases keeping punctuation attached */
function splitDedicationPhrases(rawText: string): string[] {
  const cleaned = rawText.trim();
  if (!cleaned) return [];
  const lines = cleaned.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const phrases: string[] = [];
  for (const line of lines) {
    const parts = line
      .split(/(?<=[،,])\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    phrases.push(...parts);
  }
  return phrases;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onDismiss,
  makerConfig,
  reciterProfile,
  isRepeatVisit = false,
  isPreview = false,
}) => {
  const dedicationEnabled =
    makerConfig.dedicationEnabled !== false &&
    Boolean((makerConfig.dedicationText || '').trim());
  const dedicationText = (makerConfig.dedicationText || 'على روح خال القارئ').trim();
  const dedicationSubtext = (makerConfig.dedicationSubtext ?? '').trim();
  const hasDedicationSubtext = dedicationSubtext.length > 0;

  const makerTitle = makerConfig.makerTitle || 'بقلم إسلام رمضان';
  const reciterName = reciterProfile?.name || 'القارئ فريد حسين';
  const reciterSubtitle =
    makerConfig.introCreditSubtext || 'تلاوات خاشعة برواية حفص عن عاصم';

  const dedicationMs = Math.max(1000, makerConfig.dedicationDurationMs ?? 3600);
  const dedicationSubWriteMs = Math.max(
    1200,
    makerConfig.dedicationSubtextDurationMs ?? 6400
  );
  const dedicationSubHoldMs = Math.max(
    400,
    makerConfig.dedicationSubtextHoldMs ?? 1400
  );
  const penWriteMs = Math.max(1000, makerConfig.penWriteDurationMs ?? 4600);
  const makerHoldMs = Math.max(300, makerConfig.makerHoldDurationMs ?? 700);
  const makerSlideMs = Math.max(500, makerConfig.makerSlideDurationMs ?? 1350);
  const reciterMs = Math.max(1800, makerConfig.reciterDurationMs ?? 4400);

  // Keep the slow calligraphic writing richness even on repeat visits
  const speedScale = !isPreview && isRepeatVisit ? 0.85 : 1;

  const scaledDedWriteMs = Math.round(dedicationMs * speedScale);
  const scaledSubWriteMs = hasDedicationSubtext
    ? Math.round(dedicationSubWriteMs * speedScale)
    : 0;
  const scaledSubHoldMs = hasDedicationSubtext
    ? Math.round(dedicationSubHoldMs * speedScale)
    : 750;
  const scaledWriteMs = Math.round(penWriteMs * speedScale);
  const scaledSlideMs = Math.round(makerSlideMs * speedScale);
  const scaledReciterMs = Math.round(reciterMs * speedScale);

  const subtextStartDelayMs = Math.round(scaledDedWriteMs * 0.88) + 220;

  const subtextPhraseTimings = useMemo(() => {
    const phrases = splitDedicationPhrases(dedicationSubtext);
    if (phrases.length === 0) return [];
    const totalChars = phrases.reduce((sum, p) => sum + Math.max(4, p.length), 0);
    let cursor = subtextStartDelayMs;
    return phrases.map((text) => {
      const share = Math.max(4, text.length) / totalChars;
      const durationMs = Math.max(700, Math.round(scaledSubWriteMs * share));
      const item = { text, delayMs: cursor, durationMs };
      cursor += durationMs;
      return item;
    });
  }, [dedicationSubtext, scaledSubWriteMs, subtextStartDelayMs]);

  const totalAct1Ms = hasDedicationSubtext
    ? subtextStartDelayMs +
      (subtextPhraseTimings.length > 0
        ? subtextPhraseTimings[subtextPhraseTimings.length - 1].delayMs +
          subtextPhraseTimings[subtextPhraseTimings.length - 1].durationMs -
          subtextStartDelayMs
        : scaledSubWriteMs) +
      scaledSubHoldMs
    : scaledDedWriteMs + scaledSubHoldMs;

  const [stage, setStage] = useState<SplashStage>(
    dedicationEnabled ? 'dedication' : 'maker_write'
  );
  const [exiting, setExiting] = useState(false);
  const exitedRef = useRef(false);

  const handleExit = useCallback(() => {
    if (exitedRef.current) return;
    exitedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onDismiss();
    }, 420);
  }, [onDismiss]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    if (prefersReduced) {
      if (dedicationEnabled) {
        setStage('dedication');
        schedule(() => setStage('maker_hold'), 1100);
        schedule(() => setStage('reciter'), 1850);
        schedule(handleExit, 2800);
      } else {
        setStage('maker_hold');
        schedule(() => setStage('reciter'), 700);
        schedule(handleExit, 1600);
      }
      return () => timers.forEach(window.clearTimeout);
    }

    let t = 0;
    const dDedFade = 650;
    const dHold = Math.round(makerHoldMs * speedScale);

    if (dedicationEnabled) {
      setStage('dedication');
      // Act 1 lasts for the heading write + sequential dua phrase writes + calm reading hold
      t += totalAct1Ms;
      schedule(() => setStage('dedication_out'), t);
      t += dDedFade;
      schedule(() => setStage('maker_write'), t);
    } else {
      setStage('maker_write');
    }

    // Act 2: continuous slow pen writing across the entire penWriteMs
    t += scaledWriteMs + 160;
    schedule(() => setStage('maker_hold'), t);

    // Brief calm settle before gliding downward
    t += dHold;
    schedule(() => setStage('reciter'), t);

    // Act 3: slide down + portrait bloom + calligraphic reciter name reveal
    t += scaledSlideMs + scaledReciterMs;
    schedule(handleExit, t);

    return () => timers.forEach(window.clearTimeout);
  }, [
    dedicationEnabled,
    totalAct1Ms,
    scaledWriteMs,
    makerHoldMs,
    speedScale,
    scaledSlideMs,
    scaledReciterMs,
    handleExit,
  ]);

  const showDedication = stage === 'dedication' || stage === 'dedication_out';
  const showMaker =
    stage === 'maker_write' || stage === 'maker_hold' || stage === 'reciter';
  const makerAnchoredBottom = stage === 'reciter';
  const showReciter = stage === 'reciter';

  const dedicationVars = {
    '--ink-write-ms': `${Math.max(900, Math.round(scaledDedWriteMs * 0.85))}ms`,
    '--ink-write-delay-ms': '180ms',
    '--rule-draw-ms': `${Math.max(900, Math.round(scaledDedWriteMs * 0.55))}ms`,
    '--rule-draw-delay-ms': '60ms',
  } as React.CSSProperties;

  const reciterVars = {
    '--portrait-bloom-ms': `${Math.max(1100, Math.round(scaledSlideMs * 1.15))}ms`,
    '--portrait-bloom-delay-ms': `${Math.round(scaledSlideMs * 0.25)}ms`,
    '--ink-write-ms': `${Math.max(1400, Math.round(scaledReciterMs * 0.58))}ms`,
    '--ink-write-delay-ms': `${Math.round(scaledSlideMs * 0.48)}ms`,
    '--reveal-ms': '1000ms',
    '--reveal-delay-ms': `${Math.round(scaledSlideMs * 0.78)}ms`,
    '--rule-draw-ms': '1200ms',
    '--rule-draw-delay-ms': `${Math.round(scaledSlideMs * 0.62)}ms`,
  } as React.CSSProperties;

  return (
    <div
      onClick={handleExit}
      className={`fixed inset-0 z-50 bg-[var(--canvas)] text-[var(--ink)] flex flex-col items-center px-6 pt-safe-page pb-safe-page overflow-hidden transition-opacity duration-500 cursor-pointer ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="region"
      aria-label="افتتاحية تطبيق القارئ فريد حسين"
    >
      {/* Top Bar: Bismillah + Skip */}
      <div className="relative z-20 w-full max-w-md flex items-center justify-between gap-3">
        <span className="font-quran text-sm text-[var(--ink-2)] animate-soft-reveal">
          بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleExit();
          }}
          className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--primary)] hover:border-[var(--primary)] transition-colors cursor-pointer"
        >
          {isPreview ? 'إغلاق المعاينة' : 'تخطي'}
        </button>
      </div>

      {/* Act 1: Dedication heading + heartfelt phrase-by-phrase dua written slowly */}
      {showDedication && (
        <div
          style={dedicationVars}
          className={`pointer-events-none fixed inset-0 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-700 ${
            stage === 'dedication' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="max-w-md w-full flex flex-col items-center gap-5">
            <span
              className="h-px w-24 sm:w-28 bg-[var(--gold)] animate-gold-rule"
              aria-hidden="true"
            />
            <p className="font-amiri text-3xl sm:text-4xl font-bold text-[var(--ink)] leading-relaxed px-2 animate-ink-write">
              {dedicationText}
            </p>
            <span
              className="h-px w-20 sm:w-24 bg-[var(--gold)] animate-gold-rule"
              aria-hidden="true"
            />

            {subtextPhraseTimings.length > 0 && (
              <div className="max-w-sm w-full pt-1 flex flex-col items-center gap-1.5">
                {subtextPhraseTimings.map((phrase, idx) => (
                  <p
                    key={`${idx}-${phrase.text}`}
                    style={
                      {
                        '--ink-write-ms': `${phrase.durationMs}ms`,
                        '--ink-write-delay-ms': `${phrase.delayMs}ms`,
                      } as React.CSSProperties
                    }
                    className="font-amiri text-lg sm:text-xl text-[var(--ink-2)] leading-relaxed px-2 animate-ink-write"
                  >
                    {phrase.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Act 3: Wide feathered hero portrait blooming from mist + calligraphic reciter name */}
      {showReciter && (
        <div
          style={reciterVars}
          className="pointer-events-none fixed inset-0 flex flex-col items-center justify-center px-4 pb-24 text-center"
        >
          <div className="flex flex-col items-center max-w-lg w-full">
            <div className="relative w-full h-64 sm:h-72 overflow-hidden animate-portrait-bloom">
              <ReciterPortrait
                src={reciterProfile?.avatarUrl}
                alt={reciterName}
                size="hero"
                fadeToSurface
                fadeTarget="canvas"
                focalPoint={reciterProfile?.portraitFocalPoint || { x: 50, y: 20 }}
                className="w-full h-full"
              />
            </div>

            <div className="-mt-8 relative z-10 flex flex-col items-center space-y-2.5">
              <div className="rounded-md bg-[var(--surface)]/95 p-1 border border-[var(--line)] shadow-[var(--shadow-sm)] animate-soft-reveal">
                <BrandMark size="sm" />
              </div>

              <h1 className="font-amiri text-3xl sm:text-4xl font-bold text-[var(--ink)] leading-snug px-3 animate-ink-write">
                {reciterName}
              </h1>

              <span
                className="h-px w-20 bg-[var(--gold)] animate-gold-rule"
                aria-hidden="true"
              />

              <p className="text-sm text-[var(--ink-2)] font-medium animate-soft-reveal">
                {reciterSubtitle}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Act 2 -> 3: Maker Signature written slowly by pen dead-center, then pulled smoothly DOWN to the bottom */}
      {showMaker && (
        <div
          className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-col items-center px-6 pb-safe-page text-center"
          style={{
            transform: makerAnchoredBottom
              ? 'translateY(0vh) scale(0.76)'
              : 'translateY(-38vh) scale(1)',
            transitionProperty: 'transform, opacity',
            transitionDuration: `${scaledSlideMs}ms`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <MakerSignature
            size="xl"
            animate
            writeDurationMs={scaledWriteMs}
            label={makerTitle}
          />
          <p
            className={`text-xs text-[var(--ink-2)] mt-1.5 transition-opacity duration-700 ${
              makerAnchoredBottom ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {makerConfig.copyrightText}
          </p>
        </div>
      )}
    </div>
  );
};
