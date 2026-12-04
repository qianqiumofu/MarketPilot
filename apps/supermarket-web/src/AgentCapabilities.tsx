import { useState } from "react";
import { api, json } from "./api";

const labels:Record<string,string>={chat:"对话导购",vision:"图片识别",placement:"智能上架",recommendations:"商品推荐",navigation:"导航路线"};

export default function AgentCapabilities(){
  const [flags,setFlags]=useState<Record<string,boolean>>({});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function update(key?:string, enabled?:boolean){
    setBusy(true);
    if(key && enabled!==undefined)setFlags({...flags,[key]:enabled});
    try {
      const result=await api<Record<string,boolean>>("/settings/capabilities",key?{...json({[key]:enabled}),method:"PATCH"}:undefined);
      setFlags(result);
      setMessage(key?`${labels[key]}已${enabled?"开启":"关闭"}`:"已刷新能力设置");
    } catch(error){setFlags(flags);setMessage(String(error));}
    finally{setBusy(false);}
  }
  return <section className="card"><div className="section-title"><h2>Agent 能力</h2><button type="button" className="secondary" disabled={busy} onClick={()=>update()}>读取 / 刷新能力设置</button></div>
    <p>关闭后，对应功能将停用。对话导购依赖商品推荐。</p>
    <div className="grid">{Object.entries(flags).filter(([key])=>key!=="pricing").map(([key,value])=><label key={key}><input type="checkbox" checked={value} disabled={busy} onChange={e=>update(key,e.target.checked)}/>{labels[key]||key}</label>)}</div>
    <p role="status">{message}</p>
  </section>;
}
