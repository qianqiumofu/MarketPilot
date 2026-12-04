import { describe, it, expect } from 'vitest';
import { overviewZone, zoneDetailMarkup } from './zone-map';

const zone = {id:'fruit-zone',name:'水果区',x:54,y:42,width:166,height:106,color:'#fbebd0',icon:'🍊',label:'鲜果',detail:{width:480,height:300,entrance:{x:240,y:280}}};
const detail = {
  zoneId:'fruit-zone',zoneName:'水果区',kind:'center_island',width:480,height:300,entrance:{x:240,y:280},note:'示意路线',
  shelves:[{id:'shelf-f01',code:'F-01',map_x:240,map_y:140,width:150,height:110,target:true,products:[{id:'p004',name:'苹果<script>',price:9.9,unit:'斤',stock:12}]}],
  routes:[{shelfId:'shelf-f01',shelfCode:'F-01',distance:2,points:[{x:240,y:280},{x:240,y:225}],steps:['到达F-01']}]
};

describe('zone map presentation',()=>{
  it('provides distinct accessible shapes for each layout kind',()=>{
    const shapes=['wall_cold','block','center_island','shelf_rows'].map(kind=>overviewZone({...zone,kind},true));
    expect(new Set(shapes).size).toBe(4);
    for(const shape of shapes){expect(shape).toContain('查看水果区货架图');expect(shape).toContain('tabindex="0"');expect(shape).toContain('data-zone="fruit-zone"');}
    expect(shapes[2]).toContain('<ellipse');
  });
  it('shows the target shelf, local route and current product information without executing names',()=>{
    const html=zoneDetailMarkup(detail,'shelf-f01',['p004']);
    expect(html).toContain('入口 → F-01 · 约2米');
    expect(html).toContain('points="240,280 240,225"');
    expect(html).toContain('苹果&lt;script&gt; · 目标');
    expect(html).not.toContain('<script>');
    expect(html).toContain('库存 12');
    expect(html).toContain('data-map-back');
  });
  it('browsing without a target keeps shelves discoverable and asks for a selection',()=>{
    const html=zoneDetailMarkup({...detail,routes:[],shelves:detail.shelves.map(s=>({...s,target:false}))},null);
    expect(html).toContain('选择一个货架');
    expect(html).not.toContain('class="shelf-path"');
    expect(html).toContain('data-shelf-id="shelf-f01"');
  });
});


it('exposes section-specific location, search and zoom without losing the target',()=>{
  const product={...detail.shelves[0].products[0], location:{shelfCode:'F-01',locationLabel:'F-01 · C段 莓果精品 · 南侧取货',bayId:'C',bayName:'莓果精品',x:290,y:140}};
  const state={...detail,activeProductId:'p004',shelves:[{...detail.shelves[0],name:'鲜果圆台',sections:[{id:'C',name:'莓果精品'}],products:[product]}]};
  const html=zoneDetailMarkup(state,'shelf-f01',[]);
  expect(html).toContain('F-01 · C段 莓果精品 · 南侧取货');
  expect(html).toContain('aria-label="在地图定位苹果&lt;script&gt;"');
  expect(html).toContain('aria-label="在当前区域查找商品"');
  expect(html).toContain('aria-label="放大货架图"');
  expect(html).toContain('cx="290" cy="140"');
});

it('clips atlas photos to the product tile so wider cards cannot expose neighboring products',()=>{
 const product={...detail.shelves[0].products[0],image:'/images/generated/fruits-atlas-v1.png',imageAtlas:{width:2048,height:2048,columns:4,rows:4,index:5}};
 const html=zoneDetailMarkup({...detail,shelves:[{...detail.shelves[0],products:[product]}]},null);
 expect(html).toContain('clipPathUnits="userSpaceOnUse"');expect(html).toContain('x="512" y="512" width="512" height="512"');expect(html).toContain('clip-path="url(#shelf-photo-');expect(html).toContain('class="shelf-purchase-actions"');
});
