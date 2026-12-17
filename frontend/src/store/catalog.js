export const money = value => new Intl.NumberFormat('vi-VN', {style:'currency', currency:'VND', maximumFractionDigits:0}).format(value);
export const activeVariants = product => (product?.variants ?? []).filter(v => v.active);
export const minPrice = product => {
 const prices = activeVariants(product).map(v=>v.price);
 return prices.length ? Math.min(...prices) : null;
};
export const displayName = product => product.name.replace(/^\[DEMO\]\s*/,'');
export const illustration = product => product.industry === 'beauty' ?
 (product.cosmeticDetails && !['lip_care','lip_makeup'].includes(product.cosmeticDetails.productType) ? '/illustrations/skincare.svg' : '/illustrations/lipstick.svg') : '/illustrations/shirt.svg';
export function readCart(storage) {
 try {
  const raw = JSON.parse(storage.getItem('may-cart-v1') || '[]');
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter(x => x && /^[a-f\d]{24}$/i.test(x.productId) && /^[a-f\d]{24}$/i.test(x.variantId)
   && Number.isInteger(x.quantity) && x.quantity > 0 && x.quantity <= 99);
  return [...new Map(valid.slice(0,100).map(x=>[`${x.productId}:${x.variantId}`,{productId:x.productId,variantId:x.variantId,quantity:x.quantity}])).values()];
 } catch {return [];}
}
export async function request(path, signal) {
 const response = await fetch(path,{signal});
 if (!response.ok) throw new Error(response.status === 404 ? 'Sản phẩm không còn được bán.' : 'Chưa tải được sản phẩm. Kiểm tra backend rồi thử lại.');
 return response.json();
}
export async function loadCatalog(signal,shopSlug) {
 const base=shopSlug?`/api/catalog/shops/${encodeURIComponent(shopSlug)}/products`:'/api/catalog/products';
 const first = await request(`${base}?limit=50`,signal);
 const products = [...first.items];
 for(let page=2; page<=Math.ceil(first.total/50); page++) {
  const next = await request(`${base}?limit=50&page=${page}`,signal);
  products.push(...next.items);
 }
 return [...new Map(products.map(x=>[x._id,x])).values()];
}
