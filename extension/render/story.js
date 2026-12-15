// Instagram story video, 1080x1920 at 30 fps: 3 s per photo plus a 2.5 s
// agent card. Key text stays out of the top ~250 px and bottom ~300 px,
// where Instagram draws its own UI.
import { alpha } from './theme.js';
import {
  drawAvatar, drawChip, drawPhone, drawPhoto, drawPin, drawText, fillRoundRect, detailParts,
  fitSize, font, ellipsize, easeOut, easeInOut, clamp,
} from './draw.js';

export const STORY_SIZE = { width: 1080, height: 1920 };
export const STORY_FPS = 30;

export const STORY_LAYOUTS = [
  { id: 'editorial', name: 'Editoryal' },
  { id: 'card', name: 'Bilgi kartı' },
  { id: 'split', name: 'Bölünmüş' },
];

const W = STORY_SIZE.width;
const H = STORY_SIZE.height;
const PER = 90;
const FADE = 15;
const END = 75;
const INTRO = 20;

/** 0→1 entrance for an element appearing `delay` frames into the video. */
const enter = (frame, delay) => easeOut((frame - delay) / INTRO);

function withEnter(ctx, a, dy, draw) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(0, (1 - a) * dy);
  draw();
  ctx.restore();
}

/** Current photo plus the next one cross-fading in, each with a slow zoom/pan. */
function drawSlides(ctx, assets, frame, x, y, w, h, theme) {
  const n = assets.images.length;
  if (n === 0) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(x, y, w, h);
    return;
  }
  const i = Math.min(Math.floor(frame / PER), n - 1);
  const layer = (index, opacity) => {
    const t = clamp((frame - index * PER) / (PER + FADE));
    const dir = index % 2 === 0 ? 1 : -1;
    ctx.save();
    ctx.globalAlpha = opacity;
    drawPhoto(ctx, assets, assets.images[index], x, y, w, h, {
      zoom: 1.04 + 0.08 * easeInOut(t),
      panX: dir * (t - 0.5) * 0.7,
    });
    ctx.restore();
  };
  layer(i, 1);
  const into = frame - (i + 1) * PER + FADE;
  if (i + 1 < n && into > 0) layer(i + 1, easeInOut(into / FADE));
}

function progressBars(ctx, frame, count, y, color) {
  const x0 = 40;
  const gap = 8;
  const w = (W - x0 * 2 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const x = x0 + i * (w + gap);
    fillRoundRect(ctx, x, y, w, 6, 3, alpha(color, 0.35));
    const p = clamp((frame - i * PER) / PER);
    if (p > 0) fillRoundRect(ctx, x, y, Math.max(6, w * p), 6, 3, color);
  }
}

function agentChip(ctx, data, assets, theme, x, y, color) {
  drawAvatar(ctx, assets.logo, data.agentName, x + 32, y + 32, 32, { bg: theme.accent, color: theme.onAccent });
  ctx.font = font(700, 32);
  drawText(ctx, ellipsize(ctx, data.agentName || 'Emlak ofisi', 760), x + 80, y + 14, { size: 32, weight: 700, color, maxWidth: 800 });
}

function editorial(ctx, data, assets, theme, frame) {
  drawSlides(ctx, assets, frame, 0, 0, W, H, theme);

  const top = ctx.createLinearGradient(0, 0, 0, 380);
  top.addColorStop(0, 'rgba(0,0,0,0.55)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 380);
  const bottom = ctx.createLinearGradient(0, 880, 0, H);
  bottom.addColorStop(0, alpha(theme.bg, 0));
  bottom.addColorStop(0.4, alpha(theme.bg, 0.85));
  bottom.addColorStop(1, alpha(theme.bg, 0.97));
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 880, W, H - 880);

  progressBars(ctx, frame, Math.max(1, assets.images.length), 48, '#FFFFFF');
  withEnter(ctx, enter(frame, 0), -20, () => agentChip(ctx, data, assets, theme, 40, 84, '#FFFFFF'));

  const x = 64;
  const maxW = W - 128;
  let y = 1060;
  if (data.details?.type) {
    withEnter(ctx, enter(frame, 4), 40, () => drawChip(ctx, data.details.type, x, y, { size: 32, bg: theme.accent, color: theme.onAccent }));
  }
  y += 86;
  const priceSize = fitSize(ctx, data.price, 800, 124, 72, maxW);
  withEnter(ctx, enter(frame, 8), 40, () => drawText(ctx, data.price, x, y, { size: priceSize, weight: 800, color: theme.ink, maxWidth: maxW }));
  y += priceSize * 1.2 + 16;
  const titleY = y;
  ctx.font = font(500, 48);
  const titleEnd = drawTextMeasure(ctx, data.title, maxW, 48, 2, titleY);
  withEnter(ctx, enter(frame, 12), 40, () => drawText(ctx, data.title, x, titleY, { size: 48, weight: 500, color: theme.ink, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }));
  y = titleEnd + 24;
  const details = detailParts(data.details).join('  ·  ');
  if (details) {
    const dy = y;
    withEnter(ctx, enter(frame, 16), 40, () => drawText(ctx, details, x, dy, { size: 38, weight: 700, color: theme.ink, maxWidth: maxW }));
    y += 38 * 1.2 + 16;
  }
  if (data.location) {
    const ly = y;
    withEnter(ctx, enter(frame, 20), 40, () => {
      drawPin(ctx, x, ly + 2, 36, theme.muted);
      drawText(ctx, data.location, x + 50, ly, { size: 36, weight: 500, color: theme.muted, maxWidth: maxW - 50 });
    });
  }
}

