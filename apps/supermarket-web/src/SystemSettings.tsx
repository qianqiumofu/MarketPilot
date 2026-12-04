import { FormEvent, useEffect, useState } from "react";
import { api, json } from "./api";

type Profile = { id:string; name:string; base_url:string; model:string; key_mask:string };
type Settings = { mode:"mock"|"profile"; source:string; active_profile_id:string|null; profiles:Profile[] };
const empty = {name:"", base_url:"", model:"", api_key:""};
export default function SystemSettings() {
  const [settings,setSettings] = useState<Settings>();
  const [draft,setDraft] = useState(empty), [editing,setEditing] = useState<string>();
  const [busy,setBusy] = useState(false), [message,setMessage] = useState("");
  const [failed,setFailed] = useState(false);
  async function load() {
    setSettings(await api<Settings>("/settings/ai"));
  }
  useEffect(()=>{load().catch(e=>{setMessage(String(e));setFailed(true);});},[]);
  function reset(){setEditing(undefined);setDraft(empty);}
  async function change(path:string,init:RequestInit,success:string,clear=false){
    setBusy(true);setMessage("");setFailed(false);
    try {setSettings(await api<Settings>(path,init));if(clear)reset();setMessage(success);}
    catch(e){setMessage(String(e));setFailed(true);}
    finally{setBusy(false);}
  }
  function save(event:FormEvent){
    event.preventDefault();
    const request=json(draft);if(editing)request.method="PATCH";
    void change(editing?`/settings/ai/profiles/${editing}`:"/settings/ai/profiles",request,"配置已保存；启用后下一次文字导购和图片识别生效。",true);
  }
  return <>
    <section className="card" aria-labelledby="settings-title">
      <div className="section-title"><h2 id="settings-title">系统设置 · 模型配置</h2><button type="button" className="secondary" disabled={busy||!settings} onClick={()=>change("/settings/ai/mock",json({}),"已切回演示模式：规则导购与模拟图片识别。")}>返回演示模拟模式</button></div>
      <button type="button" className="secondary" disabled={busy} onClick={()=>load().then(()=>{setMessage("配置已刷新");setFailed(false);}).catch(e=>{setMessage(String(e));setFailed(true);})}>验证令牌并刷新配置</button>
      <p>当前：{settings?(settings.mode==="mock"?"规则导购与模拟识别":"模型导购与图片识别"):"加载中"} {settings?.source==="env"&&"（来自环境默认配置）"}。保存多组兼容 chat/completions 的模型配置，启用后无需重启。文字导购将附带当前在售商品信息；模型异常时自动回退规则导购。</p>
      {message&&<p role="status" className={`status ${failed?"error":""}`}>{message}</p>}
      <div className="table-wrap"><table><thead><tr><th>配置名称</th><th>地址 / 模型</th><th>密钥</th><th>操作</th></tr></thead><tbody>{settings?.profiles.map(p=><tr key={p.id}><td>{p.name}{settings.active_profile_id===p.id&&<small>当前启用</small>}</td><td>{p.base_url}<small>{p.model}</small></td><td>{p.key_mask}</td><td><div className="settings-actions"><button type="button" disabled={busy||settings.active_profile_id===p.id} onClick={()=>change(`/settings/ai/profiles/${p.id}/activate`,json({}),`已启用 ${p.name}；下一次文字导购和图片识别生效。`)}>启用</button><button type="button" className="secondary" disabled={busy} onClick={()=>{setEditing(p.id);setDraft({name:p.name,base_url:p.base_url,model:p.model,api_key:""});}}>编辑</button><button type="button" className="secondary" disabled={busy||settings.active_profile_id===p.id} onClick={()=>change(`/settings/ai/profiles/${p.id}`,{method:"DELETE"},"配置已删除。",editing===p.id)}>删除</button></div></td></tr>)}</tbody></table></div>
      {settings&&!settings.profiles.length&&<p>尚未保存模型配置。可继续使用默认模拟识别。</p>}
      <h3>{editing?"编辑配置":"新增配置"}</h3>
      <form className="grid" onSubmit={save}>
        <label>配置名称<input required maxLength={200} disabled={busy} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
        <label>API 前缀地址<input type="url" required maxLength={2000} placeholder="https://example.com/v1" disabled={busy} value={draft.base_url} onChange={e=>setDraft({...draft,base_url:e.target.value})}/></label>
        <label>模型名称<input required maxLength={200} disabled={busy} value={draft.model} onChange={e=>setDraft({...draft,model:e.target.value})}/></label>
        <label>API 密钥{editing?"（留空保留原值）":""}<input type="password" autoComplete="new-password" required={!editing} maxLength={4096} disabled={busy} value={draft.api_key} onChange={e=>setDraft({...draft,api_key:e.target.value})}/></label>
        <div className="settings-actions"><button disabled={busy||!settings} type="submit">保存配置</button>{editing&&<button type="button" className="secondary" disabled={busy} onClick={reset}>取消编辑</button>}</div>
      </form>
      <p>已保存的密钥仅显示掩码。同一配置用于文字和图片，请使用支持图片输入的模型；启用配置不会自动验证服务连通性。</p>
    </section>
  </>;
}
