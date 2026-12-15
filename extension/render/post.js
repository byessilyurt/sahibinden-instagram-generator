// Instagram feed post, 1080x1350 (4:5, the tallest ratio the feed shows uncropped).
import { alpha } from './theme.js';
import {
  drawAvatar, drawChip, drawCover, drawPhone, drawPin, drawText, fillRoundRect, clipRoundRect,
  detailParts, fitSize, font, ellipsize,
} from './draw.js';

export const POST_SIZE = { width: 1080, height: 1350 };

export const POST_LAYOUTS = [
  { id: 'photo', name: 'Tam fotoğraf' },
  { id: 'framed', name: 'Çerçeveli' },
  { id: 'collage', name: 'Kolaj' },
];

const W = POST_SIZE.width;
const H = POST_SIZE.height;

function drawEmpty(ctx, x, y, w, h, theme) {
  ctx.fillStyle = alpha(theme.bg, 0.25);
  ctx.fillRect(x, y, w, h);
}

function photo(ctx, assets, index, x, y, w, h, theme) {
  const img = assets.images[index] || assets.images[0];
  if (img) drawCover(ctx, img, x, y, w, h);
  else drawEmpty(ctx, x, y, w, h, theme);
}

function agentBadge(ctx, data, assets, theme, x, y) {
  if (!data.agentName && !assets.logo) return;
  ctx.font = font(700, 30);
  const name = ellipsize(ctx, data.agentName || 'Emlak ofisi', 520);
  const w = 100 + ctx.measureText(name).width;
  fillRoundRect(ctx, x, y, w, 76, 38, alpha('#000000', 0.45));
  drawAvatar(ctx, assets.logo, data.agentName, x + 38, y + 38, 28, { bg: theme.accent, color: theme.onAccent });
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, x + 80, y + 39);
  ctx.textBaseline = 'top';
}

function detailsLine(data) {
  return detailParts(data.details).join('  ·  ');
}

function layoutPhoto(ctx, data, assets, theme) {
  photo(ctx, assets, 0, 0, 0, W, H, theme);
  const g = ctx.createLinearGradient(0, H * 0.38, 0, H);
  g.addColorStop(0, alpha(theme.bg, 0));
  g.addColorStop(0.55, alpha(theme.bg, 0.82));
  g.addColorStop(1, alpha(theme.bg, 0.97));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  agentBadge(ctx, data, assets, theme, 56, 56);

  const x = 64;
  const maxW = W - 128;
  let y = H - 470;
  if (data.details?.type) {
    drawChip(ctx, data.details.type, x, y, { size: 28, bg: theme.accent, color: theme.onAccent });
  }
  y += 78;
  const priceSize = fitSize(ctx, data.price, 800, 104, 64, maxW);
  y = drawText(ctx, data.price, x, y, { size: priceSize, weight: 800, color: theme.ink, maxWidth: maxW }) + 14;
  y = drawText(ctx, data.title, x, y, { size: 40, weight: 500, color: theme.ink, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }) + 22;
  const details = detailsLine(data);
  if (details) y = drawText(ctx, details, x, y, { size: 32, weight: 700, color: theme.ink, maxWidth: maxW }) + 14;
  if (data.location) {
    drawPin(ctx, x, y + 2, 30, theme.muted);
    drawText(ctx, data.location, x + 42, y, { size: 30, weight: 500, color: theme.muted, maxWidth: maxW - 42 });
  }
}

