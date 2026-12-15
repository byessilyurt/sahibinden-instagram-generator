import { staticFile } from 'remotion';

// Server renders pass paths inside the bundle's public/ folder; full URLs and
// data URLs (previews, tests) pass through unchanged.
export const assetSrc = (src: string): string =>
  /^(https?:|data:|blob:)/.test(src) ? src : staticFile(src);
