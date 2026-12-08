/* ==========================================================================
   旅途手札 - 完整定稿版核心邏輯
   1. 圖片顯示策略（恢復「專屬景點實景圖庫 + 維基百科主圖 + 統一預設底圖」）：
      ① 優先顯示使用者上傳的現場實拍照（Base64 壓縮儲存）
      ② 其次比對內建熱門景點專屬實景圖庫（placePresets）
      ③ 接著向中文 / 英文維基百科條目抓取地標主圖（pageimages）
      ④ 若以上皆無匹配，統一顯示固定的復古手帳預設底圖（且綁定 onerror 備援）
   2. 響應式導覽列：
      - 手機（< 768px）：底部固定橫向導覽列
      - 平板（768px ~ 1023px）：頂部列 + 可收合左側抽屜
      - 電腦（>= 1024px）：左側固定常駐導覽列
   3. 地圖圖釘之間以「復古磚紅虛線」串聯動線
   ========================================================================== */

// 統一固定的復古手帳預設底圖（當無上傳實拍照且找不到景點實景圖時使用）
const UNIFIED_DEFAULT_PHOTO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
      <rect width="600" height="360" fill="#ebe3d5"/>
      <rect x="18" y="18" width="564" height="324" rx="8" fill="none" stroke="#b59b72" stroke-width="2" stroke-dasharray="8 6"/>
      <rect x="468" y="34" width="94" height="58" rx="3" fill="none" stroke="#a66a58" stroke-width="1.8"/>
      <text x="515" y="60" font-family="serif" font-size="11" fill="#a66a58" text-anchor="middle">POSTCARD</text>
      <text x="515" y="77" font-family="serif" font-size="10" fill="#a66a58" text-anchor="middle">ARCHIVE</text>
      <circle cx="300" cy="155" r="34" fill="#dfd5c3" stroke="#7d746d" stroke-width="1.5"/>
      <path d="M286 164 L297 148 L306 158 L314 145 L322 164 Z" fill="#6b7c6e"/>
      <circle cx="310" cy="141" r="4" fill="#a66a58"/>
      <text x="300" y="218" font-family="sans-serif" font-size="16" font-weight="bold" fill="#463f3a" text-anchor="middle">旅途手札 • 復古手帳預設底圖</text>
      <text x="300" y="242" font-family="sans-serif" font-size="12" fill="#7d746d" text-anchor="middle">暫無地標實景照，可點擊下方按鈕貼入個人實拍</text>
    </svg>
  `);

// 內建熱門景點專屬實景圖庫與營業時間 / 成人票價資料庫
const placePresets = [
  {
    keyword: '桃園國際機場',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Taiwan_Taoyuan_International_Airport_Terminal_2_20180923.jpg/640px-Taiwan_Taoyuan_International_Airport_Terminal_2_20180923.jpg'
  },
  {
    keyword: '成田',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Narita_International_Airport_Terminal_1_2012.jpg/640px-Narita_International_Airport_Terminal_1_2012.jpg'
  },
  {
    keyword: '淺草寺',
    openTime: '06:30',
    closeTime: '17:00',
    is24h: false,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Kaminarimon_at_night_2018.jpg/640px-Kaminarimon_at_night_2018.jpg'
  },
  {
    keyword: '東京鐵塔',
    openTime: '09:00',
    closeTime: '22:30',
    is24h: false,
    ticket: 320,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Tokyo_Tower_20060211.JPG/640px-Tokyo_Tower_20060211.JPG'
  },
  {
    keyword: '晴空塔',
    openTime: '10:00',
    closeTime: '21:00',
    is24h: false,
    ticket: 480,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/84/Tokyo_Skytree_2014_%E2%85%A2.jpg/640px-Tokyo_Skytree_2014_%E2%85%A2.jpg'
  },
  {
    keyword: '清水寺',
    openTime: '06:00',
    closeTime: '18:00',
    is24h: false,
    ticket: 110,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/42/Kiyomizu-dera_in_Kyoto-r.jpg/640px-Kiyomizu-dera_in_Kyoto-r.jpg'
  },
  {
    keyword: '伏見稻荷',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Torii_path_with_lantern_at_Fushimi_Inari_Taisha_shrine%2C_Kyoto%2C_Japan.jpg/640px-Torii_path_with_lantern_at_Fushimi_Inari_Taisha_shrine%2C_Kyoto%2C_Japan.jpg'
  },
  {
    keyword: '赤崁樓',
    openTime: '08:30',
    closeTime: '21:30',
    is24h: false,
    ticket: 70,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/c4/Chihkan_Tower_20150214.jpg/640px-Chihkan_Tower_20150214.jpg'
  },
  {
    keyword: '奇美博物館',
    openTime: '09:30',
    closeTime: '17:30',
    is24h: false,
    ticket: 200,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/53/Chimei_Museum_201501.jpg/640px-Chimei_Museum_201501.jpg'
  },
  {
    keyword: '安平古堡',
    openTime: '08:30',
    closeTime: '17:30',
    is24h: false,
    ticket: 70,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Fort_Zeelandia_Taiwan_2014.jpg/640px-Fort_Zeelandia_Taiwan_2014.jpg'
  },
  {
    keyword: '台北101',
    openTime: '11:00',
    closeTime: '21:00',
    is24h: false,
    ticket: 600,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Taipei_101_2009_amk-Edit1.jpg/640px-Taipei_101_2009_amk-Edit1.jpg'
  },
  {
    keyword: '九份',
    openTime: '08:00',
    closeTime: '22:00',
    is24h: false,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/59/Jiufen_Old_Street_at_night.jpg/640px-Jiufen_Old_Street_at_night.jpg'
  },
  {
    keyword: '日月潭',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    ticket: 0,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Sun_Moon_Lake_2013.jpg/640px-Sun_Moon_Lake_2013.jpg'
  }
];

const transportLabels = {
  walk: '🚶 步行',
  transit: '🚇 大眾運輸',
  flight: '✈️ 飛機航班',
  taxi: '🚕 計程車/接送'
};

let homeOrigin = JSON.parse(localStorage.getItem('vintage_home_v9')) || {
  name: '台南市中西區（家裡出發）',
  lat: 22.9912,
  lng: 120.2045
};

const defaultItinerary = [
  {
    id: 1,
    day: 'Day 1',
    name: '桃園國際機場',
    searchQuery: '桃園國際機場',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    isReserved: true,
    reservedTime: '07:00',
    ticket: 0,
    transitCost: 1350,
    distanceKm: 285,
    transportMode: 'transit',
    lat: 25.0797,
    lng: 121.2342,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/41/Taiwan_Taoyuan_International_Airport_Terminal_2_20180923.jpg/640px-Taiwan_Taoyuan_International_Airport_Terminal_2_20180923.jpg',
    isCustomPhoto: false,
    note: '早班機櫃檯報到與行李託運，務必準時抵達'
  },
  {
    id: 2,
    day: 'Day 1',
    name: '成田國際機場',
    searchQuery: '成田國際機場 東京',
    openTime: '00:00',
    closeTime: '23:59',
    is24h: true,
    isReserved: false,
    reservedTime: '',
    ticket: 0,
    transitCost: 9500,
    distanceKm: 2180,
    transportMode: 'flight',
    lat: 35.7720,
    lng: 140.3929,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Narita_International_Airport_Terminal_1_2012.jpg/640px-Narita_International_Airport_Terminal_1_2012.jpg',
    isCustomPhoto: false,
    note: '跨國航班抵達東京，入境領取周遊券'
  },
  {
    id: 3,
    day: 'Day 1',
    name: '淺草寺雷門',
    searchQuery: '淺草寺雷門 東京',
    openTime: '06:30',
    closeTime: '17:00',
    is24h: false,
    isReserved: false,
    reservedTime: '',
    ticket: 0,
    transitCost: 310,
    distanceKm: 62,
    transportMode: 'transit',
    lat: 35.7148,
    lng: 139.7967,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Kaminarimon_at_night_2018.jpg/640px-Kaminarimon_at_night_2018.jpg',
    isCustomPhoto: false,
    note: '傍晚參拜雷門與仲見世通商店街'
  },
  {
    id: 4,
    day: 'Day 1',
    name: '東京鐵塔（夜景燈光秀預約）',
    searchQuery: '東京鐵塔',
    openTime: '09:00',
    closeTime: '22:30',
    is24h: false,
    isReserved: true,
    reservedTime: '19:30',
    ticket: 320,
    transitCost: 110,
    distanceKm: 11.4,
    transportMode: 'transit',
    lat: 35.6586,
    lng: 139.7454,
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Tokyo_Tower_20060211.JPG/640px-Tokyo_Tower_20060211.JPG',
    isCustomPhoto: false,
    note: '已預約 19:30 展望台門票與夜間燈光秀場次'
  }
];

let daysList = JSON.parse(localStorage.getItem('vintage_days_v9')) || ['Day 1', 'Day 2', 'Day 3'];
let itinerary = JSON.parse(localStorage.getItem('vintage_itinerary_v9')) || defaultItinerary;
let memos = JSON.parse(localStorage.getItem('vintage_memos_v9')) || [
  { id: 1, category: 'luggage', day: '', text: '護照正本、電子機票憑證、日圓現鈔', done: true },
  { id: 2, category: 'luggage', day: '', text: '海外漫遊 eSIM、萬用轉接頭、行動電源', done: false },
  { id: 3, category: 'souvenir', day: '', text: '淺草人形燒、東京香蕉伴手禮盒', done: false },
  { id: 4, category: 'daily', day: 'Day 1', text: '出示手機 QR Code 兌換東京鐵塔預約入場券', done: false }
];
let totalBudget = Number(localStorage.getItem('vintage_budget_v9')) || 35000;

let currentDayIndex = 0;
let editingId = null;
let uploadedPhotoBase64 = '';
let currentMemoCategory = 'luggage';

let mapInstance = null;
let markerLayerGroup = null;
let routeLineLayer = null;

/* ================= 0. 平板版側邊欄收合控制（768px ~ 1023px） ================= */
const sidebarNav = document.getElementById('sidebar-nav');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const tabletMenuToggle = document.getElementById('tablet-menu-toggle');
const tabletMenuClose = document.getElementById('tablet-menu-close');

function openTabletDrawer() {
  sidebarNav.classList.add('open');
  sidebarBackdrop.classList.remove('hidden');
  tabletMenuToggle.setAttribute('aria-expanded', 'true');
}

function closeTabletDrawer() {
  sidebarNav.classList.remove('open');
  sidebarBackdrop.classList.add('hidden');
  tabletMenuToggle.setAttribute('aria-expanded', 'false');
}

tabletMenuToggle.addEventListener('click', () => {
  if (sidebarNav.classList.contains('open')) {
    closeTabletDrawer();
  } else {
    openTabletDrawer();
  }
});

tabletMenuClose.addEventListener('click', closeTabletDrawer);
sidebarBackdrop.addEventListener('click', closeTabletDrawer);

/* ================= 0.5 自動配對景點實景圖（前期精準版：Preset 圖庫 + 維基百科條目主圖） ================= */
async function fetchLandmarkPhoto(keyword) {
  const cleanName = keyword.replace(/（.*?）|\(.*?\)/g, '').trim();
  if (!cleanName) return '';

  // 1. 優先比對內建熱門景點專屬實景圖庫
  const matchedPreset = placePresets.find(
    p => cleanName.includes(p.keyword) || p.keyword.includes(cleanName)
  );
  if (matchedPreset && matchedPreset.photo) {
    return matchedPreset.photo;
  }

  // 2. 向中文維基百科條目抓取地標主圖（只取條目封面主圖，避免抓到雜圖）
  try {
    const zhUrl = `https://zh.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanName)}&gsrlimit=1&prop=pageimages&pithumbsize=640&format=json&origin=*`;
    const res = await fetch(zhUrl);
    const data = await res.json();
    const pages = data?.query?.pages;
    if (pages) {
      const firstPage = Object.values(pages)[0];
      if (firstPage?.thumbnail?.source) {
        return firstPage.thumbnail.source;
      }
    }
  } catch (e) {}

  // 3. 向英文維基百科條目抓取地標主圖
  try {
    const enUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanName)}&gsrlimit=1&prop=pageimages&pithumbsize=640&format=json&origin=*`;
    const res = await fetch(enUrl);
    const data = await res.json();
    const pages = data?.query?.pages;
    if (pages) {
      const firstPage = Object.values(pages)[0];
      if (firstPage?.thumbnail?.source) {
        return firstPage.thumbnail.source;
      }
    }
  } catch (e) {}

  // 4. 找不到圖片時回傳空字串，統一由 UNIFIED_DEFAULT_PHOTO 顯示預設底圖
  return '';
}

/* ================= 1. 初始化地圖 ================= */
function initVintageMap() {
  mapInstance = L.map('vintage-leaflet-map').setView([35.7148, 139.7967], 11);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap 地圖圖磚'
  }).addTo(mapInstance);

  markerLayerGroup = L.layerGroup().addTo(mapInstance);
  routeLineLayer = L.layerGroup().addTo(mapInstance);
}

/* ================= 2. Google Maps 地標連結 ================= */
function buildGoogleMapsPlaceUrl(spot) {
  const queryText = spot.searchQuery || spot.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`;
}

