import { photoSpec } from '../../../packages/browser/photos.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Keep one bubble per zone, and avoid the previous product when alternatives exist.
export function pickMapRecommendations(products, zones, previous = [], random = Math.random) {
  const old = new Set(previous);
  return zones.flatMap(zone => {
    const candidates = products.filter(p => p.zoneId === zone.id && p.stock > 0);
    const fresh = candidates.filter(p => !old.has(p.id));
    const pool = fresh.length ? fresh : candidates;
    return pool.length ? [pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].id] : [];
  });
}

export function recommendationBubbles(products, zones, ids) {
  return ids.map(id => {
    const product = products.find(p => p.id === id && p.stock > 0);
    const zone = product && zones.find(z => z.id === product.zoneId);
    if (!zone) return '';
    const width = Math.min(154, zone.width - 8), x = zone.x + (zone.width - width) / 2, y = zone.y + zone.height - 36;
    const name = [...product.name];
    const short = name.length > 8 ? name.slice(0, 7).join('') + '…' : product.name;
    return `<g class="map-recommendation" data-map-product="${esc(product.id)}" tabindex="0" role="button" aria-label="查看推荐商品：${esc(product.name)}，${esc(product.price)}元每${esc(product.unit)}"><title>${esc(product.name)} · ${esc(product.locationLabel || zone.name)}</title><path class="bubble-tail" d="M${x+width/2-6},${y+38}l6,9 6,-9"/><rect class="bubble-body" x="${x}" y="${y}" width="${width}" height="40" rx="11"/><text x="${x+10}" y="${y+16}" class="bubble-name">${esc(product.icon || '✦')} ${esc(short)}</text><text x="${x+10}" y="${y+31}" class="bubble-price">¥${Number(product.price).toFixed(2)}/${esc(product.unit)}</text><text x="${x+width-10}" y="${y+27}" class="bubble-open" text-anchor="end">查看 ↗</text></g>`;
  }).join('');
}

export function pickShelfRecommendations(detail, previous = [], random = Math.random) {
  const old = new Set(previous);
  return detail.shelves.flatMap(shelf => {
    const candidates = shelf.products.filter(p=>p.stock>0);
    const fresh = candidates.filter(p=>!old.has(p.id));
    const pool = [...fresh, ...candidates.filter(p=>old.has(p.id))];
    // Pick up to two distinct products. Prefer items outside the previous batch.
    const selected = [];
    while (pool.length && selected.length < 2) {
      const remainingFresh = pool.filter(p=>!old.has(p.id)).length;
      const index = Math.min((remainingFresh || pool.length)-1, Math.floor(random()*(remainingFresh || pool.length)));
      selected.push(pool.splice(index,1)[0].id);
    }
    return selected;
  });
}

function thumbnail(product,x,y) {
  const spec = photoSpec(product);
  if (!spec) return `<text x="${x+16}" y="${y+23}" text-anchor="middle" font-size="22">${esc(product.icon || '🛍')}</text>`;
  const box = spec.width ? `${spec.x} ${spec.y} ${spec.tileWidth} ${spec.tileHeight}` : '0 0 32 32';
  const picture = spec.width ? `<image href="${esc(spec.url)}" width="${spec.width}" height="${spec.height}"/>` : `<image href="${esc(spec.url)}" width="32" height="32" preserveAspectRatio="xMidYMid slice"/>`;
  return `<svg class="bubble-photo" x="${x}" y="${y}" width="32" height="32" viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${picture}</svg>`;
}

// Reserve space outside the floor plan: recommendation cards never cover shelves,
// shelf labels, entrances or the local walking route.
export function shelfRecommendationLayout(detail, ids) {
  const groups = detail.shelves.map(shelf=>({shelf, products:shelf.products.filter(p=>p.stock>0 && ids.includes(p.id)).sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id)).slice(0,2)})).filter(group=>group.products.length);
  const lanes = [[], []];
  for (const group of groups) lanes[group.shelf.map_x < detail.width/2 ? 0 : 1].push(group);
  const height = Math.max(detail.height, ...lanes.map(lane=>24+lane.reduce((sum,g)=>sum+g.products.length*44+32,0)));
  lanes.forEach((lane,side)=>{
    lane.sort((a,b)=>a.shelf.map_y-b.shelf.map_y);
    let cursor=24;
    for (const group of lane) {
      group.x=side===0 ? -174 : detail.width+18;
      group.y=cursor;group.side=side;group.width=156;
      cursor+=group.products.length*44+32;
    }
  });
  return {groups:lanes.flat(), height, viewBox:groups.length ? `-192 0 ${detail.width+384} ${height}` : `0 0 ${detail.width} ${detail.height}`};
}

export function shelfRecommendationBubbles(detail, ids) {
  return shelfRecommendationLayout(detail,ids).groups.map(({shelf,products,x,y:top,side,width})=>{
    const edge=side===0 ? x+width : x;
    const anchor=side===0 ? shelf.map_x-shelf.width/2 : shelf.map_x+shelf.width/2;
    const middle=top+16+products.length*22;
    const leader=`<path class="shelf-recommendation-leader" d="M${edge},${middle}H${side===0?-8:detail.width+8}V${shelf.map_y}H${anchor}"/><circle class="shelf-recommendation-anchor" cx="${anchor}" cy="${shelf.map_y}" r="3"/>`;
    const heading=`<text class="shelf-recommendation-label" x="${x+4}" y="${top+11}">${esc(shelf.code)} · 货架推荐</text>`;
    return leader+heading+products.map((product,index)=>{
      const y=top+18+index*44;
      const letters=[...product.name];const name=letters.length>7 ? letters.slice(0,6).join('')+'…' : product.name;
      return `<g class="map-recommendation shelf-recommendation" data-recommendation-shelf="${esc(shelf.id)}" data-map-product="${esc(product.id)}" tabindex="0" role="button" aria-label="查看${esc(shelf.code)}推荐商品：${esc(product.name)}"><title>${esc(shelf.code)} · ${esc(product.name)} · 点击查看详情</title><rect class="bubble-body" x="${x}" y="${y}" width="${width}" height="40" rx="10"/>${thumbnail(product,x+4,y+4)}<text class="bubble-name" x="${x+42}" y="${y+16}">${esc(name)}</text><text class="bubble-price" x="${x+42}" y="${y+31}">¥${Number(product.price).toFixed(2)}/${esc(product.unit)}</text><text class="bubble-open" x="${x+width-7}" y="${y+30}" text-anchor="end">↗</text></g>`;
    }).join('');
  }).join('');
}
