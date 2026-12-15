// Sahibinden Instagram Generator - background service worker.
// Owns scraped listing data per tab and the render queue; rendering itself runs
// in the offscreen document (offscreen.js), entirely on this computer.

const JOB_RETENTION_MS = 10 * 60 * 1000;
const OFFSCREEN_URL = 'offscreen.html';

const tabData = new Map();
const jobs = new Map();
const queue = [];
let current = null;
let jobCounter = 0;
let keepAliveTimer = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target === 'offscreen') return false;
  if (message.target === 'background') {
    handleRenderEvent(message);
    return false;
  }
  const handler = handlers[message.type];
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(message, sender))
    .then(sendResponse)
    .catch((err) => sendResponse({ error: err.message }));
  return true;
});

const handlers = {
  STORE_DATA: ({ tabId, data }) => {
    tabData.set(tabId, data);
    return { success: true };
  },

  GET_DATA: ({ tabId }) => ({ data: tabData.get(tabId) || null }),

  GET_STATUS: ({ tabId }) => ({
    jobs: [...jobs.values()]
      .filter((j) => j.tabId === tabId || j.status === 'queued' || j.status === 'rendering')
      .map(({ raw, ...job }) => job)
      .sort((a, b) => a.createdAt - b.createdAt),
  }),

  GENERATE: ({ tabId, kind, options }) => {
    const raw = tabData.get(tabId);
    if (!raw) throw new Error('İlan verisi bulunamadı. Sayfayı yenileyin.');
    if (kind !== 'post' && kind !== 'story') throw new Error('Bilinmeyen tür');
    const job = {
      id: `job_${Date.now()}_${++jobCounter}`,
      tabId, kind, options, raw,
      status: 'queued', progress: 0, createdAt: Date.now(),
      fileBase: fileBase(raw),
    };
    jobs.set(job.id, job);
    queue.push(job);
    pump();
    return { jobId: job.id };
  },

  SHOW_DOWNLOAD: ({ downloadId }) => {
    chrome.downloads.show(downloadId);
    return { ok: true };
  },
};

function fileBase(raw) {
  const no = raw?.details?.listingNo;
  return `sahibinden_${no || Date.now()}`;
}

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (contexts.length > 0) return;
  await chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ['BLOBS'],
    justification: 'Render listing posts and story videos into image and video files',
  });
}

async function pump() {
  if (current || queue.length === 0) return;
  current = queue.shift();
  current.status = 'rendering';
  updateKeepAlive();
  try {
    await ensureOffscreen();
    await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'RENDER',
      jobId: current.id,
      kind: current.kind,
      raw: current.raw,
      options: current.options,
    });
  } catch (err) {
    finish(current, 'error', err.message);
  }
}

async function handleRenderEvent(message) {
  const job = jobs.get(message.jobId);
  if (!job) return;

  if (message.type === 'RENDER_PROGRESS') {
    job.progress = message.progress;
    return;
  }
  if (message.type === 'RENDER_ERROR') {
    finish(job, 'error', message.error);
    return;
  }
  if (message.type === 'RENDER_DONE') {
    const ext = job.kind === 'post' ? 'jpg' : 'mp4';
    try {
      job.downloadId = await chrome.downloads.download({
        url: message.url,
        filename: `Sahibinden/${job.fileBase}_${job.kind}.${ext}`,
        conflictAction: 'uniquify',
        saveAs: false,
      });
      finish(job, 'completed');
    } catch (err) {
      finish(job, 'error', err.message);
      revoke(job.id);
    }
  }
}

function finish(job, status, error) {
  job.status = status;
  job.error = error;
  job.progress = status === 'completed' ? 1 : job.progress;
  job.finishedAt = Date.now();
  delete job.raw; // free the base64 photos
  const label = job.kind === 'post' ? 'Instagram post' : 'Instagram story';
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: status === 'completed' ? `${label} hazır` : 'Oluşturulamadı',
    message: status === 'completed' ? 'İndirilenler > Sahibinden klasörüne kaydedildi.' : `${label}: ${error}`,
  });
  if (current === job) current = null;
  updateKeepAlive();
  pump();
}

function revoke(jobId) {
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'REVOKE', jobId }).catch(() => {});
}

// Free the blob once Chrome has written the file.
chrome.downloads.onChanged.addListener((delta) => {
  if (!delta.state || delta.state.current === 'in_progress') return;
  for (const job of jobs.values()) {
    if (job.downloadId === delta.id) revoke(job.id);
  }
});

// MV3 workers stop after ~30 s without events; a long render must not lose
// its job state, so ping an extension API while one runs.
function updateKeepAlive() {
  const busy = current !== null || queue.length > 0;
  if (busy && !keepAliveTimer) {
    keepAliveTimer = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20 * 1000);
  } else if (!busy && keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

chrome.tabs.onRemoved.addListener((tabId) => tabData.delete(tabId));

// Any URL change may be another listing: drop cached data so the popup re-scrapes.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) tabData.delete(tabId);
});

setInterval(() => {
  const cutoff = Date.now() - JOB_RETENTION_MS;
  for (const [id, job] of jobs) {
    if (job.finishedAt && job.finishedAt < cutoff) jobs.delete(id);
  }
}, 60 * 1000);
