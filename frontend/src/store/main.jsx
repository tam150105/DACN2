import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {activeVariants, displayName, illustration, loadCatalog, minPrice, money, readCart, request} from './catalog';
import './style.css';
import ProductReviews from './reviews';
import {StoreChatbot} from './chatbot';
import {CosmeticInfo} from './cosmetic-info';
import {ShopDirectory,ShopLanding,shopUrl} from './storefront';
import {LipstickAR} from './lipstick-ar';
import {lipstickShades} from './lip-geometry.mjs';

function Icon({name, size=20}) {
 const paths={bag:'M5 7h14l1 14H4L5 7Zm3 0V5a4 4 0 0 1 8 0v2',search:'m21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',arrow:'M4 12h16m-6-6 6 6-6 6',close:'m6 6 12 12M6 18 18 6',check:'m5 12 4 4L19 6',plus:'M12 5v14M5 12h14',minus:'M5 12h14',leaf:'M20 3C7 2 2 8 6 15s15 3 14-12ZM5 20 16 8',spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'};
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
function Modal({title, onClose, className='', children}) {
 const ref=useRef(null);
 useEffect(()=>{const dialog=ref.current;dialog.showModal();const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[]);
 return <dialog ref={ref} className={`modal ${className}`} aria-label={title} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}>
  <div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Đóng"><Icon name="close"/></button></div>{children}
 </dialog>;
}
function ProductArt({product, className=''}) {
 const [failed,setFailed]=useState(false);
 const url=failed ? illustration(product) : product.images?.[0] || illustration(product);
 return <div className={`product-art ${product.industry} ${className}`}><img src={url} alt={product.images?.length&&!failed ? displayName(product) : `Minh họa ${displayName(product)}`} onError={()=>setFailed(true)}/>{(!product.images?.length||failed)&&<span className="illustration-note">Ảnh minh họa</span>}</div>;
}
function ProductDetail({productId,onClose,onAdd,onProduct}) {
 const [trying,setTrying]=useState(false);
 const [product,setProduct]=useState(null),[error,setError]=useState(''),[options,setOptions]=useState({}),[quantity,setQuantity]=useState(1);
 useEffect(()=>{const controller=new AbortController();request(`/api/catalog/products/${productId}`,controller.signal).then(p=>{setProduct(p);onProduct(p);}).catch(e=>{if(e.name!=='AbortError')setError(e.message);});return()=>controller.abort();},[productId]);
 const variants=activeVariants(product);
 const selected=product&&variants.find(v=>Object.keys(options).length===(product.optionGroups?.length||0)&&(product.optionGroups||[]).every(g=>v.options[g.key]===options[g.key]));
 const stock=selected?.stock||0;
 return <Modal title={trying?'Thử màu son':'Chi tiết sản phẩm'} onClose={onClose} className="product-modal">
  {trying&&product?<LipstickAR product={product} selectedId={selected?._id} onSelect={v=>{setOptions(v.options);setQuantity(1);}} onBack={()=>setTrying(false)}/>:error?<div className="message error" role="alert">{error}</div>:!product?<div className="loading">Đang tải sản phẩm…</div>:<><div className="detail-grid">
   <ProductArt product={product}/><div className="detail-copy"><span className="category-label">{product.industry==='fashion'?'Thời trang':'Làm đẹp'}</span><h3>{displayName(product)}</h3><p className="detail-description">{product.description}</p>
    <div className="detail-price">{selected?money(selected.price):minPrice(product)!==null?`Từ ${money(minPrice(product))}`:'Tạm ngừng bán'}</div>
    {lipstickShades(product).length>0&&<div className="try-lipstick"><button type="button" className="secondary" onClick={()=>{if(!selected)setOptions(lipstickShades(product)[0].variant.options);setTrying(true);}}>Thử màu son AR</button><p>Màu hiển thị mang tính mô phỏng, chưa hiệu chuẩn theo hãng.</p></div>}
    {product.shopName&&<p className="detail-footnote">Gian hàng: {product.shopSlug?<a href={shopUrl(product.shopSlug)}>{product.shopName} ↗</a>:product.shopName}</p>}
    {product.offerMode==='demo'&&<p className="detail-footnote">Giá, SKU và tồn kho giả lập. Shop demo không đại diện hãng hoặc nhà phân phối.</p>}
    {Object.entries(product.attributes||{}).length>0&&<dl className="attributes">{Object.entries(product.attributes).map(([k,v])=><div key={k}><dt>{k==='material'?'Chất liệu':k==='brand'?'Thương hiệu':k}</dt><dd>{v}</dd></div>)}</dl>}
    {product.industry==='beauty'&&<CosmeticInfo details={product.cosmeticDetails}/>}
    {(product.optionGroups||[]).map(g=><fieldset className="option-group" key={g.key}><legend>{g.name}</legend><div>{g.values.map(value=><button key={value} aria-pressed={options[g.key]===value} className={options[g.key]===value?'selected':''} onClick={()=>{setOptions(x=>({...x,[g.key]:value}));setQuantity(1);}}>{value}</button>)}</div></fieldset>)}
    <p className="stock" aria-live="polite">{selected?stock>0?`Còn ${stock} sản phẩm • SKU: ${selected.sku}`:'Biến thể này đã hết hàng':Object.keys(options).length===(product.optionGroups?.length||0)?'Shop chưa bán tổ hợp lựa chọn này.':'Chọn phân loại để xem giá và tồn kho.'}</p>
    <div className="purchase-row"><div className="quantity"><button disabled={quantity<=1} onClick={()=>setQuantity(x=>x-1)} aria-label="Giảm số lượng"><Icon name="minus" size={16}/></button><output aria-label="Số lượng">{quantity}</output><button disabled={!selected||quantity>=Math.min(stock,99)} onClick={()=>setQuantity(x=>x+1)} aria-label="Tăng số lượng"><Icon name="plus" size={16}/></button></div>
    <button className="primary" disabled={!selected||stock<quantity} onClick={()=>{onAdd(product,selected,quantity);}}><Icon name="bag"/>Thêm vào giỏ</button></div>
    <p className="detail-footnote">Giỏ hàng thử nghiệm. Chưa tạo đơn hoặc thu tiền.</p>
   </div></div><ProductReviews productId={product._id}/></>}
 </Modal>;
}
function App() {
 const shopSlug=new URLSearchParams(window.location.search).get('shop');
 const [shop,setShop]=useState(null);
 const [products,setProducts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const [industry,setIndustry]=useState('all'),[query,setQuery]=useState(''),[sort,setSort]=useState('default'),[inStock,setInStock]=useState(false);
 const [selected,setSelected]=useState(null),[cartOpen,setCartOpen]=useState(()=>!shopSlug&&window.location.hash==="#cart"),[cart,setCart]=useState(()=>readCart(localStorage)),[notice,setNotice]=useState(''),[storageError,setStorageError]=useState('');
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');Promise.all([loadCatalog(controller.signal,shopSlug),shopSlug?request(`/api/catalog/shops/${encodeURIComponent(shopSlug)}`,controller.signal):Promise.resolve(null)]).then(([items,info])=>{setProducts(items);setShop(info);}).catch(e=>{if(e.name!=='AbortError'){setProducts([]);setShop(null);setError(e.message);}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[reload,shopSlug]);
 useEffect(()=>{try{localStorage.setItem('may-cart-v1',JSON.stringify(cart));setStorageError('');}catch{setStorageError('Không lưu được giỏ trên thiết bị. Giỏ chỉ giữ trong lần mở trang này.');}},[cart]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(timer);},[notice]);
 const shown=useMemo(()=>{
  const normalized=query.trim().toLocaleLowerCase('vi');
  const list=products.filter(p=>(industry==='all'||p.industry===industry)&&displayName(p).toLocaleLowerCase('vi').includes(normalized)&&(!inStock||activeVariants(p).some(v=>v.stock>0)));
  if(sort!=='default')list.sort((a,b)=>sort==='low'?(minPrice(a)??Infinity)-(minPrice(b)??Infinity):(minPrice(b)??-Infinity)-(minPrice(a)??-Infinity));
  return list;
 },[products,industry,query,sort,inStock]);
 const rows=cart.map(row=>{const product=products.find(p=>p._id===row.productId);const variant=product?.variants.find(v=>v._id===row.variantId);return {...row,product,variant,available:variant?.active&&variant.stock>=row.quantity};});
 const cartCount=cart.reduce((sum,x)=>sum+x.quantity,0),total=rows.reduce((sum,x)=>sum+(x.variant?.price||0)*x.quantity,0);
 function changeIndustry(value){setIndustry(value);document.getElementById('catalog')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 function updateProduct(product){setProducts(list=>list.map(x=>x._id===product._id?product:x));}
 function add(product,variant,quantity){
  const existing=cart.find(x=>x.productId===product._id&&x.variantId===variant._id);
  if((existing?.quantity||0)+quantity>Math.min(variant.stock,99)){setNotice('Số lượng trong giỏ vượt tồn kho của biến thể này.');return;}
  if(!existing&&cart.length>=100){setNotice('Giỏ hàng đã có tối đa 100 dòng sản phẩm.');return;}
  setCart(list=>existing?list.map(x=>x===existing?{...x,quantity:x.quantity+quantity}:x):[...list,{productId:product._id,variantId:variant._id,quantity}]);
  setSelected(null);setNotice(`Đã thêm ${quantity} ${displayName(product).toLowerCase()} vào giỏ.`);
 }
 function setRowQuantity(row,quantity){if(quantity<1||quantity>Math.min(row.variant?.stock||0,99))return;setCart(list=>list.map(x=>x.productId===row.productId&&x.variantId===row.variantId?{...x,quantity}:x));}
 function remove(row){setCart(list=>list.filter(x=>!(x.productId===row.productId&&x.variantId===row.variantId)));}
 return <><div className={shopSlug?'marketplace-page is-shop':'marketplace-page'}>
  <div className="demo-banner">Cửa hàng thử nghiệm DACN2 · Sản phẩm và giá là dữ liệu demo</div>
  <header className="site-header"><div className="header-inner"><a href="/store.html" className="brand" aria-label="Mây — Trang chủ">mây<span>.</span></a><nav aria-label="Danh mục chính"><button className={industry==='all'?'active':''} onClick={()=>changeIndustry('all')}>Khám phá</button><button className={industry==='fashion'?'active':''} onClick={()=>changeIndustry('fashion')}>Thời trang</button><button className={industry==='beauty'?'active':''} onClick={()=>changeIndustry('beauty')}>Làm đẹp</button></nav><div className="header-actions"><a href="/account.html" className="seller-entry">Tài khoản</a><a href="/seller.html" className="seller-entry">Kênh người bán</a><a href="/index.html" className="lab-link"><Icon name="spark" size={17}/>Thử phân tích review</a><button className="cart-button" onClick={()=>shopSlug?window.location.assign("/store.html#cart"):setCartOpen(true)} aria-label={`Giỏ hàng, ${cartCount} sản phẩm`}><Icon name="bag"/><span>Giỏ hàng</span><b>{cartCount}</b></button></div></div></header>
  <main>
   {shopSlug?<><p className="shop-breadcrumb"><a href="/store.html">Mây · Tất cả shop</a> / {shop?.name||'Gian hàng'}</p>{shop&&<ShopLanding shop={shop} onProduct={setSelected}/>}</>:<ShopDirectory/>}
   <section className="hero"><div className="hero-copy"><div className="hero-tag"><span/>Thời trang & làm đẹp</div><h1>Mỗi ngày,<br/>một chút yêu mình.</h1><p>Từ chiếc áo dễ mặc đến màu son yêu thích.<br/>Tìm những điều nhỏ làm nên phong cách của bạn.</p><button className="primary" onClick={()=>changeIndustry('all')}>Khám phá sản phẩm<Icon name="arrow"/></button><div className="hero-caption"><Icon name="leaf" size={18}/>Chọn theo cách của bạn.</div></div><div className="hero-still"><div className="hero-orbit"/><div className="hero-shirt"><img src="/illustrations/shirt.svg" alt="Minh họa áo thun xanh than"/></div><div className="hero-lipstick"><img src="/illustrations/lipstick.svg" alt="Minh họa son môi"/></div><div className="hero-label label-fashion">Một chiếc áo dễ mặc</div><div className="hero-label label-beauty">Một sắc son yêu thích</div><span className="hero-image-note">Hình minh họa bộ sưu tập</span></div></section>
   <section id="catalog" className="catalog"><div className="catalog-heading"><div><span className="section-note">Góc mua sắm của bạn</span><h2>Chọn một điều mình thích</h2></div><p>Thời trang và làm đẹp,<br/>trong cùng một nơi.</p></div>
    <div className="catalog-layout"><aside className="filters"><h3>Danh mục</h3>{[['all','Tất cả'],['fashion','Thời trang'],['beauty','Làm đẹp']].map(([value,label])=><button key={value} className={`filter-category ${industry===value?'selected':''}`} aria-pressed={industry===value} onClick={()=>setIndustry(value)}><span>{label}</span><span>{value==='all'?products.length:products.filter(p=>p.industry===value).length}</span></button>)}<div className="filter-divider"/><h3>Tình trạng</h3><label className="checkbox"><input type="checkbox" checked={inStock} onChange={e=>setInStock(e.target.checked)}/>Chỉ hiện còn hàng</label><div className="filter-note"><Icon name="bag" size={22}/><h4>Thử trước, chọn sau</h4><p>Chọn màu, size và thêm vào giỏ để trải nghiệm cửa hàng.</p></div></aside>
     <div className="catalog-content"><div className="catalog-toolbar"><label className="search-box"><Icon name="search"/><input type="search" aria-label="Tìm sản phẩm" placeholder="Tìm áo thun, son môi…" value={query} onChange={e=>setQuery(e.target.value)}/></label><label className="sort-control"><span>Sắp xếp</span><select aria-label="Sắp xếp sản phẩm" value={sort} onChange={e=>setSort(e.target.value)}><option value="default">Mới nhất</option><option value="low">Giá tăng dần</option><option value="high">Giá giảm dần</option></select></label></div><div className="result-count" aria-live="polite">{loading?'Đang tải sản phẩm…':`${shown.length} sản phẩm`}{(industry!=='all'||query||inStock)&&<button onClick={()=>{setIndustry('all');setQuery('');setInStock(false);}}>Xóa bộ lọc</button>}</div>
      {loading?<div className="product-grid" aria-busy="true">{[1,2].map(x=><div className="skeleton" key={x}/>)}</div>:error?<div className="empty-state" role="alert"><h3>Chưa kết nối được cửa hàng</h3><p>{error}</p><button className="secondary" onClick={()=>setReload(x=>x+1)}>Thử lại</button></div>:shown.length===0?<div className="empty-state"><Icon name="search" size={32}/><h3>Chưa tìm thấy sản phẩm phù hợp</h3><p>Thử tên khác hoặc bỏ bớt bộ lọc.</p></div>:<div className="product-grid">{shown.map(product=>{const price=minPrice(product),available=activeVariants(product).some(v=>v.stock>0);return <article className="product-card" key={product._id}><button className="product-picture" aria-label={`Xem ${displayName(product)}`} onClick={()=>setSelected(product._id)}><ProductArt product={product}/><span className="product-category">{product.industry==='fashion'?'Thời trang':'Làm đẹp'}</span></button><div className="product-info"><div className="product-meta"><span>{available?'Có sẵn':'Tạm hết hàng'}</span><span>{activeVariants(product).length} lựa chọn</span></div><button className="product-title" onClick={()=>setSelected(product._id)}>{displayName(product)}</button><div className="product-bottom"><div>{price!==null?<><span className="price-from">Từ </span><strong>{money(price)}</strong></>:'Tạm ngừng bán'}</div><button className="add-icon" aria-label={`Chọn phân loại ${displayName(product)}`} onClick={()=>setSelected(product._id)}><Icon name="plus"/></button></div>{product.shopSlug&&<a className="product-shop-link" href={shopUrl(product.shopSlug)}>{product.shopName} ↗</a>}{product.ratingSummary?.count>0&&<p className="rating">★ {product.ratingSummary.average.toFixed(1)} <span>({product.ratingSummary.count} đánh giá)</span></p>}</div></article>;})}</div>}
     </div></div>
   </section>
   <section className="explore-band"><div><Icon name="spark" size={26}/><h2>Đằng sau mỗi đánh giá,<br/>là một điều đáng lắng nghe.</h2></div><div><p>Trải nghiệm công cụ phân tích cảm xúc và khía cạnh trong đánh giá thời trang, son môi.</p><a className="text-link" href="/index.html">Mở Review Lab<Icon name="arrow" size={18}/></a></div></section>
  </main>
  <footer className="footer"><a className="brand" href="/store.html">mây<span>.</span></a><p>Thời trang. Làm đẹp. Một chút riêng bạn.</p><span>Dự án DACN2 · 2026</span></footer>
  {(!shopSlug||shop)&&<StoreChatbot key={shop?.id||'marketplace'} shopId={shop?.id} onProduct={setSelected}/>}
  {selected&&<ProductDetail productId={selected} onClose={()=>setSelected(null)} onAdd={add} onProduct={updateProduct}/>}
  {cartOpen&&<Modal title={`Giỏ hàng (${cartCount})`} onClose={()=>setCartOpen(false)} className="cart-modal"><p className="cart-explainer">Lưu trên thiết bị này. Chưa đặt hàng hoặc thanh toán.</p>{storageError&&<p className="message error">{storageError}</p>}{loading?<p>Đang kiểm tra sản phẩm trong giỏ…</p>:error?<div className="message error">Không thể xác minh giá và tồn kho. Hãy tải lại cửa hàng.</div>:rows.length===0?<div className="empty-state"><Icon name="bag" size={44}/><h3>Giỏ hàng đang chờ bạn</h3><p>Khám phá một chiếc áo hoặc màu son yêu thích.</p><button className="primary" onClick={()=>{setCartOpen(false);changeIndustry('all');}}>Tiếp tục mua sắm</button></div>:<><div className="cart-items">{rows.map(row=><div className="cart-item" key={`${row.productId}:${row.variantId}`}>
   {row.product?<ProductArt product={row.product}/>:<div className="cart-placeholder"><Icon name="bag"/></div>}<div className="cart-item-copy"><h3>{row.product?displayName(row.product):'Sản phẩm không còn được bán'}</h3><p>{row.variant?Object.values(row.variant.options||{}).join(' / '):'Biến thể không còn khả dụng'}</p>{row.variant&&<strong>{money(row.variant.price)}</strong>}{!row.available&&<span className="cart-warning">Không đủ tồn kho hoặc đã ngừng bán</span>}<div className="quantity"><button aria-label={`Giảm số lượng ${row.product?displayName(row.product):'sản phẩm'}`} disabled={row.quantity<=1||!row.variant?.active} onClick={()=>setRowQuantity(row,row.quantity-1)}><Icon name="minus" size={14}/></button><output>{row.quantity}</output><button aria-label={`Tăng số lượng ${row.product?displayName(row.product):'sản phẩm'}`} disabled={!row.variant?.active||row.quantity>=Math.min(row.variant?.stock||0,99)} onClick={()=>setRowQuantity(row,row.quantity+1)}><Icon name="plus" size={14}/></button></div></div><button className="icon-button remove" aria-label={`Xóa ${row.product?displayName(row.product):'sản phẩm'} khỏi giỏ`} onClick={()=>remove(row)}><Icon name="trash" size={18}/></button></div>)}</div><div className="cart-summary"><span>Tạm tính</span><strong>{money(total)}</strong></div><p className="cart-footnote">Giá tham khảo theo lần tải gần nhất. Chức năng đặt hàng đang được phát triển.</p><button className="secondary full-width" onClick={()=>setCartOpen(false)}>Tiếp tục mua sắm</button></>}
  </Modal>}
  {notice&&<div className="toast" role="status"><Icon name="check"/><span>{notice}</span><button aria-label="Đóng thông báo" onClick={()=>setNotice('')}><Icon name="close" size={16}/></button></div>}
 </div></>;
}
createRoot(document.getElementById('root')).render(<App/>);
