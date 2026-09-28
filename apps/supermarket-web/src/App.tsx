import { FormEvent, useState } from "react";
import type { PlacementSuggestion, PriceSuggestion, VisionResult } from "@marketpilot/contracts";
import { api, json } from "./api";

type Draft = { name: string; category: string; zone: string; shelf: string; price: number };
const initial: Draft = { name: "", category: "", zone: "", shelf: "", price: 0 };

export default function App() {
  const [file, setFile] = useState<File>();
  const [draft, setDraft] = useState(initial);
  const [confidence, setConfidence] = useState<number>();
  const [status, setStatus] = useState("等待上传商品图片");
  const [busy, setBusy] = useState(false);

  async function analyze(event: FormEvent) {
    event.preventDefault();
    if (!file) return setStatus("请先选择图片");
    setBusy(true);
    try {
      const form = new FormData(); form.append("image", file);
      const vision = await api<VisionResult>("/vision/recognize", { method: "POST", body: form });
      const placement = vision.category_id === "unknown" ? null : await api<PlacementSuggestion>("/placement/suggest", json({ category_id: vision.category_id }));
      const pricing = await api<PriceSuggestion>("/pricing/suggest", json({ history_average: 6.8, purchase_price: 5.6, market_price: 7.2 }));
      setConfidence(vision.confidence);
      setDraft({ name: vision.product_name, category: vision.category_id, zone: placement?.zone_id ?? "", shelf: placement?.shelf_id ?? "", price: pricing.suggested_price });
      setStatus(vision.confidence < 0.7 ? "置信度较低，请人工确认" : "识别完成，请确认入库");
    } catch (error) { setStatus(error instanceof Error ? error.message : "分析失败"); }
    finally { setBusy(false); }
  }

  async function confirm() {
    setBusy(true);
    try {
      const result = await api<{id:string}>("/products", json({ name: draft.name, category_id: draft.category, current_price: draft.price, unit: "元/斤", stock: 10, zone_id: draft.zone, shelf_id: draft.shelf }));
      setStatus(`入库成功：${result.id}`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "入库失败"); }
    finally { setBusy(false); }
  }

  const field = (label: string, key: keyof Draft, type = "text") => <label>{label}<input type={type} value={draft[key]} onChange={e => setDraft({...draft, [key]: type === "number" ? Number(e.target.value) : e.target.value})} /></label>;
  return <main><header><span>MarketPilot</span><h1>超市端 · 智能入库台</h1><p>B 负责识别与操作流程，A 提供商品和价格服务</p></header><section className="card"><form onSubmit={analyze}><label className="upload">商品图片<input type="file" accept="image/*" onChange={e=>setFile(e.target.files?.[0])}/></label><button disabled={busy}>{busy ? "处理中…" : "识别并生成建议"}</button></form></section><section className="card grid"><h2>待确认商品</h2>{field("商品名称", "name")}{field("类别 ID", "category")}{field("推荐分区", "zone")}{field("推荐货架", "shelf")}{field("建议价格", "price", "number")}<div className="meta">识别置信度：{confidence === undefined ? "-" : `${Math.round(confidence*100)}%`}</div><button disabled={busy || !draft.name} onClick={confirm}>确认入库</button></section><aside className="status">{status}</aside></main>;
}