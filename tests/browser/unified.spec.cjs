const { test, expect } = require('@playwright/test');
const path = require('node:path');

async function speech(page, transcript) {
  await page.addInitScript(text => {
    window.SpeechRecognition = class {
      start() {
        queueMicrotask(() => {
          this.onresult?.({results:[Object.assign([{transcript:text}], {isFinal:true})]});
          this.onend?.();
        });
      }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
    window.__spoken = [];
    window.SpeechSynthesisUtterance = class { constructor(value) { this.text = value; } };
    Object.defineProperty(window, 'speechSynthesis', {value: {
      cancel() {}, speak(utterance) { window.__spoken.push(utterance.text); },
    }});
  }, transcript);
}

test('store photo, historical pricing and voice changes appear in the shopper view', async ({page, context}) => {
  await speech(page, '售价八点五元，库存二十');
  await page.goto('/admin/');
  await page.getByLabel('搜索商品',{exact:true}).fill('生菜');
  await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();
  await page.getByRole('button', {name:'编辑生菜', exact:true}).click();
  await page.getByLabel('商品图片').setInputFiles(path.resolve('apps/customer-web/public/images/lettuce.jpg'));
  await page.getByRole('button', {name:'🎙 开始语音输入'}).click();
  await expect(page.getByLabel('识别文字（可修改）')).toHaveValue('售价八点五元，库存二十');
  await page.getByRole('button', {name:'应用到商品表单'}).click();
  await expect(page.getByLabel('售价', {exact:true})).toHaveValue('8.5');
  await expect(page.getByLabel('库存（0表示缺货）')).toHaveValue('20');
  // Voice only fills the form; the database changes after explicit save.
  const before = await (await page.request.get('/api/products/p002')).json();
  expect(before.current_price).not.toBe(8.5);
  await page.getByRole('button', {name:'保存修改',exact:true}).click();
  await expect(page.getByRole('status').first()).toContainText('已保存：生菜');
  const product = await (await page.request.get('/api/products/p002')).json();
  expect(product.image_url).toMatch(/^\/api\/catalog-images\/[a-f0-9]{32}\.jpg$/);
  expect(product.stock).toBe(20);
  await page.reload();
  await page.goto('/admin/#inventory');
  await page.getByLabel('搜索商品',{exact:true}).fill('生菜');
  await page.getByRole('button', {name:'编辑生菜',exact:true}).click();
  await expect(page.locator('img.preview')).toHaveAttribute('src', product.image_url);
  const shopper = await context.newPage();
  await shopper.goto('/');
  await expect(shopper.locator('#chat-input')).toBeEnabled();
  await shopper.locator('#chat-input').fill('生菜每斤10元以内');
  await shopper.locator('#send-button').click();
  const card = shopper.locator('[data-detail="p002"]');
  await expect(card).toContainText('8.50');
  await expect(card.locator('img')).toHaveAttribute('src', product.image_url);
  await card.locator('h3').click();
  await expect(shopper.locator('#detail-photo')).toBeVisible();
  await expect(shopper.locator('#detail-photo')).toHaveJSProperty('complete', true);
  expect(await shopper.locator('#detail-photo').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await shopper.screenshot({path:'artifacts/unified-photo-detail.png',fullPage:true});
});

test('shopper speech, recommendations, route and reading share the unified catalog', async ({page}) => {
  await speech(page, '推荐三种每斤3到8元的绿叶蔬菜');
  await page.goto('/');
  await expect(page.locator('#voice-button')).toBeEnabled();
  await page.locator('#voice-button').click();
  await expect(page.locator('#chat-input')).toHaveValue('推荐三种每斤3到8元的绿叶蔬菜');
  await page.locator('#send-button').click();
  await expect(page.locator('#chat-input')).toBeEnabled();
  await expect(page.locator('.product-card')).toHaveCount(3);
  await page.locator('.product-card .go-button').first().click();
  await expect(page.locator('#route-panel')).toContainText('蔬菜区');
  await page.locator('[data-route-speak]').click();
  expect(await page.evaluate(() => window.__spoken.at(-1))).toContain('蔬菜区');
  await page.locator('[data-speak-index]').last().click();
  expect(await page.evaluate(() => window.__spoken.length)).toBe(2);
  await page.getByRole('button', {name:/查看目标货架/}).click();
  await expect(page.locator('#zone-detail')).toBeVisible();
  await page.screenshot({path:'artifacts/unified-voice-navigation.png',fullPage:true});
});

test('unsupported voice has an explanation and mobile text input still works', async ({page}) => {
  await page.addInitScript(() => { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.locator('#voice-button')).toBeEnabled();
  await page.locator('#voice-button').click();
  await expect(page.locator('#toast')).toContainText('不支持语音输入');
  await page.locator('#chat-input').fill('每斤20元以内的鱼类');
  await page.locator('#send-button').click();
  await expect(page.locator('#chat-input')).toBeEnabled();
  await expect(page.locator('.product-card').first()).toContainText('水产区');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const card = page.locator('.product-card').first();
  const bounds = await card.boundingBox();
  const button = await card.locator('.go-button').boundingBox();
  expect(button.x + button.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  await page.screenshot({path:'artifacts/unified-mobile.png',fullPage:true});
});