/* ================= 3. 距離與車資/機票估算 ================= */
function calculateStraightKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
}

async function getSmartDistanceKm(lat1, lng1, lat2, lng2, mode) {
  const straight = calculateStraightKm(lat1, lng1, lat2, lng2);
  if (mode === 'flight' || straight > 500) return straight;

  const profile = mode === 'walk' ? 'foot' : 'driving';
  const url = `https://router.project-osrm.org/route/v1/${profile}/${lng1},${lat1};${lng2},${lat2}?overview=false`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('OSRM 忙碌');
    const data = await res.json();
    if (data.routes && data.routes.length > 0) {
      return Number((data.routes[0].distance / 1000).toFixed(2));
    }
  } catch (e) {}
  return Number((straight * 1.25).toFixed(2));
}

function estimateFare(distanceKm, mode) {
  if (distanceKm <= 0.1 || mode === 'walk') return 0;
  if (mode === 'flight') return Math.round(3500 + distanceKm * 2.8);
  if (mode === 'transit') return Math.round(25 + Math.max(0, distanceKm - 3) * 4.8);
  if (mode === 'taxi') return Math.round(85 + Math.max(0, distanceKm - 1.25) * 25);
  return 0;
}

/* ================= 4. 「從家裡出發」設定 ================= */
const homeInput = document.getElementById('home-origin-input');
const homeSuggestions = document.getElementById('home-suggestions');
const homeDisplay = document.getElementById('home-origin-display');
let homeTimer = null;
let tempHomeCoords = { lat: homeOrigin.lat, lng: homeOrigin.lng };

