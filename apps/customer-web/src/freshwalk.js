import './freshwalk.css';
import { createShelfMapControls } from './shelf-map-controls.js';
import { pickMapRecommendations, recommendationBubbles, pickShelfRecommendations } from './map-recommendations.js';
import { photoSpec } from '../../../packages/browser/photos.js';
import { createVoiceInput, speak } from '../../../packages/browser/speech.js';
import { overviewFloor, overviewZone, zoneDetailMarkup } from './zone-map';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const STORAGE_KEY = 'marketpilot-unified-v1';
const greeting = '你好，想买什么？可以直接告诉我商品名、预算或想做的菜。';
let saved;
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { saved = null; }
const state = {
  shelfRecommendations: {}, showShelfRecommendations: true,
  mapRecommendations: [], showMapRecommendations: true,
  config: null, catalog: [], products: [], total: 0,
  filters: {},
  messages: [],
  location: typeof saved?.location === 'string' ? saved.location : 'entrance',
  displayLimit: 6, busy: false, revision: 0, route: null, targetProduct: null,
  zoneDetail: null, detailShelf: null, detailProduct: null, detailZoom: 1, detailSearch: "",
  imageProduct: null, imageZone: null, imageController: null, chatController: null,
  list: Array.isArray(saved?.list) ? saved.list.filter(id => typeof id === 'string') : []
};
if (!state.messages.length) state.messages.push({ role: 'assistant', text: greeting, time: Date.now() });
let toastTimer;
function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.classList.toggle('error', error); el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, error ? 6500 : 3500);
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ location: state.location, list: state.list })); } catch { /* Browsers may disable local storage. */ }
}
// Drop previously persisted chat/filter data immediately; keep only the shopping list and location.
save();
async function api(url, options = {}) {
  const response = await fetch(url.startsWith('/api/') ? (import.meta.env.VITE_API_BASE_URL || '/api') + url.slice(4) : url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || (typeof data.detail === 'string' ? data.detail : '请求失败，请稍后重试。'));
  return data;
}
function setBusy(value) {
  state.busy = value;
  if (value) voiceInput.stop();
  $$('#chat-form button, #chat-form textarea, .chat-suggestions button, .category-tabs button, #filter-form input, #filter-form select, #filter-form button, #reset-chat, #upload-button, #voice-button').forEach(el => { el.disabled = value || !state.config; });
  if (!value) $('#send-button').disabled = !state.config || !$('#chat-input').value.trim();
}
function photoMarkup(product, surface = 'card') {
  const spec = photoSpec(product);
  if (!spec) return '';
  if (!spec.width) return `<img class="product-photo" src="${escape(spec.url)}" alt="${escape(product.name)}" loading="lazy">`;
  const {url,x,y,tileWidth,tileHeight,width,height} = spec;
  const clip = `photo-${surface}-${String(product.id).replace(/[^a-zA-Z0-9-]/g, '')}`;
  return `<svg class="product-photo product-atlas" viewBox="${x} ${y} ${tileWidth} ${tileHeight}" role="img" aria-label="${escape(product.name)}"><defs><clipPath id="${clip}"><rect x="${x}" y="${y}" width="${tileWidth}" height="${tileHeight}"/></clipPath></defs><image href="${escape(url)}" width="${width}" height="${height}" clip-path="url(#${clip})"/></svg>`;
}
function renderMessages() {
  $('#chat-log').innerHTML = state.messages.map((message, index) => {
    const date = new Date(message.time);
    const time = Number.isNaN(date.valueOf()) ? '' : date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return `<div class="chat-message ${message.role}"><div class="message-label">${message.role === 'assistant' ? '<span class="mini-avatar">✳</span> 小鲜导购' : '你'}</div><div class="message-bubble">${message.role === 'assistant' ? escape(message.text).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>') : escape(message.text)}</div>${message.role === 'assistant' ? `<button type="button" class="speak-button" data-speak-index="${index}" aria-label="朗读这条回复">🔊 朗读</button>` : ''}<div class="message-time">${escape(time)}</div></div>`;
  }).join('');
  $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
}
function addMessage(role, text) { state.messages.push({ role, text, time: Date.now() }); state.messages = state.messages.slice(-80); renderMessages(); save(); }
function showTyping() {
  $('#chat-log').insertAdjacentHTML('beforeend', '<div class="chat-message" id="typing"><div class="message-bubble typing-bubble" aria-label="小鲜正在回复"><i></i><i></i><i></i></div></div>');
  $('#chat-log').scrollTop = $('#chat-log').scrollHeight;
}
const voiceInput = createVoiceInput({
  onText(text) { if (state.busy) return; $('#chat-input').value = text; $('#send-button').disabled = !state.config; $('#chat-input').focus(); },
  onState(active) { $('#voice-button').classList.toggle('listening', active); $('#voice-button').setAttribute('aria-pressed', String(active)); $('#voice-status').textContent = active ? '正在聆听，再点一次停止…' : '语音识别后可编辑，确认后发送'; },
  onError(message) { toast(message, true); },
});
$('#voice-button').addEventListener('click', () => voiceInput.toggle());
$('#chat-log').addEventListener('click', event => {
  const button = event.target.closest('[data-speak-index]');
  if (button) speak(state.messages[Number(button.dataset.speakIndex)]?.text, message => toast(message, true));
});
window.addEventListener('pagehide', () => { voiceInput.stop(); globalThis.speechSynthesis?.cancel(); });
document.addEventListener('error', event => { if (event.target.matches?.('.product-photo, #detail-photo')) event.target.hidden = true; }, true);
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
    return `<article class="product-card ${state.targetProduct?.id === product.id ? 'targeted' : ''}" data-detail="${escape(product.id)}"><div class="product-art" data-zone="${escape(product.zoneId)}"><span class="stock-tag">${product.stock > 0 ? '有货' : '暂时缺货'}</span><span class="product-emoji" aria-hidden="true">${escape(product.icon)}</span>${photoMarkup(product)}</div><div class="product-info"><div class="product-name-row"><h3>${escape(product.name)}</h3><span class="product-zone">${escape(product.zoneName)}</span></div>${product.description ? `<p class="product-desc" title="${escape(product.description)}">${escape(product.description)}</p>` : ''}<p class="product-location-label" title="${escape(product.locationLabel||product.shelfId)}">⌖ ${escape(product.locationLabel||product.shelfId)}</p><div class="product-bottom"><span class="price"><span class="currency">¥</span>${p.price.toFixed(2)}<span class="unit">/${escape(p.unit)}</span></span><div class="product-actions"><button class="list-add ${inList ? 'in-list' : ''}" data-list-add="${escape(product.id)}" aria-label="加入购物清单">🧺</button><button class="go-button" data-product="${escape(product.id)}" aria-label="带我去找${escape(product.name)}">带我去 <span>↗</span></button></div></div></div></article>`;
  }).join('') : '<div class="empty-state"><div class="empty-icon">🌱</div><strong>没有找到符合条件的商品</strong><p>暂时没有符合条件且有库存的商品。<br>试试放宽价格范围，或选择其他类别。</p><button id="empty-reset">查看全部商品</button></div>';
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
  const controller = new AbortController(); state.chatController = controller;
  await refreshCatalog();
  const history = state.messages.slice(-20).filter(m => ['user','assistant'].includes(m.role)).map(m => ({role:m.role,content:m.text.slice(0,4000)}));
  addMessage('user', text.trim()); $('#chat-input').value = ''; showTyping();
  try {
    const data = await api('/api/shopper/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text.trim(), filters: state.filters, history }), signal: controller.signal });
    if (revision !== state.revision) return;
    addMessage('assistant', data.reply);
    $('#assistant-mode').textContent = data.mode === 'llm' ? `模型对话 · ${data.model || '已连接'}` : data.degraded ? '模型连接异常 · 已切换规则导购' : '规则导购 · 未连接大模型';
    if (revision === state.revision && data.filters) { state.filters = data.filters; updateControls(); save(); }
    if (revision === state.revision && !data.keepResults) {
      state.filters = data.effective_filters || data.filters; state.products = data.products.length ? data.products : (data.alternatives || []); state.total = data.products.length ? data.total : (data.alternatives || []).length; state.displayLimit = 6;
      updateControls(); renderProducts(); save();
    }
  } catch (error) {
    if (revision !== state.revision || error.name === 'AbortError') return;
    addMessage('assistant', `暂时没能完成查询：${error.message} 请稍后重试。`);
    $('#chat-input').value = text;
  } finally { if (revision === state.revision) { state.chatController = null; $('#typing')?.remove(); setBusy(false); $('#chat-input').focus({ preventScroll: true }); } }
}

