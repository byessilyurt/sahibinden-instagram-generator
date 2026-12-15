// Canvas helpers shared by post and story layouts.

export const FONT = 'Archivo, "Segoe UI", system-ui, sans-serif';

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

let fontsReady = null;

/** Registers the bundled Archivo weights once (latin-ext covers ğ, ş, İ, ı). */
export function loadFonts() {
  if (!fontsReady) {
    const faces = [];
    for (const weight of [500, 700, 800]) {
      for (const [subset, range] of [['latin', LATIN], ['latin-ext', LATIN_EXT]]) {
        const url = new URL(`../fonts/archivo-${subset}-${weight}-normal.woff2`, import.meta.url);
        faces.push(new FontFace('Archivo', `url(${url})`, { weight: String(weight), unicodeRange: range }));
      }
    }
    fontsReady = Promise.all(faces.map((f) => f.load())).then((loaded) => {
      loaded.forEach((f) => document.fonts.add(f));
    });
  }
  return fontsReady;
}

export async function loadBitmap(src) {
  if (!src) return null;
  try {
    const blob = await (await fetch(src)).blob();
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
}

/** Loads every image of a listing; broken ones are dropped. */
export async function loadAssets(data) {
  const [images, logo] = await Promise.all([
    Promise.all((data.images || []).map(loadBitmap)),
    loadBitmap(data.agentLogo),
  ]);
  return { images: images.filter(Boolean), logo, blurred: new WeakMap() };
}

/**
 * Draws `img` to cover the box. `zoom` ≥ 1 scales further; `panX`/`panY` in
 * [-1, 1] move the visible window across the overflow.
 */
export function drawCover(ctx, img, x, y, w, h, { zoom = 1, panX = 0, panY = 0 } = {}) {
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) / 2 + ((dw - w) / 2) * panX;
  const dy = y + (h - dh) / 2 + ((dh - h) / 2) * panY;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/** Cached blurred, darkened copy of an image, for blur-fill backgrounds. */
export function blurredCopy(assets, img, w, h) {
  let sizes = assets.blurred.get(img);
  if (!sizes) assets.blurred.set(img, (sizes = new Map()));
  const key = `${w}x${h}`;
  let canvas = sizes.get(key);
  if (!canvas) {
    canvas = new OffscreenCanvas(w, h);
    const c = canvas.getContext('2d');
    c.filter = 'blur(48px) brightness(0.7)';
    drawCover(c, img, -60, -60, w + 120, h + 120);
    sizes.set(key, canvas);
  }
  return canvas;
}

/** Fits landscape images inside the box over a blurred fill; portrait ones cover. */
export function drawPhoto(ctx, assets, img, x, y, w, h, motion = {}) {
  const landscape = img.width > img.height * 1.05;
  const boxPortrait = h > w * 1.2;
  if (landscape && boxPortrait) {
    ctx.drawImage(blurredCopy(assets, img, w, h), x, y, w, h);
    const fitW = w;
    const fitH = Math.min(h * 0.62, (img.height / img.width) * fitW * (motion.zoom || 1));
    const top = y + (h - fitH) / 2 + (motion.offsetY || 0);
    drawCover(ctx, img, x, top, fitW, fitH, { zoom: motion.zoom || 1, panX: motion.panX || 0 });
    return;
  }
  drawCover(ctx, img, x, y, w, h, motion);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function fillRoundRect(ctx, x, y, w, h, r, color) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function clipRoundRect(ctx, x, y, w, h, r) {
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
}

export function font(weight, size) {
  return `${weight} ${size}px ${FONT}`;
}

/** Wraps text into at most `maxLines` lines, ending with … when cut. */
export function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = words[i];
    if (lines.length === maxLines) {
      line = '';
      const last = lines.pop();
      lines.push(ellipsize(ctx, `${last} ${words.slice(i).join(' ')}`, maxWidth));
      return lines;
    }
  }
  if (line) lines.push(ellipsize(ctx, line, maxWidth));
  return lines;
}

export function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Draws wrapped text; returns the y below the last line. */
export function drawText(ctx, text, x, y, { size, weight = 500, color, maxWidth, maxLines = 1, lineHeight = 1.2, align = 'left' }) {
  ctx.font = font(weight, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  const lines = wrapLines(ctx, text, maxWidth, maxLines);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * lineHeight));
  ctx.textAlign = 'left';
  return y + lines.length * size * lineHeight;
}

/** Shrinks the font until `text` fits on one line. */
export function fitSize(ctx, text, weight, maxSize, minSize, maxWidth) {
  let size = maxSize;
  ctx.font = font(weight, size);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = font(weight, size);
  }
  return size;
}

/** A solid chip with text; returns its width. */
export function drawChip(ctx, text, x, y, { size, bg, color, padX = size * 0.7, height = size * 1.9, radius = 10, weight = 700 }) {
  ctx.font = font(weight, size);
  const w = ctx.measureText(text).width + padX * 2;
  fillRoundRect(ctx, x, y, w, height, radius, bg);
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + height / 2 + size * 0.04);
  ctx.textBaseline = 'top';
  return w;
}

/** Map-pin glyph drawn as a path (emoji fonts vary between machines). */
export function drawPin(ctx, x, y, size, color) {
  const r = size * 0.36;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x + size / 2, y + r + size * 0.05, r, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(x + size / 2, y + size);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + r + size * 0.05, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawPhone(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.11;
  roundRect(ctx, x + size * 0.22, y + size * 0.04, size * 0.56, size * 0.92, size * 0.12);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + size * 0.42, y + size * 0.8);
  ctx.lineTo(x + size * 0.58, y + size * 0.8);
  ctx.stroke();
  ctx.restore();
}

/** Circular logo; falls back to the agent's initials. */
export function drawAvatar(ctx, logo, name, cx, cy, r, { bg, color, ring }) {
  ctx.save();
  if (ring) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + ring.width, 0, Math.PI * 2);
    ctx.fillStyle = ring.color;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = logo ? '#FFFFFF' : bg;
  ctx.fill();
  ctx.clip();
  if (logo) {
    const s = Math.min(logo.width, logo.height);
    ctx.drawImage(logo, (logo.width - s) / 2, (logo.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
  } else {
    const initials = (name || 'E').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toLocaleUpperCase('tr-TR');
    ctx.font = font(800, r * 0.8);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + r * 0.04);
  }
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
}

/** "3+1 · 120 m² · 4. kat" from scraped details. */
export function detailParts(details = {}) {
  const parts = [];
  if (details.rooms) parts.push(details.rooms);
  if (details.area) parts.push(`${details.area} m²`);
  if (details.floor) parts.push(/^\d+$/.test(details.floor) ? `${details.floor}. kat` : details.floor);
  return parts;
}

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;
export const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