homeDisplay.textContent = homeOrigin.name;

homeInput.addEventListener('input', () => {
  const kw = homeInput.value.trim();
  clearTimeout(homeTimer);
  if (kw.length < 2) {
    homeSuggestions.classList.add('hidden');
    return;
  }
  homeTimer = setTimeout(async () => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(kw)}&accept-language=zh-TW&limit=4`);
      const list = await res.json();
      homeSuggestions.innerHTML = list
        .map(p => `<li data-lat="${p.lat}" data-lng="${p.lon}" data-name="${p.name || kw}"><strong>🏠 ${p.name || kw}</strong><span class="spot-sub">${p.display_name}</span></li>`)
        .join('');
      homeSuggestions.classList.remove('hidden');
    } catch (e) {}
  }, 400);
});

homeSuggestions.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  homeInput.value = li.dataset.name;
  tempHomeCoords = { lat: Number(li.dataset.lat), lng: Number(li.dataset.lng) };
  homeSuggestions.classList.add('hidden');
});

document.getElementById('save-home-btn').addEventListener('click', () => {
  const name = homeInput.value.trim();
  if (!name) return;
  homeOrigin = { name: `${name}（家裡出發）`, lat: tempHomeCoords.lat, lng: tempHomeCoords.lng };
  homeDisplay.textContent = homeOrigin.name;
  homeInput.value = '';
  saveAndRenderAll(true);
});

/* ================= 5. 景點真實地圖搜尋（自動帶入營業時間與門票，或預設 24H） ================= */
const spotNameInput = document.getElementById('spot-name');
const suggestionsBox = document.getElementById('landmark-suggestions');
const landmarkStatus = document.getElementById('landmark-status');
const transportSelect = document.getElementById('transport-mode');
const isReservedCheckbox = document.getElementById('is-reserved');
const reservedTimeWrapper = document.getElementById('reserved-time-wrapper');
let searchTimer = null;

isReservedCheckbox.addEventListener('change', () => {
  reservedTimeWrapper.classList.toggle('hidden', !isReservedCheckbox.checked);
});

function parseOsmOpeningHours(osmHours) {
  if (!osmHours) return null;
  if (osmHours.includes('24/7')) return { open: '00:00', close: '23:59', is24h: true };
  const match = osmHours.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  if (match) {
    const pad = t => (t.length === 4 ? '0' + t : t);
    return { open: pad(match[1]), close: pad(match[2]), is24h: false };
  }
  return null;
}

spotNameInput.addEventListener('input', () => {
  const keyword = spotNameInput.value.trim();
  clearTimeout(searchTimer);

  if (keyword.length < 2) {
    suggestionsBox.classList.add('hidden');
    return;
  }

  landmarkStatus.textContent = '🔍 正在連線地圖讀取地標與真實營業時間...';

  searchTimer = setTimeout(async () => {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(keyword)}&accept-language=zh-TW&extratags=1&limit=6`;
      const res = await fetch(url);
      const results = await res.json();

      if (!results || results.length === 0) {
        suggestionsBox.innerHTML = `<li data-custom="true"><strong>📍 使用自訂地標：「${keyword}」</strong><span class="spot-sub">無地圖營業時間資訊，將自動預設為 24 小時營業</span></li>`;
      } else {
        suggestionsBox.innerHTML = results
          .map(place => {
            const shortName = place.name || place.display_name.split(',')[0];
            const extra = place.extratags || {};
            const osmHours = extra.opening_hours || '';
            const osmFee = extra.fee || '';
            const regionHint = place.display_name.split(',').slice(-2).join(' ').trim();
            return `
              <li data-lat="${place.lat}" data-lng="${place.lon}" data-name="${shortName}" data-query="${shortName} ${regionHint}" data-hours="${osmHours}" data-fee="${osmFee}">
                <strong>📌 ${shortName}</strong>
                <span class="spot-sub">${place.display_name}</span>
              </li>`;
          })
          .join('');
      }
      suggestionsBox.classList.remove('hidden');
    } catch (err) {
      landmarkStatus.textContent = '⚠ 地圖連線忙碌中，可直接新增（預設 24 小時營業）';
    }
  }, 420);
});

