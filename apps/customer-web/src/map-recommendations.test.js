import { describe, it, expect } from 'vitest';
import { pickMapRecommendations, recommendationBubbles } from './map-recommendations.js';
const zones=[{id:'fruit',name:'水果区',x:54,y:42,width:166,height:106},{id:'milk',x:278,y:236,width:166,height:100}];
const products=[{id:'a',name:'苹果',stock:3,zoneId:'fruit',price:9.9,unit:'斤'},{id:'b',name:'香蕉',stock:4,zoneId:'fruit',price:3,unit:'斤'},{id:'c',name:'牛奶',stock:0,zoneId:'milk',price:5,unit:'盒'}];
describe('map discovery',()=>{
 it('selects only available products in mapped zones and avoids the previous batch',()=>{
  expect(pickMapRecommendations(products,zones,[],()=>0)).toEqual(['a']);
  expect(pickMapRecommendations(products,zones,['a'],()=>0)).toEqual(['b']);
  expect(pickMapRecommendations([products[0]],zones,['a'],()=>0)).toEqual(['a']);
  expect(pickMapRecommendations([],zones)).toEqual([]);
 });
 it('anchors current products to their current zone and escapes untrusted markup',()=>{
  const p={...products[0],name:'<img onerror=x>',id:'a" onclick="x',zoneId:'milk'};
  const markup=recommendationBubbles([p],zones,[p.id]);
  expect(markup).toContain('x="284"');expect(markup).toContain('tabindex="0"');
  expect(markup).toContain('&lt;img');expect(markup).not.toContain('<img');expect(markup).not.toContain(' onclick="x');
  expect(recommendationBubbles(products,zones,['c','missing'])).toBe('');
 });
});

import { pickShelfRecommendations, shelfRecommendationBubbles } from './map-recommendations.js';
it('shelf bubbles never select products from another shelf or include missing stock',()=>{
 const detail={width:480,height:300,shelves:[{id:'s1',code:'V01',map_x:100,map_y:130,width:100,height:60,products:[{...products[0],id:'a'},{...products[1],id:'b'}]},{id:'s2',code:'V02',map_x:300,map_y:130,width:100,height:60,products:[{...products[2],id:'c'}]}]};
 expect(pickShelfRecommendations(detail,[],()=>0)).toEqual(['a','b']);
 expect(pickShelfRecommendations(detail,['a'],()=>0)).toEqual(['b','a']);
 const markup=shelfRecommendationBubbles(detail,['a','c']);
 expect(markup).toContain('data-recommendation-shelf="s1"');expect(markup).not.toContain('data-map-product="c"');
});

import { shelfRecommendationLayout } from './map-recommendations.js';
it('places every recommendation outside the floor plan even for moved or crowded shelves',()=>{
 const detail={width:480,height:300,shelves:Array.from({length:7},(_,i)=>({id:'s'+i,code:'S'+i,map_x:i<4?100:360,map_y:60+i*25,width:130,height:90,products:[{...products[0],id:'p'+i}]}))};
 const layout=shelfRecommendationLayout(detail,detail.shelves.map((s,i)=>'p'+i));
 expect(layout.groups).toHaveLength(7);
 for(const group of layout.groups){
  expect(group.x+group.width<=0 || group.x>=detail.width).toBe(true);
  expect(group.y+18+group.products.length*44).toBeLessThanOrEqual(layout.height);
 }
 for(let i=0;i<layout.groups.length;i++)for(let j=i+1;j<layout.groups.length;j++){
  const a=layout.groups[i],b=layout.groups[j];if(a.side===b.side)expect(Math.abs(a.y-b.y)).toBeGreaterThanOrEqual(76);
 }
});
