import React,{useEffect,useState} from 'react';
import {request} from './catalog';
import './reviews.css';
import ProductAi from './product-ai';

export const reviewDate = value => value ? new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium'}).format(new Date(value)) : '';
export function Stars({value}) {
 return <span className="review-stars" aria-label={`${value} trên 5 sao`}><span aria-hidden="true">{'★'.repeat(value)}<span className="empty-stars">{'★'.repeat(5-value)}</span></span></span>;
}
export function ReviewCard({review,seller=false}) {
 const demo=['seed','synthetic'].includes(review.provenance);
 return <article className="review-card">
  <div className="review-avatar" aria-hidden="true">M</div><div className="review-body"><div className="review-author"><strong>{review.author}</strong><time dateTime={review.createdAt}>{reviewDate(review.createdAt)}</time></div>
  <div className="review-badges"><Stars value={review.rating}/>{review.verifiedPurchase&&<span className="purchase-badge">{demo?'Đơn mua demo':'Đã mua hàng'}</span>}{demo&&<span className="demo-badge">{review.provenance==='seed'?'Dữ liệu mồi':'Dữ liệu sinh'}</span>}</div>
  {seller&&<p className="review-product">{review.productName.replace(/^\[DEMO\]\s*/,'')}</p>}
  {Object.values(review.options||{}).length>0&&<p className="review-options">Phân loại: {Object.values(review.options).join(' / ')}</p>}
  <p className="review-text">{review.text}</p>
  {review.sellerReply&&<div className="seller-reply"><strong>Phản hồi của shop</strong><p>{review.sellerReply.text}</p><time>{reviewDate(review.sellerReply.at)}</time></div>}
  {seller&&<div className="review-analysis"><span className={`analysis-state ${review.analysis?.status||'none'}`}>{({pending:'Chờ phân tích AI',processing:'Đang phân tích AI',completed:'Đã phân tích AI',failed:'Phân tích AI chưa thành công'})[review.analysis?.status]||'Chưa có phân tích AI'}</span><span className="reply-state">{review.sellerReply?'Đã phản hồi':'Chưa phản hồi'}</span></div>}
  </div>
 </article>;
}
export function ReviewSummary({summary}) {
 return <div className="review-summary"><div className="review-score"><strong>{summary.count?summary.average.toFixed(1):'—'}<small>/5</small></strong><Stars value={Math.round(summary.average)}/><p>{summary.count} đánh giá</p>{summary.demoCount>0&&<span>Gồm {summary.demoCount} đánh giá demo</span>}</div><div className="review-distribution">{summary.distribution.map(row=><div key={row.stars}><span>{row.stars} sao</span><div className="rating-track"><div style={{width:`${summary.count?row.count/summary.count*100:0}%`}}/></div><span>{row.count}</span></div>)}</div></div>;
}
export function ReviewPager({page,total,limit,onPage}) {
 return total>limit&&<div className="review-pager"><button className="secondary" disabled={page<=1} onClick={()=>onPage(page-1)}>Trang trước</button><span>Trang {page}/{Math.ceil(total/limit)}</span><button className="secondary" disabled={page*limit>=total} onClick={()=>onPage(page+1)}>Trang sau</button></div>;
}
export default function ProductReviews({productId}) {
 const [data,setData]=useState(null),[rating,setRating]=useState(''),[page,setPage]=useState(1),[error,setError]=useState(''),[loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');request(`/api/catalog/products/${productId}/reviews?page=${page}${rating?`&rating=${rating}`:''}`,controller.signal).then(setData).catch(e=>{if(e.name!=='AbortError')setError('Chưa tải được đánh giá. Hãy thử lại.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[productId,page,rating,reload]);
 return <section className="product-reviews" aria-label="Đánh giá sản phẩm"><div className="reviews-heading"><h3>Đánh giá sản phẩm</h3><span>Chia sẻ từ người mua</span></div>
  {data&&<ReviewSummary summary={data.summary}/>}
  <ProductAi productId={productId}/>
  <div className="review-filter" aria-label="Lọc đánh giá theo số sao">{[['','Tất cả'],['5','5 sao'],['4','4 sao'],['3','3 sao'],['2','2 sao'],['1','1 sao']].map(([value,label])=><button key={value} aria-pressed={rating===value} className={rating===value?'selected':''} onClick={()=>{setRating(value);setPage(1);}}>{label}</button>)}</div>
  <p className="review-policy">Chỉ người đã nhận hàng mới có thể đánh giá. Đánh giá demo được đánh dấu riêng.</p>
  {loading?<p className="review-loading" aria-live="polite">Đang tải đánh giá…</p>:error?<div className="message error" role="alert">{error} <button className="secondary" onClick={()=>setReload(x=>x+1)}>Thử lại</button></div>:data?.items.length?<><div>{data.items.map(review=><ReviewCard key={review._id} review={review}/>)}</div><ReviewPager {...data} onPage={setPage}/></>:<div className="reviews-empty">{rating?'Chưa có đánh giá ở mức sao này.':'Sản phẩm chưa có đánh giá.'}</div>}
 </section>;
}
