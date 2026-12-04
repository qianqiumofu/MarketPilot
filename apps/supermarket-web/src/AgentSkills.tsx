import { useState } from "react";
import { api, json } from "./api";

const blank = {name:"", triggers:"", instructions:"", source:"", enabled:true};
type Skill = typeof blank & {id:string};

export default function AgentSkills(){
  const [skills,setSkills]=useState<Skill[]>([]);
  const [draft,setDraft]=useState(blank);
  const [editing,setEditing]=useState<string>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  function reset(){setDraft(blank);setEditing(undefined);}
  async function run(operation:()=>Promise<void>, success:string){
    setBusy(true);
    try{await operation();setMessage(success);}
    catch(error){setMessage(String(error));}
    finally{setBusy(false);}
  }
  async function refresh(){setSkills(await api<Skill[]>("/settings/skills"));}
  return <section className="card">
    <div className="section-title"><h2>流程技能</h2><button type="button" className="secondary" disabled={busy} onClick={()=>run(refresh,"已读取技能")}>读取技能</button></div>
    <p>配置触发词和处理步骤。启用模型导购后，顾客消息匹配触发词时会使用该流程。来源链接供管理员查阅。</p>
    <form className="grid" onSubmit={event=>{
      event.preventDefault();
      void run(async ()=>{
        const result=await api<Skill>(editing?`/settings/skills/${editing}`:"/settings/skills",{...json(draft),method:editing?"PUT":"POST"});
        setSkills(current=>current.some(row=>row.id===result.id)?current.map(row=>row.id===result.id?result:row):[...current,result]);
        reset();
      },"技能已保存");
    }}>
      <label>技能名称<input required maxLength={80} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label>触发词（逗号分隔）<input required maxLength={300} placeholder="晚餐采购, 两人晚餐" value={draft.triggers} onChange={e=>setDraft({...draft,triggers:e.target.value})}/></label>
      <label>处理步骤<textarea required rows={4} maxLength={3000} value={draft.instructions} onChange={e=>setDraft({...draft,instructions:e.target.value})}/></label>
      <label>来源链接（选填）<input type="url" maxLength={500} placeholder="https://github.com/…" value={draft.source} onChange={e=>setDraft({...draft,source:e.target.value})}/></label>
      <label><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft({...draft,enabled:e.target.checked})}/>启用技能</label>
      <div className="settings-actions"><button disabled={busy}>保存技能</button>{editing&&<button type="button" className="secondary" onClick={reset}>取消编辑</button>}</div>
    </form>
    {message&&<p role="status">{message}</p>}
    {skills.length>0&&<ul>{skills.map(({id,...skill})=><li key={id}>
      <strong>{skill.name}</strong> · {skill.enabled?"启用":"停用"} · {skill.triggers}
      <button type="button" className="secondary" disabled={busy} onClick={()=>{setEditing(id);setDraft(skill);}}>编辑</button>
      <button type="button" className="secondary" disabled={busy} onClick={()=>run(async ()=>{
        const saved=await api<Skill>(`/settings/skills/${id}`,{...json({...skill,enabled:!skill.enabled}),method:"PUT"});
        setSkills(current=>current.map(row=>row.id===id?saved:row));
        if(editing===id)setDraft(current=>({...current,enabled:saved.enabled}));
      },skill.enabled?"技能已停用":"技能已启用")}>{skill.enabled?"停用":"启用"}</button>
    </li>)}</ul>}
  </section>;
}
