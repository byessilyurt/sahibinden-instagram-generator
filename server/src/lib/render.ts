import fs from 'fs';
import path from 'path';
import { inspect } from 'util';
import { NextRequest, NextResponse } from 'next/server';

export const MAX_IMAGES = 6;
const MAX_BODY_BYTES = 60 * 1024 * 1024;
const MAX_IMAGE_CHARS = 15 * 1024 * 1024;
const MAX_QUEUE = Number(process.env.RENDER_MAX_QUEUE) || 4;
const MAX_CONCURRENT = Number(process.env.RENDER_CONCURRENCY) || 1;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// The extension's service worker has host permission and is exempt from CORS;
// these headers only let the published extension's pages call in.
const ALLOWED_ORIGINS = (process.env.ALLOWED_EXTENSION_IDS || 'hkemdnmobiidpncphhgngafamkpcmhge')
  .split(',')
  .map((id) => `chrome-extension://${id.trim()}`);

export function corsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  if (!ALLOWED_ORIGINS.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function preflight(req: NextRequest): NextResponse {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

export function errorResponse(req: NextRequest, error: unknown, fallback: string): NextResponse {
  const status = error instanceof HttpError ? error.status : 500;
  const message = error instanceof HttpError ? error.message : fallback;
  // Remotion can reject with non-Error values that console.error prints as {}.
  if (status >= 500) console.error(fallback, inspect(error, { depth: 4 }));
  const details = error instanceof HttpError
    ? undefined
    : error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error);
  return NextResponse.json(
    { error: message, details },
    { status, headers: corsHeaders(req) }
  );
}

// Built by scripts/bundle-remotion.mjs into the app folder (not /tmp), so it
// survives hosts whose build and runtime machines differ.
export function getBundleLocation(): string {
  const dir = process.env.REMOTION_BUNDLE_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), 'remotion-bundle');
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    throw new Error(`Remotion bundle not found at ${dir}. Run: node scripts/bundle-remotion.mjs`);
  }
  return dir;
}

export type ListingInput = {
  baslik: string;
  fiyat: string;
  konum: string;
  images: string[];
  agentName: string;
  agentPhone: string;
  agentLogo?: string;
};

function optionalString(value: unknown, field: string, maxLength: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be a string`);
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export async function parseListingInput(req: NextRequest): Promise<ListingInput> {
  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) throw new HttpError(413, 'Request body too large');

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON body');
  const b = body as Record<string, unknown>;

  if (!Array.isArray(b.images) || b.images.length === 0) {
    throw new HttpError(400, 'At least one image is required');
  }
  const images = b.images.slice(0, MAX_IMAGES);
  if (!images.every((img) => typeof img === 'string' && img.length > 0 && img.length <= MAX_IMAGE_CHARS)) {
    throw new HttpError(400, 'Images must be non-empty base64 strings under 15 MB');
  }

  const agentLogo = b.agentLogo;
  if (agentLogo !== undefined && agentLogo !== null && (typeof agentLogo !== 'string' || agentLogo.length > MAX_IMAGE_CHARS)) {
    throw new HttpError(400, 'agentLogo must be a base64 string under 15 MB');
  }

  return {
    baslik: optionalString(b.baslik, 'baslik', 200) || 'Başlık Yok',
    fiyat: optionalString(b.fiyat, 'fiyat', 60) || 'Fiyat Yok',
    konum: optionalString(b.konum, 'konum', 150),
    images: images as string[],
    agentName: optionalString(b.agentName, 'agentName', 80),
    agentPhone: optionalString(b.agentPhone, 'agentPhone', 40),
    agentLogo: (agentLogo as string | null | undefined) || undefined,
  };
}

// Each render launches Chromium; running several at once exhausts memory on
// small instances, so renders run one at a time behind a short queue.
let running = 0;
const waiting: Array<() => void> = [];

export async function withRenderSlot<T>(task: () => Promise<T>): Promise<T> {
  if (running < MAX_CONCURRENT) {
    running++;
  } else {
    if (waiting.length >= MAX_QUEUE) {
      throw new HttpError(503, 'Sunucu meşgul, lütfen biraz sonra tekrar deneyin');
    }
    // The finishing task hands its slot over directly, so `running` is unchanged.
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}
