const MEDIA_URL = (import.meta.env.VITE_MEDIA_URL ?? '').replace(/\/+$/, '');

export function mediaUrl(src: string | undefined): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:|\/)/.test(src)) return src;
  return `${MEDIA_URL}/${src}`;
}

export async function compressImage(file: File, max = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('not-an-image');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no-canvas');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
  const webp = await blob('image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await blob('image/jpeg');
  if (!jpeg) throw new Error('encode-failed');
  return jpeg;
}

type EmbedKind = 'youtube' | 'tiktok' | 'instagram';

export function embedOf(url: string): { kind: EmbedKind; src: string; vertical: boolean } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return id ? { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}`, vertical: false } : null;
  }
  if (host === 'youtube.com' || host === 'music.youtube.com') {
    const shorts = u.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,})/);
    const id = shorts?.[2] ?? u.searchParams.get('v');
    return id ? { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}`, vertical: shorts?.[1] === 'shorts' } : null;
  }
  if (host === 'tiktok.com') {
    const id = u.pathname.match(/\/video\/(\d+)/)?.[1];
    return id ? { kind: 'tiktok', src: `https://www.tiktok.com/embed/v2/${id}`, vertical: true } : null;
  }
  if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(p|reel|reels|tv)\/([\w-]+)/);
    return m ? { kind: 'instagram', src: `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/embed`, vertical: true } : null;
  }
  return null;
}
