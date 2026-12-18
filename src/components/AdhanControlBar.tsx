import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Bell,
  Clock,
  Loader2,
  Pause,
  Play,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { adhanEngine, type AdhanPlaybackState } from '../services/adhanEngine';
import { scheduleSnoozedAdhanNotification } from '../services/notificationPlanner';
import { resolveActiveAdhanVoice } from '../data/adhanVoices';
import { Button, IconButton } from '../design/ui';
import { usePlayerStore, useUiStore } from '../stores';

export const AdhanControlBar: React.FC = () => {
  const navigate = useNavigate();
  const adhanVoices = usePlayerStore((s) => s.adhanVoices);
  const setSelectedAdhanVoiceId = usePlayerStore((s) => s.setSelectedAdhanVoiceId);
  const showToast = useUiStore((s) => s.showToast);

  const [state, setState] = useState<AdhanPlaybackState>(() => adhanEngine.getState());
  const [snoozing, setSnoozing] = useState(false);

  useEffect(() => {
    return adhanEngine.subscribe(setState);
  }, []);

  if (!state.visible || !state.voice) return null;

  const handleSnooze = async () => {
    setSnoozing(true);
    try {
      const label = state.label || 'حان وقت الأذان';
      adhanEngine.stop();
      const res = await scheduleSnoozedAdhanNotification(label, 5, () => {
        const active = resolveActiveAdhanVoice(usePlayerStore.getState().adhanVoices);
        void adhanEngine.playAdhan(active, { label: `تذكير: ${label}` });
      });
      showToast(res.message, res.ok ? 'success' : 'warning');
    } finally {
      setSnoozing(false);
    }
  };

  const handleNextMuezzin = () => {
    const enabled = adhanVoices.filter((v) => v.enabled !== false);
    if (enabled.length < 2) {
      navigate('/prayer');
      return;
    }
    const idx = enabled.findIndex((v) => v.id === state.voice?.id);
    const next = enabled[(idx + 1) % enabled.length];
    setSelectedAdhanVoiceId(next.id);
    void adhanEngine.playAdhan(next, {
      label: state.label,
      isTest: state.isTest,
    });
  };

  return (
    <div
      dir="rtl"
      role="region"
      aria-label="التحكم في الأذان"
      className="fixed inset-x-3 lg:start-[calc(16rem+1rem)] lg:end-4 top-3 z-50 max-w-2xl lg:mx-auto rounded-md bg-[var(--surface)] border border-[var(--primary)] shadow-[var(--shadow-raised)] p-3.5 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[var(--primary-tint)] text-[var(--primary)] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-amiri text-base font-bold text-[var(--ink)] truncate">
                {state.label}
              </h3>
              {state.isTest && (
                <span className="px-2 py-0.5 rounded-sm bg-[var(--gold)]/15 text-[var(--gold)] text-xs font-semibold shrink-0">
                  تجربة
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--ink-2)] truncate">
              {state.voice.name}
              {state.voice.location ? ` · ${state.voice.location}` : ''}
            </p>
          </div>
        </div>

        <IconButton
          label="إيقاف وإغلاق الأذان"
          variant="ghost"
          onClick={() => adhanEngine.stop()}
          className="text-[var(--danger)] shrink-0"
        >
          <Square className="w-4 h-4 fill-current" />
        </IconButton>
      </div>

      {state.error && (
        <p className="text-xs font-semibold text-[var(--warning)] bg-[var(--warning-tint)] rounded-sm px-3 py-1.5">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          icon={
            state.isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : state.isPlaying ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )
          }
          onClick={() => adhanEngine.togglePlayPause()}
        >
          {state.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
        </Button>

        <Button
          size="sm"
          variant="danger"
          icon={<Square className="w-3.5 h-3.5 fill-current" />}
          onClick={() => adhanEngine.stop()}
        >
          إيقاف الأذان
        </Button>

        <Button
          size="sm"
          variant="secondary"
          icon={state.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          onClick={() => adhanEngine.toggleMute()}
        >
          {state.isMuted ? 'إلغاء الكتم' : 'كتم'}
        </Button>

        <Button
          size="sm"
          variant="secondary"
          loading={snoozing}
          icon={<Clock className="w-4 h-4" />}
          onClick={handleSnooze}
        >
          تأجيل ٥ د
        </Button>

        <Button
          size="sm"
          variant="ghost"
          icon={<SkipForward className="w-4 h-4" />}
          onClick={handleNextMuezzin}
        >
          مؤذن آخر
        </Button>
      </div>
    </div>
  );
};
