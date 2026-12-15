// Offscreen document: renders posts and stories off the popup, so a job keeps
// running after the popup closes. Service workers lack WebCodecs and DOM fonts.
import { renderPost, renderStory, resolveTheme } from './render/index.js';
import { toRenderData } from './render/data.js';

const urls = new Map();

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.target !== 'offscreen') return false;

  if (message.type === 'RENDER') {
    render(message);
    sendResponse({ accepted: true });
  } else if (message.type === 'REVOKE') {
    const url = urls.get(message.jobId);
    if (url) URL.revokeObjectURL(url);
    urls.delete(message.jobId);
    sendResponse({ ok: true });
  }
  return false;
});

async function render({ jobId, kind, raw, options }) {
  const report = (type, extra) => chrome.runtime.sendMessage({ target: 'background', type, jobId, ...extra });
  try {
    const data = toRenderData(raw, options.imageIndexes);
    if (data.images.length === 0) throw new Error('Seçili fotoğraf yok');
    const renderOptions = { layout: options.layout, theme: resolveTheme(options.themeId, options.customColor) };

    let lastSent = 0;
    const blob = kind === 'post'
      ? await renderPost(data, renderOptions)
      : await renderStory(data, renderOptions, (progress) => {
        if (progress - lastSent >= 0.02 || progress === 1) {
          lastSent = progress;
          report('RENDER_PROGRESS', { progress });
        }
      });

    const url = URL.createObjectURL(blob);
    urls.set(jobId, url);
    report('RENDER_DONE', { url, size: blob.size });
  } catch (error) {
    report('RENDER_ERROR', { error: error?.message || String(error) });
  }
}