function layoutFramed(ctx, data, assets, theme) {
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, W, H);
  const pad = 44;
  const photoH = 740;
  ctx.save();
  clipRoundRect(ctx, pad, pad, W - pad * 2, photoH, 28);
  photo(ctx, assets, 0, pad, pad, W - pad * 2, photoH, theme);
  ctx.restore();
  if (data.details?.type) {
    drawChip(ctx, data.details.type, pad + 28, pad + 28, { size: 28, bg: theme.bg, color: theme.ink });
  }

  const x = pad + 8;
  const maxW = W - x * 2;
  let y = pad + photoH + 40;
  const priceSize = fitSize(ctx, data.price, 800, 92, 60, maxW);
  y = drawText(ctx, data.price, x, y, { size: priceSize, weight: 800, color: theme.paperInk, maxWidth: maxW }) + 12;
  y = drawText(ctx, data.title, x, y, { size: 36, weight: 500, color: theme.paperInk, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }) + 20;

  let cx = x;
  for (const part of detailParts(data.details)) {
    cx += drawChip(ctx, part, cx, y, { size: 26, bg: alpha(theme.paperInk, 0.08), color: theme.paperInk, weight: 700 }) + 12;
  }
  if (data.location) {
    const ly = detailParts(data.details).length ? y + 70 : y;
    drawPin(ctx, x, ly + 2, 28, theme.paperMuted);
    drawText(ctx, data.location, x + 38, ly, { size: 28, weight: 500, color: theme.paperMuted, maxWidth: maxW - 38 });
  }

  const footH = 120;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, H - footH, W, footH);
  drawAvatar(ctx, assets.logo, data.agentName, pad + 38, H - footH / 2, 38, { bg: theme.accent, color: theme.onAccent });
  drawText(ctx, data.agentName || 'Emlak ofisi', pad + 96, H - footH / 2 - 18, { size: 32, weight: 700, color: theme.ink, maxWidth: 520 });
  if (data.agentPhone) {
    ctx.font = font(700, 32);
    const pw = ctx.measureText(data.agentPhone).width;
    const px = W - pad - pw;
    drawPhone(ctx, px - 46, H - footH / 2 - 17, 34, theme.ink);
    drawText(ctx, data.agentPhone, px, H - footH / 2 - 18, { size: 32, weight: 700, color: theme.ink, maxWidth: pw + 2 });
  }
}

function layoutCollage(ctx, data, assets, theme) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);
  const pad = 40;
  const gap = 16;
  const top = pad;
  const mainW = 660;
  const gridH = 820;
  const sideW = W - pad * 2 - mainW - gap;
  const sideH = (gridH - gap) / 2;
  const tiles = [
    [0, pad, top, mainW, gridH],
    [1, pad + mainW + gap, top, sideW, sideH],
    [2, pad + mainW + gap, top + sideH + gap, sideW, sideH],
  ];
  for (const [i, x, y, w, h] of tiles) {
    ctx.save();
    clipRoundRect(ctx, x, y, w, h, 22);
    photo(ctx, assets, i, x, y, w, h, theme);
    ctx.restore();
  }
  const extra = assets.images.length - 3;
  if (extra > 0) {
    const [, x, y, w, h] = tiles[2];
    fillRoundRect(ctx, x, y, w, h, 22, alpha('#000000', 0.45));
    drawText(ctx, `+${extra}`, x + w / 2, y + h / 2 - 34, { size: 64, weight: 800, color: '#FFFFFF', maxWidth: w, align: 'center' });
  }

  const x = pad + 8;
  const maxW = W - x * 2;
  let y = top + gridH + 40;
  ctx.font = font(800, 60);
  const priceSize = fitSize(ctx, data.price, 800, 64, 44, 560);
  const chipW = drawChip(ctx, data.price, x, y, { size: priceSize, bg: theme.accent, color: theme.onAccent, radius: 14, height: priceSize * 1.6, padX: 26, weight: 800 });
  if (data.details?.type) {
    drawText(ctx, data.details.type, x + chipW + 24, y + priceSize * 0.42, { size: 30, weight: 700, color: theme.muted, maxWidth: maxW - chipW - 24 });
  }
  y += priceSize * 1.6 + 26;
  y = drawText(ctx, data.title, x, y, { size: 36, weight: 700, color: theme.ink, maxWidth: maxW, maxLines: 2, lineHeight: 1.25 }) + 18;
  const meta = [detailsLine(data), data.location].filter(Boolean).join('  ·  ');
  if (meta) y = drawText(ctx, meta, x, y, { size: 28, weight: 500, color: theme.muted, maxWidth: maxW }) + 10;

  const footY = H - 64;
  drawAvatar(ctx, assets.logo, data.agentName, x + 22, footY, 22, { bg: theme.accent, color: theme.onAccent });
  const agent = [data.agentName || 'Emlak ofisi', data.agentPhone].filter(Boolean).join('  ·  ');
  drawText(ctx, agent, x + 58, footY - 15, { size: 28, weight: 700, color: theme.ink, maxWidth: maxW - 58 });
}

const LAYOUTS = { photo: layoutPhoto, framed: layoutFramed, collage: layoutCollage };

export function drawPost(ctx, data, assets, { layout, theme }) {
  ctx.textBaseline = 'top';
  (LAYOUTS[layout] || layoutPhoto)(ctx, data, assets, theme);
}
