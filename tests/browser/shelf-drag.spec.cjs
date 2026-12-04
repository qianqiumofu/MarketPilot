const {test,expect}=require('@playwright/test');
for(const mobile of [false,true])test(`drag shelf preview and save ${mobile?'mobile':'desktop'}`,async({page})=>{
 if(mobile)await page.setViewportSize({width:390,height:844});
 await page.goto('/admin/');await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();
 await page.getByRole('link',{name:'货架布局',exact:true}).click();await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();
 const source=(await (await page.request.get('/api/shelves')).json()).find(s=>s.id==='shelf-f01');
 const canvas=page.locator('.shelf-layout-canvas');const shelf=canvas.locator('[data-layout-shelf="shelf-f01"]');
 await expect(shelf).toBeVisible();await shelf.scrollIntoViewIfNeeded();
 const box=await shelf.locator('rect').boundingBox();const scale=await canvas.evaluate(svg=>svg.getScreenCTM().a);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+10*scale,box.y+box.height/2,{steps:6});await page.mouse.up();
 await expect(page.getByLabel('中心 X',{exact:true})).toHaveValue(String(source.map_x+10));
 await expect(page.getByLabel('取货点 X',{exact:true})).toHaveValue(String(source.approach_x+10));
 const unchanged=(await (await page.request.get('/api/shelves')).json()).find(s=>s.id===source.id);expect(unchanged.map_x).toBe(source.map_x);
 await page.getByRole('button',{name:'保存货架',exact:true}).click();await expect(page.getByText('货架已保存，顾客端将读取最新位置',{exact:true})).toBeVisible();
 const changed=(await (await page.request.get('/api/shelves')).json()).find(s=>s.id===source.id);expect(changed.map_x).toBe(source.map_x+10);
 const detail=await (await page.request.get('/api/shopper/zone-detail?zone=fruit-zone&product=p004')).json();expect(detail.routes[0].points.at(-1).y).toBe(changed.approach_y);
 await canvas.screenshot({path:`artifacts/shelf-drag-${mobile?'mobile':'desktop'}.png`});
 // Restore the original and test keyboard access to pickup point.
 const {id,sections,...restore}=source;await page.request.put('/api/shelves/'+id,{headers:{Authorization:'Bearer browser-test-token'},data:restore});
 await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();
 await canvas.locator('[data-layout-approach]').focus();const approach=Number(await page.getByLabel('取货点 X',{exact:true}).inputValue());await page.keyboard.press('ArrowRight');await expect(page.getByLabel('取货点 X',{exact:true})).toHaveValue(String(approach+5));
});

test('touch placement creates a shelf and invalid overlap cannot be saved',async({page,context})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/admin/');await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();await page.getByRole('link',{name:'货架布局',exact:true}).click();await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();
 await page.getByLabel('货架编号',{exact:true}).fill('TOUCH-NEW');
 const canvas=page.locator('.shelf-layout-canvas');const preview=canvas.locator('[data-layout-shelf="new"]');
 await preview.scrollIntoViewIfNeeded();const p=await canvas.evaluate(svg=>{const m=svg.getScreenCTM();const a=new DOMPoint(240,130).matrixTransform(m),b=new DOMPoint(60,40).matrixTransform(m);return {a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}};});
 const session=await context.newCDPSession(page);
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p.a]});
 await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[p.b]});
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await expect(page.getByLabel('中心 X',{exact:true})).toHaveValue('60');await expect(page.getByLabel('中心 Y',{exact:true})).toHaveValue('40');
 await page.getByRole('button',{name:'保存布局',exact:true}).click();await expect(page.getByText('货架已保存，顾客端将读取最新位置',{exact:true})).toBeVisible();
 await expect(canvas.locator('[data-layout-shelf="new"]')).toHaveCount(0);
 const shelves=await (await page.request.get('/api/shelves')).json();const created=shelves.find(s=>s.code==='TOUCH-NEW');expect(created).toBeTruthy();expect(created.map_x).toBe(60);
 // Select the new shelf, then deliberately overlap the fruit fixture.
 await page.getByRole('row').filter({hasText:'TOUCH-NEW'}).getByRole('button',{name:'编辑 / 移动',exact:true}).click();
 await page.getByLabel('中心 X',{exact:true}).fill('240');await page.getByLabel('中心 Y',{exact:true}).fill('140');
 await page.getByRole('button',{name:'保存布局',exact:true}).click();await expect(page.getByText(/货架重叠或通道不足24像素/)).toBeVisible();
 expect((await (await page.request.get('/api/shelves')).json()).find(s=>s.id===created.id).map_x).toBe(60);
 await page.getByRole('button',{name:'还原已保存位置',exact:true}).click();await expect(page.getByLabel('中心 X',{exact:true})).toHaveValue('60');
});
