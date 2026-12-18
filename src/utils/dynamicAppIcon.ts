let activeManifestBlobUrl: string | null = null;

function isUsableIconUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return /^(https?:\/\/|data:image\/|\/|\.\/)/i.test(trimmed);
}

function resolveAbsoluteIconUrl(url: string): string {
  if (/^(https?:\/\/|data:image\/)/i.test(url)) return url;
  if (typeof window === 'undefined') return url;
  try {
    return new URL(url, window.location.origin).href;
  } catch {
    return url;
  }
}

/**
 * Dynamically updates browser favicon, iOS touch icon, OpenGraph image, and live
 * Web App Manifest whenever the Owner updates the reciter portrait in Firestore,
 * so Web / PWA metadata reflects the new portrait immediately without reinstalling.
 */
export function syncDynamicAppIcon(avatarUrl?: string | null, appName = 'القارئ فريد حسين'): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!isUsableIconUrl(avatarUrl)) return;

  const absUrl = resolveAbsoluteIconUrl(avatarUrl);
  const iconType = absUrl.startsWith('data:image/png') || /\.png(\?|$)/i.test(absUrl)
    ? 'image/png'
    : absUrl.startsWith('data:image/jpeg') || /\.(jpe?g)(\?|$)/i.test(absUrl)
      ? 'image/jpeg'
      : 'image/webp';

  // Update browser tab icon(s)
  const iconLinks = document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]');
  if (iconLinks.length > 0) {
    iconLinks.forEach((link) => {
      link.href = absUrl;
      if (link.type) link.type = iconType;
    });
  } else {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = iconType;
    link.href = absUrl;
    document.head.appendChild(link);
  }

  // Update Apple Touch Icon
  let appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (!appleLink) {
    appleLink = document.createElement('link');
    appleLink.rel = 'apple-touch-icon';
    document.head.appendChild(appleLink);
  }
  appleLink.href = absUrl;

  // Update OG preview image
  const ogImg = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
  if (ogImg) ogImg.content = absUrl;

  // Only swap manifest to a dynamic blob for remote/data custom portraits
  if (!/^(https?:\/\/|data:image\/)/i.test(avatarUrl)) return;

  try {
    const manifestEl = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestEl || typeof Blob === 'undefined' || !URL.createObjectURL) return;

    const base = import.meta.env.BASE_URL || '/';
    const startUrl = new URL(base, window.location.origin).href;

    const dynamicManifest = {
      id: base,
      name: appName,
      short_name: appName.replace(/^القارئ\s+/, '').slice(0, 12) || 'فريد حسين',
      description:
        'تطبيق تلاوات قرآنية للقارئ فريد حسين برواية حفص عن عاصم، مع المصحف الكامل، التزامن الصوتي الدقيق، مواقيت الصلاة، وحصن المسلم.',
      theme_color: '#0E5A4A',
      background_color: '#F8F5EE',
      display: 'standalone',
      dir: 'rtl',
      lang: 'ar',
      start_url: startUrl,
      scope: startUrl,
      icons: [
        { src: absUrl, sizes: '192x192', type: iconType, purpose: 'any' },
        { src: absUrl, sizes: '512x512', type: iconType, purpose: 'any' },
        { src: absUrl, sizes: '512x512', type: iconType, purpose: 'maskable' },
      ],
    };

    const blob = new Blob([JSON.stringify(dynamicManifest)], {
      type: 'application/manifest+json',
    });
    const nextUrl = URL.createObjectURL(blob);
    manifestEl.href = nextUrl;

    if (activeManifestBlobUrl) {
      URL.revokeObjectURL(activeManifestBlobUrl);
    }
    activeManifestBlobUrl = nextUrl;
  } catch {
    // Non-blocking fallback to static manifest
  }
}
