// Read-only HTTP integration checks. Start the seeded demo API before running.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const base = process.env.TEST_API_URL || 'http://127.0.0.1:3000/api';
const productId = '000000000000000000000006';
async function get(path, expected=200) {
 const response=await fetch(base+path,{signal:AbortSignal.timeout(10000)});
 assert.equal(response.status,expected,`${path}: HTTP ${response.status}`);
 return response.json();
}
test('MongoDB ping through backend health',async()=>{
 const result=await get('/health');
 assert.equal(result.status,'ok'); assert.equal(result.database,'mongodb');
});
test('Availability returns real variants and requires clarification for multiple SKUs',async()=>{
 const result=await get(`/catalog/products/${productId}/availability`);
 assert.equal(result.productId,productId); assert.equal(result.currency,'VND');
 assert.ok(Number.isFinite(Date.parse(result.checkedAt)));
 assert.ok(result.variants.length>1); assert.equal(result.requiresVariantSelection,true);
 for (const v of result.variants) {
  assert.ok(Number.isInteger(v.stock)&&v.stock>=0);
  assert.ok(Number.isInteger(v.price)&&v.price>=0);
  assert.equal(v.inStock,v.stock>0);
 }
 const v=result.variants[0];
 const selected=await get(`/catalog/products/${productId}/availability?variantId=${v.variantId}`);
 assert.equal(selected.requiresVariantSelection,false);
 assert.deepEqual(selected.variants,[v]);
 // Compare API tool values with the product detail served from the database.
 const detail=await get(`/catalog/products/${productId}`);
 const stored=detail.variants.find(item=>item._id===v.variantId);
 assert.equal(v.price,stored.price); assert.equal(v.stock,stored.stock);
 assert.equal(v.sku,stored.sku); assert.deepEqual(v.options,stored.options);
});
test('Search executes MongoDB aggregation and filters by industry and same SKU budget',async()=>{
 const available=await get(`/catalog/products/${productId}/availability`);
 const v=available.variants.find(item=>item.inStock);
 assert.ok(v,'Demo fixture needs one in-stock SKU');
 const result=await get(`/catalog/search?industry=fashion&minPrice=${v.price}&maxPrice=${v.price}&inStock=true&limit=20`);
 assert.ok(result.items.some(item=>item._id===productId));
 assert.equal(result.currency,'VND');
 for(const item of result.items) {
  assert.equal(item.industry,'fashion'); assert.ok(item.variants.length>0);
  assert.equal(item.shopId,undefined); assert.equal(item.ownerId,undefined);
  for(const sku of item.variants) {assert.equal(sku.price,v.price);assert.ok(sku.stock>0);}
 }
});
test('Name search treats regex characters as literal and empty results stay empty',async()=>{
 assert.deepEqual((await get('/catalog/search?q=.%2A')).items,[]);
 assert.deepEqual((await get('/catalog/search?q=nonexistent-dacn2-product-xyz')).items,[]);
 const result=await get('/catalog/search?industry=beauty&limit=1');
 assert.ok(result.items.length<=1);assert.ok(result.items.every(item=>item.industry==='beauty'));
});
test('HTTP rejects invalid inputs and Mongo-like operators',async()=>{
 for(const path of ['/catalog/search?industry=other','/catalog/search?limit=21',
  '/catalog/search?minPrice=200&maxPrice=100','/catalog/search?inStock=yes',
  '/catalog/search?%24where=bad','/catalog/search?q=a&q=b',
  '/catalog/products/bad/availability',`/catalog/products/${productId}/availability?variantId=bad`]) await get(path,400);
});
test('HTTP returns 404 for missing product or missing variant',async()=>{
 await get('/catalog/products/ffffffffffffffffffffffff/availability',404);
 await get(`/catalog/products/${productId}/availability?variantId=ffffffffffffffffffffffff`,404);
});
