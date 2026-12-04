import { FormEvent, useEffect, useState } from "react";
import type { Shelf, Zone } from "@marketpilot/contracts";
import { newShelfDraft, type PlacementZone } from "./newShelfDraft";
import { shelfModels } from "./shelfModels";
import type { ShelfDraft } from "./ShelfLayoutEditor";
import ShelfLayoutEditor from "./ShelfLayoutEditor";
import { api, json } from "./api";
const blank={zone_id:"fruit-zone",code:"",name:"",map_x:240,map_y:130,width:100,height:60,approach_x:240,approach_y:180,active:true};
export default function StoreControls({onChanged}:{onChanged:()=>Promise<void>}){
 const [shelves,setShelves]=useState<Shelf[]>([]),[zones,setZones]=useState<PlacementZone[]>([]);
 const [draft,setDraft]=useState<ShelfDraft>(blank),[editing,setEditing]=useState<string>(),[target,setTarget]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){const [s,z,map]=await Promise.all([api<Shelf[]>("/shelves?include_inactive=true"),api<Zone[]>("/zones"),api<{zones:{id:string;detail:{entrance:{x:number;y:number}}}[]}>("/shopper/config")]);setShelves(s);setZones(z.filter(x=>!["entrance","checkout"].includes(x.id)).map(zone=>({...zone,entrance:map.zones.find(item=>item.id===zone.id)?.detail.entrance})));}
 useEffect(()=>{load().catch(e=>setMessage(String(e)));},[]);
 async function run(action:()=>Promise<unknown>,success:string){setBusy(true);try{await action();await load();await onChanged();setMessage(success);}catch(e){setMessage(String(e));try{await load();}catch{/* Keep the original failure visible. */}}finally{setBusy(false);}}
 function startNew(){
  const zone=zones.find(z=>z.id===draft.zone_id);if(!zone)return;
  const result=newShelfDraft(zone,shelves);setEditing(undefined);setTarget("");setDraft(result.draft);
  setMessage(result.hasSpace?`正在${zone.name}新建货架：${result.draft.code}。可直接拖动预览，点击保存布局完成创建。`:'当前分区暂无足够空位，请缩小货架尺寸或调整现有布局后保存。');
 }
 function changeZone(zoneId:string){
  if(editing){setDraft({...draft,zone_id:zoneId});return;}
  const zone=zones.find(z=>z.id===zoneId);if(!zone)return;
  const result=newShelfDraft(zone,shelves,draft);setDraft(result.draft);
  setMessage(result.hasSpace?`正在${zone.name}新建货架，位置已调整，可拖动后保存。`:'当前分区暂无足够空位，请调整尺寸或位置后保存。');
 }
 function chooseModel(model:typeof shelfModels[number]){
  const zone=zones.find(z=>z.id===draft.zone_id);if(!zone)return;
  const base={...draft,model:model.id,width:model.width,height:model.height,name:draft.name||model.name};
  const result=newShelfDraft(zone,shelves.filter(s=>s.id!==editing),base);
  setDraft({...result.draft,code:editing?draft.code:result.draft.code});
  setMessage(result.hasSpace?`已选择${model.name}，可拖动调整，保存后生效。`:'该型号暂无足够空位，请调整尺寸或货架布局。');
 }
 function selectShelf(s:Shelf){setEditing(s.id);setTarget("");setDraft({model:s.model??"auto",zone_id:s.zone_id,code:s.code,name:s.name,map_x:s.map_x,map_y:s.map_y,width:s.width,height:s.height,approach_x:s.approach_x,approach_y:s.approach_y,active:s.active});}
 function save(e:FormEvent){e.preventDefault();void run(async()=>{const saved=await api<Shelf>(editing?`/shelves/${editing}`:"/shelves",{...json(draft),method:editing?"PUT":"POST"});selectShelf(saved);return saved;},"货架已保存，顾客端将读取最新位置");}
 return <section className="card shelf-workspace"><div className="section-title"><h2>货架布局</h2><button type="button" className="secondary" disabled={busy} onClick={()=>load().then(()=>setMessage("已刷新货架")).catch(e=>setMessage(String(e)))}>刷新管理数据</button></div>
 <h3>{editing?"移动 / 编辑货架":"新增货架"}</h3><p>坐标使用区域图像素；跨区移动同步全部商品分区。停用前请先迁移商品。</p>
 <div className="layout-actions"><label>分区<select disabled={busy} value={draft.zone_id} onChange={e=>changeZone(e.target.value)}>{zones.map(z=><option key={z.id} value={z.id}>{z.name}（{z.detail_width}×{z.detail_height}）</option>)}</select></label><button type="button" className="secondary" disabled={busy} onClick={startNew}>新增货架</button><button type="button" className="secondary" disabled={busy||!editing} onClick={()=>{const saved=shelves.find(s=>s.id===editing);if(saved)selectShelf(saved);}}>还原已保存位置</button></div>
 <div className="shelf-edit-grid"><div>
 <ShelfLayoutEditor zone={zones.find(z=>z.id===draft.zone_id)} shelves={shelves} draft={draft} editing={editing} disabled={busy} onSelect={selectShelf} onChange={setDraft}/>
 <div className="shelf-save-bar"><p role="status">{message}</p><button type="submit" form="shelf-write-form" disabled={busy||!draft.code.trim()}>{busy?"保存中…":"保存布局"}</button></div>
 </div><div className="shelf-properties">
 <div className="shelf-model-picker" role="group" aria-label="备选货架模型">{shelfModels.map(model=><button key={model.id} type="button" className="secondary" aria-pressed={draft.model===model.id} disabled={busy} onClick={()=>chooseModel(model)}>{model.name}<small>{model.width}×{model.height}</small></button>)}</div>
 <form id="shelf-write-form" className="grid" onSubmit={save}>
 <label>货架编号<input required maxLength={40} value={draft.code} onChange={e=>setDraft({...draft,code:e.target.value})}/></label><label>名称<input maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
 {(["map_x","map_y","width","height","approach_x","approach_y"] as const).map((key,i)=><label key={key}>{["中心 X","中心 Y","宽度","高度","取货点 X","取货点 Y"][i]}<input type="number" required value={draft[key]} onChange={e=>setDraft({...draft,[key]:Number(e.target.value)})}/></label>)}
 <label><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>启用货架</label><button disabled={busy}>保存货架</button><button type="button" className="secondary" disabled={busy} onClick={startNew}>新建货架</button></form></div></div>
 <div className="table-wrap"><table><thead><tr><th>货架</th><th>分区 / 坐标</th><th>状态</th><th>操作</th></tr></thead><tbody>{shelves.map(s=><tr key={s.id}><td>{s.code} {s.name}</td><td>{zones.find(z=>z.id===s.zone_id)?.name} ({s.map_x},{s.map_y})</td><td>{s.active?"启用":"停用"}</td><td><button type="button" className="secondary" disabled={busy} onClick={()=>selectShelf(s)}>编辑 / 移动</button></td></tr>)}</tbody></table></div>
 {editing&&<div className="grid"><label>迁移 {shelves.find(s=>s.id===editing)?.code} 的全部商品到<select value={target} onChange={e=>setTarget(e.target.value)}><option value="">选择目标货架</option>{shelves.filter(s=>s.active&&s.id!==editing).map(s=><option value={s.id} key={s.id}>{s.code} · {zones.find(z=>z.id===s.zone_id)?.name}</option>)}</select></label><button type="button" disabled={busy||!target} onClick={()=>run(()=>api(`/shelves/${editing}/transfer`,json({target_shelf_id:target})),"全部商品已迁移，可停用原货架")}>迁移全部商品</button></div>}
 </section>;
}
