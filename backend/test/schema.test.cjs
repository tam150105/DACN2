const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createConnection, Types } = require('mongoose');
const { registerModels } = require('../dist/database/models');
const { ASPECTS } = require('../dist/database/common');
const connection = createConnection();
const m = registerModels(connection);
const id = () => new Types.ObjectId();

function product() {
  return { shopId: id(), categoryId: id(), industry: 'fashion', name: 'Áo demo',
    optionGroups: [{ key: 'color', name: 'Màu', values: ['Đen', 'Trắng'] }],
    variants: [{ sku: 'AO-DEN', options: { color: 'Đen' }, price: 120000, stock: 2 }] };
}
function order() {
  return { orderNumber: 'TEST-1', buyerId: id(), shopId: id(),
    shippingAddress: { recipient: 'Demo', phone: '0000000000', line: 'Demo', ward: 'Demo', province: 'Demo' },
    items: [{ productId: id(), variantId: id(), productName: 'Áo', sku: 'AO-DEN', unitPrice: 120000, quantity: 2, lineTotal: 240000 }],
    subtotal: 240000, shippingFee: 10000, total: 250000, payment: { method: 'cod' } };
}

test('Đăng ký đúng 10 collection và unique index bắt buộc', () => {
  assert.deepEqual(Object.values(m).map(x => x.collection.collectionName),
    ['catalogProfiles', 'users', 'shops', 'categories', 'products', 'carts', 'orders', 'reviews', 'reviewAnalyses', 'sessions']);
  for (const [model, fields] of [[m.User, ['email']], [m.Cart, ['userId']], [m.Review, ['orderId', 'orderItemId']],
    [m.ReviewAnalysis, ['reviewId', 'reviewRevision', 'modelVersion', 'taxonomyVersion']]]) {
    assert.ok(model.schema.indexes().some(([keys, opts]) => opts.unique && fields.every(x => keys[x] === 1)));
  }
});
test('Sản phẩm hợp lệ; tiền VND, stock không nhận số âm/lẻ', async () => {
  await new m.Product(product()).validate();
  for (const [key, value] of [['price', -1], ['price', 0.5], ['stock', -1], ['stock', 1.2]]) {
    const data = product(); data.variants[0][key] = value;
    await assert.rejects(new m.Product(data).validate());
  }
});
test('SKU phải khớp phân loại, không trùng SKU hay tổ hợp', async () => {
  const invalid = product(); invalid.variants[0].options = { color: 'Xanh' };
  await assert.rejects(new m.Product(invalid).validate());
  const extra = product(); extra.variants[0].options.size = 'M';
  await assert.rejects(new m.Product(extra).validate());
  const duplicateSku = product(); duplicateSku.variants.push({ ...duplicateSku.variants[0], options: { color: 'Trắng' } });
  await assert.rejects(new m.Product(duplicateSku).validate());
  const duplicateCombination = product(); duplicateCombination.variants.push({ ...duplicateCombination.variants[0], sku: 'OTHER' });
  await assert.rejects(new m.Product(duplicateCombination).validate());
});
test('Sản phẩm không phân loại chỉ có một SKU; mảng SKU bị giới hạn', async () => {
  const data = product(); data.optionGroups = []; data.variants[0].options = {};
  await new m.Product(data).validate();
  data.variants = [];
  await assert.rejects(new m.Product(data).validate());
});
test('Giỏ hàng không trùng dòng SKU và không chứa giá do client nhập', async () => {
  const item = { productId: id(), variantId: id(), quantity: 1 };
  await new m.Cart({ userId: id(), items: [item] }).validate();
  await assert.rejects(new m.Cart({ userId: id(), items: [item, item] }).validate());
  await assert.rejects(new m.Cart({ userId: id(), items: [{ ...item, price: 1 }] }).validate());
});
test('Đơn hàng có snapshot, từ chối tổng tiền và lineTotal sai', async () => {
  const data = order(); const doc = new m.Order(data);
  await doc.validate();
  assert.equal(doc.items[0].productName, 'Áo');
  data.total = 1;
  await assert.rejects(new m.Order(data).validate());
  const bad = order(); bad.items[0].lineTotal = 1;
  await assert.rejects(new m.Order(bad).validate());
  const missing = order(); delete missing.items[0].productName;
  await assert.rejects(new m.Order(missing).validate());
});
test('Review bắt buộc tham chiếu dòng đơn, provenance seed rõ ràng', async () => {
  const data = { buyerId: id(), shopId: id(), productId: id(), variantId: id(), orderId: id(), orderItemId: id(),
    industry: 'fashion', rating: 4, text: 'Vải mềm', provenance: 'seed' };
  await new m.Review(data).validate();
  await assert.rejects(new m.Review({ ...data, orderItemId: undefined }).validate());
  await assert.rejects(new m.Review({ ...data, rating: 4.5 }).validate());
});
test('Analysis pending không giả kết quả; completed phải đủ khía cạnh đúng ngành', async () => {
  const data = { reviewId: id(), reviewRevision: 1, industry: 'fashion', modelVersion: 'test', tokenCount: 12 };
  const pending = new m.ReviewAnalysis(data);
  await pending.validate();
  assert.equal(pending.spam, undefined);
  assert.equal(pending.aspects.length, 0);
  await assert.rejects(new m.ReviewAnalysis({ ...data, status: 'completed', completedAt: new Date() }).validate());
  const aspects = ASPECTS.slice(0, 7).map(aspect => ({ aspect, sentiment: 'not_mentioned', probability: 0.8 }));
  await new m.ReviewAnalysis({ ...data, status: 'completed', completedAt: new Date(), aspects }).validate();
  const wrong = [...aspects]; wrong[0] = { aspect: 'smell', sentiment: 'positive', probability: 0.9 };
  await assert.rejects(new m.ReviewAnalysis({ ...data, aspects: wrong }).validate());
  await assert.rejects(new m.ReviewAnalysis({ ...data, aspects: [aspects[0], aspects[0]] }).validate());
});
test('User chuẩn hóa email, passwordHash mặc định không được select', async () => {
  const doc = new m.User({ email: ' BUYER@EXAMPLE.INVALID ', passwordHash: 'hash', displayName: 'Demo' });
  await doc.validate();
  assert.equal(doc.email, 'buyer@example.invalid');
  assert.equal(m.User.schema.path('passwordHash').options.select, false);
});
