// Popup: reads the listing, shows a live preview of the chosen style, and
// hands the render to the background worker (which keeps going if this closes).
import { scrapePageData } from './scrape.js';
import { loadBitmap, loadFonts } from './render/draw.js';
import { toRenderData } from './render/data.js';
import { drawPost, POST_LAYOUTS, POST_SIZE } from './render/post.js';
import { createStory, STORY_LAYOUTS, STORY_SIZE } from './render/story.js';
import { THEMES, DEFAULT_THEME_ID, resolveTheme } from './render/theme.js';

const $ = (id) => document.getElementById(id);
const canvas = $('preview');
const ctx = canvas.getContext('2d');

const DEFAULTS = { kind: 'post', postLayout: 'photo', storyLayout: 'editorial', themeId: DEFAULT_THEME_ID, customColor: '#3D5A73' };
let settings = { ...DEFAULTS };
let tabId = null;
let raw = null;
let bitmaps = [];
let logo = null;
const blurred = new WeakMap();
let selected = [];
let storyLoop = null;
let pollTimer = null;
let shownJobId = null;

function send(type, data = {}) {
  return new Promise((resolve) => chrome.runtime.sendMessage({ type, ...data }, resolve));
}

function showState(title, text, { error = false, busy = false } = {}) {
  const box = $('state');
  box.className = `state${error ? ' error' : ''}`;
  box.innerHTML = '';
  const h = document.createElement('h2');
  if (busy) h.innerHTML = '<span class="spinner"></span>';
  h.append(title);
  const p = document.createElement('p');
  p.textContent = text;
  box.append(h, p);
  box.classList.remove('hidden');
  $('studio').classList.add('hidden');
}

const layoutKey = () => (settings.kind === 'post' ? 'postLayout' : 'storyLayout');
const theme = () => resolveTheme(settings.themeId, settings.customColor);

function renderInput() {
  const usable = selected.filter((i) => bitmaps[i]);
  const data = toRenderData(raw, usable);
  const assets = { images: usable.map((i) => bitmaps[i]), logo, blurred };
  return { data, assets, options: { layout: settings[layoutKey()], theme: theme() } };
}

function drawPreview() {
  cancelAnimationFrame(storyLoop);
  storyLoop = null;
  const { data, assets, options } = renderInput();
  const size = settings.kind === 'post' ? POST_SIZE : STORY_SIZE;
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width;
    canvas.height = size.height;
  }
  if (settings.kind === 'post') {
    drawPost(ctx, data, assets, options);
    return;
  }
  // Play the story in a loop so the motion and timing are visible before export.
  const story = createStory(data, assets, options);
  const start = performance.now();
  const tick = (now) => {
    const frame = Math.floor(((now - start) / 1000) * story.fps) % story.frameCount;
    story.drawFrame(ctx, frame);
    storyLoop = requestAnimationFrame(tick);
  };
  storyLoop = requestAnimationFrame(tick);
}

function pressed(container, attr, value) {
  for (const el of container.querySelectorAll(`[${attr}]`)) {
    el.setAttribute('aria-pressed', String(el.getAttribute(attr) === value));
  }
}

function renderControls() {
  pressed(document.querySelector('.segmented'), 'data-kind', settings.kind);

  const layouts = settings.kind === 'post' ? POST_LAYOUTS : STORY_LAYOUTS;
  const box = $('layouts');
  box.replaceChildren(...layouts.map((l) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.layout = l.id;
    b.textContent = l.name;
    return b;
  }));
  pressed(box, 'data-layout', settings[layoutKey()]);

  pressed($('themes'), 'data-theme', settings.themeId);
  $('themeName').textContent = settings.themeId === 'custom' ? 'Özel renk' : THEMES.find((t) => t.id === settings.themeId)?.name || '';

  const count = selected.length;
  $('photoCount').textContent = `${count} / ${bitmaps.filter(Boolean).length} seçili`;
  $('photos').querySelectorAll('.photo').forEach((el) => {
    const i = Number(el.dataset.index);
    const order = selected.indexOf(i);
    el.setAttribute('aria-pressed', String(order >= 0));
    el.querySelector('i').textContent = order >= 0 ? order + 1 : '';
  });

  const seconds = Math.max(1, count) * 3 + 2.5;
  $('generate').textContent = settings.kind === 'post' ? 'Post\'u indir (JPG)' : 'Story\'yi indir (MP4)';
  $('hint').textContent = settings.kind === 'post'
    ? '1080×1350 · ilk seçili fotoğraf kapakta'
    : `1080×1920 · ${seconds.toLocaleString('tr-TR')} sn · sıra = seçim sırası`;
}

function update() {
  renderControls();
  drawPreview();
  chrome.storage.sync.set({ settings });
}

function buildThemes() {
  const box = $('themes');
  for (const t of THEMES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.dataset.theme = t.id;
    b.title = t.name;
    b.style.background = t.bg;
    const dot = document.createElement('span');
    dot.style.background = t.accent;
    b.append(dot);
    box.append(b);
  }
  const custom = document.createElement('label');
  custom.className = 'swatch custom';
  custom.dataset.theme = 'custom';
  custom.title = 'Ofis renginiz';
  const input = document.createElement('input');
  input.type = 'color';
  input.value = settings.customColor;
  input.setAttribute('aria-label', 'Özel renk seç');
  custom.append(input);
  box.append(custom);

  box.addEventListener('click', (e) => {
    const b = e.target.closest('.swatch');
    if (!b || settings.themeId === b.dataset.theme) return;
    settings.themeId = b.dataset.theme;
    update();
  });
  input.addEventListener('input', () => {
    settings.themeId = 'custom';
    settings.customColor = input.value;
    renderControls();
    if (settings.kind === 'post') drawPreview();
  });
  input.addEventListener('change', update);
}

