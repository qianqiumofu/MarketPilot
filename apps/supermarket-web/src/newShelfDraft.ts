import type { Shelf, Zone } from "@marketpilot/contracts";
import type { ShelfDraft } from "./ShelfLayoutEditor";

export type PlacementZone=Zone & {entrance?:{x:number;y:number}};
export const shelfPrefixes:Record<string,string>={'fruit-zone':'F','vegetable-zone':'V','aquatic-zone':'A','meat-zone':'MEAT','dairy-zone':'DAIRY','bakery-zone':'BAKERY'};
export function newShelfDraft(zone:PlacementZone,shelves:Shelf[],base?:ShelfDraft):{draft:ShelfDraft;hasSpace:boolean}{
 const codePrefix=shelfPrefixes[zone.id]||'S';
 const legacy=zone.id.replace(/-zone$/, '').toUpperCase();
 const numbers=shelves.flatMap(s=>{const match=s.code.toUpperCase().match(new RegExp(`^(?:${codePrefix}|${legacy})-(\\d+)$`));return match?[Number(match[1])]:[];});
 let number=Math.max(0,...numbers)+1;while(shelves.some(s=>s.code.toUpperCase()===`${codePrefix}-${String(number).padStart(2,'0')}`))number++;
 const previousPrefix=base?(shelfPrefixes[base.zone_id]||'S'):'S';
 const previousLegacy=base?.zone_id.replace(/-zone$/, '').toUpperCase();
 const automatic=!base?.code||new RegExp(`^(?:${previousPrefix}|${previousLegacy})-\\d+$`,'i').test(base.code);
 const code=automatic?`${codePrefix}-${String(number).padStart(2,'0')}`:base!.code;
 const draft:ShelfDraft=base?{...base,zone_id:zone.id,code}:{zone_id:zone.id,code,name:'',model:'standard',map_x:240,map_y:130,width:100,height:60,approach_x:240,approach_y:180,active:true};
 const peers=shelves.filter(s=>s.active&&s.zone_id===zone.id);
 const xs=[...(base?[base.map_x]:[]),zone.detail_width/2,draft.width/2+4,zone.detail_width-draft.width/2-4];
 const ys=[...(base?[base.map_y]:[]),zone.detail_height-draft.height/2-4,draft.height/2+4,zone.detail_height/2];
 for(let x=draft.width/2+4;x<=zone.detail_width-draft.width/2-4;x+=20)xs.push(x);
 for(let y=draft.height/2+4;y<=zone.detail_height-draft.height/2-4;y+=20)ys.push(y);
 for(const y of ys)for(const x of xs){
  if(x-draft.width/2<0||x+draft.width/2>zone.detail_width||y-draft.height/2<0||y+draft.height/2>zone.detail_height)continue;
  if(peers.some(s=>Math.abs(s.map_x-x)<(s.width+draft.width)/2+24&&Math.abs(s.map_y-y)<(s.height+draft.height)/2+24))continue;
  const reserved=[...(zone.entrance?[zone.entrance]:[{x:zone.detail_width/2,y:20},{x:zone.detail_width/2,y:zone.detail_height-20}]),...peers.map(s=>({x:s.approach_x,y:s.approach_y}))];
  if(reserved.some(p=>p.x>x-draft.width/2-12&&p.x<x+draft.width/2+12&&p.y>y-draft.height/2-12&&p.y<y+draft.height/2+12))continue;
  for(const [ax,ay] of [[x,y+draft.height/2+20],[x,y-draft.height/2-20],[x-draft.width/2-20,y],[x+draft.width/2+20,y]]){
   if(ax<0||ax>zone.detail_width||ay<0||ay>zone.detail_height)continue;
   if(peers.some(s=>ax>s.map_x-s.width/2-12&&ax<s.map_x+s.width/2+12&&ay>s.map_y-s.height/2-12&&ay<s.map_y+s.height/2+12))continue;
   return {draft:{...draft,map_x:Math.round(x),map_y:Math.round(y),approach_x:Math.round(ax),approach_y:Math.round(ay)},hasSpace:true};
  }
 }
 return {draft,hasSpace:false};
}
