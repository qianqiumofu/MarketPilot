import { useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import type { Shelf, Zone, ShelfModel } from "@marketpilot/contracts";
export type ShelfDraft={model?:ShelfModel;zone_id:string;code:string;name:string;map_x:number;map_y:number;width:number;height:number;approach_x:number;approach_y:number;active:boolean};
type Props={zone?:Zone;shelves:Shelf[];draft:ShelfDraft;editing?:string;disabled:boolean;onSelect:(shelf:Shelf)=>void;onChange:(draft:ShelfDraft)=>void};
type Drag={pointer:number;x:number;y:number;original:ShelfDraft;approach:boolean};
const copyDraft=(s:ShelfDraft):ShelfDraft=>({model:s.model??"auto",zone_id:s.zone_id,code:s.code,name:s.name,map_x:s.map_x,map_y:s.map_y,width:s.width,height:s.height,approach_x:s.approach_x,approach_y:s.approach_y,active:s.active});
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export function translateShelf(draft:ShelfDraft,dx:number,dy:number,width:number,height:number):ShelfDraft{
 dx=clamp(Math.round(dx),Math.ceil(Math.max(draft.width/2-draft.map_x,-draft.approach_x)),Math.floor(Math.min(width-draft.width/2-draft.map_x,width-draft.approach_x)));
 dy=clamp(Math.round(dy),Math.ceil(Math.max(draft.height/2-draft.map_y,-draft.approach_y)),Math.floor(Math.min(height-draft.height/2-draft.map_y,height-draft.approach_y)));
 return {...draft,map_x:draft.map_x+dx,map_y:draft.map_y+dy,approach_x:draft.approach_x+dx,approach_y:draft.approach_y+dy};
}
export default function ShelfLayoutEditor({zone,shelves,draft,editing,disabled,onSelect,onChange}:Props){
 const svg=useRef<SVGSVGElement>(null),drag=useRef<Drag|undefined>(undefined);
 if(!zone)return <p>正在加载货架画布…</p>;
 const width=zone.detail_width,height=zone.detail_height;
 const peers=shelves.filter(s=>s.active&&s.zone_id===zone.id&&s.id!==editing);
 const showDraft=!!editing||!!draft.code.trim();
 const overlap=showDraft&&peers.some(s=>Math.abs(s.map_x-draft.map_x)<(s.width+draft.width)/2+24&&Math.abs(s.map_y-draft.map_y)<(s.height+draft.height)/2+24);
 function point(e:PointerEvent){const matrix=svg.current?.getScreenCTM();return matrix?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()):null;}
 function begin(e:PointerEvent,original:ShelfDraft,approach=false,shelf?:Shelf){
  if(disabled||e.button!==0||drag.current)return;const p=point(e);if(!p)return;
  e.preventDefault();if(shelf)onSelect(shelf);
  drag.current={pointer:e.pointerId,x:p.x,y:p.y,original:copyDraft(original),approach};svg.current?.setPointerCapture(e.pointerId);
 }
 function move(e:PointerEvent){const d=drag.current,p=point(e);if(!d||!p||e.pointerId!==d.pointer)return;
  onChange(d.approach?{...d.original,approach_x:Math.round(clamp(d.original.approach_x+p.x-d.x,0,width)),approach_y:Math.round(clamp(d.original.approach_y+p.y-d.y,0,height))}:translateShelf(d.original,p.x-d.x,p.y-d.y,width,height));
 }
 function finish(e:PointerEvent,cancel=false){const d=drag.current;if(!d||d.pointer!==e.pointerId)return;if(cancel)onChange(d.original);drag.current=undefined;if(svg.current?.hasPointerCapture(e.pointerId))svg.current.releasePointerCapture(e.pointerId);}
 function keys(e:KeyboardEvent,source:ShelfDraft,approach=false,shelf?:Shelf){
  if(disabled)return;source=copyDraft(source);
  if(e.key==='Enter'||e.key===' '){e.preventDefault();if(shelf)onSelect(shelf);return;}
  const directions:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const delta=directions[e.key];if(!delta)return;
  e.preventDefault();if(shelf)onSelect(shelf);const step=e.shiftKey?1:5;
  onChange(approach?{...source,approach_x:clamp(source.approach_x+delta[0]*step,0,width),approach_y:clamp(source.approach_y+delta[1]*step,0,height)}:translateShelf(source,delta[0]*step,delta[1]*step,width,height));
 }
 function shape(s:ShelfDraft,selected=false,shelf?:Shelf){return <g key={shelf?.id||'draft'} data-layout-shelf={shelf?.id||editing||'new'} className={`layout-shelf model-${s.model||'auto'} ${selected?'selected':''}`} role="button" tabIndex={disabled?-1:0} aria-label={`${selected?'拖动当前货架':'选择并拖动货架'} ${s.code||'新货架'}`} onPointerDown={e=>begin(e,s,false,shelf)} onKeyDown={e=>keys(e,s,false,shelf)}>{s.model==='island'?<ellipse className="layout-fixture" cx={s.map_x} cy={s.map_y} rx={s.width/2} ry={s.height/2}/>:<rect className="layout-fixture" x={s.map_x-s.width/2} y={s.map_y-s.height/2} width={s.width} height={s.height} rx={s.model==='cold'?2:6}/>}<path className="layout-fixture-detail" d={s.model==='cold'?`M${s.map_x},${s.map_y-s.height/2+5}v${s.height-10}`:s.model==='bakery'?`M${s.map_x-s.width/2+5},${s.map_y+6}h${s.width-10}`:`M${s.map_x-s.width/2+5},${s.map_y-s.height/2+7}h${s.width-10}`} fill="none" stroke="#90acc6" pointerEvents="none"/><text x={s.map_x} y={s.map_y-2} textAnchor="middle">{s.code||'新货架'}</text><text className="layout-shelf-caption" x={s.map_x} y={s.map_y+16} textAnchor="middle">{selected?'拖动调整位置':s.name||'点击选择'}</text></g>;}
 return <div className="shelf-layout-editor"><div className="section-title"><strong>{zone.name} · 拖动布置</strong><span className="layout-draft-tag">预览 · 点击保存货架后生效</span></div><p>点击现有货架即可拖动；新增货架先填写编号。蓝色取货点可单独拖动，方向键也可微调。</p>
 <div className="shelf-layout-viewport"><svg ref={svg} className="shelf-layout-canvas" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${zone.name}货架拖放画布`} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={()=>{drag.current=undefined;}}>
 <defs><pattern id="layout-grid" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#f7fafc"/><path d="M20 0H0V20" fill="none" stroke="#e1eaf3" strokeWidth=".7"/></pattern></defs><rect x="1" y="1" width={width-2} height={height-2} rx="8" fill="url(#layout-grid)" stroke="#b6cbe0"/>
 {peers.map(s=>shape(s,false,s))}{showDraft&&<>{shape(draft,true)}
 <line x1={draft.map_x} y1={draft.map_y} x2={draft.approach_x} y2={draft.approach_y} stroke="#175fa8" strokeDasharray="4 3" pointerEvents="none"/>
 <circle data-layout-approach cx={draft.approach_x} cy={draft.approach_y} r="9" role="button" tabIndex={disabled?-1:0} aria-label="拖动取货点" onPointerDown={e=>begin(e,draft,true)} onKeyDown={e=>keys(e,draft,true)}/><text x={draft.approach_x} y={draft.approach_y+23} textAnchor="middle" className="layout-point-label">取货点</text></>}
 <text x={width-12} y="19" textAnchor="end" className="layout-point-label">北 ↑</text>
 </svg></div><div className="layout-feedback" role="status">{!showDraft?'点击货架开始调整，或在下方填写新货架编号后拖动预览。':overlap?'当前位置与其他货架重叠或通道不足，请拖到空白处。':`预览位置 (${draft.map_x}, ${draft.map_y}) · 取货点 (${draft.approach_x}, ${draft.approach_y})`}</div></div>;
}