function buildPhotos() {
  const box = $('photos');
  raw.images.forEach((src, i) => {
    if (!bitmaps[i]) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'photo';
    b.dataset.index = i;
    b.style.backgroundImage = `url("${src}")`;
    b.title = `Fotoğraf ${i + 1}`;
    b.append(document.createElement('i'));
    box.append(b);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.photo');
    if (!b) return;
    const i = Number(b.dataset.index);
    const at = selected.indexOf(i);
    if (at >= 0) {
      if (selected.length === 1) return; // keep at least one photo
      selected.splice(at, 1);
    } else {
      selected.push(i);
    }
    update();
  });
}

function bindControls() {
  document.querySelector('.segmented').addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    settings.kind = b.dataset.kind;
    update();
  });
  $('layouts').addEventListener('click', (e) => {
    const b = e.target.closest('[data-layout]');
    if (!b) return;
    settings[layoutKey()] = b.dataset.layout;
    update();
  });
  $('generate').addEventListener('click', generate);
}

// ---- jobs ----

async function generate() {
  const kind = settings.kind;
  const options = {
    layout: settings[layoutKey()],
    themeId: settings.themeId,
    customColor: settings.customColor,
    imageIndexes: selected.filter((i) => bitmaps[i]),
  };
  $('generate').disabled = true;
  const res = await send('GENERATE', { tabId, kind, options });
  if (!res || res.error) {
    showResult(res?.error || 'Arka plan servisine ulaşılamadı', true);
    $('generate').disabled = false;
    return;
  }
  shownJobId = null;
  pollJobs();
}

function showResult(text, error, downloadId) {
  const box = $('result');
  box.className = `result ${error ? 'err' : 'ok'}`;
  box.textContent = text;
  if (downloadId != null) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'link';
    link.textContent = 'Klasörde göster';
    link.addEventListener('click', () => send('SHOW_DOWNLOAD', { downloadId }));
    box.append(' · ', link);
  }
}

async function pollJobs() {
  clearTimeout(pollTimer);
  const res = await send('GET_STATUS', { tabId });
  const jobs = res?.jobs || [];
  const active = jobs.find((j) => j.status === 'queued' || j.status === 'rendering');
  const bar = $('progress');

  if (active) {
    $('generate').disabled = true;
    bar.classList.remove('hidden');
    bar.firstElementChild.style.width = `${Math.round(active.progress * 100)}%`;
    const label = active.kind === 'post' ? 'Post' : 'Story';
    showResult(active.status === 'queued' ? 'Sırada bekliyor…' : `${label} hazırlanıyor · %${Math.round(active.progress * 100)} · pencereyi kapatabilirsiniz`, false);
    pollTimer = setTimeout(pollJobs, 400);
    return;
  }

  $('generate').disabled = false;
  bar.classList.add('hidden');
  const last = jobs.filter((j) => j.tabId === tabId && j.finishedAt).pop();
  if (last && last.id !== shownJobId) {
    shownJobId = last.id;
    if (last.status === 'completed') showResult('İndirildi', false, last.downloadId);
    else showResult(last.error || 'Oluşturulamadı', true);
  } else if (!last) {
    $('result').className = 'result hidden';
  }
}

// ---- start ----

async function readListing(tab) {
  const cached = await send('GET_DATA', { tabId: tab.id });
  if (cached?.data) return cached.data;
  const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: scrapePageData });
  const data = result?.result;
  if (!data) throw new Error('Sayfa okunamadı. Sayfayı yenileyip tekrar deneyin.');
  if (data.error) throw new Error(data.error);
  await send('STORE_DATA', { tabId: tab.id, data });
  return data;
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id;
  if (!tab?.url || !/^https:\/\/(www\.)?sahibinden\.com\//.test(tab.url)) {
    showState('Bir ilan sayfası açın', 'sahibinden.com\'da bir ilanın detay sayfasındayken tekrar tıklayın.', { error: true });
    return;
  }

  showState('İlan okunuyor', 'Fotoğraflar ve bilgiler alınıyor…', { busy: true });
  const stored = await chrome.storage.sync.get('settings');
  settings = { ...DEFAULTS, ...(stored.settings || {}) };

  raw = await readListing(tab);
  [bitmaps, logo] = await Promise.all([
    Promise.all(raw.images.map(loadBitmap)),
    loadBitmap(raw.agentLogo),
    loadFonts(),
  ]);
  if (!bitmaps.some(Boolean)) throw new Error('Fotoğraflar okunamadı. Sayfayı aşağı kaydırıp tekrar deneyin.');
  selected = bitmaps.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);

  const data = toRenderData(raw);
  $('price').textContent = data.price;
  $('title').textContent = data.title;
  $('title').title = data.title;

  buildThemes();
  buildPhotos();
  bindControls();
  $('state').classList.add('hidden');
  $('studio').classList.remove('hidden');
  update();
  pollJobs();
}

init().catch((err) => showState('Bir sorun oluştu', err.message, { error: true }));
