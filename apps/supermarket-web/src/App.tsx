import { FormEvent, useEffect, useState } from "react";
import type { Product, PlacementSuggestion, PriceSuggestion, VisionResult, Zone } from "@marketpilot/contracts";
import { api, json } from "./api";
import SystemSettings from "./SystemSettings";

type Category = {id:string; name:string};
type Shelf = {id:string; zone_id:string; code:string};
type Draft = {name:string; category_id:string; zone_id:string; shelf_id:string; current_price:number; stock:number; unit:string};
const initial:Draft = {name:"",category_id:"fruit",zone_id:"fruit-zone",shelf_id:"shelf-f01",current_price:0,stock:10,unit:"元/斤"};
export default function App() {
  const [products,setProducts]=useState<Product[]>([]),[categories,setCategories]=useState<Category[]>([]),[zones,setZones]=useState<Zone[]>([]),[shelves,setShelves]=useState<Shelf[]>([]);
  const [draft,setDraft]=useState<Draft>(initial),[editing,setEditing]=useState<string>(),[file,setFile]=useState<File>(),[preview,setPreview]=useState("");
  const [fileKey,setFileKey]=useState(0);
  const [status,setStatus]=useState("填写商品信息，或上传图片辅助识别"),[busy,setBusy]=useState(false),[error,setError]=useState(false),[confidence,setConfidence]=useState<number>();
  const [purchase,setPurchase]=useState(""),[market,setMarket]=useState(""),[history,setHistory]=useState(""),[suggestion,setSuggestion]=useState<PriceSuggestion>();
  const [records,setRecords]=useState<{price:number;source:string;recorded_at:string}[]>([]);
  const [filter,setFilter]=useState("");
  function notify(message:string,failed=false){setStatus(message);setError(failed);}
  async function refresh(){setProducts(await api<Product[]>("/products"));}
  useEffect(()=>{Promise.all([api<Category[]>("/categories"),api<Zone[]>("/zones"),api<Shelf[]>("/shelves")]).then(([c,z,s])=>{setCategories(c);setZones(z.filter(x=>!["entrance","checkout"].includes(x.id)));setShelves(s);return refresh();}).catch(e=>notify(String(e),true));},[]);
  useEffect(()=>{if(!file){setPreview("");return;} const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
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
      notify(v.provider==="mock"?"演示识别按文件名匹配，请核对商品；未知图片请手动录入。":"识别完成，请核对商品与货架。");
    }catch(e){notify(String(e),true);}finally{setBusy(false);}
  }
  async function price(){
    setBusy(true);
    try{
      const payload:Record<string,string|number>={};if(editing)payload.product_id=editing;
      for(const [key,value] of [["purchase_price",purchase],["market_price",market],["history_average",history]])if(value!=="")payload[key]=Number(value);
      const p=await api<PriceSuggestion>("/pricing/suggest",json(payload));setSuggestion(p);setDraft(d=>({...d,current_price:p.suggested_price}));notify("建议价已填入，可调整后保存。");
    }catch(e){notify(String(e),true);}finally{setBusy(false);}
  }
  async function save(event:FormEvent){
    event.preventDefault();setBusy(true);
    try{
      const request=json(draft);if(editing)request.method="PATCH";
      const saved=await api<Product>(editing?`/products/${editing}`:"/products",request);
      setEditing(saved.id);await refresh();setRecords(await api(`/products/${saved.id}/price-history`));
      notify(`已保存：${saved.name}（${saved.id}）。顾客端查询将使用最新价格和库存。`);
    }catch(e){notify(String(e),true);}finally{setBusy(false);}
  }
  async function edit(p:Product){setEditing(p.id);setDraft({name:p.name,category_id:p.category_id,zone_id:p.zone_id,shelf_id:p.shelf_id,current_price:p.current_price,stock:p.stock,unit:p.unit});setSuggestion(undefined);setPurchase("");setMarket("");setHistory("");setFile(undefined);setConfidence(undefined);setFileKey(k=>k+1);setRecords(await api(`/products/${p.id}/price-history`));notify(`正在编辑${p.name}，库存设为0即可暂停推荐。`);window.scrollTo({top:0,behavior:"smooth"});}
  function reset(){setEditing(undefined);setDraft(initial);setRecords([]);setFile(undefined);setConfidence(undefined);setSuggestion(undefined);setFileKey(k=>k+1);setPurchase("");setMarket("");setHistory("");notify("新商品：填写信息后确认入库。");}
  const categoryName=(id:string)=>categories.find(c=>c.id===id)?.name||id;
  return <main><header><div><span>MarketPilot / 鲜逛</span><h1>超市工作台</h1><p>商品入库、价格与库存统一管理</p></div><a className="customer-link" href="/">打开顾客端 ↗</a></header>
    <div className="summary"><div><strong>{products.length}</strong>种商品</div><div><strong>{products.filter(p=>p.stock>0).length}</strong>种在售</div><div><strong>{zones.length}</strong>个商品区</div><div><strong>SQLite</strong>持久化保存</div></div>
    <p role="status" className={`status ${error?"error":""}`}>{status}</p>
    <div className="editor-layout"><section className="card"><div className="section-title"><h2>{editing?"编辑商品":"新商品入库"}</h2><button type="button" className="secondary" disabled={busy} onClick={reset}>新建商品</button></div>
      <div className="upload-row"><label>商品图片<input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0])}/></label><button type="button" disabled={busy||!file} onClick={analyze}>识别商品</button></div>
      {preview&&<img className="preview" src={preview} alt="待入库商品预览"/>}{confidence!==undefined&&<small>识别置信度 {Math.round(confidence*100)}% · 请人工核对</small>}
      <form onSubmit={save} className="grid">
        <label>商品名称<input required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <label>商品类别<select value={draft.category_id} onChange={e=>chooseCategory(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>所在分区<select value={draft.zone_id} onChange={e=>setDraft({...draft,zone_id:e.target.value,shelf_id:shelves.find(s=>s.zone_id===e.target.value)?.id||""})}>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
        <label>所在货架<select required value={draft.shelf_id} onChange={e=>setDraft({...draft,shelf_id:e.target.value})}>{shelves.filter(s=>s.zone_id===draft.zone_id).map(s=><option key={s.id} value={s.id}>{s.code}</option>)}</select></label>
        <label>售价<input required type="number" min="0" step="0.01" value={draft.current_price} onChange={e=>setDraft({...draft,current_price:Number(e.target.value)})}/></label>
        <label>计价单位<select value={draft.unit} onChange={e=>setDraft({...draft,unit:e.target.value})}>{["斤","公斤","盒","杯","袋","个"].map(u=><option key={u} value={`元/${u}`}>元/{u}</option>)}</select></label>
        <label>库存（0表示缺货）<input required type="number" min="0" step="1" value={draft.stock} onChange={e=>setDraft({...draft,stock:Number(e.target.value)})}/></label>
        <button disabled={busy} type="submit">{busy?"处理中…":editing?"保存修改":"确认入库"}</button>
      </form></section>
    <aside><section className="card"><h2>建议价格</h2><p>填写可用来源；已有商品可直接使用历史价。缺少行情不影响计算。</p><div className="pricing-fields"><label>进货价<input type="number" min="0" step="0.01" value={purchase} onChange={e=>setPurchase(e.target.value)}/></label><label>市场参考价（可选）<input type="number" min="0" step="0.01" value={market} onChange={e=>setMarket(e.target.value)}/></label><label>历史均价（可选，留空自动查）<input type="number" min="0" step="0.01" value={history} onChange={e=>setHistory(e.target.value)}/></label><button type="button" disabled={busy} onClick={price}>计算并采用建议价</button></div>{suggestion&&<div className="price-result"><strong>¥{suggestion.suggested_price.toFixed(2)}</strong><p>{suggestion.explanation}</p><small>{Object.entries(suggestion.weights).map(([k,v])=>`${({history:"历史",purchase:"进货",market:"行情"} as Record<string,string>)[k]} ${Math.round(v*100)}%`).join(" · ")}</small></div>}</section>
    <section className="card"><h2>价格历史</h2>{records.length?<ul className="history">{records.slice(-6).reverse().map((r,i)=><li key={i}><strong>¥{r.price.toFixed(2)}</strong><span>{new Date(r.recorded_at).toLocaleString("zh-CN")}</span></li>)}</ul>:<p>商品保存后显示价格记录。</p>}</section></aside></div>
    <section className="card"><div className="section-title"><h2>商品与库存</h2><button type="button" className="secondary" onClick={()=>refresh().catch(e=>notify(String(e),true))}>刷新列表</button></div><label className="search">搜索商品<input placeholder="输入商品名" value={filter} onChange={e=>setFilter(e.target.value)}/></label><div className="table-wrap"><table><thead><tr><th>商品</th><th>类别</th><th>价格</th><th>库存</th><th>货架</th><th>操作</th></tr></thead><tbody>{products.filter(p=>p.name.includes(filter)).map(p=><tr key={p.id}><td><strong>{p.name}</strong><small>{p.id}</small></td><td>{categoryName(p.category_id)}</td><td>¥{p.current_price.toFixed(2)} / {p.unit.replace("元/","")}</td><td><span className={p.stock?"stock":"sold-out"}>{p.stock?`有货 ${p.stock}`:"缺货"}</span></td><td>{shelves.find(s=>s.id===p.shelf_id)?.code||p.shelf_id}</td><td><button type="button" className="secondary" disabled={busy} onClick={()=>edit(p).catch(e=>notify(String(e),true))} aria-label={`编辑${p.name}`}>编辑</button></td></tr>)}</tbody></table></div></section>
    <SystemSettings />
  </main>;
}
