// Turns listing data into finished files: a JPEG post or an MP4 story.
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { loadAssets, loadFonts } from './draw.js';
import { drawPost, POST_SIZE } from './post.js';
import { createStory, STORY_SIZE } from './story.js';

export { POST_LAYOUTS } from './post.js';
export { STORY_LAYOUTS } from './story.js';
export { THEMES, DEFAULT_THEME_ID, resolveTheme } from './theme.js';

const BITRATE = 8_000_000;
const KEYFRAME_EVERY = 60;
// High, Main, then Baseline profile, all level 4.0 (enough for 1080x1920 at 30 fps).
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.420028'];

export async function prepare(data) {
  await loadFonts();
  return loadAssets(data);
}

export async function renderPost(data, options, assets) {
  assets = assets || (await prepare(data));
  const canvas = new OffscreenCanvas(POST_SIZE.width, POST_SIZE.height);
  drawPost(canvas.getContext('2d'), data, assets, options);
  return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
}

/** Draws a story preview frame into an existing canvas (used by the popup). */
export function drawStoryPreview(ctx, data, assets, options) {
  const story = createStory(data, assets, options);
  story.drawFrame(ctx, story.previewFrame);
}

export function drawPostPreview(ctx, data, assets, options) {
  drawPost(ctx, data, assets, options);
}

async function pickEncoderConfig() {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('Bu tarayıcı video kodlamayı desteklemiyor (Chrome 94+ gerekli)');
  }
  for (const codec of CODECS) {
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) {
      const config = {
        codec,
        width: STORY_SIZE.width,
        height: STORY_SIZE.height,
        bitrate: BITRATE,
        framerate: 30,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      const { supported } = await VideoEncoder.isConfigSupported(config);
      if (supported) return config;
    }
  }
  throw new Error('H.264 video kodlayıcı bulunamadı');
}

/** Renders the story frame by frame with WebCodecs and muxes it into an MP4. */
export async function renderStory(data, options, onProgress = () => {}, assets) {
  assets = assets || (await prepare(data));
  const story = createStory(data, assets, options);
  const config = await pickEncoderConfig();

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: config.width, height: config.height, frameRate: story.fps },
    fastStart: 'in-memory',
  });

  let encodeError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encodeError = e; },
  });
  encoder.configure(config);

  const canvas = new OffscreenCanvas(config.width, config.height);
  const ctx = canvas.getContext('2d', { alpha: false });
  const frameDuration = 1_000_000 / story.fps;

  try {
    for (let f = 0; f < story.frameCount; f++) {
      if (encodeError) throw encodeError;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      story.drawFrame(ctx, f);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(f * frameDuration), duration: Math.round(frameDuration) });
      encoder.encode(frame, { keyFrame: f % KEYFRAME_EVERY === 0 });
      frame.close();

      // Keep the encoder queue short so frames don't pile up in memory.
      while (encoder.encodeQueueSize > 4) {
        await new Promise((resolve) => encoder.addEventListener('dequeue', resolve, { once: true }));
      }
      if (f % 10 === 0) onProgress(f / story.frameCount);
    }
    await encoder.flush();
    if (encodeError) throw encodeError;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }

  muxer.finalize();
  onProgress(1);
  return new Blob([target.buffer], { type: 'video/mp4' });
}
