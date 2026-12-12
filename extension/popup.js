// Sahibinden Instagram Generator - Popup Script (UI Only)
// All heavy lifting is done by background.js service worker

// DOM Elements
const statusBox = document.getElementById('statusBox');
const statusTitle = document.getElementById('statusTitle');
const statusText = document.getElementById('statusText');
const listingInfo = document.getElementById('listingInfo');
const listingTitle = document.getElementById('listingTitle');
const listingPrice = document.getElementById('listingPrice');
const listingLocation = document.getElementById('listingLocation');
const listingImages = document.getElementById('listingImages');
const imageBtn = document.getElementById('imageBtn');
const imageText = document.getElementById('imageText');
const videoBtn = document.getElementById('videoBtn');
const videoText = document.getElementById('videoText');

let currentTabId = null;
let statusPollInterval = null;

// Status helpers
function setStatus(type, title, text) {
  statusBox.className = 'status-box ' + type;
  statusTitle.textContent = title;
  statusText.textContent = text;
}

function showListingInfo(data) {
  listingTitle.textContent = data.baslik;
  listingPrice.textContent = data.fiyat;
  listingLocation.textContent = data.konum;
  listingImages.textContent = `${data.images.length} resim hazir`;
  listingInfo.classList.remove('hidden');
}

function hideListingInfo() {
  listingInfo.classList.add('hidden');
}

// Send message to background script
function sendMessage(type, data = {}) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type, ...data }, resolve);
  });
}

// Scraping function that runs in the page context
function scrapePageData() {
  const CONFIG = { MAX_IMAGES: 6 };

  const getRealImageUrl = (imgElement) => {
    const candidates = [
      imgElement.getAttribute('data-src'),
      imgElement.getAttribute('data-source'),
      imgElement.getAttribute('data-original'),
      imgElement.src
    ];
    return candidates.find(url =>
      url &&
      !url.includes('assets/images/blank') &&
      !url.includes('transparent') &&
      url.startsWith('http')
    ) || null;
  };

  const urlToBase64 = async (url) => {
    if (!url) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const blob = await response.blob();
      if (blob.size < 3000) return null;
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      return null;
    }
  };

  const getScrapedData = () => {
    const titleEl = document.querySelector('.classifiedDetailTitle h1') ||
                    document.querySelector('.classifiedInfo h1') ||
                    document.querySelector('h1');
    const priceEl = document.querySelector('.classifiedInfo h3') ||
                    document.querySelector('div.classifiedInfo > h3');
    const locationEl = document.querySelector('.classifiedInfo h2');

    let cleanPrice = "Fiyat Yok";
    if (priceEl) {
      cleanPrice = priceEl.innerText.split('\n')[0].trim();
    }

    return {
      baslik: titleEl ? titleEl.innerText.trim() : "Baslik Yok",
      fiyat: cleanPrice,
      konum: locationEl
        ? locationEl.innerText.split('\n').map(part => part.trim()).filter(Boolean).join(' / ')
        : ""
    };
  };

  const scrapeAgentDetails = () => {
    const infoBlock = document.querySelector('.user-info-module');
    if (!infoBlock) return { agentName: "", agentPhone: "", agentLogoUrl: null };

    // Agent name from h3 in .user-info-agent
    const agentNameEl = infoBlock.querySelector('.user-info-agent h3');

    // Agent photo (profile picture)
    const agentPhotoEl = infoBlock.querySelector('img.user-info-agent-logo');

    // Store logo (company logo - prefer this for branding)
    const storeLogoEl = infoBlock.querySelector('.user-info-store-logo img');

    // Phone - prefer mobile (Cep), fallback to work (İş)
    let phone = "";
    const phoneGroups = infoBlock.querySelectorAll('.user-info-phones .dl-group');
    for (const group of phoneGroups) {
      const label = group.querySelector('dt')?.innerText?.trim();
      const number = group.querySelector('dd')?.innerText?.trim();
      if (label === 'Cep' && number) {
        phone = number;
        break;
      }
      if (!phone && number) {
        phone = number; // fallback to first available
      }
    }

    return {
      agentName: agentNameEl ? agentNameEl.innerText.trim() : "",
      agentPhone: phone,
      agentLogoUrl: storeLogoEl?.src || agentPhotoEl?.src || null
    };
  };

  return (async () => {
    const textData = getScrapedData();
    const agentData = scrapeAgentDetails();

    const thumbElements = Array.from(document.querySelectorAll(
      '.megaPhotoThumbs img, .classifiedDetailPhotos img, .slide-image'
    ));

    if (thumbElements.length === 0) {
      return { error: 'Sayfada resim bulunamadi' };
    }

    let validImageUrls = thumbElements
      .map(img => getRealImageUrl(img))
      .filter(url => url !== null);
    validImageUrls = [...new Set(validImageUrls)];

    if (validImageUrls.length === 0) {
      return { error: 'Gecerli resim URL bulunamadi. Sayfayi asagi kaydirin ve tekrar deneyin.' };
    }

    const processPromises = validImageUrls.slice(0, CONFIG.MAX_IMAGES).map(async (url) => {
      const variants = [
        url.replace("thmb_", "x16_").replace("x5_", "x16_"),
        url.replace("thmb_", "x5_").replace("x16_", "x5_"),
        url
      ];
      for (const variant of variants) {
        const base64 = await urlToBase64(variant);
        if (base64) return base64;
      }
      return null;
    });

    let agentLogoBase64 = null;
    if (agentData.agentLogoUrl) {
      agentLogoBase64 = await urlToBase64(agentData.agentLogoUrl);
    }

    const base64Images = (await Promise.all(processPromises)).filter(x => x);

    if (base64Images.length === 0) {
      return { error: 'Resimler indirilemedi' };
    }

    return {
      success: true,
      baslik: textData.baslik,
      fiyat: textData.fiyat,
      konum: textData.konum,
      agentName: agentData.agentName,
      agentPhone: agentData.agentPhone,
      agentLogo: agentLogoBase64,
      images: base64Images
    };
  })();
}