suggestionsBox.addEventListener('click', async (e) => {
  const li = e.target.closest('li');
  if (!li) return;

  suggestionsBox.classList.add('hidden');

  if (li.dataset.custom) {
    const center = mapInstance.getCenter();
    document.getElementById('spot-lat').value = center.lat.toFixed(5);
    document.getElementById('spot-lng').value = center.lng.toFixed(5);
    document.getElementById('auto-open-time').value = '00:00';
    document.getElementById('auto-close-time').value = '23:59';
    document.getElementById('spot-full-query').value = spotNameInput.value.trim();
    landmarkStatus.textContent = '🕒 地圖未標註營業時間，已自動設為「24 小時營業」';
  } else {
    const name = li.dataset.name;
    const lat = Number(li.dataset.lat);
    const lng = Number(li.dataset.lng);
    const osmHours = li.dataset.hours;
    const osmFee = li.dataset.fee;
    const fullQuery = li.dataset.query || name;

    spotNameInput.value = name;
    document.getElementById('spot-lat').value = lat;
    document.getElementById('spot-lng').value = lng;
    document.getElementById('spot-full-query').value = fullQuery;

    const preset = placePresets.find(p => name.includes(p.keyword) || p.keyword.includes(name));
    const parsedHours = parseOsmOpeningHours(osmHours);

    if (preset) {
      document.getElementById('auto-open-time').value = preset.openTime;
      document.getElementById('auto-close-time').value = preset.closeTime;
      document.getElementById('ticket-cost').value = preset.ticket;
      landmarkStatus.textContent = `✅ 已帶入「${name}」營業時間（${preset.is24h ? '24 小時營業' : `${preset.openTime}~${preset.closeTime}`}）與成人票價 NT$${preset.ticket}`;
    } else if (parsedHours) {
      document.getElementById('auto-open-time').value = parsedHours.open;
      document.getElementById('auto-close-time').value = parsedHours.close;
      if (osmFee === 'no') document.getElementById('ticket-cost').value = 0;
      landmarkStatus.textContent = `✅ 已讀取地圖營業時間（${parsedHours.is24h ? '24 小時營業' : `${parsedHours.open}~${parsedHours.close}`}），門票可手動微調`;
    } else {
      document.getElementById('auto-open-time').value = '00:00';
      document.getElementById('auto-close-time').value = '23:59';
      if (osmFee === 'no') document.getElementById('ticket-cost').value = 0;
      landmarkStatus.textContent = `🕒 地圖未提供營業時間，已自動設為「24 小時營業」（門票可手動微調）`;
    }

    mapInstance.setView([lat, lng], 14);
  }

  await autoPreviewTransitCost();
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.autocomplete-wrapper')) {
    suggestionsBox.classList.add('hidden');
    homeSuggestions.classList.add('hidden');
  }
});

transportSelect.addEventListener('change', autoPreviewTransitCost);
document.getElementById('trip-day').addEventListener('change', autoPreviewTransitCost);

async function autoPreviewTransitCost() {
  const targetDay = document.getElementById('trip-day').value;
  const daySpots = itinerary.filter(s => s.day === targetDay && s.id !== editingId);
  const lat = Number(document.getElementById('spot-lat').value);
  const lng = Number(document.getElementById('spot-lng').value);
  const mode = transportSelect.value;

  let originLat, originLng;
  if (daySpots.length === 0 && targetDay === daysList[0]) {
    originLat = homeOrigin.lat;
    originLng = homeOrigin.lng;
  } else if (daySpots.length > 0) {
    const prev = daySpots[daySpots.length - 1];
    originLat = prev.lat;
    originLng = prev.lng;
  } else {
    document.getElementById('transit-cost').value = 0;
    return;
  }

  const distKm = await getSmartDistanceKm(originLat, originLng, lat, lng, mode);
  const fare = estimateFare(distKm, mode);
  document.getElementById('transit-cost').value = fare;
}

/* ================= 6. 本機照片檔案上傳與壓縮轉 Base64 ================= */
const photoFileInput = document.getElementById('spot-photo-file');
const photoPreviewBox = document.getElementById('photo-preview-box');
const photoPreviewImg = document.getElementById('photo-preview-img');

function compressImageFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 640;
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

photoFileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  uploadedPhotoBase64 = await compressImageFile(file);
  photoPreviewImg.src = uploadedPhotoBase64;
  photoPreviewBox.classList.remove('hidden');
});

document.getElementById('clear-photo-btn').addEventListener('click', () => {
  uploadedPhotoBase64 = '';
  photoFileInput.value = '';
  photoPreviewBox.classList.add('hidden');
});

window.uploadCardPhoto = async function(spotId, inputEl) {
  const file = inputEl.files[0];
  if (!file) return;
  const compressed = await compressImageFile(file);
  itinerary = itinerary.map(item =>
    item.id === spotId ? { ...item, photo: compressed, isCustomPhoto: true } : item
  );
  saveAndRenderAll();
};

/* ================= 7. 行程新增、修改、刪除與手動上下調整順序 ================= */
const form = document.getElementById('itinerary-form');
const formError = document.getElementById('form-error');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formError.textContent = '';

  const day = document.getElementById('trip-day').value;
  const name = spotNameInput.value.trim();
  const transportMode = transportSelect.value;
  const openTime = document.getElementById('auto-open-time').value || '00:00';
  const closeTime = document.getElementById('auto-close-time').value || '23:59';
  const is24h = openTime === '00:00' && closeTime === '23:59';
  const isReserved = isReservedCheckbox.checked;
  const reservedTime = isReserved ? document.getElementById('reserved-time').value : '';
  const ticket = Number(document.getElementById('ticket-cost').value);
  const transitCost = Number(document.getElementById('transit-cost').value);
  const lat = Number(document.getElementById('spot-lat').value);
  const lng = Number(document.getElementById('spot-lng').value);
  const note = document.getElementById('spot-note').value.trim();
  const searchQuery = document.getElementById('spot-full-query').value || name;

  if (!name) {
    formError.textContent = '⚠ 請輸入或搜尋景點名稱！';
    return;
  }
  if (isReserved && !reservedTime) {
    formError.textContent = '⚠ 勾選有預約行程時，請指定準時抵達時間！';
    return;
  }
  if (ticket < 0 || transitCost < 0 || Number.isNaN(ticket) || Number.isNaN(transitCost)) {
    formError.textContent = '⚠ 門票與交通金額不可為負數或空白！';
    return;
  }

  const existingItem = editingId ? itinerary.find(i => i.id === editingId) : null;
  let finalPhoto = '';
  let isCustomPhoto = false;

  if (uploadedPhotoBase64) {
    finalPhoto = uploadedPhotoBase64;
    isCustomPhoto = true;
  } else if (existingItem && existingItem.name === name && existingItem.photo) {
    finalPhoto = existingItem.photo;
    isCustomPhoto = existingItem.isCustomPhoto;
  } else {
    submitBtn.disabled = true;
    submitBtn.textContent = '正在配對景點實景圖...';
    finalPhoto = await fetchLandmarkPhoto(name);
    submitBtn.disabled = false;
  }

  const spotObj = {
    id: editingId ? editingId : Date.now(),
    day,
    name,
    searchQuery,
    transportMode,
    openTime,
    closeTime,
    is24h,
    isReserved,
    reservedTime,
    ticket,
    transitCost,
    distanceKm: 0,
    lat,
    lng,
    photo: finalPhoto,
    isCustomPhoto,
    note: note || '自由探索行程'
  };

  if (editingId) {
    itinerary = itinerary.map(item => (item.id === editingId ? spotObj : item));
    resetFormMode();
  } else {
    itinerary.push(spotObj);
  }

  currentDayIndex = daysList.indexOf(day);
  if (currentDayIndex === -1) currentDayIndex = 0;

  await recalculateDayDistances(day);

  form.reset();
  uploadedPhotoBase64 = '';
  photoPreviewBox.classList.add('hidden');
  reservedTimeWrapper.classList.add('hidden');
  document.getElementById('auto-open-time').value = '00:00';
  document.getElementById('auto-close-time').value = '23:59';
  document.getElementById('ticket-cost').value = 0;
  document.getElementById('transit-cost').value = 0;

  saveAndRenderAll(true);
});

