import { FormEvent, useEffect, useState } from "react";
import type { AgentChatResponse, RouteResponse, Zone } from "@marketpilot/contracts";
import { api, json } from "./api";

export default function App() {
  const [message, setMessage] = useState("推荐几种20元以内的绿叶蔬菜");
  const [answer, setAnswer] = useState<AgentChatResponse>();
  const [zones, setZones] = useState<Zone[]>([]);
  const [route, setRoute] = useState<RouteResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Zone[]>("/navigation/map").then(setZones).catch(e=>setError(String(e))); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await api<AgentChatResponse>("/agent/chat", json({message})); setAnswer(result);
      if (result.suggested_route_stops.length) setRoute(await api<RouteResponse>("/navigation/route", json({start_zone_id:"entrance", target_zone_ids:result.suggested_route_stops})));
      else setRoute(undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "请求失败"); }
    finally { setBusy(false); }
  }
  const active = new Set(route?.stops ?? []);
  return <main><header><span>MarketPilot</span><h1>顾客端 · 智能导购</h1><p>C 负责对话推荐，D 负责交互和虚拟导航</p></header><div className="layout"><section><form className="chat" onSubmit={submit}><textarea value={message} onChange={e=>setMessage(e.target.value)} /><button disabled={busy}>{busy?"正在查找…":"发送需求"}</button></form>{answer && <div className="reply"><h2>{answer.reply}</h2>{answer.items.map(({product,reason})=><article key={product.id}><div><strong>{product.name}</strong><small>{reason}</small></div><b>¥{product.current_price}</b><span>{product.shelf_id}</span></article>)}</div>}{error && <p className="error">{error}</p>}</section><section className="map"><h2>虚拟超市地图</h2><div className="map-grid">{zones.map(zone=><div key={zone.id} className={active.has(zone.id)?"zone active":"zone"} style={{gridColumn:zone.map_x+1,gridRow:zone.map_y+1}}>{zone.name}</div>)}</div><p>{route?.description ?? "推荐商品后显示路线"}</p></section></div></main>;
}