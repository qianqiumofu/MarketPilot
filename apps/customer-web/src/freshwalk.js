import './freshwalk.css';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const STORAGE_KEY = 'marketpilot-unified-v1';
const greeting = '你好，我是小鲜，你的随身导购。\n想买点什么？告诉我商品或单价范围，我帮你挑选，再带你去对应的商品区。';
let saved;
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { saved = null; }
const state = {
  config: null, catalog: [], products: [], total: 0,
  filters: saved?.filters && typeof saved.filters === 'object' ? saved.filters : {},
  messages: Array.isArray(saved?.messages) ? saved.messages.filter(m => ['user', 'assistant'].includes(m.role) && typeof m.text === 'string').slice(-80) : [],
  location: typeof saved?.location === 'string' ? saved.location : 'entrance',
  displayLimit: 6, busy: false, revision: 0, route: null, targetProduct: null,
  imageProduct: null, imageZone: null, imageController: null,
  list: Array.isArray(saved?.list) ? saved.list.filter(id => typeof id === 'string') : []
};
if (!state.messages.length) state.messages.push({ role: 'assistant', text: greeting, time: Date.now() });
let toastTimer;
function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.classList.toggle('error', error); el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, error ? 6500 : 3500);
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ filters: state.filters, messages: state.messages.slice(-80), location: state.location, list: state.list })); } catch { /* Browsers may disable local storage. */ }
}
async function api(url, options = {}) {
  const response = await fetch(url.startsWith('/api/') ? (import.meta.env.VITE_API_BASE_URL || '/api') + url.slice(4) : url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || (typeof data.detail === 'string' ? data.detail : '请求失败，请稍后重试。'));
  return data;
}
function setBusy(value) {
  state.busy = value;
  $$('#chat-form button, #chat-form textarea, .chat-suggestions button, .category-tabs button, #filter-form input, #filter-form select, #filter-form button, #reset-chat, #upload-button').forEach(el => { el.disabled = value || !state.config; });
  if (!value) $('#send-button').disabled = !state.config || !$('#chat-input').value.trim();
}
function renderMessages() {
  $('#chat-log').innerHTML = state.messages.map(message => {
    const date = new Date(message.time);
    const time = Number.isNaN(date.valueOf()) ? '' : date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `<div class="chat-message ${message.role}"><div class="message-label">${message.role === 'assistant' ? '<span class="mini-avatar">✳</span> 小鲜导购' : '你'}</div><div class="message-bubble">${escape(message.text)}</div><div class="message-time">${escape(time)}</div></div>`;
  }).join('');
  $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
}
function addMessage(role, text) { state.messages.push({ role, text, time: Date.now() }); state.messages = state.messages.slice(-80); renderMessages(); save(); }
function showTyping() {
  $('#chat-log').insertAdjacentHTML('beforeend', '<div class="chat-message" id="typing"><div class="message-bubble typing-bubble" aria-label="小鲜正在回复"><i></i><i></i><i></i></div></div>');
  $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
}
function updateControls() {
  const f = state.filters;
  $$('.category-tabs button').forEach(button => { const selected = button.dataset.category === (f.category || ''); button.classList.toggle('selected', selected); button.setAttribute('aria-pressed', String(selected)); });
  $('#min-price').value = f.minPrice ?? ''; $('#max-price').value = f.maxPrice ?? '';
  $('#price-unit').value = f.unit || ''; $('#sort-select').value = f.sort || 'recommended';
  const tags = [];
  if (f.query) tags.push(`找：${f.query}`);
  if (f.minPrice !== undefined || f.maxPrice !== undefined) tags.push(`${f.minPrice ?? 0}～${f.maxPrice ?? '不限'} 元${f.unit ? '/' + f.unit : '（按标示单位）'}`);
  if (f.unit && f.minPrice === undefined && f.maxPrice === undefined) tags.push(`每${f.unit}`);
  if (f.count) tags.push(`推荐 ${f.count} 款`);
  const el = $('#active-filters'); el.hidden = !tags.length;
  el.innerHTML = tags.map(tag => `<span>${escape(tag)}</span>`).join('') + (tags.length ? '<button id="clear-filters" type="button">清除条件</button>' : '');
}
function priceFor(product) {
  if (state.filters.unit === '公斤' && product.unit === '斤') return {price: product.price * 2, unit: '公斤'};
  if (state.filters.unit === '斤' && product.unit === '公斤') return {price: product.price / 2, unit: '斤'};
  return {price:product.price, unit:product.unit};
}
function renderProducts() {
  $('#result-count').textContent = state.products.length < state.total ? `推荐 ${state.products.length} / ${state.total} 款` : `${state.total} 款可选好物`;
  const selected = state.products.slice(0, state.displayLimit);
  $('#product-grid').innerHTML = selected.length ? selected.map(product => {
    const p = priceFor(product);
    const inList = state.list.includes(product.id);
    return `<article class="product-card ${state.targetProduct?.id === product.id ? 'targeted' : ''}" data-detail="${escape(product.id)}"><div class="product-art" data-zone="${escape(product.zoneId)}"><span class="stock-tag">${product.stock > 0 ? '有货 · 新鲜在架' : '暂时缺货'}</span><span class="product-emoji" aria-hidden="true">${escape(product.icon)}</span></div><div class="product-info"><div class="product-name-row"><h3>${escape(product.name)}</h3><span class="product-zone">${escape(product.zoneName)}</span></div><p class="product-desc" title="${escape(product.description)}">${escape(product.description)}</p><div class="product-bottom"><span class="price"><span class="currency">¥</span>${p.price.toFixed(2)}<span class="unit">/${escape(p.unit)}</span></span><div class="product-actions"><button class="list-add ${inList ? 'in-list' : ''}" data-list-add="${escape(product.id)}" aria-label="加入购物清单">🧺</button><button class="go-button" data-product="${escape(product.id)}" aria-label="带我去找${escape(product.name)}">带我去 <span>↗</span></button></div></div></div></article>`;
  }).join('') : '<div class="empty-state"><div class="empty-icon">🌱</div><strong>换个条件，再找找新鲜</strong><p>暂时没有符合条件且有库存的商品。<br>试试放宽价格范围，或选择其他类别。</p><button id="empty-reset">查看全部商品</button></div>';
  $('#show-more').hidden = state.products.length <= state.displayLimit;
  $('#show-more').innerHTML = `再看看其他 ${state.products.length - selected.length} 款 <span>↓</span>`;
}
async function loadProducts() {
  const revision = ++state.revision;
  await refreshCatalog();
  updateControls();
  const params = new URLSearchParams(Object.entries(state.filters));
  try {
    const data = await api(`/api/shopper/products?${params}`);
    if (revision !== state.revision) return;
    state.products = state.filters.count ? data.products.slice(0, state.filters.count) : data.products;
    state.total = data.total; state.displayLimit = 6;
    renderProducts(); save();
  } catch (error) { if (revision === state.revision) toast(error.message, true); }
}
async function sendMessage(text) {
  if (!text.trim() || state.busy || !state.config) return;
  const revision = ++state.revision;
  setBusy(true);
  await refreshCatalog();
  addMessage('user', text.trim()); $('#chat-input').value = ''; showTyping();
  try {
    const data = await api('/api/shopper/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text.trim(), filters: state.filters }) });
    addMessage('assistant', data.reply);
    if (revision === state.revision && data.filters) { state.filters = data.filters; updateControls(); save(); }
    if (revision === state.revision && !data.keepResults) {
      state.filters = data.effective_filters || data.filters; state.products = data.products.length ? data.products : (data.alternatives || []); state.total = data.products.length ? data.total : (data.alternatives || []).length; state.displayLimit = 6;
      updateControls(); renderProducts(); save();
    }
  } catch (error) {
    addMessage('assistant', `暂时没能完成查询：${error.message} 请稍后重试。`);
    $('#chat-input').value = text;
  } finally { $('#typing')?.remove(); setBusy(false); $('#chat-input').focus({ preventScroll: true }); }
}

const svgText = (x, y, text, attributes = '') => `<text x="${x}" y="${y}" ${attributes}>${escape(text)}</text>`;
const LEG_COLORS = ['#17654e', '#d9772f', '#3f6fb5', '#8a4fbf', '#c2447e', '#2f8f83'];
const legColor = index => LEG_COLORS[index % LEG_COLORS.length];
function offsetPoint(point, before, after, amount) {
  const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy) || 1;
  return [point.x + (-dy / length) * amount, point.y + (dx / length) * amount];
}
function routeLayers(route) {
  if (!route?.legs?.length) return '';
  return route.legs.map((leg, index) => {
    if (leg.length < 2) return '';
    const color = legColor(index), offset = index * 3;
    const shifted = leg.map((point, i) => offsetPoint(point, leg[Math.max(0, i - 1)], leg[Math.min(leg.length - 1, i + 1)], offset));
    const layers = [`<polyline class="route-line" stroke="${color}" points="${shifted.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}"/>`];
    const middle = Math.floor((leg.length - 1) / 2), a = leg[middle], b = leg[middle + 1];
    if (a && b) {
      const [mx, my] = offsetPoint({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, a, b, offset);
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      layers.push(`<path d="M-5,-4 L5,0 L-5,4 Z" fill="${color}" transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${angle.toFixed(1)})"/>`);
    }
    const end = leg.at(-1);
    layers.push(`<circle cx="${end.x}" cy="${end.y}" r="9" fill="${color}" stroke="#fff" stroke-width="2.5"/>${svgText(end.x, end.y + 3.5, String(index + 1), 'fill="#fff" font-size="10" font-weight="700" text-anchor="middle"')}`);
    return layers.join('');
  }).join('');
}
function renderMap() {
  if (!state.config) return;
  const { zones, nodes } = state.config;
  const start = nodes[state.location];
  const route = state.route;
  const map = $('#store-map');
  map.innerHTML = `<title id="svg-map-title">超市商品区地图${route ? (route.multi ? '：购物清单路线' : '：到' + escape(route.zoneName) + '的路线') : ''}</title><desc id="svg-map-description">上方为北。蓝绿色圆点是当前位置，虚线是沿通道行走的路线。区域可点击导航。</desc><defs><pattern id="map-dots" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="#e2e7d8"/></pattern></defs><rect x="20" y="18" width="680" height="415" rx="14" fill="url(#map-dots)" stroke="#e5eadd"/>${svgText(682, 38, 'N', 'fill="#a3af96" font-size="12" text-anchor="middle"')}<path d="m682 46-4 8h8Z" fill="#a3af96"/>${svgText(61, 197, '主 通 道', 'fill="#b4bcaa" font-size="10" letter-spacing="2"')}${zones.map(zone => {
    const x = zone.x + zone.width / 2, y = zone.y;
    return `<g class="map-zone ${route && (route.multi ? route.zones.includes(zone.id) : route.zoneId === zone.id) ? 'target' : ''}" data-zone="${escape(zone.id)}" tabindex="0" role="button" aria-label="导航到${escape(zone.name)}"><rect class="zone-base" x="${zone.x}" y="${y}" width="${zone.width}" height="${zone.height}" rx="12" fill="${zone.color}" stroke="${zone.color}"/>${svgText(x, y + 38, zone.icon, 'font-size="26" text-anchor="middle"')}${svgText(x, y + 64, zone.name, 'fill="#53674c" font-size="15" font-weight="600" text-anchor="middle"')}${svgText(x, y + 84, zone.label, 'fill="#839076" font-size="9" text-anchor="middle"')}<path d="M${x - 12} ${['dairy'].includes(zone.id) ? y + zone.height : zone.y < 190 ? y + zone.height : y}h24" stroke="#fff" stroke-width="4"/></g>`;
  }).join('')}<rect x="532" y="387" width="105" height="28" rx="7" fill="#e8eddf"/>${svgText(584, 405, '收银台', 'fill="#829174" font-size="12" text-anchor="middle"')}${svgText(360, 438, '门 店 入 口', 'fill="#80926f" font-size="11" text-anchor="middle"')}${routeLayers(route)}<circle cx="${start.x}" cy="${start.y}" r="15" fill="#17654e15"/><circle cx="${start.x}" cy="${start.y}" r="9" fill="#17654e" stroke="#fff" stroke-width="3"/>${svgText(start.x, start.y + 3, '●', 'fill="white" font-size="8" text-anchor="middle"')}`;
  renderRoutePanel();
}
function renderRoutePanel() {
  const panel = $('#route-panel'), route = state.route;
  if (!route) {
    panel.innerHTML = '<div class="route-empty-icon">⌁</div><h3>从心仪的商品<br>开始你的路线</h3><p class="route-description">点击商品的“带我去”，或选择地图上的商品区，小鲜会为你规划路线。</p><button class="route-quick-link" data-zone="vegetables">先逛逛蔬菜区 ↗</button>';
    return;
  }
  if (route.multi) {
    panel.innerHTML = `<div class="route-eyebrow">SHOPPING LIST</div><div class="route-target"><span aria-hidden="true">🧺</span><h3>清单购物路线</h3></div><div class="route-product-name">从${escape(route.fromName)}出发，顺路经过 ${route.stops.length} 个区域<br>${route.stops.map(stop => escape(stop.zoneName)).join(' → ')}</div><div class="route-legs">${route.stops.map((stop, i) => `<span><i style="background:${legColor(i)}"></i>第${i + 1}段 · 前往${escape(stop.zoneName)}（累计${stop.distance}米）</span>`).join('')}</div><div class="route-distance"><div><strong>${route.distance}</strong>米<small>约行走距离</small></div><div><strong>${route.minutes}</strong>分钟<small>预计到达</small></div></div><ol class="route-steps">${route.steps.map((step, i) => `<li><span>${i + 1}</span><div>${escape(step)}</div></li>`).join('')}</ol><button class="clear-route">结束导航</button>`;
    return;
  }
  const zone = state.config.zones.find(item => item.id === route.zoneId);
  panel.innerHTML = `<div class="route-eyebrow">LET'S GO</div><div class="route-target"><span aria-hidden="true">${escape(zone.icon)}</span><h3>前往${escape(route.zoneName)}</h3></div><div class="route-product-name">${state.targetProduct ? '寻找：' + escape(state.targetProduct.name) + '<br>' : ''}从${escape(route.fromName)}出发</div><div class="route-distance"><div><strong>${route.distance}</strong>米<small>约行走距离</small></div><div><strong>${route.minutes}</strong>分钟<small>预计到达</small></div></div><ol class="route-steps">${route.steps.map((step, i) => `<li><span>${i + 1}</span><div>${escape(step)}</div></li>`).join('')}</ol><button class="clear-route">结束导航</button>`;
}
let routeRevision = 0;
async function navigateTo(zoneId, product = null, scroll = true) {
  const revision = ++routeRevision;
  try {
    const route = await api(`/api/shopper/route?${new URLSearchParams({ from: state.location, zone: zoneId })}`);
    if (revision !== routeRevision) return;
    state.route = route; state.targetProduct = product; renderMap(); renderProducts();
    if (scroll) $('#map-section').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    toast(route.distance ? `已规划到${route.zoneName}的路线，约 ${route.distance} 米` : `你已在${route.zoneName}`);
  } catch (error) { if (revision === routeRevision) toast(error.message, true); }
}

function listProducts() {
  return state.list.map(id => state.catalog.find(product => product.id === id)).filter(product => product && product.stock > 0);
}
function renderListCount() {
  const el = $('#list-count'); el.textContent = state.list.length; el.hidden = !state.list.length;
}
function toggleListItem(id) {
  if (state.list.includes(id)) state.list = state.list.filter(item => item !== id);
  else if (state.catalog.some(product => product.id === id)) state.list.push(id);
  save(); renderListCount(); renderList();
  const add = $('#detail-add');
  if (add.dataset.listAdd === id) { add.textContent = state.list.includes(id) ? '移出清单' : '加入清单'; add.classList.toggle('in-list', state.list.includes(id)); }
  renderProducts();
  toast(state.list.includes(id) ? '已加入购物清单' : '已移出购物清单');
}
function renderList() {
  const items = listProducts();
  $('#list-empty').hidden = items.length > 0;
  $('#list-items').innerHTML = items.map(product => `<li><span class="item-icon">${escape(product.icon)}</span><div class="item-info"><strong>${escape(product.name)}</strong><small>${escape(product.zoneName)} · ¥${product.price.toFixed(2)}/${escape(product.unit)}</small></div><button class="item-remove" data-remove="${escape(product.id)}" aria-label="移除${escape(product.name)}">×</button></li>`).join('');
  $('#list-total').textContent = `共 ${items.length} 种商品 · 按标示单位选购，未计算结账金额`;
  $('#plan-list').disabled = items.length === 0;
}
function clearList() { state.list = []; save(); renderListCount(); renderList(); renderProducts(); }
async function openProductDetail(id) {
  await refreshCatalog();
  const product = state.catalog.find(item => item.id === id);
  if (!product) return;
  const p = priceFor(product);
  $('#detail-icon').textContent = product.icon;
  $('#detail-name').textContent = product.name;
  $('#detail-zone').textContent = product.zoneName;
  $('#detail-category').textContent = product.category;
  $('#detail-price').innerHTML = `<span class="currency">¥</span>${p.price.toFixed(2)}<span class="unit">/${escape(p.unit)}</span>`;
  $('#detail-stock').textContent = product.stock > 0 ? `有货 · 库存 ${product.stock} · ${product.shelfId}` : '暂时缺货';
  $('#detail-desc').textContent = product.description;
  $('#detail-go').dataset.product = product.id;
  $('#detail-add').dataset.listAdd = product.id;
  $('#detail-add').textContent = state.list.includes(product.id) ? '移出清单' : '加入清单';
  $('#detail-add').classList.toggle('in-list', state.list.includes(product.id));
  $('#product-dialog').showModal();
}
async function planListRoute() {
  await refreshCatalog();
  const zoneIds = [...new Set(listProducts().map(product => product.zoneId))];
  if (!zoneIds.length) { toast('清单商品已缺货，请重新选择。', true); return; }
  navigateMulti(zoneIds);
}
async function navigateMulti(zoneIds) {
  const revision = ++routeRevision;
  try {
    const route = await api(`/api/shopper/route-multi?${new URLSearchParams({ from: state.location, zones: zoneIds.join(',') })}`);
    if (revision !== routeRevision) return;
    state.route = route; state.targetProduct = null; renderMap(); renderProducts();
    $('#list-dialog').close();
    $('#map-section').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    toast(`已规划清单路线，共 ${route.stops.length} 站，约 ${route.distance} 米`);
  } catch (error) { if (revision === routeRevision) toast(error.message, true); }
}

async function imageData(file) {
  const raw = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('图片读取失败，请换一张图片。')); reader.readAsDataURL(file); });
  const image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('文件不是有效图片，请上传 JPG、PNG 或 WebP。')); img.src = raw; });
  if (!image.width || !image.height) throw new Error('图片无法读取，请重新上传。');
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .86);
}
async function openImage(file) {
  if (!file || !state.config) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast('请上传 JPG、PNG 或 WebP 图片。', true); return; }
  if (file.size > 5 * 1024 * 1024) { toast('图片需小于 5MB，请压缩后重试。', true); return; }
  try {
    await refreshCatalog();
    const data = await imageData(file);
    state.imageProduct = null; state.imageZone = null; state.imageController?.abort();
    $('#image-preview').src = data; $('#image-product-select').value = ''; $('#image-zone-select').value = ''; $('#confirm-image').disabled = true;
    $('#recognition-candidates').innerHTML = '';
    $('#recognition-status').textContent = state.config.visionMode === 'mock' ? '演示识别使用文件名规则，识别后请确认商品。也可以手动选择。' : '正在识别图片，请确认候选商品。';
    $('#image-dialog').showModal();
    
    const controller = new AbortController(); state.imageController = controller;
    try {
      const form = new FormData(); form.append('image', file);
      const vision = await api('/api/vision/recognize', { method: 'POST', body: form, signal: controller.signal });
      const items = await api('/api/recommendations/by-vision', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({vision, limit:20}), signal: controller.signal });
      const candidates = items.map(item => state.catalog.find(p => p.id === item.product.id)).filter(Boolean);
      const result = {candidates, label: vision.product_name};
      if (!$('#image-dialog').open || controller !== state.imageController) return;
      const recognizedCandidates = result.candidates;
      $('#recognition-status').textContent = recognizedCandidates.length ? `图片可能是${result.label || '以下商品'}。请确认具体商品，识别结果仅供参考。` : '暂时无法确定图片中的商品。可以手动选择商品或区域，继续导航。';
      $('#recognition-candidates').innerHTML = recognizedCandidates.map(product => `<button class="candidate-button" data-candidate="${escape(product.id)}" ${product.stock <= 0 ? 'disabled' : ''}><span>${escape(product.icon)}</span><div>${escape(product.name)}<small>${escape(product.zoneName)} · ${product.stock <= 0 ? '暂时缺货' : '选择并确认'}</small></div></button>`).join('');
    } catch (error) { if (error.name !== 'AbortError' && $('#image-dialog').open) $('#recognition-status').textContent = `${error.message} 可手动选择商品或区域继续导航。`; }
  } catch (error) { toast(error.message, true); }
}
function selectImageProduct(id) {
  const product = state.catalog.find(item => item.id === id);
  state.imageProduct = product || null; state.imageZone = product?.zoneId || null;
  $('#image-product-select').value = product?.id || ''; $('#image-zone-select').value = product?.zoneId || ''; $('#confirm-image').disabled = !state.imageZone;
}