window.moveSpot = async function(id, direction) {
  const activeDay = daysList[currentDayIndex];
  const daySpots = itinerary.filter(item => item.day === activeDay);
  const idx = daySpots.findIndex(item => item.id === id);
  const targetIdx = idx + direction;

  if (idx < 0 || targetIdx < 0 || targetIdx >= daySpots.length) return;

  const temp = daySpots[idx];
  daySpots[idx] = daySpots[targetIdx];
  daySpots[targetIdx] = temp;

  const otherDays = itinerary.filter(item => item.day !== activeDay);
  itinerary = [...otherDays, ...daySpots];

  await recalculateDayDistances(activeDay);
  saveAndRenderAll(true);
};

async function recalculateDayDistances(targetDay) {
  const daySpots = itinerary.filter(item => item.day === targetDay);
  for (let i = 0; i < daySpots.length; i++) {
    const spot = daySpots[i];
    if (i === 0 && targetDay === daysList[0]) {
      spot.distanceKm = await getSmartDistanceKm(homeOrigin.lat, homeOrigin.lng, spot.lat, spot.lng, spot.transportMode);
      if (spot.transitCost === 0) spot.transitCost = estimateFare(spot.distanceKm, spot.transportMode);
    } else if (i === 0) {
      spot.distanceKm = 0;
    } else {
      const prev = daySpots[i - 1];
      spot.distanceKm = await getSmartDistanceKm(prev.lat, prev.lng, spot.lat, spot.lng, spot.transportMode);
      if (spot.transitCost === 0) spot.transitCost = estimateFare(spot.distanceKm, spot.transportMode);
    }
  }
}

window.editSpot = function(id) {
  const target = itinerary.find(item => item.id === id);
  if (!target) return;

  editingId = id;
  document.getElementById('trip-day').value = target.day;
  spotNameInput.value = target.name;
  transportSelect.value = target.transportMode;
  document.getElementById('auto-open-time').value = target.openTime;
  document.getElementById('auto-close-time').value = target.closeTime;
  document.getElementById('spot-full-query').value = target.searchQuery || target.name;
  isReservedCheckbox.checked = Boolean(target.isReserved);
  reservedTimeWrapper.classList.toggle('hidden', !target.isReserved);
  if (target.reservedTime) document.getElementById('reserved-time').value = target.reservedTime;

  document.getElementById('ticket-cost').value = target.ticket;
  document.getElementById('transit-cost').value = target.transitCost;
  document.getElementById('spot-lat').value = target.lat;
  document.getElementById('spot-lng').value = target.lng;
  document.getElementById('spot-note').value = target.note;

  if (target.photo) {
    photoPreviewImg.src = target.photo;
    photoPreviewBox.classList.remove('hidden');
  } else {
    photoPreviewBox.classList.add('hidden');
  }

  submitBtn.textContent = '儲存修改內容';
  cancelEditBtn.classList.remove('hidden');
  document.getElementById('sec-book').scrollIntoView({ behavior: 'smooth' });
};

cancelEditBtn.addEventListener('click', () => {
  resetFormMode();
  form.reset();
  photoPreviewBox.classList.add('hidden');
  reservedTimeWrapper.classList.add('hidden');
});

function resetFormMode() {
  editingId = null;
  uploadedPhotoBase64 = '';
  submitBtn.textContent = '貼入本頁手札';
  cancelEditBtn.classList.add('hidden');
  formError.textContent = '';
}

window.deleteSpot = async function(id) {
  if (!confirm('確定要從這頁手札中移除此景點嗎？')) return;
  const target = itinerary.find(i => i.id === id);
  itinerary = itinerary.filter(item => item.id !== id);
  if (editingId === id) resetFormMode();
  if (target) await recalculateDayDistances(target.day);
  saveAndRenderAll();
};

