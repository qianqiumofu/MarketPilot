const {test,expect}=require('@playwright/test');
test('detail bubbles belong to each shelf and refresh with working details and navigation',async({page})=>{
 await page.goto('/');await expect(page.locator('#store-map [data-zone="vegetable-zone"]')).toBeVisible();
 await page.locator('#store-map [data-zone="vegetable-zone"]').click();
 const detail=page.locator('#zone-detail');const bubbles=detail.locator('[data-recommendation-shelf]');
 const data=await (await page.request.get('/api/shopper/zone-detail?zone=vegetable-zone')).json();
 const expected=data.shelves.reduce((sum,s)=>sum+Math.min(2,s.products.filter(p=>p.stock>0).length),0);await expect(bubbles).toHaveCount(expected);
 const before=await bubbles.evaluateAll(nodes=>nodes.map(n=>({id:n.dataset.mapProduct,shelf:n.dataset.recommendationShelf})));
 for(const bubble of before)expect(data.shelves.find(s=>s.id===bubble.shelf).products.some(p=>p.id===bubble.id&&p.stock>0)).toBe(true);
 await detail.locator('[data-refresh-shelf-recommendations]').click();
 await expect.poll(async()=>await bubbles.evaluateAll(nodes=>nodes.map(n=>n.dataset.mapProduct).join(','))).not.toBe(before.map(p=>p.id).join(','));
 await expect(bubbles.locator('image')).toHaveCount(expected);
 const id=await bubbles.first().getAttribute('data-map-product');
 await bubbles.first().focus();await page.keyboard.press('Enter');await expect(page.locator('#product-dialog')).toBeVisible();
 const product=data.shelves.flatMap(s=>s.products).find(p=>p.id===id);await expect(page.locator('#detail-name')).toHaveText(product.name);
 await page.locator('#product-dialog [data-close]').click();
 await detail.locator('[data-toggle-shelf-recommendations]').click();await expect(bubbles).toHaveCount(0);
 await detail.locator('[data-toggle-shelf-recommendations]').click();await expect(bubbles).toHaveCount(expected);
 const overlap=await detail.locator('.zone-detail-svg').evaluate(svg=>{
  const cards=[...svg.querySelectorAll('.shelf-recommendation .bubble-body')].map(n=>n.getBoundingClientRect());
  const shelves=[...svg.querySelectorAll('.detail-shelf')].map(n=>n.getBoundingClientRect());
  return cards.some(a=>shelves.some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
 });expect(overlap).toBe(false);
 await detail.screenshot({path:'artifacts/shelf-recommendations.png'});
 await page.setViewportSize({width:390,height:844});await bubbles.first().locator('.bubble-body').click();await page.locator('#detail-go').click();
 await expect(page.locator('#route-panel')).toContainText(product.name);
});

test('recommendations stay outside shelves in every zone',async({page})=>{
 await page.goto('/');await expect(page.locator('#store-map [data-zone]')).toHaveCount(6);
 const zones=await page.locator('#store-map [data-zone]').evaluateAll(nodes=>nodes.map(n=>n.dataset.zone));
 for(const zone of zones){
  await page.locator(`#store-map [data-zone="${zone}"]`).click();
  await expect(page.locator('#zone-detail')).toBeVisible();await expect(page.locator('#zone-detail .shelf-recommendation').first()).toBeVisible();
  const overlaps=await page.locator('#zone-detail .zone-detail-svg').evaluate(svg=>{
   const cards=[...svg.querySelectorAll('.shelf-recommendation .bubble-body')].map(n=>n.getBoundingClientRect());
   const shelves=[...svg.querySelectorAll('.detail-shelf')].map(n=>n.getBoundingClientRect());
   return cards.some(a=>shelves.some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
  });expect(overlaps,zone).toBe(false);
  await page.locator('#zone-detail [data-map-back]').click();
 }
});
