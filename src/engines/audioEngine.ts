export interface AudioEngineCallbacks {
  onPlayStateChange?: (isPlaying: boolean) => void;
  onDurationChange?: (durationSec: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

class AudioEngineSingleton {
  private audio: HTMLAudioElement | null = null;
  private currentUrl = '';
  private targetVolume = 1;
  private fadeMultiplier = 1;
  private fadeRafId: number | null = null;
  private pendingSeekSec: number | null = null;
  private pendingAutoPlay = false;

  private abLoopEnabled = false;
  private abStartSec: number | null = null;
  private abEndSec: number | null = null;

  private timeListeners = new Set<(sec: number, durationSec: number) => void>();
  private callbacks: AudioEngineCallbacks = {};
  private lastEmitMs = 0;

  constructor() {
    if (typeof Audio !== 'undefined') {
      const el = new Audio();
      el.preload = 'metadata';
      this.audio = el;
      this.bindEvents(el);
    }
  }

  private bindEvents(el: HTMLAudioElement) {
    el.addEventListener('play', () => {
      this.callbacks.onPlayStateChange?.(true);
    });

    el.addEventListener('pause', () => {
      this.callbacks.onPlayStateChange?.(false);
    });

    el.addEventListener('loadedmetadata', () => {
      const d = el.duration;
      if (Number.isFinite(d) && d > 0) {
        this.callbacks.onDurationChange?.(d);
      }
      if (this.pendingSeekSec !== null) {
        const target = this.pendingSeekSec;
        this.pendingSeekSec = null;
        el.currentTime = target;
      }
      if (this.pendingAutoPlay) {
        this.pendingAutoPlay = false;
        this.play();
      }
      this.emitTimeNow(true);
    });

    el.addEventListener('timeupdate', () => {
      // Enforce A-B loop outside React
      if (
        this.abLoopEnabled &&
        this.abStartSec !== null &&
        this.abEndSec !== null &&
        this.abEndSec > this.abStartSec
      ) {
        if (el.currentTime >= this.abEndSec || el.currentTime < this.abStartSec - 0.5) {
          el.currentTime = this.abStartSec;
        }
      }

      const now = performance.now();
      if (now - this.lastEmitMs >= 220) {
        this.lastEmitMs = now;
        this.emitTimeNow(false);
      }
    });

    el.addEventListener('seeked', () => {
      this.emitTimeNow(true);
    });

    el.addEventListener('ended', () => {
      this.callbacks.onPlayStateChange?.(false);
      this.emitTimeNow(true);
      this.callbacks.onEnded?.();
    });

    el.addEventListener('error', () => {
      this.callbacks.onPlayStateChange?.(false);
      this.callbacks.onError?.('تعذّر تشغيل الملف الصوتي لهذه التلاوة.');
    });
  }

  private emitTimeNow(force: boolean) {
    if (!this.audio) return;
    if (force) this.lastEmitMs = performance.now();
    const cur = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
    const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
    for (const cb of this.timeListeners) {
      cb(cur, dur);
    }
  }

  setCallbacks(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  subscribeTime(cb: (sec: number, durationSec: number) => void): () => void {
    this.timeListeners.add(cb);
    cb(this.getCurrentTimeSec(), this.getDurationSec());
    return () => {
      this.timeListeners.delete(cb);
    };
  }

  loadTrack(
    url: string,
    opts?: { autoPlay?: boolean; initialSeekSec?: number | null; durationHintSec?: number }
  ) {
    if (!this.audio) return;
    this.resetFade();

    if (!url) {
      this.currentUrl = '';
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.callbacks.onPlayStateChange?.(false);
      this.emitTimeNow(true);
      return;
    }

    const sameUrl = this.currentUrl === url && Boolean(this.audio.src);
    this.pendingSeekSec = opts?.initialSeekSec ?? null;
    this.pendingAutoPlay = Boolean(opts?.autoPlay);

    if (sameUrl) {
      if (this.pendingSeekSec !== null && this.audio.readyState >= 1) {
        this.audio.currentTime = this.pendingSeekSec;
        this.pendingSeekSec = null;
      }
      if (this.pendingAutoPlay) {
        this.pendingAutoPlay = false;
        this.play();
      }
      return;
    }

    this.currentUrl = url;
    this.audio.src = url;
    this.audio.load();
    if (opts?.durationHintSec && opts.durationHintSec > 0) {
      this.callbacks.onDurationChange?.(opts.durationHintSec);
    }
  }

  async play(): Promise<boolean> {
    if (!this.audio || !this.currentUrl) return false;
    try {
      await this.audio.play();
      return true;
    } catch {
      this.callbacks.onPlayStateChange?.(false);
      return false;
    }
  }

  pause() {
    this.audio?.pause();
  }

  async togglePlayPause(): Promise<boolean> {
    if (!this.audio || !this.currentUrl) return false;
    if (this.audio.paused) {
      return this.play();
    }
    this.pause();
    return false;
  }

  seek(sec: number) {
    const clamped = Math.max(0, sec);
    if (!this.audio) return;
    if (this.audio.readyState >= 1) {
      this.pendingSeekSec = null;
      this.audio.currentTime = clamped;
      this.emitTimeNow(true);
    } else {
      this.pendingSeekSec = clamped;
    }
  }

  setPlaybackRate(rate: number) {
    if (!this.audio) return;
    this.audio.playbackRate = Math.min(2, Math.max(0.5, rate || 1));
  }

  setVolume(vol: number) {
    this.targetVolume = Math.min(1, Math.max(0, vol));
    if (this.audio) {
      this.audio.volume = this.targetVolume * this.fadeMultiplier;
    }
  }

  setAbLoop(enabled: boolean, startSec: number | null, endSec: number | null) {
    this.abLoopEnabled = enabled;
    this.abStartSec = startSec;
    this.abEndSec = endSec;
  }

  startFadeOut(durationMs: number, onComplete?: () => void) {
    if (this.fadeRafId !== null) {
      cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
    const startAt = performance.now();
    const startMul = this.fadeMultiplier;
    const step = (now: number) => {
      const elapsed = now - startAt;
      const progress = Math.min(1, elapsed / Math.max(200, durationMs));
      this.fadeMultiplier = Math.max(0, startMul * (1 - progress));
      if (this.audio) {
        this.audio.volume = this.targetVolume * this.fadeMultiplier;
      }
      if (progress < 1) {
        this.fadeRafId = requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
        this.pause();
        this.resetFade();
        onComplete?.();
      }
    };
    this.fadeRafId = requestAnimationFrame(step);
  }

  resetFade() {
    if (this.fadeRafId !== null) {
      cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
    this.fadeMultiplier = 1;
    if (this.audio) {
      this.audio.volume = this.targetVolume;
    }
  }

  isPlaying(): boolean {
    return Boolean(this.audio && !this.audio.paused && !this.audio.ended);
  }

  getCurrentTimeSec(): number {
    return this.audio && Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  getCurrentTimeMs(): number {
    return Math.round(this.getCurrentTimeSec() * 1000);
  }

  getDurationSec(): number {
    return this.audio && Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }
}

export const audioEngine = new AudioEngineSingleton();