/* ================= 8. 智慧順路演算法 ================= */
document.getElementById('optimize-btn').addEventListener('click', async () => {
  const activeDay = daysList[currentDayIndex];
  const daySpots = itinerary.filter(item => item.day === activeDay);
  const hintEl = document.getElementById('route-hint');

  if (daySpots.length < 2) {
    hintEl.textContent = `⚠ ${activeDay} 至少需要 2 個景點才能計算順路順序！`;
    return;
  }

  hintEl.textContent = `🧭 正在優先鎖定「有預約/固定時間」行程，並結合營業時間與實際距離計算最順路線...`;

  const reservedSpots = daySpots
    .filter(s => s.isReserved && s.reservedTime)
    .sort((a, b) => a.reservedTime.localeCompare(b.reservedTime));

  const flexibleSpots = daySpots
    .filter(s => !s.isReserved || !s.reservedTime)
    .sort((a, b) => a.openTime.localeCompare(b.openTime));

  const optimized = [];

  if (reservedSpots.length > 0 && reservedSpots[0].reservedTime <= '10:30') {
    optimized.push(reservedSpots.shift());
  } else if (flexibleSpots.length > 0) {
    optimized.push(flexibleSpots.shift());
  } else {
    optimized.push(reservedSpots.shift());
  }

  while (flexibleSpots.length > 0 || reservedSpots.length > 0) {
    const current = optimized[optimized.length - 1];

    if (flexibleSpots.length === 0) {
      optimized.push(reservedSpots.shift());
      continue;
    }

    let bestIdx = 0;
    let bestScore = Infinity;

    for (let i = 0; i < flexibleSpots.length; i++) {
      const cand = flexibleSpots[i];
      const distKm = await getSmartDistanceKm(current.lat, current.lng, cand.lat, cand.lng, cand.transportMode);
      const [closeH, closeM] = cand.closeTime.split(':').map(Number);
      const closeMinutes = closeH * 60 + closeM;
      const score = distKm * 12 + closeMinutes / 45;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (reservedSpots.length > 0 && optimized.length >= 2 && reservedSpots[0].reservedTime <= '16:00') {
      optimized.push(reservedSpots.shift());
    } else {
      optimized.push(flexibleSpots.splice(bestIdx, 1)[0]);
    }
  }

  for (let i = 0; i < optimized.length; i++) {
    const spot = optimized[i];
    if (i === 0 && activeDay === daysList[0]) {
      spot.distanceKm = await getSmartDistanceKm(homeOrigin.lat, homeOrigin.lng, spot.lat, spot.lng, spot.transportMode);
      spot.transitCost = estimateFare(spot.distanceKm, spot.transportMode);
    } else if (i === 0) {
      spot.distanceKm = 0;
      spot.transitCost = 0;
    } else {
      const prev = optimized[i - 1];
      spot.distanceKm = await getSmartDistanceKm(prev.lat, prev.lng, spot.lat, spot.lng, spot.transportMode);
      spot.transitCost = estimateFare(spot.distanceKm, spot.transportMode);
    }
  }

  const otherDays = itinerary.filter(item => item.day !== activeDay);
  itinerary = [...otherDays, ...optimized];

  hintEl.textContent = `✨ 已完成 ${activeDay} 順路排程（已配合預約時間並更新地圖虛線與車資）！`;
  saveAndRenderAll(true);
});

/* ================= 9. 冊子翻頁與每日頁面渲染 ================= */
function syncDaySelectors() {
  const tripDaySelect = document.getElementById('trip-day');
  const tabsContainer = document.getElementById('day-tabs-container');
  const activeDay = daysList[currentDayIndex];

  tripDaySelect.innerHTML = daysList
    .map(d => `<option value="${d}" ${d === activeDay ? 'selected' : ''}>${d}</option>`)
    .join('');

  tabsContainer.innerHTML = daysList
    .map(
      (d, idx) =>
        `<button type="button" class="day-tab ${idx === currentDayIndex ? 'active' : ''}" data-index="${idx}">${d}</button>`
    )
    .join('');

  tabsContainer.querySelectorAll('.day-tab').forEach(btn => {
    btn.addEventListener('click', () => flipToPage(Number(btn.dataset.index)));
  });

  document.getElementById('memo-active-day-badge').textContent = activeDay;
}

function flipToPage(newIndex) {
  if (newIndex < 0 || newIndex >= daysList.length) return;
  const pageEl = document.getElementById('book-page-view');
  pageEl.classList.add('flipping');

  setTimeout(() => {
    currentDayIndex = newIndex;
    syncDaySelectors();
    renderBookPage();
    renderMapAndPostcards(true);
    renderMemos();
    pageEl.classList.remove('flipping');
  }, 160);
}

document.getElementById('prev-page-btn').addEventListener('click', () => flipToPage(currentDayIndex - 1));
document.getElementById('next-page-btn').addEventListener('click', () => flipToPage(currentDayIndex + 1));

document.getElementById('add-day-btn').addEventListener('click', () => {
  daysList.push(`Day ${daysList.length + 1}`);
  flipToPage(daysList.length - 1);
  saveAndRenderAll();
});

function renderBookPage() {
  const activeDay = daysList[currentDayIndex];
  document.getElementById('page-title').textContent = `${activeDay} 行程手札`;
  document.getElementById('page-indicator').textContent = `第 ${currentDayIndex + 1} 頁 / 共 ${daysList.length} 頁`;
  document.getElementById('prev-page-btn').disabled = currentDayIndex === 0;
  document.getElementById('next-page-btn').disabled = currentDayIndex === daysList.length - 1;

  const daySpots = itinerary.filter(item => item.day === activeDay);
  const listEl = document.getElementById('itinerary-list');
  listEl.innerHTML = '';

  if (daySpots.length === 0) {
    listEl.innerHTML = `<li class="timeline-item">這一頁還是空白的棉紙，從左側搜尋真實地標貼入今天的行程吧！</li>`;
    return;
  }

  daySpots.forEach((spot, index) => {
    let distInfo = '';
    if (index === 0 && activeDay === daysList[0]) {
      distInfo = `從「${homeOrigin.name}」出發約 ${spot.distanceKm} km（${transportLabels[spot.transportMode]}）`;
    } else if (index === 0) {
      distInfo = `當日首站集合出發`;
    } else {
      distInfo = `距上一站約 ${spot.distanceKm} km（${transportLabels[spot.transportMode]}）`;
    }

    const hoursLabel = spot.is24h ? '24 小時營業' : `${spot.openTime} ~ ${spot.closeTime}`;
    const googleMapsPlaceUrl = buildGoogleMapsPlaceUrl(spot);

    const li = document.createElement('li');
    li.className = `timeline-item ${spot.isReserved ? 'is-reserved-item' : ''}`;
    li.innerHTML = `
      <div class="item-top">
        <div>
          <span class="order-badge">第 ${index + 1} 站</span>
          <strong>${spot.name}</strong>
          ${spot.isReserved ? `<span class="reserved-badge">🔒 預約 ${spot.reservedTime}</span>` : ''}
        </div>
        <span style="font-size:0.85rem; font-weight:700;">小計 NT$ ${(spot.ticket + spot.transitCost).toLocaleString()}</span>
      </div>
      <div class="item-meta">
        🕒 ${hoursLabel} ｜ 🧭 ${distInfo}
      </div>
      <div class="cost-pills">
        <span class="cost-pill">🎟️ 成人門票：NT$ ${spot.ticket}</span>
        <span class="cost-pill">${spot.transportMode === 'flight' ? '✈️ 機票費' : '🚃 交通費'}：NT$ ${spot.transitCost}</span>
      </div>
      <p style="font-size:0.85rem;">${spot.note}</p>
      <div class="item-actions">
        <button type="button" class="btn-sm" onclick="moveSpot(${spot.id}, -1)" ${index === 0 ? 'disabled' : ''}>⬆️ 上移</button>
        <button type="button" class="btn-sm" onclick="moveSpot(${spot.id}, 1)" ${index === daySpots.length - 1 ? 'disabled' : ''}>⬇️ 下移</button>
        <button type="button" class="btn-sm" onclick="focusSpotOnMap(${spot.lat}, ${spot.lng})">📌 地圖圖釘</button>
        <a class="btn-sm" href="${googleMapsPlaceUrl}" target="_blank" rel="noopener">🗺️ Google Maps 地標</a>
        <button type="button" class="btn-sm" onclick="editSpot(${spot.id})">✏️ 編輯</button>
        <button type="button" class="btn-sm delete" onclick="deleteSpot(${spot.id})">🗑️ 撕除</button>
      </div>
    `;
    listEl.appendChild(li);
  });
}

/* ================= 10. 獨立渲染「有預約 / 固定時間」必去行程看板 ================= */
function renderReservedBoard() {
  const container = document.getElementById('reserved-list-container');
  const reservedItems = itinerary
    .filter(item => item.isReserved)
    .sort((a, b) => a.day.localeCompare(b.day) || (a.reservedTime || '').localeCompare(b.reservedTime || ''));

  if (reservedItems.length === 0) {
    container.innerHTML = `<p style="color:var(--ink-muted); font-size:0.88rem;">目前尚未標記任何「有預約 / 固定時間」行程。若要看表演或預約餐廳，可在新增時勾選鎖定！</p>`;
    return;
  }

  container.innerHTML = reservedItems
    .map(item => {
      const gmapUrl = buildGoogleMapsPlaceUrl(item);
      return `
        <article class="reserved-ticket-card">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem;">
              <span class="tag-pill">${item.day}</span>
              <span class="ticket-time-stamp">⏰ ${item.reservedTime || '指定時段'}</span>
            </div>
            <h4 style="font-size:1rem; margin-bottom:0.25rem;">${item.name}</h4>
            <p style="font-size:0.82rem; color:var(--ink-muted); margin-bottom:0.5rem;">${item.note}</p>
          </div>
          <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
            <a class="btn-sm" href="${gmapUrl}" target="_blank" rel="noopener">🗺️ 開啟地標</a>
            <button type="button" class="btn-sm" onclick="jumpToDayAndEdit('${item.day}', ${item.id})">✏️ 調整時間</button>
          </div>
        </article>
      `;
    })
    .join('');
}

window.jumpToDayAndEdit = function(dayName, id) {
  const dIdx = daysList.indexOf(dayName);
  if (dIdx !== -1) flipToPage(dIdx);
  editSpot(id);
};

/* ================= 11. 互動地圖圖釘（虛線串聯）與明信片牆 ================= */
function renderMapAndPostcards(autoFit = false) {
  if (!mapInstance || !markerLayerGroup || !routeLineLayer) return;
  markerLayerGroup.clearLayers();
  routeLineLayer.clearLayers();

  const gallery = document.getElementById('postcard-gallery');
  gallery.innerHTML = '';

  const bounds = [[homeOrigin.lat, homeOrigin.lng]];
  const activeDay = daysList[currentDayIndex];
  const activeDayCoords = [];

  // 1. 釘上「🏠 家的出發地」圖釘
  const homeIcon = L.divIcon({
    className: '',
    html: `<div class="home-pin-icon" title="出發地">🏠</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
  L.marker([homeOrigin.lat, homeOrigin.lng], { icon: homeIcon })
    .bindPopup(`<strong>🏠 ${homeOrigin.name}</strong><br><small>旅程起點</small>`)
    .addTo(markerLayerGroup);

  if (activeDay === daysList[0]) {
    activeDayCoords.push([homeOrigin.lat, homeOrigin.lng]);
  }

  // 2. 釘上各景點圖釘與明信片牆
  itinerary.forEach((spot, idx) => {
    const displayPhoto = spot.photo || UNIFIED_DEFAULT_PHOTO;
    bounds.push([spot.lat, spot.lng]);
    if (spot.day === activeDay) {
      activeDayCoords.push([spot.lat, spot.lng]);
    }

    const pinIcon = L.divIcon({
      className: '',
      html: `<div class="vintage-pin-icon"><span>${idx + 1}</span></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 28],
      popupAnchor: [0, -28]
    });

    const gmapPlaceUrl = buildGoogleMapsPlaceUrl(spot);
    const hoursLabel = spot.is24h ? '24 小時營業' : `${spot.openTime}-${spot.closeTime}`;
    const photoStatusLabel = spot.isCustomPhoto
      ? '📷 個人現場實拍照'
      : spot.photo
      ? '🏞️ 預設景點實景圖'
      : '🖼️ 復古手帳預設底圖';

    const popupHtml = `
      <div class="popup-postcard">
        <span class="stamp-mark">${spot.day}</span>
        <img src="${displayPhoto}" alt="${spot.name}" onerror="this.onerror=null;this.src='${UNIFIED_DEFAULT_PHOTO}';">
        <strong>${spot.name}</strong>
        <p style="font-size:0.74rem; color:#7d746d; margin:2px 0;">
          🕒 ${hoursLabel} ${spot.isReserved ? `｜ 🔒 ${spot.reservedTime}` : ''}
        </p>
        <p style="font-size:0.76rem; margin-bottom:4px;">${spot.note}</p>
        <a href="${gmapPlaceUrl}" target="_blank" rel="noopener" style="font-size:0.74rem; color:#a66a58; font-weight:700;">
          🗺️ 開啟 Google Maps 地標 ↗
        </a>
      </div>
    `;

    L.marker([spot.lat, spot.lng], { icon: pinIcon })
      .bindPopup(popupHtml)
      .addTo(markerLayerGroup);

    const card = document.createElement('article');
    card.className = 'polaroid-card';
    card.innerHTML = `
      <img src="${displayPhoto}" alt="${spot.name}" loading="lazy" onerror="this.onerror=null;this.src='${UNIFIED_DEFAULT_PHOTO}';">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <strong>${spot.name}</strong>
        <span class="tag-pill">${spot.day}</span>
      </div>
      <p style="font-size:0.78rem; color:var(--ink-muted); margin-top:0.2rem;">
        ${photoStatusLabel} ｜ 🕒 ${hoursLabel}
      </p>
      <p style="font-size:0.83rem; margin-top:0.25rem;">${spot.note}</p>
      <div class="card-photo-actions">
        <a class="upload-badge-btn" href="${gmapPlaceUrl}" target="_blank" rel="noopener">🗺️ Google Maps 地標</a>
        <label class="upload-badge-btn">
          📷 上傳實拍照替換
          <input type="file" accept="image/*" style="display:none;" onchange="uploadCardPhoto(${spot.id}, this)">
        </label>
      </div>
    `;
    gallery.appendChild(card);
  });

  // 3. 在當日景點之間繪製「復古虛線」串聯動線
  if (activeDayCoords.length >= 2) {
    L.polyline(activeDayCoords, {
      color: '#a66a58',
      weight: 3.5,
      dashArray: '7, 9',
      opacity: 0.9
    }).addTo(routeLineLayer);
  }

  if (autoFit && bounds.length > 0) {
    mapInstance.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
  }
}

