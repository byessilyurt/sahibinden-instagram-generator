// Normalizes scraped listing data into what the layouts draw.

const lower = (s) => s.toLocaleLowerCase('tr-TR');
const upper = (s) => s.toLocaleUpperCase('tr-TR');

/** Many listings are typed in all caps; title-case those (Turkish rules for i/İ). */
export function tidyTitle(title) {
  const text = String(title || '').replace(/\s+/g, ' ').trim();
  const letters = text.replace(/[^\p{L}]/gu, '');
  const capsRatio = letters ? letters.split('').filter((c) => c !== lower(c)).length / letters.length : 0;
  if (capsRatio < 0.7) return text;
  return lower(text).replace(/(^|[\s/(-])(\p{L})/gu, (_, sep, ch) => sep + upper(ch));
}

/**
 * @param raw scraped data ({baslik, fiyat, konum, images, agent*, details})
 * @param imageIndexes which photos to use, in order (default: all)
 */
export function toRenderData(raw, imageIndexes) {
  const images = imageIndexes ? imageIndexes.map((i) => raw.images[i]).filter(Boolean) : raw.images || [];
  return {
    title: tidyTitle(raw.baslik) || 'İlan',
    price: (raw.fiyat || '').trim() || 'Fiyat sorunuz',
    location: raw.konum || '',
    images,
    agentName: raw.agentName || '',
    agentPhone: raw.agentPhone || '',
    agentLogo: raw.agentLogo || null,
    details: raw.details || {},
  };
}