const IMAGE_LABEL = 'Instagram Post Olustur';
const VIDEO_LABEL = 'Instagram Story Olustur';
const SPINNER = '<div class="spinner"></div> ';

let dataReady = false;
let lastShownJobId = null;

function resetButtons() {
  imageBtn.disabled = !dataReady;
  videoBtn.disabled = !dataReady;
  imageText.textContent = IMAGE_LABEL;
  videoText.textContent = VIDEO_LABEL;
}

function showGenerating(type) {
  imageBtn.disabled = true;
  videoBtn.disabled = true;
  if (type === 'image') {
    imageText.innerHTML = SPINNER + 'Olusturuluyor...';
  } else {
    videoText.innerHTML = SPINNER + 'Olusturuluyor (30-90sn)...';
  }
  setStatus('loading', type === 'image' ? 'Resim Olusturuluyor' : 'Video Olusturuluyor',
    'Arka planda calisiyor. Pencereyi kapatabilirsiniz.');
}

// Reflect background jobs in the UI, including ones that finished while the popup was closed
async function checkActiveJobs() {
  if (!currentTabId) return;

  const response = await sendMessage('GET_STATUS', { tabId: currentTabId });
  const jobs = (response && response.jobs) || [];
  const generating = jobs.find(j => j.status === 'generating');

  if (generating) {
    showGenerating(generating.type);
    return;
  }

  resetButtons();

  const finished = jobs.filter(j => j.tabId === currentTabId && j.finishedAt).pop();
  if (finished && finished.jobId !== lastShownJobId) {
    lastShownJobId = finished.jobId;
    const label = finished.type === 'image' ? 'Instagram Post' : 'Instagram Story';
    if (finished.status === 'completed') {
      setStatus('success', 'Tamamlandi', `${label} indirildi.`);
    } else {
      setStatus('error', 'Hata', finished.error || `${label} olusturulamadi.`);
    }
  }
}

function startStatusPolling() {
  if (statusPollInterval) return;
  statusPollInterval = setInterval(checkActiveJobs, 1500);
}

async function scrapeCurrentTab(tabId) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: scrapePageData
  });
  const data = results && results[0] && results[0].result;
  if (!data) {
    return { error: 'Sayfa okunamadi. Sayfayi yenileyip tekrar deneyin.' };
  }
  return data;
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTabId = tab.id;

    if (!tab.url || !/^https:\/\/(www\.)?sahibinden\.com\//.test(tab.url)) {
      setStatus('error', 'Hatali Sayfa', 'Lutfen bir sahibinden.com ilan sayfasina gidin.');
      return;
    }

    const cached = await sendMessage('GET_DATA', { tabId: currentTabId });
    let data = cached && cached.data;

    if (!data) {
      setStatus('loading', 'Taraniyor', 'Sayfa verileri aliniyor...');
      data = await scrapeCurrentTab(tab.id);
      if (data.error) {
        setStatus('error', 'Hata', data.error);
        return;
      }
      await sendMessage('STORE_DATA', { tabId: currentTabId, data });
    }

    dataReady = true;
    showListingInfo(data);
    setStatus('success', 'Hazir', 'Ilan verileri hazir. Simdi olusturabilirsiniz.');
    resetButtons();

    await checkActiveJobs();
    startStatusPolling();
  } catch (error) {
    setStatus('error', 'Hata', error.message);
  }
}

async function startGeneration(type) {
  if (!currentTabId) return;

  const cached = await sendMessage('GET_DATA', { tabId: currentTabId });
  if (!cached || !cached.data) {
    setStatus('error', 'Hata', 'Veri bulunamadi. Sayfayi yenileyin.');
    return;
  }

  showGenerating(type);
  const response = await sendMessage(type === 'image' ? 'GENERATE_IMAGE' : 'GENERATE_VIDEO', {
    tabId: currentTabId,
    data: cached.data
  });

  if (!response || response.error) {
    setStatus('error', 'Hata', (response && response.error) || 'Arka plan servisine ulasilamadi.');
    resetButtons();
  }
}

imageBtn.addEventListener('click', () => startGeneration('image'));
videoBtn.addEventListener('click', () => startGeneration('video'));

init();