window.focusSpotOnMap = function(lat, lng) {
  document.getElementById('sec-map').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => {
    mapInstance.invalidateSize();
    mapInstance.setView([lat, lng], 15);
  }, 300);
};

document.getElementById('fit-map-btn').addEventListener('click', () => {
  mapInstance.invalidateSize();
  renderMapAndPostcards(true);
});

/* ================= 12. 旅費預算計算 ================= */
const budgetInput = document.getElementById('total-budget-input');
budgetInput.value = totalBudget;

budgetInput.addEventListener('input', () => {
  const val = Number(budgetInput.value);
  if (val >= 0) {
    totalBudget = val;
    saveAndRenderAll();
  }
});

function renderBudget() {
  const totalTickets = itinerary.reduce((sum, item) => sum + Number(item.ticket || 0), 0);
  const totalTransit = itinerary.reduce((sum, item) => sum + Number(item.transitCost || 0), 0);
  const totalSpent = totalTickets + totalTransit;
  const remaining = totalBudget - totalSpent;
  const percent = totalBudget > 0 ? Math.min(100, Math.round((totalSpent / totalBudget) * 100)) : 100;

  document.getElementById('display-budget').textContent = `NT$ ${totalBudget.toLocaleString()}`;
  document.getElementById('display-tickets').textContent = `NT$ ${totalTickets.toLocaleString()}`;
  document.getElementById('display-transit').textContent = `NT$ ${totalTransit.toLocaleString()}`;
  document.getElementById('display-remaining').textContent = `NT$ ${remaining.toLocaleString()}`;

  const bar = document.getElementById('budget-progress-bar');
  const statusText = document.getElementById('budget-status-text');
  bar.style.width = `${percent}%`;

  if (remaining < 0) {
    bar.style.background = '#9e4747';
    statusText.textContent = `⚠ 注意：門票與交通/機票合計已超出預算 NT$ ${Math.abs(remaining).toLocaleString()}！`;
  } else {
    bar.style.background = 'var(--accent-sage)';
    statusText.textContent = `✅ 旅費分配充足（門票與機票/車資共 NT$ ${totalSpent.toLocaleString()}，佔預算 ${percent}%）。`;
  }
}

