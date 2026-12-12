// Low-quality image placeholders, computed once per image at build time.
import sharp from 'sharp';
import path from 'node:path';

const cache = new Map<string, Promise<string>>();

export function lqip(src: string): Promise<string> {
  let p = cache.get(src);
  if (!p) {
    p = sharp(path.join(process.cwd(), 'src/assets', src))
      .resize(16, 16, { fit: 'inside' })
      .blur(0.6)
      .webp({ quality: 45 })
      .toBuffer()
      .then((b) => `data:image/webp;base64,${b.toString('base64')}`);
    cache.set(src, p);
  }
  return p;
}
