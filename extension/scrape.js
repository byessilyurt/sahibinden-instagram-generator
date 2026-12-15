// Runs inside the listing page (chrome.scripting.executeScript serializes it),
// so it must stay self-contained: no imports or outer variables.
export function scrapePageData() {
  const CONFIG = { MAX_IMAGES: 8 };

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

  // "İlan bilgileri" list: label/value rows. Matched by label so reordered or
  // missing rows don't break anything.
  const scrapeDetails = () => {
    const norm = (s) => (s || '').toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
    const rows = {};
    document.querySelectorAll('.classifiedInfoList li').forEach((li) => {
      const label = norm(li.querySelector('strong')?.innerText);
      const value = (li.querySelector('span')?.innerText || '').replace(/\s+/g, ' ').trim();
      if (label && value) rows[label] = value;
    });
    const find = (...keys) => {
      for (const key of keys) {
        const hit = Object.keys(rows).find((label) => label.startsWith(key));
        if (hit) return rows[hit];
      }
      return '';
    };
    const area = find('m² (brüt)', 'm2 (brüt)', 'm² (net)', 'm2 (net)', 'm²', 'm2');
    return {
      listingNo: (find('ilan no') || document.querySelector('#classifiedId')?.innerText || '').replace(/\D/g, ''),
      type: find('emlak tipi'),
      area: area.replace(/[^\d.,]/g, ''),
      rooms: find('oda sayısı'),
      floor: find('bulunduğu kat'),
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
      images: base64Images,
      details: scrapeDetails()
    };
  })();
}
