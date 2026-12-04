const {test,expect} = require('@playwright/test');

test('seeded photographs load and shopper theme is blue', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('#chat-input')).toBeEnabled();
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--primary').trim())).toBe('#175fa8');
  const products = (await (await page.request.get('/api/shopper/products?include_unavailable=true')).json()).products;
  expect(products.filter(p=>!p.image)).toEqual([]);
  for(const url of new Set(products.map(p=>p.image).filter(Boolean))) expect((await page.request.get(url)).ok()).toBe(true);
  await page.locator('#chat-input').fill('推荐每斤20元以内的鱼类');
  await page.locator('#send-button').click();
  const card=page.locator('[data-detail="fw-basic-042"]');
  await expect(card.locator('svg.product-atlas')).toBeVisible();
  await expect(card.locator('image')).toHaveAttribute('href','/images/generated/seafood-atlas-v1.png');
  await card.locator('h3').click();
  await expect(page.locator('#detail-atlas svg')).toBeVisible();
  await expect(page.locator('#detail-atlas svg')).toHaveAttribute('viewBox',await card.locator('svg').getAttribute('viewBox'));
  await page.locator('#product-dialog [data-close]').click();
  await page.locator('[data-category="水果"]').click();
  await expect(page.locator('#chat-input')).toBeEnabled();
  await page.screenshot({path:'artifacts/blue-customer-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'artifacts/blue-customer-mobile.png',fullPage:true});
});

test('store workbench shows product-specific photos and a blue palette',async({page})=>{
  await page.goto('/admin/');
  await page.getByLabel('搜索商品',{exact:true}).fill('蓝莓马芬');
  const row=page.getByRole('row').filter({has:page.getByRole('button',{name:'编辑蓝莓马芬',exact:true})});
  await expect(row.locator('svg.table-photo')).toBeVisible();
  await expect(row.locator('image')).toHaveAttribute('href','/images/generated/bakery-atlas-v1.png');
  await page.getByRole('button',{name:'编辑蓝莓马芬',exact:true}).click();
  await expect(page.locator('svg.catalog-preview')).toBeVisible();
  expect(await page.getByRole('button',{name:'保存修改',exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(23, 103, 179)');
  await page.screenshot({path:'artifacts/blue-supermarket.png',fullPage:true});
});
