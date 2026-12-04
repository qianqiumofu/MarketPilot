const {test,expect}=require('@playwright/test');
test('model choices preview, save, reload and render on the shopper map with consistent codes',async({page,context})=>{
 await page.goto('/admin/');await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();await page.getByRole('link',{name:'货架布局',exact:true}).click();await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();
 await page.getByRole('combobox',{name:'分区',exact:true}).selectOption('fruit-zone');await page.getByRole('button',{name:'新增货架',exact:true}).click();
 await expect(page.getByLabel('货架编号',{exact:true})).toHaveValue('F-02');
 const picker=page.getByRole('group',{name:'备选货架模型'});await expect(picker.getByRole('button')).toHaveCount(6);
 for(const [name,width,height] of [['标准货架',100,60],['紧凑货架',70,40],['长条货架',160,50],['冷藏柜',120,60],['烘焙展示台',100,60],['圆形陈列台',80,80]]){
  await picker.getByRole('button',{name:new RegExp(name)}).click();await expect(page.getByLabel('宽度',{exact:true})).toHaveValue(String(width));await expect(page.getByLabel('高度',{exact:true})).toHaveValue(String(height));await expect(page.getByLabel('货架编号',{exact:true})).toHaveValue('F-02');
 }
 await expect(page.locator('.shelf-layout-canvas .layout-shelf.selected ellipse')).toBeVisible();
 await page.getByRole('button',{name:'保存布局',exact:true}).click();await expect(page.getByText('货架已保存，顾客端将读取最新位置',{exact:true})).toBeVisible();
 const saved=(await (await page.request.get('/api/shelves')).json()).find(s=>s.code==='F-02');expect(saved.model).toBe('island');
 await page.reload();await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();await page.getByRole('button',{name:'刷新管理数据',exact:true}).click();await page.getByRole('row').filter({hasText:'F-02'}).getByRole('button',{name:'编辑 / 移动',exact:true}).click();
 await expect(picker.getByRole('button',{name:/圆形陈列台/})).toHaveAttribute('aria-pressed','true');
 await page.locator('.shelf-model-picker').screenshot({path:'artifacts/shelf-model-options.png'});
 const shopper=await context.newPage();await shopper.goto('/');await shopper.locator('#store-map [data-zone="fruit-zone"]').click();await expect(shopper.locator(`#zone-detail [data-shelf-id="${saved.id}"] ellipse.fixture-shell`)).toBeVisible();
 await page.getByRole('button',{name:'新增货架',exact:true}).click();await expect(page.getByLabel('货架编号',{exact:true})).toHaveValue('F-03');
});
