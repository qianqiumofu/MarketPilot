import { writeFile } from 'node:fs/promises';
process.env.AI_API_BASE = ''; process.env.AI_API_KEY = ''; process.env.AI_MODEL = '';
const { server } = await import('./supermarket-submission/server.mjs');
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const results = {};
async function chat(key, message, filters = {}) {
  const response = await fetch(base + '/api/chat', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({message, filters}) });
  const body = await response.json();
  results[key] = {status: response.status, body};
  return body;
}
try {
  const budget = await chat('budget_clarification', '预算20元买鱼');
  await chat('budget_answer', '每斤20元以内', budget.filters);
  await chat('missing_budget', '推荐绿叶蔬菜');
  await chat('empty_budget', '每斤1元以内的鱼');
  const v = await fetch(base + '/api/recognize', {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({image:'data:image/png;base64,aGVsbG8='})});
  results.unconfigured_vision = {status:v.status, body:await v.json()};
  const contract = await fetch(base + '/api/agent/chat', {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'推荐鱼'})});
  results.current_contract = {status:contract.status,body:await contract.json()};
  await writeFile(new URL('./freshwalk-probe.json', import.meta.url), JSON.stringify(results,null,2));
  console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([key,value])=>[key,{status:value.status,reply:value.body.reply,filters:value.body.filters,categories:[...new Set((value.body.products||[]).map(p=>p.category))]}])),null,2));
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
