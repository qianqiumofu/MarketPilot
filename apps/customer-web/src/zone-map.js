import { photoSpec } from '../../../packages/browser/photos.js';
import { shelfRecommendationBubbles, shelfRecommendationLayout } from './map-recommendations.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text = (x,y,value,attributes='') => `<text x="${x}" y="${y}" ${attributes}>${esc(value)}</text>`;
export const kindNames = {wall_cold:'靠墙冷鲜柜',block:'陈列区块',center_island:'中心圆台',shelf_rows:'货架排'};

function defs(prefix) {
  return `<defs><pattern id="${prefix}-tiles" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="#f1f0e9"/><path d="M24 0H0V24" fill="none" stroke="#deded4" stroke-width=".55"/></pattern><linearGradient id="${prefix}-steel" x2="0" y2="1"><stop stop-color="#dce5e4"/><stop offset=".5" stop-color="#a3b5b3"/><stop offset="1" stop-color="#e8eeeb"/></linearGradient><linearGradient id="${prefix}-glass" x2="0" y2="1"><stop stop-color="#e5f6f4"/><stop offset="1" stop-color="#a7cbd0"/></linearGradient><linearGradient id="${prefix}-wood" x2="0" y2="1"><stop stop-color="#dbb784"/><stop offset="1" stop-color="#b38c59"/></linearGradient><filter id="${prefix}-shadow" x="-25%" y="-25%" width="160%" height="170%"><feDropShadow dx="2" dy="4" stdDeviation="2" flood-color="#354a3f" flood-opacity=".18"/></filter><marker id="${prefix}-arrow" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" refX="4" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#175fa8"/></marker></defs>`;
}

export function overviewFloor(config) {
  const aisles=config.edges.map(([a,b])=>`<path d="M${config.nodes[a].x},${config.nodes[a].y}L${config.nodes[b].x},${config.nodes[b].y}" stroke="#fbfbf6" stroke-width="27" stroke-linecap="round"/>`).join('');
  return `${defs('ov')}<rect x="20" y="18" width="680" height="415" rx="8" fill="url(#ov-tiles)"/><path d="M320 433H20V18H700V433H400" fill="none" stroke="#89998e" stroke-width="7" stroke-linejoin="round"/>${aisles}<path d="M326 433V411M394 433V411M326 433A30 30 0 0 1 356 403M394 433A30 30 0 0 0 364 403" fill="none" stroke="#b5c4b4" stroke-width="1.4"/><rect x="62" y="380" width="115" height="36" rx="4" fill="#dbe4dc" stroke="#9fb3a2"/>${text(120,401,'服务台 / 购物车','font-size="11" fill="#587260" text-anchor="middle"')}${text(360,192,'主 通 道','font-size="9" fill="#a0aa98" text-anchor="middle"')}${text(248,300,'西侧通道','font-size="8" fill="#889b89" transform="rotate(-90 248 300)"')}${text(476,300,'东侧通道','font-size="8" fill="#889b89" transform="rotate(-90 476 300)"')}${text(682,38,'北 ↑','font-size="10" fill="#6d8170" text-anchor="end"')}`;
}