/** Bottom y of wrapped text without drawing it. */
function drawTextMeasure(ctx, text, maxWidth, size, maxLines, y) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let lines = 0;
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines++;
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines++;
  return y + Math.min(Math.max(lines, 1), maxLines) * size * 1.25;
}

function card(ctx, data, assets, theme, frame) {
  drawSlides(ctx, assets, frame, 0, 0, W, H, theme);
  const top = ctx.createLinearGradient(0, 0, 0, 340);
  top.addColorStop(0, 'rgba(0,0,0,0.5)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 340);
  progressBars(ctx, frame, Math.max(1, assets.images.length), 48, '#FFFFFF');

  const cardX = 48;
  const cardW = W - 96;
  const cardY = 1000;
  const cardH = 640;
  const a = enter(frame, 0);
  withEnter(ctx, a, 520, () => {
    fillRoundRect(ctx, cardX, cardY, cardW, cardH, 40, theme.paper);
    const x = cardX + 52;
    const maxW = cardW - 104;
    let y = cardY + 48;
    if (data.details?.type) {
      y = drawText(ctx, data.details.type, x, y, { size: 32, weight: 700, color: theme.paperMuted, maxWidth: maxW }) + 10;
    }
    const priceSize = fitSize(ctx, data.price, 800, 104, 64, maxW);
    y = drawText(ctx, data.price, x, y, { size: priceSize, weight: 800, color: theme.paperInk, maxWidth: maxW }) + 12;
    y = drawText(ctx, data.title, x, y, { size: 40, weight: 500, color: theme.paperInk, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }) + 24;
    let cx = x;
    detailParts(data.details).forEach((part, i) => {
      const ca = enter(frame, 10 + i * 4);
      ctx.save();
      ctx.globalAlpha *= ca;
      cx += drawChip(ctx, part, cx, y, { size: 30, bg: alpha(theme.paperInk, 0.08), color: theme.paperInk }) + 14;
      ctx.restore();
    });

    const rowY = cardY + cardH - 120;
    ctx.fillStyle = alpha(theme.paperInk, 0.1);
    ctx.fillRect(x, rowY - 24, maxW, 2);
    drawAvatar(ctx, assets.logo, data.agentName, x + 36, rowY + 40, 36, { bg: theme.bg, color: theme.ink });
    drawText(ctx, data.agentName || 'Emlak ofisi', x + 92, rowY + 6, { size: 32, weight: 700, color: theme.paperInk, maxWidth: maxW - 420 });
    if (data.location) {
      drawText(ctx, data.location, x + 92, rowY + 46, { size: 26, weight: 500, color: theme.paperMuted, maxWidth: maxW - 420 });
    }
    if (data.agentPhone) {
      ctx.font = font(700, 30);
      const label = data.agentPhone;
      const bw = ctx.measureText(label).width + 100;
      const bx = x + maxW - bw;
      fillRoundRect(ctx, bx, rowY + 6, bw, 68, 16, theme.bg);
      drawPhone(ctx, bx + 24, rowY + 22, 36, theme.ink);
      drawText(ctx, label, bx + 70, rowY + 24, { size: 30, weight: 700, color: theme.ink, maxWidth: bw });
    }
  });
}

function split(ctx, data, assets, theme, frame) {
  const photoH = 1060;
  drawSlides(ctx, assets, frame, 0, 0, W, photoH, theme);
  const top = ctx.createLinearGradient(0, 0, 0, 300);
  top.addColorStop(0, 'rgba(0,0,0,0.5)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 300);
  progressBars(ctx, frame, Math.max(1, assets.images.length), 48, '#FFFFFF');

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, photoH, W, H - photoH);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, photoH, W * easeOut(frame / 30), 8);

  const x = 64;
  const maxW = W - 128;
  let y = photoH + 64;
  if (data.details?.type) {
    const ty = y;
    withEnter(ctx, enter(frame, 4), 30, () => drawText(ctx, data.details.type, x, ty, { size: 34, weight: 700, color: theme.muted, maxWidth: maxW }));
    y += 34 * 1.2 + 10;
  }
  const priceSize = fitSize(ctx, data.price, 800, 116, 70, maxW);
  const py = y;
  withEnter(ctx, enter(frame, 8), 30, () => drawText(ctx, data.price, x, py, { size: priceSize, weight: 800, color: theme.ink, maxWidth: maxW }));
  y += priceSize * 1.2 + 10;
  ctx.font = font(500, 44);
  const ty = y;
  const titleEnd = drawTextMeasure(ctx, data.title, maxW, 44, 2, ty);
  withEnter(ctx, enter(frame, 12), 30, () => drawText(ctx, data.title, x, ty, { size: 44, weight: 500, color: theme.ink, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }));
  y = titleEnd + 22;
  const meta = [detailParts(data.details).join('  ·  '), data.location].filter(Boolean).join('   |   ');
  if (meta) {
    const my = y;
    withEnter(ctx, enter(frame, 16), 30, () => drawText(ctx, meta, x, my, { size: 32, weight: 500, color: theme.muted, maxWidth: maxW }));
  }
  withEnter(ctx, enter(frame, 20), 30, () => {
    const rowY = 1612;
    drawAvatar(ctx, assets.logo, data.agentName, x + 34, rowY + 34, 34, { bg: theme.accent, color: theme.onAccent });
    const agent = [data.agentName || 'Emlak ofisi', data.agentPhone].filter(Boolean).join('  ·  ');
    drawText(ctx, agent, x + 88, rowY + 16, { size: 34, weight: 700, color: theme.ink, maxWidth: maxW - 88 });
  });
}

