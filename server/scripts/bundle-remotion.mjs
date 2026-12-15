import { bundle } from '@remotion/bundler';
import { ensureBrowser } from '@remotion/renderer';
import { webpackOverride } from './webpack-override.mjs';
import path from 'path';
import { fileURLToPath } from 'url';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Inside the app folder, not /tmp: on some hosts the build runs on a different
// machine than the app, and only the app folder carries over.
const outDir = path.join(serverDir, 'remotion-bundle');

try {
  console.log('🎬 Bundling Remotion composition...');
  await bundle({
    entryPoint: path.join(serverDir, 'remotion', 'index.ts'),
    outDir,
    webpackOverride,
  });
  console.log('✅ Bundle created at:', outDir);

  // Download Chrome Headless Shell now instead of on the first request.
  await ensureBrowser();
  console.log('✅ Browser ready');
} catch (err) {
  console.error('❌ Bundling failed:', err);
  process.exit(1);
}