$('#chat-form').addEventListener('submit', event => { event.preventDefault(); sendMessage($('#chat-input').value); });
$('#chat-input').addEventListener('input', () => { $('#send-button').disabled = state.busy || !state.config || !$('#chat-input').value.trim(); });
$('#chat-input').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendMessage(event.currentTarget.value); } });
$$('[data-prompt]').forEach(button => button.addEventListener('click', () => sendMessage(button.dataset.prompt)));
$('#reset-chat').addEventListener('click', async () => {
  state.messages = [{ role: 'assistant', text: greeting, time: Date.now() }]; state.filters = {}; $('#chat-input').value = ''; renderMessages();
  state.route = null; state.targetProduct = null; routeRevision++; renderMap(); await loadProducts(); save(); toast('新的购物对话已准备好');
});
$$('.category-tabs button').forEach(button => button.addEventListener('click', () => {
  state.filters = { ...state.filters, category: button.dataset.category }; delete state.filters.query; delete state.filters.count;
  if (!button.dataset.category) delete state.filters.category;
  loadProducts();
}));
$('#filter-form').addEventListener('submit', event => {
  event.preventDefault();
  const min = $('#min-price').value === '' ? undefined : Number($('#min-price').value);
  const max = $('#max-price').value === '' ? undefined : Number($('#max-price').value);
  if (min !== undefined && max !== undefined && min > max) { toast('最低价格不能高于最高价格。', true); return; }
  const f = { ...state.filters, sort: $('#sort-select').value };
  delete f.minPrice; delete f.maxPrice; delete f.unit; delete f.count;
  if (min !== undefined) f.minPrice = min; if (max !== undefined) f.maxPrice = max;
  if ($('#price-unit').value) f.unit = $('#price-unit').value;
  state.filters = f; loadProducts();
});
$('#sort-select').addEventListener('change', () => { state.filters.sort = $('#sort-select').value; loadProducts(); });
$('#active-filters').addEventListener('click', event => { if (event.target.closest('#clear-filters')) { state.filters = {}; loadProducts(); } });
$('#product-grid').addEventListener('click', event => {
  const listButton = event.target.closest('[data-list-add]');
  if (listButton) { toggleListItem(listButton.dataset.listAdd); return; }
  const goButton = event.target.closest('[data-product]');
  if (goButton) { const product = state.products.find(item => item.id === goButton.dataset.product); if (product) navigateTo(product.zoneId, product); return; }
  if (event.target.closest('#empty-reset')) { state.filters = {}; loadProducts(); return; }
  const card = event.target.closest('[data-detail]');
  if (card) openProductDetail(card.dataset.detail);
});
$('#show-more').addEventListener('click', () => { state.displayLimit += 6; renderProducts(); });
$('#store-map').addEventListener('click', event => { const el = event.target.closest('[data-zone]'); if (el) navigateTo(el.dataset.zone); });
$('#store-map').addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key) && event.target.dataset.zone) { event.preventDefault(); navigateTo(event.target.dataset.zone); } });
$('#route-panel').addEventListener('click', event => {
  const zone = event.target.closest('[data-zone]'); if (zone) navigateTo(zone.dataset.zone);
  if (event.target.closest('.clear-route')) { state.route = null; state.targetProduct = null; routeRevision++; renderMap(); renderProducts(); }
});
$('#location-select').addEventListener('change', event => { state.location = event.target.value; save(); if (state.route?.multi) navigateMulti(state.route.zones); else if (state.route) navigateTo(state.route.zoneId, state.targetProduct, false); else { routeRevision++; renderMap(); } });
$('#help-button').addEventListener('click', () => $('#help-dialog').showModal());
$$('[data-close]').forEach(button => button.addEventListener('click', () => document.getElementById(button.dataset.close).close()));
$$('dialog').forEach(dialog => dialog.addEventListener('click', event => { const rect = dialog.getBoundingClientRect(); if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close(); }));
$('#upload-button').addEventListener('click', () => { $('#image-input').value = ''; $('#image-input').click(); });
$('#image-input').addEventListener('change', event => openImage(event.target.files[0]));
$('#image-dialog').addEventListener('close', () => { state.imageController?.abort(); $('#image-preview').removeAttribute('src'); });
$('#image-product-select').addEventListener('change', event => selectImageProduct(event.target.value));
$('#image-zone-select').addEventListener('change', event => { state.imageZone = event.target.value || null; state.imageProduct = null; $('#image-product-select').value = ''; $('#confirm-image').disabled = !state.imageZone; });
$('#recognition-candidates').addEventListener('click', event => { const button = event.target.closest('[data-candidate]'); if (button) selectImageProduct(button.dataset.candidate); });
$('#confirm-image').addEventListener('click', async () => {
  const product = state.imageProduct, zone = state.config.zones.find(item => item.id === state.imageZone);
  if (!zone) return;
  $('#image-dialog').close();
  addMessage('user', `📷 图片找商品 · 已手动确认${product ? product.name : zone.name}`);
  addMessage('assistant', `已选择${product ? product.name : zone.name}，位于${zone.name}。为你显示对应区域的商品，并规划前往路线。`);
  state.filters = product ? { query: product.name, category: product.category } : { query: zone.name };
  await loadProducts(); await navigateTo(zone.id, product);
});
$('#upload-button').addEventListener('dragover', event => { event.preventDefault(); });
$('#upload-button').addEventListener('drop', event => { event.preventDefault(); if (!state.busy) openImage(event.dataTransfer.files[0]); });
$('#list-button').addEventListener('click', async () => { await refreshCatalog(); renderList(); $('#list-dialog').showModal(); });
$('#list-items').addEventListener('click', event => { const button = event.target.closest('[data-remove]'); if (button) toggleListItem(button.dataset.remove); });
$('#clear-list').addEventListener('click', clearList);
$('#plan-list').addEventListener('click', planListRoute);
$('#detail-go').addEventListener('click', () => { const product = state.catalog.find(item => item.id === $('#detail-go').dataset.product); if (product) { $('#product-dialog').close(); navigateTo(product.zoneId, product); } });
$('#detail-add').addEventListener('click', () => toggleListItem($('#detail-add').dataset.listAdd));

