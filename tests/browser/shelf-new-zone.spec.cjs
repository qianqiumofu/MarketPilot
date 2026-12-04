const {test,expect}=require('@playwright/test');
for(const mobile of [false,true])test(`new shelf keeps zone and saves without manual coordinates ${mobile?'mobile':'desktop'}`,async({page})=>{
 if(mobile)await page.setViewportSize({width:390,height:844});await page.goto('/admin/');await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();await page.getByRole('link',{name:'货架布局',exact:true}).click();await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();
 const zones=(await (await page.request.get('/api/zones')).json()).filter(z=>!['entrance','checkout'].includes(z.id));
 for(const zone of zones){
  await page.getByRole('combobox',{name:'分区',exact:true}).selectOption(zone.id);
  await page.getByRole('button',{name:'新建货架',exact:true}).click();
  await expect(page.getByRole('combobox',{name:'分区',exact:true})).toHaveValue(zone.id);
  await expect(page.locator('.shelf-layout-canvas [data-layout-shelf="new"]')).toBeVisible();
  const code=await page.getByLabel('货架编号',{exact:true}).inputValue();expect(code).not.toBe('');
  await page.getByRole('button',{name:'保存布局',exact:true}).click();await expect(page.getByText('货架已保存，顾客端将读取最新位置',{exact:true})).toBeVisible();
  const shelf=(await (await page.request.get('/api/shelves')).json()).find(s=>s.code===code);expect(shelf.zone_id).toBe(zone.id);
  await expect(page.locator('.shelf-layout-canvas [data-layout-shelf="new"]')).toHaveCount(0);
  await expect(page.getByRole('combobox',{name:'分区',exact:true})).toHaveValue(zone.id);
  const detail=await page.request.get('/api/shopper/zone-detail?zone='+zone.id+'&shelves='+shelf.id);expect(detail.ok()).toBe(true);
 }
});
