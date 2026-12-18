import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';

const AUDIO_CACHE_NAME = 'fareed-quran-audio-v2';
export const AUDIO_CACHE_UPDATED_EVENT = 'fareed-audio-cache-updated';

function notifyAudioCacheUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUDIO_CACHE_UPDATED_EVENT));
  }
}

function getCacheKey(url: string): string {
  return encodeURIComponent(url.trim());
}

function getNativeFilePath(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash * 31 + url.charCodeAt(i)) >>> 0;
  }
  return `recitations/audio_${hash.toString(16)}.bin`;
}

export async function isAudioCached(url: string): Promise<boolean> {
  if (!url) return false;
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.stat({
        path: getNativeFilePath(url),
        directory: Directory.Data,
      });
      return true;
    } catch {
      return false;
    }
  }
  if (!('caches' in window)) return false;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(url);
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function cacheAudioFile(
  url: string,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<boolean> {
  if (!url) return false;
  try {
    onProgress?.(5);
    const response = await fetch(url, { signal });
    if (!response.ok) return false;

    const total = Number(response.headers.get('content-length') || 0);
    const reader = response.body?.getReader();
    let chunks: Uint8Array[] = [];
    let loaded = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          if (total > 0) {
            onProgress?.(Math.min(96, Math.round((loaded / total) * 90) + 5));
          }
        }
      }
    } else {
      const buf = new Uint8Array(await response.arrayBuffer());
      chunks = [buf];
      loaded = buf.byteLength;
    }

    const combined = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const contentType = response.headers.get('content-type') || 'audio/mpeg';

    if (Capacitor.isNativePlatform()) {
      const base64 = uint8ToBase64(combined);
      await Filesystem.writeFile({
        path: getNativeFilePath(url),
        data: base64,
        directory: Directory.Data,
        recursive: true,
      });
      onProgress?.(100);
      notifyAudioCacheUpdated();
      return true;
    }

    if ('caches' in window) {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const blob = new Blob([combined], { type: contentType });
      await cache.put(
        url,
        new Response(blob, {
          headers: { 'Content-Type': contentType, 'Content-Length': String(blob.size) },
        })
      );
      onProgress?.(100);
      notifyAudioCacheUpdated();
      return true;
    }

    return false;
  } catch (err) {
    console.warn('Failed to cache audio offline:', err);
    return false;
  }
}

export async function getCachedAudioUrl(url: string): Promise<string> {
  if (!url) return url;
  if (Capacitor.isNativePlatform()) {
    try {
      const uriRes = await Filesystem.getUri({
        path: getNativeFilePath(url),
        directory: Directory.Data,
      });
      return Capacitor.convertFileSrc(uriRes.uri);
    } catch {
      return url;
    }
  }
  if (!('caches' in window)) return url;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(url);
    if (match) {
      const blob = await match.blob();
      return URL.createObjectURL(blob);
    }
  } catch {
    // ignore
  }
  return url;
}

export async function removeCachedAudio(url: string): Promise<void> {
  if (!url) return;
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.deleteFile({
        path: getNativeFilePath(url),
        directory: Directory.Data,
      });
    } catch {
      // ignore
    }
    notifyAudioCacheUpdated();
    return;
  }
  if (!('caches' in window)) return;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    await cache.delete(url);
    notifyAudioCacheUpdated();
  } catch {
    // ignore
  }
}

export async function getCachedAudioList(urls: string[]): Promise<Record<string, boolean>> {
  const result: Record<string, boolean> = {};
  await Promise.all(
    urls.map(async (u) => {
      result[u] = await isAudioCached(u);
    })
  );
  return result;
}

export async function clearAllCachedAudio(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.rmdir({
        path: 'recitations',
        directory: Directory.Data,
        recursive: true,
      });
    } catch {
      // ignore
    }
    notifyAudioCacheUpdated();
    return;
  }
  if ('caches' in window) {
    await caches.delete(AUDIO_CACHE_NAME).catch(() => {});
    notifyAudioCacheUpdated();
  }
}

export async function getCachedStorageBytes(): Promise<number> {
  if (Capacitor.isNativePlatform()) {
    try {
      const dir = await Filesystem.readdir({
        path: 'recitations',
        directory: Directory.Data,
      });
      return dir.files.reduce((sum, entry) => sum + Number(entry.size || 0), 0);
    } catch {
      return 0;
    }
  }
  if ('caches' in window) {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      let total = 0;
      for (const req of keys) {
        const res = await cache.match(req);
        if (res) {
          const len = Number(res.headers.get('content-length') || 0);
          total += len > 0 ? len : (await res.clone().arrayBuffer()).byteLength;
        }
      }
      return total;
    } catch {
      return 0;
    }
  }
  return 0;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export { getCacheKey };
