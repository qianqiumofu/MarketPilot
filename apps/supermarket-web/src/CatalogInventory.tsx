import { useEffect, useRef, useState } from "react";
import type { Product, Zone } from "@marketpilot/contracts";
import type { PhotoSource } from "../../../packages/browser/photos.js";
import CatalogPhoto from "./CatalogPhoto";

type Props = {
 products: Product[]; categories: {id:string;name:string}[]; zones: Zone[];
 shelves: {id:string;zone_id:string;code:string}[]; photos:Record<string,PhotoSource>;
 busy:boolean; onEdit:(product:Product)=>Promise<void>; onRefresh:()=>Promise<void>;
};
const PAGE_SIZE=12;
export default function CatalogInventory({products,categories,zones,shelves,photos,busy,onEdit,onRefresh}:Props){
 const [query,setQuery]=useState(""),[category,setCategory]=useState(""),[zone,setZone]=useState(""),[stock,setStock]=useState("");
 const [page,setPage]=useState(1),[open,setOpen]=useState(true),[refreshing,setRefreshing]=useState(false),[message,setMessage]=useState("");
 useEffect(()=>setPage(1),[query,category,zone,stock]);
 const table=useRef<HTMLDivElement>(null);
 const term=query.trim().toLocaleLowerCase();
 const matches=products.filter(p=>(!term||p.name.toLocaleLowerCase().includes(term)||p.id.toLocaleLowerCase().includes(term))&&(!category||p.category_id===category)&&(!zone||p.zone_id===zone)&&(!stock||(stock==="available"?p.stock>0:p.stock===0)));
 const pages=Math.max(1,Math.ceil(matches.length/PAGE_SIZE)),current=Math.min(page,pages),start=(current-1)*PAGE_SIZE;
 useEffect(()=>{if(table.current)table.current.scrollTop=0;},[query,category,zone,stock,current]);
 const filtered=!!(query||category||zone||stock);
 function clear(){setQuery("");setCategory("");setZone("");setStock("");setPage(1);}
 async function refresh(){setRefreshing(true);setMessage("");try{await onRefresh();setMessage("商品列表已刷新");}catch(error){setMessage(String(error));}finally{setRefreshing(false);}}
 return <section className="card inventory-card" id="inventory" aria-labelledby="inventory-title">
 <div className="section-title"><div><h2 id="inventory-title">商品与库存 <span className="count-badge">{products.length}</span></h2><p className="section-hint">可按类别、分区和库存筛选。</p></div><div className="settings-actions"><button type="button" className="secondary" disabled={refreshing} onClick={refresh}>{refreshing?"刷新中…":"刷新列表"}</button><button type="button" className="secondary" aria-expanded={open} aria-controls="inventory-content" onClick={()=>setOpen(!open)}>{open?"收起商品清单":"展开商品清单"}</button></div></div>
 {message&&<p role="status">{message}</p>}
 <div id="inventory-content" hidden={!open}>
 <div className="inventory-filters"><label>搜索商品<input type="search" placeholder="商品名称或编号" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>筛选类别<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">全部类别</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}（{products.filter(p=>p.category_id===c.id).length}）</option>)}</select></label><label>筛选分区<select value={zone} onChange={e=>setZone(e.target.value)}><option value="">全部分区</option>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label><label>库存状态<select value={stock} onChange={e=>setStock(e.target.value)}><option value="">全部状态</option><option value="available">有货</option><option value="unavailable">缺货</option></select></label></div>
 <div className="inventory-result-bar"><span role="status">找到 {matches.length} / {products.length} 种商品{matches.length>0&&` · 显示 ${start+1}–${Math.min(start+PAGE_SIZE,matches.length)}`}</span>{filtered&&<button type="button" className="text-button" onClick={clear}>清除筛选</button>}</div>
 <div className="table-wrap inventory-table" ref={table} tabIndex={0} role="region" aria-label="商品库存表"><table><thead><tr><th>商品</th><th>类别</th><th>价格</th><th>库存</th><th>分区 / 货架</th><th>操作</th></tr></thead><tbody>{matches.slice(start,start+PAGE_SIZE).map(p=><tr key={p.id}><td><div className="table-product"><CatalogPhoto source={photos[p.id]} name={p.name}/><div><strong>{p.name}</strong><small>{p.id}</small></div></div></td><td>{categories.find(c=>c.id===p.category_id)?.name||p.category_id}</td><td>¥{p.current_price.toFixed(2)} / {p.unit.replace("元/","")}</td><td><span className={p.stock?"stock":"sold-out"}>{p.stock?`有货 ${p.stock}`:"缺货"}</span></td><td>{zones.find(z=>z.id===p.zone_id)?.name}<small>{shelves.find(s=>s.id===p.shelf_id)?.code||p.shelf_id}</small></td><td><button type="button" className="secondary" disabled={busy} onClick={()=>onEdit(p).catch(e=>setMessage(String(e)))} aria-label={`编辑${p.name}`}>编辑</button></td></tr>)}</tbody></table>{!matches.length&&<div className="inventory-empty"><strong>没有符合条件的商品</strong><p>调整类别、分区或关键词再试试。</p><button type="button" className="secondary" onClick={clear}>清除筛选</button></div>}</div>
 <div className="inventory-pagination" aria-label="商品列表分页"><span>每页 {PAGE_SIZE} 条 · 第 {current} / {pages} 页</span><div><button type="button" className="secondary" disabled={current<=1} onClick={()=>setPage(current-1)}>上一页</button><button type="button" className="secondary" disabled={current>=pages} onClick={()=>setPage(current+1)}>下一页</button></div></div>
 </div>{!open&&<p className="inventory-collapsed">商品清单已收起，展开后会保留筛选条件。</p>}
 </section>;
}