function fixture(s,kind,prefix,mini=false) {
  const x=s.map_x-s.width/2,y=s.map_y-s.height/2,w=s.width,h=s.height;
  const custom=s.model&&s.model!=='auto';
  const cold=custom?s.model==='cold':kind==='wall_cold'||kind==='block';
  const island=custom?s.model==='island':kind==='center_island';
  const isBakery=custom?s.model==='bakery':s.id?.includes('bakery');
  const fill=cold?`url(#${prefix}-steel)`:`url(#${prefix}-wood)`;
  const shell=island?`<ellipse class="fixture-shell" cx="${s.map_x}" cy="${s.map_y+4}" rx="${w/2}" ry="${h/2}" fill="${fill}"/><ellipse cx="${s.map_x}" cy="${s.map_y-2}" rx="${w/2-4}" ry="${h/2-5}" fill="#c9d69a" stroke="#8a9c6b"/>`:`<rect class="fixture-shell" x="${x}" y="${y}" width="${w}" height="${h}" rx="${cold?5:4}" fill="${fill}" stroke="${cold?'#809a9b':'#a78250'}" stroke-width="2"/><rect x="${x+5}" y="${y+5}" width="${w-10}" height="${h-10}" rx="3" fill="${cold?`url(#${prefix}-glass)`:'#ece0c0'}"/>`;
  const sections=s.sections?.length?s.sections:[{id:'A',name:'陈列段'},{id:'B',name:'陈列段'},{id:'C',name:'陈列段'}];
  const products=sections.map((section,i)=>{
    const left=x+i*w/sections.length,sw=w/sections.length;
    const stock=Array.from({length:mini?3:6},(_,j)=>{
      const px=left+sw*(.27+(j%2)*.46),py=y+h*(.25+Math.floor(j/2)*.22);
      if(cold)return `<rect x="${px-5}" y="${py-6}" width="10" height="12" rx="2" fill="${kind==='block'?['#d79583','#b96e66','#eccbb4'][i%3]:['#f5faf6','#eedac0','#dfe6b5'][i%3]}" stroke="#8da6a1" stroke-width=".5"/>`;
      if(isBakery)return `<rect x="${px-7}" y="${py-3}" width="14" height="6" rx="3" transform="rotate(-25 ${px} ${py})" fill="#c88a44" stroke="#a96d35" stroke-width=".7"/>`;
      return `<ellipse cx="${px}" cy="${py}" rx="${island?7:5}" ry="${island?5:7}" fill="${island?['#d78d3c','#c4b64a','#b75f6e'][i%3]:['#87a363','#658b4d','#9bb775'][i%3]}" stroke="#fff" stroke-opacity=".3"/>`;
    }).join('');
    return `${i&&!island?`<path d="M${left},${y+6}v${h-12}" stroke="${cold?'#71969c':'#b08b58'}" stroke-width="2"/>`:''}${stock}${mini?'':`<rect x="${left+sw/2-10}" y="${y+h/2-9}" width="20" height="18" rx="4" fill="#fffdf2" opacity=".92"/>${text(left+sw/2,y+h/2+4,section.id,'class="bay-letter" text-anchor="middle" font-size="12" font-weight="700"')}`}`;
  }).join('');
  return `<g class="fixture-art" filter="url(#${prefix}-shadow)">${shell}${products}${cold?`<path d="M${x+8},${y+8}h${w-16}" stroke="#fff" stroke-width="2" opacity=".7"/>`:''}</g>`;
}

export function overviewZone(zone, targeted = false, shelves = []) {
  const {x,y,width:w,height:h}=zone,cx=x+w/2;
  const own=shelves.filter(s=>s.zone_id===zone.id);
  const mini=own.length?own:[{id:zone.id,map_x:240,map_y:140,width:zone.kind==='center_island'?200:330,height:100}];
  const entranceBottom=(zone.detail?.entrance.y??280)>150;
  return `<g class="map-zone ${targeted?'target':''}" data-zone="${esc(zone.id)}" tabindex="0" role="button" aria-label="查看${esc(zone.name)}货架图"><rect class="zone-base" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${zone.color}" fill-opacity=".47" stroke="${targeted?'#175fa8':'#c9d4c3'}" stroke-width="${targeted?2:1}"/>${text(cx,y+17,zone.icon+' '+zone.name,'fill="#38523e" font-size="12" font-weight="700" text-anchor="middle"')}<g transform="translate(${x+7} ${y+22}) scale(${(w-14)/480} ${(h-34)/300})">${mini.map(s=>fixture(s,zone.kind,'ov',true)).join('')}</g>${text(cx,y+h-7,own.map(s=>s.code).join(' / ')||kindNames[zone.kind],'fill="#64765e" font-size="8" text-anchor="middle"')}<path d="M${cx-11},${entranceBottom?y+h:y}h22" stroke="#fbfbf6" stroke-width="5"/></g>`;
}

function shelfProductPhoto(product){
 const spec=photoSpec(product);
 if(!spec)return `<span class="shelf-photo-placeholder" aria-hidden="true">🛍</span>`;
 if(!spec.width)return `<img class="shelf-card-photo" src="${esc(spec.url)}" alt="${esc(product.name)}" loading="lazy" decoding="async"/>`;
 const clip='shelf-photo-'+[...product.id].map(c=>c.codePointAt(0).toString(16)).join('-');
 return `<svg class="shelf-card-photo" viewBox="${spec.x} ${spec.y} ${spec.tileWidth} ${spec.tileHeight}" role="img" aria-label="${esc(product.name)}" preserveAspectRatio="xMidYMid meet"><defs><clipPath id="${clip}" clipPathUnits="userSpaceOnUse"><rect x="${spec.x}" y="${spec.y}" width="${spec.tileWidth}" height="${spec.tileHeight}"/></clipPath></defs><image href="${esc(spec.url)}" width="${spec.width}" height="${spec.height}" clip-path="url(#${clip})"/></svg>`;
}

export function zoneDetailMarkup(detail, activeShelf, targetProductIds = [], recommendations = null, cartIds = []) {
  const recommendationViewBox = recommendations?.enabled && recommendations.visible ? shelfRecommendationLayout(detail,recommendations.ids).viewBox : `0 0 ${detail.width} ${detail.height}`;
  const selected=activeShelf||detail.routes[0]?.shelfId;
  const route=detail.routes.find(r=>r.shelfId===selected);
  const shelf=detail.shelves.find(s=>s.id===selected);
  const active=detail.shelves.flatMap(s=>s.products).find(p=>p.id===detail.activeProductId);
  const shelves=detail.shelves.map(s=>{
    const targeted=s.target||s.id===selected;
    const bottom=s.approach_y>s.map_y;
    const front=s.map_y+(bottom?s.height/2+6:-s.height/2-6);
    return `<g class="detail-shelf ${targeted?'target':''} ${s.id===selected?'selected':''}" data-shelf-id="${esc(s.id)}" tabindex="0" role="button" aria-label="查看货架${esc(s.code)}的入口路线">${fixture(s,detail.kind,'local')}<g class="shelf-sign"><rect x="${s.map_x-55}" y="${s.map_y-s.height/2-26}" width="110" height="20" rx="4" fill="#fffdf5" stroke="#bdcbb3"/>${text(s.map_x,s.map_y-s.height/2-12,s.code,'text-anchor="middle" font-size="12" font-weight="700"')}</g><path d="M${s.map_x-s.width/2+4},${front}h${s.width-8}" stroke="#638b77" stroke-width="2" stroke-dasharray="4 3"/>${text(s.map_x,front+(bottom?13:-7),`${bottom?'南':'北'}侧取货 · ${s.products.filter(p=>p.stock>0).length}款在售`,'text-anchor="middle" font-size="9" class="shelf-side-label"')}</g>`;
  }).join('');
  const targets=detail.shelves.flatMap(s=>s.products.filter(p=>targetProductIds.includes(p.id)||p.id===detail.activeProductId));
  const seen=new Set();
  const pins=targets.filter(p=>{const key=p.location?.shelfCode+p.location?.bayId;if(seen.has(key))return false;seen.add(key);return !!p.location;}).map(p=>`<g class="product-map-pin" data-locate-product="${esc(p.id)}" tabindex="0" role="button" aria-label="定位${esc(p.name)}"><circle cx="${p.location.x}" cy="${p.location.y}" r="11" fill="#d17b36" stroke="#fff" stroke-width="2"/>${text(p.location.x,p.location.y+4,p.location.bayId,'fill="#fff" font-size="12" text-anchor="middle" font-weight="700"')}</g>`).join('');
  const points=route?.points.map(p=>`${p.x},${p.y}`).join(' '),end=route?.points.at(-1);
  const entranceBottom=detail.entrance.y>detail.height/2;
  const wall=`M${detail.entrance.x-23},${entranceBottom?detail.height-6:6}H6V${entranceBottom?6:detail.height-6}H${detail.width-6}V${entranceBottom?detail.height-6:6}H${detail.entrance.x+23}`;
  const sectionKey=detail.shelves.map(s=>`<div class="shelf-section-key"><strong>${esc(s.code)} ${esc(s.name||'')}</strong>${(s.sections||[]).map(b=>`<span><b>${esc(b.id)}</b>${esc(b.name)}</span>`).join('')}</div>`).join('');
  return `<div class="zone-detail-map-fixed"><div class="zone-detail-heading"><button type="button" class="map-back" data-map-back>← 门店总览</button><div><h3>${esc(detail.zoneName)} · 货架图</h3><span>${esc(kindNames[detail.kind])} · 北向上 · 点击货架或商品定位</span></div></div>
    <div class="zone-map-toolbar"><label>区内找商品<input type="search" data-zone-search placeholder="输入商品名，点击定位" aria-label="在当前区域查找商品"/></label><div class="map-zoom-controls"><button type="button" data-map-zoom="out" aria-label="缩小货架图">−</button><input type="range" class="map-zoom-slider" data-map-zoom-slider min="50" max="400" step="5" value="100" aria-label="拖动缩放货架图"/><span data-map-scale>100%</span><button type="button" data-map-zoom="in" aria-label="放大货架图">＋</button><button type="button" data-map-zoom="reset">复位</button></div></div>
    ${recommendations ? `<div class="map-recommendation-tools"><div><strong>货架好物推荐</strong><span role="status">${recommendations.enabled ? '每架最多推荐两款有货商品 · 点击图片查看' : '商品推荐已由管理员关闭'}</span></div><div><button type="button" data-refresh-shelf-recommendations>换一批 ↻</button><button type="button" data-toggle-shelf-recommendations aria-pressed="${recommendations.visible}" ${recommendations.enabled?'':'disabled'}>${recommendations.visible?'隐藏气泡':'显示气泡'}</button></div></div>` : ''}
    ${active?`<div class="active-product-location"><span class="location-pin-dot"></span><div><strong>${esc(active.name)}${active.stock<=0?' · 暂时缺货':''}</strong><span>${esc(active.location?.locationLabel||shelf?.code)}</span></div></div>`:''}
    <div class="zone-detail-map-viewport"><svg class="zone-detail-svg" data-zone-id="${esc(detail.zoneId)}" viewBox="${recommendationViewBox}" role="group" aria-label="${esc(detail.zoneName)}区内货架布局">${defs('local')}<rect x="4" y="4" width="${detail.width-8}" height="${detail.height-8}" rx="5" fill="url(#local-tiles)"/><path d="${wall}" fill="none" stroke="#82988b" stroke-width="4"/>${text(detail.width-17,24,'北 ↑','fill="#5d7766" font-size="11" text-anchor="end"')}${shelves}${points?`<polyline class="shelf-path" points="${points}" marker-end="url(#local-arrow)"/>`:''}${end?`<circle cx="${end.x}" cy="${end.y}" r="6" fill="#175fa8" stroke="#fff" stroke-width="2"/>`:''}${pins}${recommendations?.enabled && recommendations.visible ? shelfRecommendationBubbles(detail,recommendations.ids) : ''}<path d="M${detail.entrance.x-19},${detail.entrance.y}h38" stroke="#175fa8" stroke-width="4"/><circle cx="${detail.entrance.x}" cy="${detail.entrance.y}" r="6" fill="#175fa8" stroke="#fff" stroke-width="2"/>${text(detail.entrance.x+28,detail.entrance.y+(entranceBottom?-3:14),'区域入口','fill="#175fa8" font-size="10"')}</svg></div>
    <button type="button" class="shelf-map-resize" data-map-resize aria-label="调整地图显示区域高度" title="上下拖动调整高度"></button>
    <div class="wayfinding-legend"><span><i class="legend-route"></i>步行路线</span><span><i class="legend-product"></i>目标陈列段</span><span>虚线边：取货侧</span><span>拖动平移 · 滚轮缩放 · 可复位</span></div></div><div class="zone-detail-products-scroll" tabindex="0" role="region" aria-label="货架商品列表"><div class="shelf-list-title"><strong>货架商品</strong><span>下滑浏览 · 地图保持固定</span></div><details class="shelf-location-key"><summary>货架分段说明</summary>${sectionKey}<p class="shelf-hint">选择一个货架，或在商品旁点击“定位”，查看取货侧路线。</p></details>
    ${route?`<details class="shelf-route-details"><summary>已规划取货路线 · 展开步行指引</summary><div class="shelf-directions" role="status"><strong>入口 → ${esc(shelf.code)} · 约${route.distance}米</strong>${active?`<p>前往 ${esc(active.location?.bayId)}段 · ${esc(active.location?.bayName)}</p>`:''}<ol>${route.steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol></div></details>`:''}
    <p class="zone-search-empty" hidden>没有匹配的商品，试试其他名称。</p><div class="zone-shelf-products">${detail.shelves.map(s=>`<section class="shelf-product-group ${s.target?'target':''}"><button type="button" class="shelf-heading" data-shelf-id="${esc(s.id)}"><strong>${esc(s.code)} ${esc(s.name||'')}</strong><span>${s.target?'目标货架 · ':''}查看路线 ↗</span></button><div class="shelf-product-list">${s.products.map(p=>`<div class="shelf-product-row ${targetProductIds.includes(p.id)||p.id===detail.activeProductId?'target-product':''}" data-product-name="${esc(p.name)}"><button type="button" class="shelf-product" data-shelf-product="${esc(p.id)}"><span class="shelf-card-art">${shelfProductPhoto(p)}</span><span>${esc(p.name)}${targetProductIds.includes(p.id)?' · 目标':''}</span><small><strong class="shelf-card-price">¥${p.price.toFixed(2)}<em>/${esc(p.unit)}</em></strong><span class="shelf-card-stock">${p.stock>0?`库存 ${p.stock}`:'暂时缺货'}</span></small></button><span class="shelf-bay-description">${esc(p.location?.bayId||'')}段 · ${esc(p.location?.bayName||'陈列区')}</span><button type="button" class="locate-product-button" data-locate-product="${esc(p.id)}" aria-label="在地图定位${esc(p.name)}">定位 ↗</button><div class="shelf-purchase-actions"><button type="button" class="shelf-cart-button ${cartIds.includes(p.id)?'in-cart':''}" data-shelf-cart="${esc(p.id)}" aria-pressed="${cartIds.includes(p.id)}" ${p.stock<=0?'disabled':''}>${p.stock<=0?'暂时缺货':cartIds.includes(p.id)?'已加入购物车':'加入购物车'}</button><button type="button" class="shelf-go-button" data-shelf-go="${esc(p.id)}" ${p.stock<=0?'disabled':''}>带我去 ↗</button></div></div>`).join('')||'<p>暂未陈列商品</p>'}</div></section>`).join('')}</div><p class="shelf-hint">${esc(detail.note)}</p><button type="button" class="zone-go-button" data-navigate-zone="${esc(detail.zoneId)}">从当前位置导航到${esc(detail.zoneName)}入口 ↗</button></div>`;
}
