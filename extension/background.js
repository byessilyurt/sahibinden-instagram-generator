// Sahibinden Instagram Generator - Background Service Worker

const CONFIG = {
  SERVER_URL: 'https://sahibinden-instagram-generator-production.up.railway.app',
  REQUEST_TIMEOUT_MS: 5 * 60 * 1000,
  JOB_RETENTION_MS: 5 * 60 * 1000
};

const JOB_TYPES = {
  image: {
    endpoint: '/api/generate',
    filePrefix: 'sahibinden_post',
    extension: 'jpg',
    doneTitle: 'Resim Hazir!',
    doneMessage: 'Instagram Post indirildi.',
    failPrefix: 'Resim olusturulamadi',
    body: (d) => ({
      baslik: d.baslik,
      fiyat: d.fiyat,
      konum: d.konum,
      images: d.images.slice(0, 1),
      agentName: d.agentName,
      agentLogo: d.agentLogo
    })
  },
  video: {
    endpoint: '/api/generate-video',
    filePrefix: 'sahibinden_story',
    extension: 'mp4',
    doneTitle: 'Video Hazir!',
    doneMessage: 'Instagram Story indirildi.',
    failPrefix: 'Video olusturulamadi',
    body: (d) => ({
      baslik: d.baslik,
      fiyat: d.fiyat,
      konum: d.konum,
      images: d.images,
      agentName: d.agentName,
      agentPhone: d.agentPhone,
      agentLogo: d.agentLogo
    })
  }
};

// Scraped data per tab (cleared when the tab closes or navigates)
const tabData = new Map();

// Generation jobs, independent of tab navigation
const activeJobs = new Map();

let jobIdCounter = 0;
let keepAliveTimer = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = messageHandlers[message.type];
  if (!handler) return false;
  Promise.resolve()
    .then(() => handler(message, sender))
    .then(sendResponse)
    .catch((err) => sendResponse({ error: err.message }));
  return true; // async response
});

const messageHandlers = {
  STORE_DATA: ({ tabId, data }) => {
    tabData.set(tabId, data);
    return { success: true };
  },

  GET_DATA: ({ tabId }) => ({ data: tabData.get(tabId) || null }),

  // This tab's jobs, plus any job still generating (renders run one at a time server-side)
  GET_STATUS: ({ tabId }) => {
    const jobs = [];
    for (const [jobId, job] of activeJobs) {
      if (job.tabId === tabId || job.status === 'generating') {
        jobs.push({ jobId, tabId: job.tabId, type: job.type, status: job.status, error: job.error, startedAt: job.startedAt, finishedAt: job.finishedAt });
      }
    }
    jobs.sort((a, b) => a.startedAt - b.startedAt);
    return { jobs };
  },

  GENERATE_IMAGE: ({ tabId, data }) => startJob('image', tabId, data),
  GENERATE_VIDEO: ({ tabId, data }) => startJob('video', tabId, data)
};

function startJob(type, tabId, data) {
  if (!data || !Array.isArray(data.images) || data.images.length === 0) {
    throw new Error('Ilan verisi eksik. Sayfayi yenileyin.');
  }
  for (const [jobId, job] of activeJobs) {
    if (job.tabId === tabId && job.type === type && job.status === 'generating') {
      return { jobId, status: 'already_running' };
    }
  }

  const jobId = `job_${Date.now()}_${++jobIdCounter}`;
  const job = { tabId, type, data: { ...data }, status: 'generating', startedAt: Date.now() };
  activeJobs.set(jobId, job);
  updateKeepAlive();

  runJob(job).finally(() => {
    job.finishedAt = Date.now();
    delete job.data; // free base64 images
    updateKeepAlive();
  });

  return { jobId, status: 'started' };
}

async function runJob(job) {
  const spec = JOB_TYPES[job.type];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${CONFIG.SERVER_URL}${spec.endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(spec.body(job.data)),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(await readServerError(response));
    }

    const blob = await response.blob();
    await downloadBlob(blob, `${spec.filePrefix}_${Date.now()}.${spec.extension}`);

    job.status = 'completed';
    notify(spec.doneTitle, spec.doneMessage);
  } catch (error) {
    job.status = 'error';
    job.error = error.name === 'AbortError'
      ? 'Sunucu zamaninda yanit vermedi'
      : error.message === 'Failed to fetch' ? 'Sunucuya baglanilamadi' : error.message;
    notify('Hata', `${spec.failPrefix}: ${job.error}`);
  } finally {
    clearTimeout(timeout);
  }
}

// Server may answer with JSON ({error, details}) or a proxy HTML page
async function readServerError(response) {
  const text = await response.text().catch(() => '');
  try {
    const body = JSON.parse(text);
    if (body.error) return body.details ? `${body.error} (${body.details})` : body.error;
  } catch {
    // not JSON
  }
  if (response.status === 503) return 'Sunucu mesgul, biraz sonra tekrar deneyin';
  if (response.status === 413) return 'Resimler cok buyuk';
  return `Sunucu hatasi (${response.status})`;
}

function notify(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message
  });
}

// MV3 service workers stop after ~30s without extension events, which would
// kill a pending render request. Any extension API call resets that timer.
function updateKeepAlive() {
  const busy = [...activeJobs.values()].some((job) => job.status === 'generating');
  if (busy && !keepAliveTimer) {
    keepAliveTimer = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20 * 1000);
  } else if (!busy && keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

function downloadBlob(blob, filename) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      chrome.downloads.download({ url: reader.result, filename, saveAs: false }, (downloadId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve(downloadId);
        }
      });
    };
    reader.onerror = () => reject(new Error('Dosya okunamadi'));
    reader.readAsDataURL(blob);
  });
}

chrome.tabs.onRemoved.addListener((tabId) => {
  tabData.delete(tabId);
});

// Any URL change may be a different listing: drop cached data so the popup re-scrapes
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    tabData.delete(tabId);
  }
});

// Drop finished jobs after a while
setInterval(() => {
  const cutoff = Date.now() - CONFIG.JOB_RETENTION_MS;
  for (const [jobId, job] of activeJobs) {
    if (job.status !== 'generating' && job.finishedAt < cutoff) {
      activeJobs.delete(jobId);
    }
  }
}, 60 * 1000);