const svgText = (x, y, text, attributes = '') => `<text x="${x}" y="${y}" ${attributes}>${escape(text)}</text>`;
const LEG_COLORS = ['#175fa8', '#d9772f', '#3f6fb5', '#8a4fbf', '#c2447e', '#2f8f83'];
const legColor = index => LEG_COLORS[index % LEG_COLORS.length];
function offsetPoint(point, before, after, amount) {
  const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy) || 1;
  return [point.x + (-dy / length) * amount, point.y + (dx / length) * amount];
}
function routeLayers(route) {
  if (!route?.legs?.length) return '';
  return route.legs.map((leg, index) => {
    if (!leg.length) return '';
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
  map.innerHTML = `<title id="svg-map-title">超市商品区地图${route?'：导航路线':''}</title><desc id="svg-map-description">北向上，浅色通道可步行，带编号的陈列设施可点击查看。位置由顾客手动选择。</desc>${overviewFloor(state.config)}${zones.map(zone=>overviewZone(zone,route?.zones.includes(zone.id),state.config.shelves)).join('')}<g aria-label="收银区"><rect x="532" y="387" width="105" height="28" rx="4" fill="#c9d4cd" stroke="#8da296"/><rect x="539" y="391" width="22" height="15" rx="2" fill="#aabcb3"/><rect x="568" y="391" width="16" height="10" rx="1" fill="#43685a"/>${svgText(603,405,'收银台','font-size="10" fill="#425e4b" text-anchor="middle"')}</g>${svgText(360,440,'门店入口','font-size="10" fill="#58745f" text-anchor="middle"')}${routeLayers(route)}<circle cx="${start.x}" cy="${start.y}" r="14" fill="#175fa818"/><circle cx="${start.x}" cy="${start.y}" r="7" fill="#175fa8" stroke="#fff" stroke-width="2.5"/>${svgText(start.x,start.y-18,'你选择的位置','font-size="8" fill="#175fa8" text-anchor="middle"')}`;
  const enabled = state.config.capabilities?.recommendations !== false;
  if (enabled && state.showMapRecommendations) {
    const valid = state.mapRecommendations.filter(id => state.catalog.some(p => p.id === id && p.stock > 0 && zones.some(z=>z.id===p.zoneId)));
    if (!valid.length) state.mapRecommendations = pickMapRecommendations(state.catalog, zones);
    map.insertAdjacentHTML('beforeend', recommendationBubbles(state.catalog, zones, state.mapRecommendations));
  }
  $('#map-recommendation-status').textContent = !enabled ? '商品推荐已由管理员关闭' : !state.showMapRecommendations ? '气泡已隐藏，随时可以展开' : state.catalog.some(p=>p.stock>0) ? '随机推荐 · 点击气泡查看商品' : '暂无有货商品可推荐';
  $('#toggle-map-recommendations').disabled = !enabled;
  $('#toggle-map-recommendations').textContent = state.showMapRecommendations ? '隐藏气泡' : '显示气泡';
  $('#toggle-map-recommendations').setAttribute('aria-pressed', String(state.showMapRecommendations));
  renderRoutePanel();
  if (route) $('#route-panel').insertAdjacentHTML('beforeend', '<button type="button" class="route-speak" data-route-speak>🔊 播报路线</button>');
}
function renderRoutePanel() {
  const panel = $('#route-panel'), route = state.route;
  if (!route) {
    panel.innerHTML = '<div class="route-empty-icon">⌁</div><h3>选择商品后查看路线</h3><p class="route-description">点击商品的“带我去”，点击地图商品区查看货架图，也可从区内图发起导航。</p><button class="route-quick-link" data-open-zone="vegetable-zone">查看蔬菜区货架 ↗</button>';
    return;
  }
  if (route.multi) {
    panel.innerHTML = `<div class="route-target"><span aria-hidden="true">🧺</span><h3>清单购物路线</h3></div><div class="route-product-name">从${escape(route.fromName)}出发，顺路经过 ${route.stops.length} 个区域<br>${route.stops.map(stop => escape(stop.zoneName)).join(' → ')}</div><div class="route-legs">${route.stops.map((stop, i) => `<span><i style="background:${legColor(i)}"></i>第${i + 1}段 · 前往${escape(stop.zoneName)}（累计${stop.distance}米）</span>`).join('')}</div><div class="route-distance"><div><strong>${route.distance}</strong>米<small>约行走距离</small></div><div><strong>${route.minutes}</strong>分钟<small>预计到达</small></div></div><ol class="route-steps">${route.steps.map((step, i) => `<li><span>${i + 1}</span><div>${escape(step)}</div></li>`).join('')}</ol><button class="clear-route">结束导航</button>`;
    panel.insertAdjacentHTML('beforeend', `<div class="route-shelf-links">${route.stops.map(stop=>`<button type="button" data-open-zone="${escape(stop.zoneId)}">查看${escape(stop.zoneName)}目标货架 ↗</button>`).join('')}</div>`);
    return;
  }
  const zone = state.config.zones.find(item => item.id === route.zoneId);
  panel.innerHTML = `<div class="route-target"><span aria-hidden="true">${escape(zone.icon)}</span><h3>前往${escape(route.zoneName)}</h3></div><div class="route-product-name">${state.targetProduct ? '寻找：' + escape(state.targetProduct.name) + '<br>' + escape(state.targetProduct.locationLabel||'') + '<br>' : ''}从${escape(route.fromName)}出发</div><div class="route-distance"><div><strong>${route.distance}</strong>米<small>约行走距离</small></div><div><strong>${route.minutes}</strong>分钟<small>预计到达</small></div></div><ol class="route-steps">${route.steps.map((step, i) => `<li><span>${i + 1}</span><div>${escape(step)}</div></li>`).join('')}</ol><button class="clear-route">结束导航</button>`;
  const targetShelf = state.config.shelves.find(s=>s.id===state.targetProduct?.shelfId);
  panel.insertAdjacentHTML('beforeend', `<button type="button" class="route-shelf-link" data-open-zone="${escape(route.zoneId)}">${targetShelf?'查看目标货架 '+escape(targetShelf.code):'查看区内货架'} ↗</button>`);
}
let detailRevision = 0;
function showOverview() {
  detailRevision++; state.zoneDetail = null; state.detailShelf = null; state.detailProduct = null; state.detailSearch = ''; state.detailZoom = 1;
  $('#map-section .map-layout').hidden = false;
  $('#zone-detail').hidden = true;
}
function detailTargets(zoneId) {
  if (state.targetProduct?.zoneId === zoneId) return [state.targetProduct];
  if (state.route?.multi) return listProducts().filter(p=>p.zoneId===zoneId);
  return [];
}
async function openZoneDetail(zoneId, shelfId = null, productId = null, refreshRecommendations = false) {
  const revision = ++detailRevision;
  const products = detailTargets(zoneId);
  const chosen = productId || products.find(p=>!shelfId||p.shelfId===shelfId)?.id;
  const shelfIds = [...new Set([...products.map(p=>p.shelfId), ...(shelfId?[shelfId]:[])])];
  try {
    const [detail, latestConfig] = await Promise.all([api(`/api/shopper/zone-detail?${new URLSearchParams({zone:zoneId,shelves:shelfIds.join(','),...(chosen?{product:chosen}:{})})}`), api('/api/shopper/config')]);
    if (revision !== detailRevision) return;
    if(state.zoneDetail?.zoneId!==zoneId){state.detailSearch='';state.detailZoom=1;}
    state.config = latestConfig;
    const previous = state.shelfRecommendations[zoneId] || [];
    const valid = previous.filter(id => detail.shelves.some(s=>s.products.some(p=>p.id===id&&p.stock>0)));
    const missingShelf = detail.shelves.some(s=>s.products.some(p=>p.stock>0)&&!s.products.some(p=>valid.includes(p.id)));
    state.shelfRecommendations[zoneId] = refreshRecommendations || missingShelf ? pickShelfRecommendations(detail, previous) : valid;
    const chosenShelf=detail.shelves.find(s=>s.products.some(p=>p.id===chosen))?.id;
    const previousScroll = state.zoneDetail?.zoneId===zoneId ? $('.zone-detail-products-scroll')?.scrollTop || 0 : 0;
    state.zoneDetail = detail; state.detailShelf = shelfId || chosenShelf || detail.routes[0]?.shelfId || shelfIds[0] || null; state.detailProduct = chosen || null;
    $('#zone-detail').innerHTML = zoneDetailMarkup(detail,state.detailShelf,products.map(p=>p.id),{ids:state.shelfRecommendations[zoneId],enabled:latestConfig.capabilities?.recommendations!==false,visible:state.showShelfRecommendations},state.list);
    $('#zone-detail').hidden = false;
    $('[data-zone-search]').value=state.detailSearch; filterZoneProducts(); applyDetailZoom();
    $('.zone-detail-products-scroll').scrollTop=previousScroll;
    $('#map-section .map-layout').hidden = true;
  } catch(error) { if (revision === detailRevision) toast(error.message,true); }
}
let routeRevision = 0;
async function navigateTo(zoneId, product = null, scroll = true) {
  const revision = ++routeRevision;
  try {
    if (product) {
      const [catalog, config] = await Promise.all([api('/api/shopper/products?include_unavailable=true'), api('/api/shopper/config')]);
      if (revision !== routeRevision) return;
      const latest = catalog.products.find(item => item.id === product.id && item.stock > 0);
      if (!latest) throw new Error('商品已下架或缺货，请刷新商品列表');
      state.catalog = catalog.products; state.config = config;
      product = latest; zoneId = latest.zoneId;
    }
    const route = await api(`/api/shopper/route?${new URLSearchParams({ from: state.location, zone: zoneId })}`);
    if (revision !== routeRevision) return;
    state.route = route; state.targetProduct = product; showOverview(); renderMap(); renderProducts();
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
  syncShelfCartButtons();
  toast(state.list.includes(id) ? '已加入购物清单' : '已移出购物清单');
}
function renderList() {
  const items = listProducts();
  $('#list-empty').hidden = items.length > 0;
  $('#list-items').innerHTML = items.map(product => `<li><span class="item-icon">${escape(product.icon)}</span><div class="item-info"><strong>${escape(product.name)}</strong><small>${escape(product.zoneName)} · ¥${product.price.toFixed(2)}/${escape(product.unit)}</small></div><button class="item-remove" data-remove="${escape(product.id)}" aria-label="移除${escape(product.name)}">×</button></li>`).join('');
  $('#list-total').textContent = `共 ${items.length} 种商品 · 按标示单位选购，未计算结账金额`;
  $('#plan-list').disabled = items.length === 0;
}
function syncShelfCartButtons(){
  $$('[data-shelf-cart]').forEach(button=>{
    const selected=state.list.includes(button.dataset.shelfCart);
    button.setAttribute('aria-pressed',String(selected));button.classList.toggle('in-cart',selected);
    button.textContent=button.disabled?'暂时缺货':selected?'已加入购物车':'加入购物车';
  });
}
function clearList() { state.list = []; save(); renderListCount(); renderList(); renderProducts(); syncShelfCartButtons(); }
async function openProductDetail(id) {
  await refreshCatalog();
  const product = state.catalog.find(item => item.id === id);
  if (!product) return;
  const p = priceFor(product);
  $('#detail-icon').textContent = product.icon;
  const spec = photoSpec(product), photo = $('#detail-photo');
  const src = spec && !spec.width ? spec.url : '';
  photo.hidden = !src; if (src) { photo.src = src; photo.alt = product.name; } else photo.removeAttribute('src');
  $('#detail-atlas').innerHTML = spec?.width ? photoMarkup(product, 'detail') : '';
  $('#detail-name').textContent = product.name;
  $('#detail-zone').textContent = product.zoneName;
  $('#detail-category').textContent = product.category;
  $('#detail-price').innerHTML = `<span class="currency">¥</span>${p.price.toFixed(2)}<span class="unit">/${escape(p.unit)}</span>`;
  $('#detail-stock').textContent = product.stock > 0 ? `有货 · 库存 ${product.stock} · ${product.locationLabel||product.shelfId}` : '暂时缺货';
  $('#detail-desc').textContent = product.description;
  $('#detail-desc').hidden = !product.description;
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
    state.route = route; state.targetProduct = null; showOverview(); renderMap(); renderProducts();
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
async function resetConversation(showNotice = true) {
  state.chatController?.abort(); state.chatController = null; state.revision++;
  setBusy(false);
  voiceInput.stop(); globalThis.speechSynthesis?.cancel();
  state.messages = [{ role: 'assistant', text: greeting, time: Date.now() }]; state.filters = {}; $('#chat-input').value = ''; renderMessages();
  state.route = null; state.targetProduct = null; routeRevision++; showOverview(); renderMap(); await loadProducts(); save();
  if (showNotice) toast('新的对话已准备好');
}
$('#reset-chat').addEventListener('click', () => resetConversation());
window.addEventListener('pageshow', event => { if (event.persisted) resetConversation(false); });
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
$('#toggle-map-recommendations').addEventListener('click', () => {
  state.showMapRecommendations = !state.showMapRecommendations; renderMap();
});
$('#refresh-map-recommendations').addEventListener('click', async () => {
  const button = $('#refresh-map-recommendations'); button.disabled = true;
  try {
    const [catalog, config] = await Promise.all([api('/api/shopper/products?include_unavailable=true'), api('/api/shopper/config')]);
    state.catalog = catalog.products; state.config = config;
    state.mapRecommendations = pickMapRecommendations(state.catalog, config.zones, state.mapRecommendations);
    state.showMapRecommendations = true; renderMap();
    if (config.capabilities?.recommendations !== false) $('#map-recommendation-status').textContent = state.mapRecommendations.length ? '已更新推荐' : '暂无有货商品可推荐';
  } catch (error) { $('#map-recommendation-status').textContent = '刷新失败，请重试'; toast(error.message, true); }
  finally { button.disabled = false; }
});
$('#store-map').addEventListener('click', event => { const bubble = event.target.closest('[data-map-product]'); if (bubble) { openProductDetail(bubble.dataset.mapProduct); return; } const el = event.target.closest('[data-zone]'); if (el) openZoneDetail(el.dataset.zone); });
$('#store-map').addEventListener('keydown', event => { const bubble = event.target.closest('[data-map-product]'); if (bubble && ['Enter', ' '].includes(event.key)) { event.preventDefault(); openProductDetail(bubble.dataset.mapProduct); return; } if (['Enter', ' '].includes(event.key) && event.target.dataset.zone) { event.preventDefault(); openZoneDetail(event.target.dataset.zone); } });
$('#route-panel').addEventListener('click', event => {
  if (event.target.closest('[data-route-speak]') && state.route) { speak(`从${state.route.fromName}出发。${state.route.steps.join('。')}。${state.targetProduct?.locationLabel || ''}`, message => toast(message, true)); return; }
  const zone = event.target.closest('[data-open-zone]'); if (zone) openZoneDetail(zone.dataset.openZone);
  if (event.target.closest('.clear-route')) { state.route = null; state.targetProduct = null; routeRevision++; showOverview(); renderMap(); renderProducts(); }
});

$('#zone-detail').addEventListener('click', async event => {
  const cart = event.target.closest('[data-shelf-cart]');
  if(cart){toggleListItem(cart.dataset.shelfCart);return;}
  const go = event.target.closest('[data-shelf-go]');
  if(go && state.zoneDetail){
    go.disabled=true;
    try {
      const id=go.dataset.shelfGo;
      const product=state.catalog.find(p=>p.id===id);
      if(!product) throw new Error('商品已更新，请刷新后重试');
      const zoneId=state.zoneDetail.zoneId;
      await navigateTo(product.zoneId,product,false);
      if(state.targetProduct?.id===id){
        await openZoneDetail(state.targetProduct.zoneId,null,id);
        if(zoneId!==state.targetProduct.zoneId) toast('商品已移动，已为你更新位置');
      }
    }catch(error){toast(error.message,true);}
    finally{go.disabled=false;}
    return;
  }
  const refresh = event.target.closest('[data-refresh-shelf-recommendations]');
  const toggle = event.target.closest('[data-toggle-shelf-recommendations]');
  if ((refresh || toggle) && state.zoneDetail) {
    if (toggle) state.showShelfRecommendations = !state.showShelfRecommendations;
    else state.showShelfRecommendations = true;
    (refresh || toggle).disabled = true;
    openZoneDetail(state.zoneDetail.zoneId,state.detailShelf,state.detailProduct,!!refresh).finally(()=>{(refresh || toggle).disabled=false;});return;
  }
  const bubble=event.target.closest('[data-map-product]');
  if(bubble){openProductDetail(bubble.dataset.mapProduct);return;}
  if (event.target.closest('[data-map-back]')) { showOverview(); return; }
  const zoom = event.target.closest('[data-map-zoom]');
  if(zoom){applyDetailZoom(zoom.dataset.mapZoom);return;}
  const pin = event.target.closest('[data-locate-product]');
  if(pin&&state.zoneDetail){openZoneDetail(state.zoneDetail.zoneId,null,pin.dataset.locateProduct);return;}
  const shelf = event.target.closest('[data-shelf-id]');
  if (shelf && state.zoneDetail) { openZoneDetail(state.zoneDetail.zoneId,shelf.dataset.shelfId); return; }
  const product = event.target.closest('[data-shelf-product]');
  if (product) { openProductDetail(product.dataset.shelfProduct); return; }
  const zone = event.target.closest('[data-navigate-zone]');
  if (zone) navigateTo(zone.dataset.navigateZone, state.targetProduct?.zoneId===zone.dataset.navigateZone?state.targetProduct:null);
});
$('#zone-detail').addEventListener('keydown', event => {
  const bubble=event.target.closest('[data-map-product]');
  if(bubble&&['Enter',' '].includes(event.key)){event.preventDefault();openProductDetail(bubble.dataset.mapProduct);return;}
  const pin=event.target.closest('g[data-locate-product]');
  if(pin&&['Enter',' '].includes(event.key)){event.preventDefault();openZoneDetail(state.zoneDetail.zoneId,null,pin.dataset.locateProduct);return;}
  const shelf = event.target.closest('g[data-shelf-id]');
  if (shelf && ['Enter',' '].includes(event.key)) {
    event.preventDefault(); openZoneDetail(state.zoneDetail.zoneId,shelf.dataset.shelfId);
  }
});

function filterZoneProducts(){
  const query=state.detailSearch.trim().toLowerCase();let matches=0;
  $$('#zone-detail [data-product-name]').forEach(row=>{row.hidden=!row.dataset.productName.toLowerCase().includes(query);if(!row.hidden)matches++;});
  $$('#zone-detail .shelf-product-group').forEach(group=>{group.hidden=![...group.querySelectorAll('[data-product-name]')].some(row=>!row.hidden);});
  $('#zone-detail .zone-search-empty').hidden=matches>0;
}
const detailMapControls=createShelfMapControls($('#zone-detail'),scale=>{
  state.detailZoom=scale;
  const slider=$('[data-map-zoom-slider]');if(slider)slider.value=String(Math.round(scale*100));
  const label=$('[data-map-scale]');if(label)label.textContent=`${Math.round(scale*100)}%`;
  const out=$('[data-map-zoom="out"]'),inside=$('[data-map-zoom="in"]');if(out)out.disabled=scale<=.5;if(inside)inside.disabled=scale>=4;
});
function applyDetailZoom(action){
 if(action)detailMapControls.action(action);
 else{
  const product=state.zoneDetail?.shelves.flatMap(s=>s.products).find(p=>p.id===state.detailProduct);
  detailMapControls.refresh(product?.location);
 }
}
$('#zone-detail').addEventListener('input',event=>{if(event.target.matches('[data-map-zoom-slider]')){detailMapControls.setZoom(Number(event.target.value)/100);return;}if(event.target.matches('[data-zone-search]')){state.detailSearch=event.target.value;filterZoneProducts();}});
let overviewZoom=1;
$('#map-section').addEventListener('click',event=>{
  const button=event.target.closest('[data-overview-zoom]');if(!button)return;
  const action=button.dataset.overviewZoom;
  overviewZoom=action==='reset'?1:Math.max(1,Math.min(2.5,overviewZoom+(action==='in' ? .25 : -.25)));
  $('#store-map').style.width=`max(${overviewZoom*100}%, ${matchMedia('(max-width:730px)').matches ? 640*overviewZoom : 0}px)`;
  $('[data-overview-scale]').textContent=`${Math.round(overviewZoom*100)}%`;
  $('[data-overview-zoom="out"]').disabled=overviewZoom<=1;
  $('[data-overview-zoom="in"]').disabled=overviewZoom>=2.5;
});
$('#location-select').addEventListener('change', event => { state.location = event.target.value; save(); if (state.route?.multi) navigateMulti(state.route.zones); else if (state.route) navigateTo(state.route.zoneId, state.targetProduct, false); else { routeRevision++; showOverview(); renderMap(); } });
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
    const [data, config] = await Promise.all([api('/api/shopper/products?include_unavailable=true'), api('/api/shopper/config')]);
    state.config = config;
    $('#assistant-mode').textContent = config.aiConfigured ? '模型导购 · 商品实时查询' : '门店导购 · 商品实时查询';
    $('#image-mode-note').textContent = config.visionMode === 'mock' ? '演示识别 · 文件名规则' : '图片识别需确认结果';
    state.catalog = data.products;
    renderMap();
    state.list = state.list.filter(id => state.catalog.some(p => p.id === id && p.stock > 0));
    if (state.targetProduct && !state.catalog.some(p => p.id === state.targetProduct.id && p.stock > 0)) {
      state.route = null; state.targetProduct = null; routeRevision++; showOverview(); renderMap();
    }
    if (state.targetProduct) {
      const latest = state.catalog.find(p => p.id === state.targetProduct.id);
      if (latest && (latest.zoneId !== state.targetProduct.zoneId || latest.shelfId !== state.targetProduct.shelfId)) await navigateTo(latest.zoneId, latest, false);
      else if (latest) state.targetProduct = latest;
    }
    if (state.zoneDetail) await openZoneDetail(state.zoneDetail.zoneId,state.detailShelf,state.detailProduct);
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
