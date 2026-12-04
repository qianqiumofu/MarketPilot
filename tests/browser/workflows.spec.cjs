const { test, expect } = require('@playwright/test');

test('administrator token and two-editor conflict', async ({ page, context }) => {
  await page.goto('/admin/');
  await page.getByLabel('搜索商品',{exact:true}).fill('苹果');
  await page.getByRole('button', { name: '编辑苹果', exact: true }).click();
  await page.getByLabel('售价', { exact: true }).fill('12.34');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('管理员令牌');
  await page.getByRole('link',{name:'管理权限',exact:true}).click();await page.getByLabel('管理员令牌').fill('browser-test-token');await page.goBack();
  await page.getByRole('link', { name: '模型设置', exact: true }).click();
  await page.getByRole('button', { name: '验证令牌并刷新配置' }).click();
  await expect(page.getByText('配置已刷新', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '商品入库 / 编辑', exact: true }).click();
  const second = await context.newPage();
  await second.goto('/admin/');
  await second.getByLabel('搜索商品',{exact:true}).fill('苹果');
  await second.getByRole('link',{name:'管理权限',exact:true}).click();await second.getByLabel('管理员令牌').fill('browser-test-token');await second.goBack();
  await second.getByRole('button', { name: '编辑苹果', exact: true }).click();
  await second.getByLabel('售价', { exact: true }).fill('8.88');
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(page.getByRole('status').first()).toContainText('已保存');
  await second.getByRole('button', { name: '保存修改', exact: true }).click();
  await expect(second.getByRole('status').first()).toContainText('商品已更新');
  await expect(second.getByLabel('售价', { exact: true })).toHaveValue('8.88');
  const product = await (await page.request.get('/api/products/p004')).json();
  expect(product.current_price).toBe(12.34);
  await second.getByRole('link', { name: '商品与库存', exact: true }).click();
  await second.getByRole('button', { name: '编辑苹果', exact: true }).click();
  await expect(second.getByLabel('售价', { exact: true })).toHaveValue('12.34');
  await page.screenshot({ path: 'artifacts/browser-admin.png', fullPage: true });
});

test('mobile image recognition, confirmation and route', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#result-count')).not.toContainText('正在加载');
  await page.locator('#image-input').setInputFiles({
    name: 'apple.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  });
  await expect(page.locator('#image-dialog')).toBeVisible();
  await expect(page.locator('#recognition-status')).toContainText('请确认具体商品');
  await page.locator('[data-candidate="p004"]').click();
  await page.locator('#confirm-image').click();
  await expect(page.locator('#image-dialog')).not.toBeVisible();
  await expect(page.locator('#route-panel')).toContainText('水果区');
  await page.screenshot({ path: 'artifacts/browser-customer-mobile.png', fullPage: true });
});
