import type { AdhanVoice } from '../types';
import { DEFAULT_ADHAN_VOICES } from '../data/adhanVoices';
import { audioEngine } from '../engines/audioEngine';

export interface AdhanPlaybackState {
  visible: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  isMuted: boolean;
  volume: number;
  voice: AdhanVoice | null;
  label: string;
  isTest: boolean;
  error: string | null;
  currentTimeSec: number;
  durationSec: number;
}

type AdhanListener = (state: AdhanPlaybackState) => void;

const INITIAL_STATE: AdhanPlaybackState = {
  visible: false,
  isPlaying: false,
  isLoading: false,
  isMuted: false,
  volume: 1,
  voice: null,
  label: 'حان وقت الأذان',
  isTest: false,
  error: null,
  currentTimeSec: 0,
  durationSec: 0,
};

class AdhanEngineSingleton {
  private audio: HTMLAudioElement | null = null;
  private state: AdhanPlaybackState = { ...INITIAL_STATE };
  private listeners = new Set<AdhanListener>();
  private previousMediaHandlers = false;

  constructor() {
    if (typeof Audio !== 'undefined') {
      const el = new Audio();
      el.preload = 'none';
      this.audio = el;
      this.bindEvents(el);
    }
  }

  private bindEvents(el: HTMLAudioElement) {
    el.addEventListener('playing', () => {
      this.update({ isPlaying: true, isLoading: false, error: null });
      this.syncMediaSession();
    });

    el.addEventListener('pause', () => {
      this.update({ isPlaying: false, isLoading: false });
      this.syncMediaSession();
    });

    el.addEventListener('waiting', () => {
      this.update({ isLoading: true });
    });

    el.addEventListener('loadedmetadata', () => {
      const d = Number.isFinite(el.duration) ? el.duration : 0;
      this.update({ durationSec: d });
    });

    el.addEventListener('timeupdate', () => {
      this.update({
        currentTimeSec: Number.isFinite(el.currentTime) ? el.currentTime : 0,
        durationSec: Number.isFinite(el.duration) ? el.duration : this.state.durationSec,
      });
    });

    el.addEventListener('ended', () => {
      this.update({
        isPlaying: false,
        isLoading: false,
        currentTimeSec: 0,
      });
      this.syncMediaSession();
    });

    el.addEventListener('error', () => {
      this.update({
        isPlaying: false,
        isLoading: false,
        error: 'تعذّر تشغيل هذا الصوت الآن. تحقق من الاتصال أو جرّب مؤذنًا آخر.',
      });
    });
  }

  private update(partial: Partial<AdhanPlaybackState>) {
    this.state = { ...this.state, ...partial };
    for (const cb of this.listeners) {
      cb(this.state);
    }
  }

  private syncMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!this.state.visible || !this.state.voice) return;
    try {
      const artworkUrl = `${import.meta.env.BASE_URL || '/'}app-icon-512.png`;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: this.state.label || 'حان وقت الأذان',
        artist: this.state.voice.name,
        album: 'القارئ فريد حسين — تنبيهات الصلاة',
        artwork: [
          { src: artworkUrl, sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = this.state.isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        this.resume();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        this.pause();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        this.stop();
      });
      this.previousMediaHandlers = true;
    } catch {
      // ignore unsupported MediaSession actions
    }
  }

  private clearMediaSessionStop() {
    if (
      !this.previousMediaHandlers ||
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator)
    ) {
      return;
    }
    try {
      navigator.mediaSession.setActionHandler('stop', null);
    } catch {
      // ignore
    }
    this.previousMediaHandlers = false;
  }

  getState(): AdhanPlaybackState {
    return this.state;
  }

  subscribe(cb: AdhanListener): () => void {
    this.listeners.add(cb);
    cb(this.state);
    return () => {
      this.listeners.delete(cb);
    };
  }

  async playAdhan(
    voice: AdhanVoice,
    options?: { label?: string; isTest?: boolean; autoShow?: boolean }
  ): Promise<{ started: boolean; blocked: boolean }> {
    const target = voice || DEFAULT_ADHAN_VOICES[0];
    // Never overlap Quran recitation with Adhan
    if (audioEngine.isPlaying()) {
      audioEngine.pause();
    }

    const label = options?.label || 'حان وقت الأذان';
    const isTest = Boolean(options?.isTest);

    this.update({
      visible: options?.autoShow !== false,
      voice: target,
      label,
      isTest,
      isLoading: true,
      isPlaying: false,
      error: null,
      currentTimeSec: 0,
      durationSec: 0,
    });

    if (!this.audio) {
      this.update({ isLoading: false, error: 'تشغيل الصوت غير مدعوم على هذا الجهاز.' });
      return { started: false, blocked: false };
    }

    try {
      if (this.audio.src !== target.audioUrl) {
        this.audio.src = target.audioUrl;
        this.audio.load();
      } else {
        this.audio.currentTime = 0;
      }
      this.audio.muted = this.state.isMuted;
      this.audio.volume = this.state.volume;
      await this.audio.play();
      this.syncMediaSession();
      return { started: true, blocked: false };
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      const isAutoplayBlocked = name === 'NotAllowedError';
      this.update({
        isPlaying: false,
        isLoading: false,
        error: isAutoplayBlocked
          ? 'حظر المتصفح التشغيل التلقائي — اضغط «تشغيل» للاستماع.'
          : 'تعذّر بدء تشغيل الأذان. تحقق من الاتصال أو اختر صوتًا آخر.',
      });
      this.syncMediaSession();
      return { started: false, blocked: isAutoplayBlocked };
    }
  }

  async resume(): Promise<void> {
    if (!this.audio || !this.state.voice) return;
    if (audioEngine.isPlaying()) {
      audioEngine.pause();
    }
    try {
      if (!this.audio.src || this.audio.src !== this.state.voice.audioUrl) {
        this.audio.src = this.state.voice.audioUrl;
      }
      this.update({ isLoading: true, error: null });
      await this.audio.play();
      this.syncMediaSession();
    } catch {
      this.update({
        isPlaying: false,
        isLoading: false,
        error: 'تعذّر استئناف الصوت — اضغط مرة أخرى أو اختر مؤذنًا آخر.',
      });
    }
  }

  pause(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.update({ isPlaying: false, isLoading: false });
    this.syncMediaSession();
  }

  togglePlayPause(): void {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      void this.resume();
    }
  }

  toggleMute(): void {
    const nextMuted = !this.state.isMuted;
    if (this.audio) {
      this.audio.muted = nextMuted;
    }
    this.update({ isMuted: nextMuted });
  }

  setVolume(vol: number): void {
    const clamped = Math.min(1, Math.max(0, vol));
    if (this.audio) {
      this.audio.volume = clamped;
      if (clamped > 0 && this.state.isMuted) {
        this.audio.muted = false;
      }
    }
    this.update({ volume: clamped, isMuted: clamped === 0 ? true : false });
  }

  stop(): void {
    if (this.audio) {
      this.audio.pause();
      try {
        this.audio.currentTime = 0;
      } catch {
        // ignore seek before ready
      }
    }
    this.clearMediaSessionStop();
    this.update({
      visible: false,
      isPlaying: false,
      isLoading: false,
      error: null,
      currentTimeSec: 0,
    });
  }
}

export const adhanEngine = new AdhanEngineSingleton();
