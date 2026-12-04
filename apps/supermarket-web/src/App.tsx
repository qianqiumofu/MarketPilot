import AgentSkills from "./AgentSkills";
import AgentCapabilities from "./AgentCapabilities";
import { FormEvent, useEffect, useState } from "react";
import type { Product, PlacementSuggestion, VisionResult, Zone } from "@marketpilot/contracts";
import { api, apiResult, json, setAdminToken } from "./api";
import CatalogInventory from "./CatalogInventory";
import StoreControls from "./StoreControls";
import SystemSettings from "./SystemSettings";
import VoiceEditor from "./VoiceEditor";
import CatalogPhoto from "./CatalogPhoto";
import type { PhotoSource } from "../../../packages/browser/photos.js";

type Category = {id:string; name:string};
type Shelf = {id:string; zone_id:string; code:string};
type Draft = {image_url?:string|null; name:string; category_id:string; zone_id:string; shelf_id:string; current_price:number; stock:number; unit:string};
const initial:Draft = {name:"",category_id:"fruit",zone_id:"fruit-zone",shelf_id:"shelf-f01",current_price:0,stock:10,unit:"元/斤"};
const pages = [
  ["product-editor", "商品入库 / 编辑"], ["inventory", "商品与库存"],
  ["store-management", "货架布局"], ["agent-capabilities", "Agent 能力"], ["model-settings", "模型设置"], ["admin-access", "管理权限"],
] as const;
const currentPage = () => pages.find(([id])=>location.hash===`#${id}`)?.[0] ?? "inventory";
export default function App() {
  const [page,setPage]=useState(currentPage);
  useEffect(()=>{
    const update=()=>{setPage(currentPage());window.scrollTo(0,0);};
    window.addEventListener("hashchange",update);
    return ()=>window.removeEventListener("hashchange",update);
  },[]);

  const [products,setProducts]=useState<Product[]>([]),[categories,setCategories]=useState<Category[]>([]),[zones,setZones]=useState<Zone[]>([]),[shelves,setShelves]=useState<Shelf[]>([]);
  const [draft,setDraft]=useState<Draft>(initial),[editing,setEditing]=useState<string>(),[file,setFile]=useState<File>(),[preview,setPreview]=useState("");
  useEffect(()=>{
    if(page==="product-editor" && editing)document.getElementById("product-name")?.focus();
  },[page,editing]);
  const [etag,setEtag]=useState<string|null>(null);
  const [fileKey,setFileKey]=useState(0);
  const [status,setStatus]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(false),[confidence,setConfidence]=useState<number>();
  const [records,setRecords]=useState<{price:number;source:string;recorded_at:string}[]>([]);
  const [photos,setPhotos]=useState<Record<string,PhotoSource>>({});
  function notify(message:string,failed=false){setStatus(message);setError(failed);}
  async function refresh(){
    const [items, views]=await Promise.all([api<Product[]>('/products'),api<{products:({id:string}&PhotoSource)[]}>('/shopper/products?include_unavailable=true')]);
    setProducts(items);setPhotos(Object.fromEntries(views.products.map(item=>[item.id,item])));
  }
  useEffect(()=>{Promise.all([api<Category[]>("/categories"),api<Zone[]>("/zones"),api<Shelf[]>("/shelves")]).then(([c,z,s])=>{setCategories(c);setZones(z.filter(x=>!["entrance","checkout"].includes(x.id)));setShelves(s);return refresh();}).catch(e=>notify(String(e),true));},[]);
  useEffect(()=>{if(!file){setPreview(draft.image_url||"");return;} const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file,draft.image_url]);
  function choosePhoto(selected?:File){
    if(selected && (!['image/jpeg','image/png','image/webp'].includes(selected.type) || selected.size > 8*1024*1024)) { notify('请选择8MB以内的JPG、PNG或WebP图片',true); return; }
    setFile(selected); setConfidence(undefined);
  }
  async function chooseCategory(id:string){
    setDraft(d=>({...d,category_id:id}));
    try { const p=await api<PlacementSuggestion>("/placement/suggest",json({category_id:id}));setDraft(d=>({...d,zone_id:p.zone_id,shelf_id:p.shelf_id})); }
    catch(e){notify(String(e),true);}
  }
  async function analyze(){
    if(!file)return notify("请先选择图片",true);
    setBusy(true);
    try{
      const form=new FormData();form.append("image",file);
      const v=await api<VisionResult>("/vision/recognize",{method:"POST",body:form});setConfidence(v.confidence);
      if(v.category_id!=="unknown"){
        const p=await api<PlacementSuggestion>("/placement/suggest",json({category_id:v.category_id}));
        setDraft(d=>({...d,name:v.product_name,category_id:v.category_id,zone_id:p.zone_id,shelf_id:p.shelf_id}));
      }
      notify(v.provider==="mock"?"演示模式按文件名匹配，请核对商品。":"识别完成，请核对商品与货架。");
    }catch(e){notify(String(e),true);}finally{setBusy(false);}
  }
  async function save(event:FormEvent){
    event.preventDefault();setBusy(true);
    try{
      if(!editing && products.some(p=>p.name===draft.name.trim())) throw new Error('已有同名商品，请点击“编辑已有商品”后更新，避免重复入库。');
      let photo=draft.image_url;
      if(file){
        const form=new FormData();form.append('image',file);
        const uploaded=await api<{image_url:string}>('/catalog-images',{method:'POST',body:form});
        photo=uploaded.image_url;setDraft(d=>({...d,image_url:photo}));setFile(undefined);setFileKey(k=>k+1);
      }
      const request=json({...draft,name:draft.name.trim(),image_url:photo});
      if(editing){
        if(!etag)throw new Error("请重新点击编辑加载最新数据");
        request.method="PATCH";request.headers={...request.headers,"If-Match":etag};
      }
      const result=await apiResult<Product>(editing?`/products/${editing}`:"/products",request);
      const saved=result.data;setEtag(result.etag);
      setEditing(saved.id);await refresh();setRecords(await api(`/products/${saved.id}/price-history`));
      notify(`已保存：${saved.name}（${saved.id}）。顾客端查询将使用最新价格和库存。`);
    }catch(e){notify(String(e),true);}finally{setBusy(false);}
  }
  async function edit(p:Product,keepPhoto=false){const result=await apiResult<Product>(`/products/${p.id}`);p=result.data;location.hash="product-editor";setEtag(result.etag);setEditing(p.id);setDraft({image_url:p.image_url,name:p.name,category_id:p.category_id,zone_id:p.zone_id,shelf_id:p.shelf_id,current_price:p.current_price,stock:p.stock,unit:p.unit});if(!keepPhoto){setFile(undefined);setFileKey(k=>k+1);}setConfidence(undefined);setRecords(await api(`/products/${p.id}/price-history`));notify(`正在编辑${p.name}，库存设为0即可暂停推荐。`);}
  function reset(){setEtag(null);setEditing(undefined);setDraft(initial);setRecords([]);setFile(undefined);setConfidence(undefined);setFileKey(k=>k+1);notify("");}
  const duplicate=!editing?products.find(p=>p.name===draft.name.trim()):undefined;
  return <main><nav className="workbench-nav" aria-label="工作台导航">{pages.map(([id,label])=><a key={id} href={`#${id}`} aria-current={page===id?"page":undefined}>{label}</a>)}</nav><header><div><span>MarketPilot / 鲜逛</span><h1>超市工作台</h1><p>管理商品、库存和货架</p></div><a className="customer-link" href="/">打开顾客端 ↗</a></header>


    <div className="summary" hidden={page!=="inventory"}><div><strong>{products.length}</strong>种商品</div><div><strong>{products.filter(p=>p.stock>0).length}</strong>种在售</div><div><strong>{zones.length}</strong>个商品区</div><div><strong>SQLite</strong>持久化保存</div></div>
    <div className="editor-layout" id="product-editor" hidden={page!=="product-editor"}><section className="card"><div className="section-title"><h2>{editing?"编辑商品":"新商品入库"}</h2><button type="button" className="secondary" disabled={busy} onClick={reset}>新建商品</button></div>
      {status && <p role="status" style={error?{color:"#a33626"}:undefined}>{status}</p>}
      <div className="upload-row"><label>商品图片<input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>choosePhoto(e.target.files?.[0])}/></label><button type="button" disabled={busy||!file} onClick={analyze}>识别商品</button></div>
      {preview?<img className="preview" src={preview} alt="待入库商品预览"/>:editing&&<CatalogPhoto source={photos[editing]} name={draft.name} className="preview catalog-preview"/>}{confidence!==undefined&&<small>识别置信度 {Math.round(confidence*100)}% · 请人工核对</small>}
      {duplicate&&<div className="duplicate-notice">已有同名商品。<button type="button" className="secondary" disabled={busy} onClick={()=>edit(duplicate,true).catch(e=>notify(String(e),true))}>编辑已有商品</button></div>}
      <VoiceEditor disabled={busy} onApply={changes=>{setDraft(d=>({...d,...changes}));}} />
      <form onSubmit={save} className="grid">
        <label>商品名称<input id="product-name" required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <label>商品类别<select value={draft.category_id} onChange={e=>chooseCategory(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>所在分区<select value={draft.zone_id} onChange={e=>setDraft({...draft,zone_id:e.target.value,shelf_id:shelves.find(s=>s.zone_id===e.target.value)?.id||""})}>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
        <label>所在货架<select required value={draft.shelf_id} onChange={e=>setDraft({...draft,shelf_id:e.target.value})}>{shelves.filter(s=>s.zone_id===draft.zone_id).map(s=><option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
        <label>售价<input required type="number" min="0" step="0.01" value={draft.current_price} onChange={e=>setDraft({...draft,current_price:Number(e.target.value)})}/></label>
        <label>计价单位<select value={draft.unit} onChange={e=>setDraft({...draft,unit:e.target.value})}>{["斤","公斤","盒","杯","袋","个"].map(u=><option key={u} value={`元/${u}`}>元/{u}</option>)}</select></label>
        <label>库存（0表示缺货）<input required type="number" min="0" step="1" value={draft.stock} onChange={e=>setDraft({...draft,stock:Number(e.target.value)})}/></label>
        <button disabled={busy} type="submit">{busy?"处理中…":editing?"保存修改":"确认入库"}</button>
      </form></section>
    <aside><section className="card"><h2>价格历史</h2>{records.length?<ul className="history">{records.slice(-6).reverse().map((r,i)=><li key={i}><strong>¥{r.price.toFixed(2)}</strong><span>{new Date(r.recorded_at).toLocaleString("zh-CN")}</span></li>)}</ul>:<p>商品保存后显示价格记录。</p>}</section></aside></div>
    <div hidden={page!=="inventory"}>{error && status && <p role="status">{status}</p>}<CatalogInventory products={products} categories={categories} zones={zones} shelves={shelves} photos={photos} busy={busy} onEdit={p=>edit(p)} onRefresh={refresh}/></div>
    <div id="store-management" hidden={page!=="store-management"}><StoreControls onChanged={async()=>{setShelves(await api<Shelf[]>("/shelves"));await refresh();}} /></div>
    <div id="agent-capabilities" hidden={page!=="agent-capabilities"}><AgentCapabilities /><AgentSkills /></div>
    <div id="model-settings" hidden={page!=="model-settings"}><SystemSettings /></div>
    <section id="admin-access" className="card" hidden={page!=="admin-access"}><h2>管理权限</h2><label>管理员令牌<input type="password" autoComplete="off" placeholder="启用访问保护时填写，刷新页面后需重新输入" onChange={e=>setAdminToken(e.target.value)}/></label><p>令牌仅保留在当前页面内存中。填写后可重新执行保存或配置操作。</p></section>
  </main>;
}