function ending(ctx, data, assets, theme, local) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  withEnter(ctx, enter(local, 0), 40, () => {
    drawAvatar(ctx, assets.logo, data.agentName, cx, 700, 130, { bg: theme.accent, color: theme.onAccent, ring: { width: 8, color: theme.accent } });
  });
  withEnter(ctx, enter(local, 5), 40, () => {
    drawText(ctx, data.agentName || 'Emlak ofisi', cx, 880, { size: 64, weight: 800, color: theme.ink, maxWidth: W - 160, maxLines: 2, align: 'center' });
  });
  if (data.agentPhone) {
    withEnter(ctx, enter(local, 10), 40, () => {
      ctx.font = font(800, 52);
      const tw = ctx.measureText(data.agentPhone).width;
      const bw = tw + 150;
      const bx = cx - bw / 2;
      fillRoundRect(ctx, bx, 1040, bw, 110, 20, theme.accent);
      drawPhone(ctx, bx + 40, 1068, 54, theme.onAccent);
      drawText(ctx, data.agentPhone, bx + 110, 1068, { size: 52, weight: 800, color: theme.onAccent, maxWidth: tw + 4 });
    });
  }
  withEnter(ctx, enter(local, 15), 40, () => {
    drawText(ctx, 'Detaylı bilgi için arayın', cx, 1196, { size: 38, weight: 500, color: theme.muted, maxWidth: W - 160, align: 'center' });
    if (data.details?.listingNo) {
      drawText(ctx, `İlan no ${data.details.listingNo}`, cx, 1256, { size: 30, weight: 500, color: theme.muted, maxWidth: W - 160, align: 'center' });
    }
  });
}

const LAYOUTS = { editorial, card, split };

/** Returns a frame-by-frame renderer for the chosen layout. */
export function createStory(data, assets, { layout, theme }) {
  const draw = LAYOUTS[layout] || editorial;
  const photosEnd = Math.max(1, assets.images.length) * PER;
  return {
    fps: STORY_FPS,
    frameCount: photosEnd + END,
    /** Frame that shows the layout fully built, for previews. */
    previewFrame: 40,
    drawFrame(ctx, frame) {
      ctx.textBaseline = 'top';
      ctx.globalAlpha = 1;
      if (frame < photosEnd) {
        draw(ctx, data, assets, theme, frame);
      }
      const local = frame - (photosEnd - FADE);
      if (local > 0) {
        ctx.save();
        ctx.globalAlpha = easeInOut(local / FADE);
        ending(ctx, data, assets, theme, local);
        ctx.restore();
      }
    },
  };
}
