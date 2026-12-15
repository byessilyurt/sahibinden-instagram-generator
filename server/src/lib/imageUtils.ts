import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';

// Render inputs live in the Remotion bundle's public/ folder. Remotion's own
// file server reads it from disk per request, so templates load them with
// staticFile() and no route on this Next server (or its port) is involved.
const TEMP_SUBDIR = 'render_tmp';
const TEMP_DIR_PATTERN = /^[a-f0-9]{16}$/;

const STALE_TEMP_MS = 60 * 60 * 1000;
const MAX_IMAGE_EDGE = 1920;
const MAX_LOGO_EDGE = 512;

// `url` is a path for staticFile(), relative to the bundle's public/ folder.
export type ProcessedImage = { url: string; isLandscape: boolean };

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
  return `${publicSubPath}/${fileName}`;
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
function sweepStaleTempDirs(tempRoot: string): void {
  try {
    const cutoff = Date.now() - STALE_TEMP_MS;
    for (const name of fs.readdirSync(tempRoot)) {
      const dir = path.join(tempRoot, name);
      if (TEMP_DIR_PATTERN.test(name) && fs.statSync(dir).mtimeMs < cutoff) {
        cleanupTempFiles(dir);
      }
    }
  } catch {
    // Root may not exist yet.
  }
}

export function createTempDir(bundleDir: string): { tempDir: string; publicSubPath: string } {
  const tempRoot = path.join(bundleDir, 'public', TEMP_SUBDIR);
  sweepStaleTempDirs(tempRoot);
  const id = crypto.randomBytes(8).toString('hex');
  const publicSubPath = `${TEMP_SUBDIR}/${id}`;
  const tempDir = path.join(tempRoot, id);
  fs.mkdirSync(tempDir, { recursive: true });
  return { tempDir, publicSubPath };
}
