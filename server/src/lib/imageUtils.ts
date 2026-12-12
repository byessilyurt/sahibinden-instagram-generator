import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';

// Outside public/: `next start` only serves files present at build time, and
// render inputs must not be reachable as static files.
export const TEMP_ROOT = path.join(os.tmpdir(), 'sahibinden-render');
export const TEMP_DIR_PATTERN = /^remotion_temp_[a-f0-9]{16}$/;
export const TEMP_FILE_PATTERN = /^[a-z0-9-]+\.jpg$/;

const STALE_TEMP_MS = 60 * 60 * 1000;
const MAX_IMAGE_EDGE = 1920;
const MAX_LOGO_EDGE = 512;

export type ProcessedImage = { url: string; isLandscape: boolean };

// Chromium inside Remotion can't load file:// URLs, so images go through
// /api/temp-image on this same server.
function tempImageUrl(publicSubPath: string, fileName: string): string {
  const port = process.env.PORT || '3000';
  return `http://localhost:${port}/api/temp-image/${publicSubPath}/${fileName}`;
}

function decodeBase64Image(input: string): Buffer {
  const base64Data = input.replace(/^data:image\/[\w.+-]+;base64,/, '');
  const buffer = Buffer.from(base64Data, 'base64');
  if (buffer.length < 64) {
    throw new Error(`decoded image too small (${buffer.length} bytes)`);
  }
  return buffer;
}

/**
 * Decodes, auto-rotates (EXIF), downsizes and re-encodes as JPEG. Re-encoding
 * also rejects anything that is not a real image.
 */
async function normalizeImage(input: string, maxEdge: number): Promise<{ buffer: Buffer; isLandscape: boolean }> {
  const { data, info } = await sharp(decodeBase64Image(input), { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88 })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, isLandscape: info.width > info.height };
}

async function writeImage(buffer: Buffer, tempDir: string, publicSubPath: string, prefix: string): Promise<string> {
  const fileName = `${prefix}-${crypto.randomBytes(8).toString('hex')}.jpg`;
  await fs.promises.writeFile(path.join(tempDir, fileName), buffer);
  return tempImageUrl(publicSubPath, fileName);
}

/** Saves valid images; invalid ones are skipped and reported in `errors`. */
export async function processImages(
  images: string[],
  tempDir: string,
  publicSubPath: string
): Promise<{ images: ProcessedImage[]; errors: string[] }> {
  const processed: ProcessedImage[] = [];
  const errors: string[] = [];

  for (let i = 0; i < images.length; i++) {
    try {
      const { buffer, isLandscape } = await normalizeImage(images[i], MAX_IMAGE_EDGE);
      const url = await writeImage(buffer, tempDir, publicSubPath, `img-${i + 1}`);
      processed.push({ url, isLandscape });
    } catch (err) {
      errors.push(`Image ${i + 1}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }

  return { images: processed, errors };
}

/** Returns '' when the logo is missing or invalid: the logo is optional. */
export async function processLogo(logo: string | undefined, tempDir: string, publicSubPath: string): Promise<string> {
  if (!logo) return '';
  try {
    const { buffer } = await normalizeImage(logo, MAX_LOGO_EDGE);
    return await writeImage(buffer, tempDir, publicSubPath, 'agent-logo');
  } catch (err) {
    console.warn('Agent logo skipped:', err instanceof Error ? err.message : err);
    return '';
  }
}

export function cleanupTempFiles(dirPath: string): void {
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch (error) {
    console.error('Temp cleanup failed:', error);
  }
}

// Leftovers from renders killed mid-way (crash, timeout, redeploy).
function sweepStaleTempDirs(): void {
  try {
    const cutoff = Date.now() - STALE_TEMP_MS;
    for (const name of fs.readdirSync(TEMP_ROOT)) {
      const dir = path.join(TEMP_ROOT, name);
      if (TEMP_DIR_PATTERN.test(name) && fs.statSync(dir).mtimeMs < cutoff) {
        cleanupTempFiles(dir);
      }
    }
  } catch {
    // Root may not exist yet.
  }
}

export function createTempDir(): { tempDir: string; publicSubPath: string } {
  sweepStaleTempDirs();
  const publicSubPath = `remotion_temp_${crypto.randomBytes(8).toString('hex')}`;
  const tempDir = path.join(TEMP_ROOT, publicSubPath);
  fs.mkdirSync(tempDir, { recursive: true });
  return { tempDir, publicSubPath };
}