async function refreshCatalog() {
  try {
    const data = await api('/api/shopper/products?include_unavailable=true');
    state.catalog = data.products;
    state.list = state.list.filter(id => state.catalog.some(p => p.id === id && p.stock > 0));
    if (state.targetProduct && !state.catalog.some(p => p.id === state.targetProduct.id && p.stock > 0)) {
      state.route = null; state.targetProduct = null; routeRevision++; renderMap();
    }
    renderListCount(); save();
    $('#image-product-select').innerHTML = '<option value="">请选择商品</option>' + state.catalog.filter(p=>p.stock>0).map(p=>`<option value="${escape(p.id)}">${escape(p.name)} · ${escape(p.zoneName)}</option>`).join('');
  } catch (error) { toast(error.message, true); }
}
window.addEventListener('focus', () => { if (state.config && !state.busy) loadProducts(); });
async function initialize() {
  renderMessages(); setBusy(false);
  try {
    const [config, catalog] = await Promise.all([api('/api/shopper/config'), api('/api/shopper/products?include_unavailable=true')]);
    state.config = config; state.catalog = catalog.products; state.list = state.list.filter(id => state.catalog.some(p => p.id === id && p.stock > 0));
    renderListCount(); renderList();
    if (!config.locations.some(item => item.id === state.location)) state.location = 'entrance';
    $('#location-select').innerHTML = config.locations.map(location => `<option value="${escape(location.id)}">${escape(location.name)}</option>`).join('');
    $('#location-select').value = state.location;
    $('#image-zone-select').innerHTML = '<option value="">请选择商品区</option>' + config.zones.map(zone => `<option value="${escape(zone.id)}">${escape(zone.name)}</option>`).join('');
    $('#image-product-select').innerHTML = '<option value="">请选择商品</option>' + state.catalog.filter(p=>p.stock>0).map(product => `<option value="${escape(product.id)}">${escape(product.name)} · ${escape(product.zoneName)}</option>`).join('');
    $('#assistant-mode').textContent = config.aiConfigured ? '随时帮你挑选新鲜' : '门店导购 · 商品实时查询';
    $('#image-mode-note').textContent = config.visionMode === 'mock' ? '演示识别 · 文件名规则' : '图片识别需确认结果';
    renderMap(); await loadProducts(); setBusy(false);
  } catch {
    $('#service-alert').textContent = '暂时无法连接商品服务。请确认 MarketPilot 后端已启动，然后刷新页面。'; $('#service-alert').hidden = false;
    $('#product-grid').innerHTML = '<div class="empty-state"><strong>商品服务尚未连接</strong><p>请启动本地服务后刷新页面。</p><button id="reload-page">重新连接</button></div>';
    $('#product-grid').addEventListener('click', event => { if (event.target.closest('#reload-page')) location.reload(); });
    $('#result-count').textContent = '连接失败'; $('#assistant-mode').textContent = '商品服务暂未连接';
  }
}
initialize();