/* ================= 13. 分類式隨行旅遊備忘錄 ================= */
const memoCategoryDescriptions = {
  luggage: '🧳 記錄護照、簽證、機票憑證、網卡、充電器與衣物等行前必帶物品。',
  souvenir: '🎁 記錄當地限定零食、藥妝、明信片或要幫親友代購的伴手禮清單。',
  daily: '📅 針對目前手札頁面（當天行程地點）的專屬提醒、預約時間或注意事項。'
};

document.querySelectorAll('.memo-cat-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.memo-cat-tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentMemoCategory = btn.dataset.cat;
    document.getElementById('memo-category-desc').textContent = memoCategoryDescriptions[currentMemoCategory];
    renderMemos();
  });
});

const memoInput = document.getElementById('memo-input');
const memoError = document.getElementById('memo-error');

document.getElementById('add-memo-btn').addEventListener('click', () => {
  const text = memoInput.value.trim();
  if (!text) {
    memoError.textContent = '⚠ 請輸入備忘錄內容再寫入！';
    return;
  }
  memoError.textContent = '';
  const activeDay = daysList[currentDayIndex];

  memos.push({
    id: Date.now(),
    category: currentMemoCategory,
    day: currentMemoCategory === 'daily' ? activeDay : '',
    text,
    done: false
  });

  memoInput.value = '';
  saveAndRenderAll();
});

window.toggleMemo = function(id) {
  memos = memos.map(m => (m.id === id ? { ...m, done: !m.done } : m));
  saveAndRenderAll();
};

window.deleteMemo = function(id) {
  memos = memos.filter(m => m.id !== id);
  saveAndRenderAll();
};

function renderMemos() {
  const list = document.getElementById('memo-list');
  const activeDay = daysList[currentDayIndex];
  list.innerHTML = '';

  const filtered = memos.filter(m => {
    if (currentMemoCategory === 'daily') {
      return m.category === 'daily' && m.day === activeDay;
    }
    return m.category === currentMemoCategory;
  });

  if (filtered.length === 0) {
    list.innerHTML = `<li class="memo-item" style="color:var(--ink-muted);">此分類目前還沒有項目，在上方輸入新增吧！</li>`;
    return;
  }

  filtered.forEach(m => {
    const li = document.createElement('li');
    li.className = `memo-item ${m.done ? 'done' : ''}`;
    li.innerHTML = `
      <label style="display:flex; align-items:center; gap:0.5rem; cursor:pointer; margin:0;">
        <input type="checkbox" ${m.done ? 'checked' : ''} onchange="toggleMemo(${m.id})" style="width:auto;">
        <span>${m.text}</span>
      </label>
      <button type="button" class="btn-sm delete" onclick="deleteMemo(${m.id})">刪除</button>
    `;
    list.appendChild(li);
  });
}

/* ================= 14. 統一儲存與初始啟動 ================= */
function saveAndRenderAll(fitMap = false) {
  localStorage.setItem('vintage_home_v9', JSON.stringify(homeOrigin));
  localStorage.setItem('vintage_days_v9', JSON.stringify(daysList));
  localStorage.setItem('vintage_itinerary_v9', JSON.stringify(itinerary));
  localStorage.setItem('vintage_memos_v9', JSON.stringify(memos));
  localStorage.setItem('vintage_budget_v9', totalBudget);

  syncDaySelectors();
  renderBookPage();
  renderReservedBoard();
  renderMapAndPostcards(fitMap);
  renderBudget();
  renderMemos();
}

document.querySelectorAll('.nav-link').forEach(link => {
  link.addEventListener('click', () => {
    document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
    link.classList.add('active');
    closeTabletDrawer();
    if (link.getAttribute('href') === '#sec-map' && mapInstance) {
      setTimeout(() => mapInstance.invalidateSize(), 200);
    }
  });
});

initVintageMap();
saveAndRenderAll(true);