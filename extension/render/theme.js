// Ready-made color themes. `bg` is the brand panel color, `accent` the chip/
// button color drawn on top of it, `paper` the light surface of framed layouts.
export const THEMES = [
  { id: 'navy', name: 'Lacivert', bg: '#0E1A2B', ink: '#FFFFFF', muted: '#9FB0C3', accent: '#FFFFFF', onAccent: '#0E1A2B', paper: '#FFFFFF', paperInk: '#0E1A2B', paperMuted: '#5B6B7E' },
  { id: 'mono', name: 'Siyah beyaz', bg: '#111111', ink: '#FFFFFF', muted: '#A3A3A3', accent: '#FFFFFF', onAccent: '#111111', paper: '#FFFFFF', paperInk: '#111111', paperMuted: '#666666' },
  { id: 'gold', name: 'Klasik altın', bg: '#151515', ink: '#FFFFFF', muted: '#B5B5B5', accent: '#EAB308', onAccent: '#151515', paper: '#FFFFFF', paperInk: '#151515', paperMuted: '#666666' },
  { id: 'emerald', name: 'Zümrüt', bg: '#0B3B2E', ink: '#FFFFFF', muted: '#9CC3B4', accent: '#F3EFE6', onAccent: '#0B3B2E', paper: '#F7F5EF', paperInk: '#0B3B2E', paperMuted: '#56746A' },
  { id: 'burgundy', name: 'Bordo', bg: '#4A1020', ink: '#FFFFFF', muted: '#D2A6B1', accent: '#F6ECE6', onAccent: '#4A1020', paper: '#FFFFFF', paperInk: '#4A1020', paperMuted: '#7D5862' },
  { id: 'ocean', name: 'Okyanus', bg: '#0C2D48', ink: '#FFFFFF', muted: '#9EC1DA', accent: '#4FC3F7', onAccent: '#0C2D48', paper: '#FFFFFF', paperInk: '#0C2D48', paperMuted: '#4F6B82' },
];

export const DEFAULT_THEME_ID = 'navy';

const HEX = /^#([0-9a-f]{6})$/i;

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mix(hex, other, amount) {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(other.slice(1), 16);
  const ch = (shift) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
}

/** Builds a full theme from one agency color. */
export function customTheme(color) {
  const bg = HEX.test(color) ? color.toUpperCase() : '#0E1A2B';
  const light = luminance(bg) > 0.45;
  const ink = light ? '#111111' : '#FFFFFF';
  const paperInk = light ? mix(bg, '#000000', 0.65) : bg;
  return {
    id: 'custom', name: 'Özel', bg, ink,
    muted: mix(bg, ink, 0.6),
    accent: light ? '#111111' : '#FFFFFF',
    onAccent: light ? '#FFFFFF' : bg,
    paper: '#FFFFFF', paperInk, paperMuted: mix(paperInk, '#FFFFFF', 0.4),
  };
}

export function resolveTheme(themeId, customColor) {
  if (themeId === 'custom') return customTheme(customColor);
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
}

/** `#RRGGBB` → `rgba(...)` with the given alpha. */
export function alpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
