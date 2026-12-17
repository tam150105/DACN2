import React,{useEffect,useState} from 'react';
import {request} from './catalog';
import {takeaways} from './ai-takeaways.mjs';

const labels={fabric:'Chất vải',fashion_style:'Phong cách',fashion_design:'Thiết kế',size_fit:'Size / form',price:'Giá cả',service_combined:'Dịch vụ',general_product:'Sản phẩm nói chung',lipstick_colour:'Màu son',lipstick_texture:'Chất son',smell:'Mùi hương',staying_power:'Độ bám màu',shipping:'Giao hàng',packing:'Đóng gói'};
export default function ProductAi({productId}) {
 const [data,setData]=useState(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{const controller=new AbortController();setData(null);setError('');
  const load=()=>request(`/api/catalog/products/${productId}/ai-summary`,controller.signal).then(d=>{setData(d);setError('');}).catch(e=>{if(e.name!=='AbortError')setError('Chưa tải được kết quả AI.');});
  load();const timer=setInterval(load,30000);return()=>{controller.abort();clearInterval(timer);};
 },[productId,reload]);
 const {praised,concerns}=takeaways(data?.aspects);
 return <section className="product-ai" aria-label="AI phân tích đánh giá">
  <div className="ai-heading"><div><span className="ai-eyebrow">BamiBERT · Phân tích theo khía cạnh</span><h4>AI tổng hợp đánh giá</h4></div><span className={`ai-connection ${data?.connection.ready?'online':''}`}>{data?data.connection.ready?'Model đã kết nối':'Model đang ngoại tuyến':'Đang kiểm tra model…'}</span></div>
  {error?<p role="alert">{error} <button className="secondary" onClick={()=>setReload(x=>x+1)}>Thử lại</button></p>:!data?<p aria-live="polite">Đang tải phân tích…</p>:<>
   <p className="ai-coverage">Đã phân tích <strong>{data.analyzed}/{data.total}</strong> đánh giá{data.demoCount>0?` · ${data.demoCount} đánh giá demo`:''}{data.pending>0?` · ${data.pending} chờ phân tích`:''}{data.failed>0?` · ${data.failed} chưa phân tích thành công`:''}.</p>
   {!data.connection.ready&&<p className="ai-note">{data.analyzed?'Đang hiển thị kết quả đã lưu; review mới chưa được cập nhật.':'Dịch vụ AI chưa sẵn sàng. Chưa có kết quả để tổng hợp.'}</p>}
   {data.analyzed>0?<>
    <div className="ai-takeaways"><div><strong>Điểm được khen</strong><p>{praised.length?praised.map(a=>labels[a.aspect]).join(', '):'Chưa có khía cạnh nổi trội về tích cực.'}</p></div><div><strong>Điểm cần lưu ý</strong><p>{concerns.length?concerns.map(a=>`${labels[a.aspect]}: ${a.negative}/${a.mentioned} lượt tiêu cực${a.positive>0?' (phản hồi trái chiều)':''}`).join('; '):'Chưa ghi nhận phản hồi tiêu cực trong các khía cạnh đã phân tích.'}</p></div></div>
    {data.analyzed<5&&<p className="ai-note">Số đánh giá còn ít; kết quả chỉ phản ánh các review đã phân tích, chưa đại diện cho toàn bộ sản phẩm.</p>}
    {data.aspects.length?<div className="ai-aspects">{data.aspects.map(a=><div className="ai-aspect" key={a.aspect}><div className="ai-aspect-label"><strong>{labels[a.aspect]||a.aspect}</strong><span>{a.mentioned} lượt đề cập</span></div><div className="ai-sentiment-bar" aria-label={`${a.positive} tích cực, ${a.neutral} trung tính, ${a.negative} tiêu cực`}><span className="positive" style={{width:`${a.positive/a.mentioned*100}%`}}/><span className="neutral" style={{width:`${a.neutral/a.mentioned*100}%`}}/><span className="negative" style={{width:`${a.negative/a.mentioned*100}%`}}/></div><p className="ai-counts">{a.positive} tích cực · {a.neutral} trung tính · {a.negative} tiêu cực</p></div>)}</div>:<p>Model chưa nhận diện khía cạnh được đề cập.</p>}
    <p className="ai-footnote">Tổng hợp bằng thống kê nhãn BamiBERT dự đoán từ nội dung review; không suy ra từ số sao. Mỗi review có thể đề cập nhiều khía cạnh. Đây không phải kết luận về chất lượng sản phẩm hay đánh giá giả.{data.truncated>0?` Có ${data.truncated} review bị cắt theo giới hạn token.`:''}</p>
    <small className="ai-version">Phiên bản model: {data.modelVersion} · Cập nhật {new Date(data.updatedAt).toLocaleString('vi-VN')}</small>
   </>:data.connection.ready&&<p>Chưa có kết quả AI. Review mới được xử lý nền và cập nhật tự động.</p>}
  </>}
 </section>;
}
