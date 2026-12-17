import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {authRequest,useIdentity} from './auth';
import {ChatSettings} from './chat-settings';
import {StorefrontEditor} from './storefront';
import './account.css';
import {ReviewCard,ReviewPager} from './reviews';
import './style.css';
import './reviews.css';

function SellerDashboard(){
 const [data,setData]=useState(null),[rating,setRating]=useState(''),[productId,setProductId]=useState(''),[page,setPage]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');const query=new URLSearchParams({page:String(page),...(rating?{rating}:{}),...(productId?{productId}:{})});authRequest(`/api/seller/reviews?${query}`,undefined,controller.signal).then(setData).catch(e=>{if(e.name!=='AbortError')setError(e.status===401?'Phiên đã hết hạn. Hãy đăng nhập lại.':e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[rating,productId,page,reload]);
 return <><div className="demo-banner">Kênh người bán · Đánh giá thuộc shop của tài khoản đang đăng nhập</div><header className="site-header"><div className="header-inner"><a href="/store.html" className="brand">mây<span>.</span></a><span className="seller-header-label">Kênh người bán</span><a className="seller-entry" href="/account.html">Tài khoản</a><a className="seller-back" href="/store.html">Xem cửa hàng ↗</a></div></header>
 <main className="seller-layout"><aside className="seller-sidebar"><div className="shop-monogram">M</div><h2>{data?.shopName||'Shop của bạn'}</h2><p>Không gian người bán</p><a href="/seller.html" aria-current="page">Đánh giá sản phẩm</a><a href="#storefront-editor">Trang trí shop</a><a href="#chatbot-settings">Cài đặt chatbot AI</a><a href="/index.html">Review Lab ↗</a><div className="seller-sidebar-note">Lắng nghe phản hồi để hiểu sản phẩm của bạn hơn.</div></aside>
 <div className="seller-content"><div className="seller-heading"><div><span className="section-note">Tiếng nói khách hàng</span><h1>Đánh giá của shop</h1><p>Theo dõi phản hồi về từng sản phẩm trong một nơi.</p></div><button className="secondary" onClick={()=>setReload(x=>x+1)} disabled={loading}>Làm mới</button></div>
 {data&&<div className="seller-stats"><div><span>Tổng đánh giá</span><strong>{data.summary.count}</strong><small>{data.summary.demoCount} đánh giá demo</small></div><div><span>Điểm trung bình</span><strong>{data.summary.count?data.summary.average.toFixed(1):'—'}<small> / 5</small></strong><small>Theo sản phẩm đang chọn</small></div><div><span>Chưa phản hồi</span><strong>{data.summary.unreplied}</strong><small>Chưa có phản hồi của shop</small></div></div>}
 <section className="seller-reviews"><div className="seller-filters"><label>Sản phẩm<select aria-label="Lọc theo sản phẩm" value={productId} onChange={e=>{setProductId(e.target.value);setPage(1);}}><option value="">Tất cả sản phẩm</option>{data?.products.map(p=><option key={p._id} value={p._id}>{p.name.replace(/^\[DEMO\]\s*/,'')}</option>)}</select></label><label>Số sao<select aria-label="Lọc theo số sao" value={rating} onChange={e=>{setRating(e.target.value);setPage(1);}}><option value="">Tất cả số sao</option>{[5,4,3,2,1].map(x=><option key={x} value={x}>{x} sao</option>)}</select></label><span>{data?.total??0} kết quả</span></div>
 {loading?<div className="review-loading" aria-live="polite">Đang tải đánh giá…</div>:error?<div className="message error" role="alert">{error}</div>:data?.items.length?<>{data.items.map(review=><ReviewCard key={review._id} review={review} seller/>)}<ReviewPager {...data} onPage={setPage}/></>:<div className="reviews-empty">Chưa có đánh giá phù hợp bộ lọc.</div>}
 </section><p className="seller-scope-note">Đang xem dữ liệu shop của bạn. Chức năng phản hồi đánh giá đang được phát triển.</p>
 <StorefrontEditor/><ChatSettings/></div></main></>;
}
function SellerApp(){
 const {user,loading,error}=useIdentity();
 if(loading)return <main className="auth-required"><p role="status">Đang kiểm tra tài khoản…</p></main>;
 if(error||!user||!user.roles.includes('seller'))return <main className="auth-required"><a className="brand" href="/store.html">mây<span>.</span></a><h1>Không gian của shop bạn</h1><p>{error||(user?'Bạn cần mở shop trước khi xem đánh giá.':'Đăng nhập tài khoản chủ shop để xem đánh giá và phân tích sản phẩm.')}</p><a className="primary" href="/account.html">{user?'Mở shop / Tài khoản':'Đăng nhập'}</a><a className="secondary" href="/store.html">Về cửa hàng</a></main>;
 return <SellerDashboard/>;
}
createRoot(document.getElementById('root')).render(<SellerApp/>);

