const {test,expect}=require('@playwright/test');

test('conversation sends prior turns, keeps cards for chat and displays model status',async({page})=>{
  const calls=[];
  await page.route('**/api/shopper/chat',async route=>{
    const data=route.request().postDataJSON();calls.push(data);
    await route.fulfill({json:{reply:calls.length===1?'你好小林，记住你家两个人都不吃辣了。':'你叫小林，家里两个人，都不吃辣。',
      filters:data.filters,products:[],total:0,keepResults:true,mode:'llm',model:'deepseek-flash',degraded:false}});
  });
  await page.goto('/');
  await expect(page.locator('#chat-input')).toBeEnabled();
  const before=await page.locator('.product-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.detail));
  await page.locator('#chat-input').fill('我叫小林，我家两个人都不吃辣');
  await page.locator('#send-button').click();
  await expect(page.locator('#chat-log')).toContainText('你好小林');
  await expect(page.locator('#assistant-mode')).toContainText('模型对话');
  await page.locator('#chat-input').fill('还记得我的名字和口味吗？');
  await page.locator('#send-button').click();
  await expect(page.locator('#chat-log')).toContainText('你叫小林');
  expect(calls[1].history).toEqual(expect.arrayContaining([
    {role:'user',content:'我叫小林，我家两个人都不吃辣'},
    {role:'assistant',content:'你好小林，记住你家两个人都不吃辣了。'},
  ]));
  expect(calls[1].history.some(turn=>turn.content==='还记得我的名字和口味吗？')).toBe(false);
  expect(await page.locator('.product-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.detail))).toEqual(before);
  await page.locator('#reset-chat').click();
  await page.locator('#chat-input').fill('新对话');
  await page.locator('#send-button').click();
  await expect.poll(()=>calls.length).toBe(3);
  expect(calls[2].history.some(turn=>turn.content.includes('小林'))).toBe(false);
});

test('each reload or new visit starts a clean conversation and retains shopping list',async({page,context})=>{
  await page.addInitScript(()=>{
    // Seed the legacy format once, as if an older page had persisted conversation.
    if(!localStorage.getItem('reset-test-seeded')){
      localStorage.setItem('marketpilot-unified-v1',JSON.stringify({
        messages:[{role:'user',text:'旧的鱼类对话不应该恢复',time:Date.now()}],
        filters:{category:'鱼类',maxPrice:20},list:['p004'],location:'entrance',
      }));
      localStorage.setItem('reset-test-seeded','1');
    }
  });
  await page.route('**/api/shopper/chat',route=>route.fulfill({json:{reply:'这是一条当前页面的回复',filters:{},products:[],total:0,keepResults:true,mode:'llm'}}));
  await page.goto('/');
  await expect(page.locator('#chat-input')).toBeEnabled();
  await expect(page.locator('#chat-log')).not.toContainText('旧的鱼类对话');
  await expect(page.locator('[data-category=""]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#list-count')).toHaveText('1');
  await page.locator('#chat-input').fill('这是本次临时对话');await page.locator('#send-button').click();
  await expect(page.locator('#chat-log')).toContainText('当前页面的回复');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('marketpilot-unified-v1')));
  expect(saved.messages).toBeUndefined();expect(saved.filters).toBeUndefined();expect(saved.list).toEqual(['p004']);
  await page.reload();
  await expect(page.locator('#chat-log .chat-message')).toHaveCount(1);
  await expect(page.locator('#chat-log')).not.toContainText('本次临时对话');
  const second=await context.newPage();await second.goto('/');
  await expect(second.locator('#chat-log .chat-message')).toHaveCount(1);
  await expect(second.locator('#chat-log')).not.toContainText('本次临时对话');
  await expect(second.locator('#list-count')).toHaveText('1');
});
