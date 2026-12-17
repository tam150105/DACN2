import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Papa from 'papaparse';
import './style.css';

const ASPECTS = {fabric:'Chất vải',fashion_style:'Kiểu dáng',fashion_design:'Thiết kế',size_fit:'Size / form',price:'Giá',service_combined:'Dịch vụ shop',general_product:'Đánh giá chung',lipstick_colour:'Màu son',lipstick_texture:'Chất son',smell:'Mùi',staying_power:'Độ bám',shipping:'Giao hàng',packing:'Đóng gói'};
const LABELS = {not_mentioned:'Không đề cập',negative:'Tiêu cực',neutral:'Trung lập',positive:'Tích cực'};
const EXAMPLES = {fashion:'Chất vải mềm, mặc mát nhưng size M hơi chật. Shop tư vấn nhiệt tình, giá hợp lý.',beauty:'Màu son lên đẹp, chất son hơi khô và nhanh trôi. Shop đóng gói cẩn thận.'};
const industryName = x => x==='fashion'?'Thời trang':'Son môi';
function Icon({name,...props}) {
 const paths = {spark:'m12 3 2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6Z',arrow:'M5 12h14m-6-6 6 6-6 6',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',file:'M14 2H5v20h14V7ZM14 2v5h5M8 12h8m-8 4h8',check:'m5 12 4 4L19 6',refresh:'M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1'};
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]||paths.spark}/></svg>;
}
async function api(path,body){
 const res=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 let data; try{data=await res.json();}catch{throw Error('Không nhận được dữ liệu từ API. Kiểm tra FastAPI đang chạy.');}
 if(!res.ok) throw Error(typeof data.detail==='string'?data.detail:`Yêu cầu không hợp lệ (${res.status}). Mỗi review tối đa 5.000 ký tự.`);
 return data;
}
function download(name,text,type){const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
// Avoid spreadsheet formula execution in human-entered review/note fields.
function safeCell(value){const text=String(value??'');return /^[\s]*[=+@-]/.test(text)?`'${text}`:text;}

function App(){
 const [health,setHealth]=useState(null),[healthError,setHealthError]=useState('');
 const [industry,setIndustry]=useState('fashion'),[text,setText]=useState(''),[mode,setMode]=useState('single');
 const [batch,setBatch]=useState([]),[filename,setFilename]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [results,setResults]=useState([]),[active,setActive]=useState(0),[showAbsent,setShowAbsent]=useState(false),[filter,setFilter]=useState('all');
 const [feedback,setFeedback]=useState({}),[notes,setNotes]=useState({}),[notice,setNotice]=useState('');
 const [confirmReplace,setConfirmReplace]=useState(false);
 async function checkHealth(){try{setHealth(await api('/api/health'));setHealthError('');}catch(e){setHealth(null);setHealthError(e.message);}}
 useEffect(()=>{checkHealth();},[]);
 const reviewedCount=Object.values(feedback).filter(x=>x!=='').length;
 const current=results[active];
 async function analyze(force=false){
  if(results.length && reviewedCount && !force){setConfirmReplace(true);return;}
  setConfirmReplace(false);setError('');setNotice('');
  const reviews=mode==='single'?[{text:text.trim(),industry}]:batch;
  if(!reviews.length||reviews.some(r=>!r.text.trim())){setError('Nhập review hoặc chọn file CSV có dữ liệu trước khi phân tích.');return;}
  setBusy(true);
  try{const response=await api('/api/analyze',{reviews});setResults(response.results);setActive(0);setFeedback({});setNotes({});setFilter('all');}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function importCSV(event){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  setError('');setBatch([]);setFilename('');
  if(file.size>2*1024*1024){setError('File tối đa 2 MB; mỗi lượt tối đa 100 review.');return;}
  try{
   const parsed=Papa.parse(await file.text(),{header:true,skipEmptyLines:'greedy',transformHeader:h=>h.replace(/^\uFEFF/,'').trim()});
   if(parsed.errors.length)throw Error('CSV sai cấu trúc. Dùng file mẫu và đặt nội dung có dấu phẩy trong dấu ngoặc kép.');
   if(!parsed.meta.fields.includes('text'))throw Error('CSV cần cột text. Cột industry là tùy chọn.');
   if(!parsed.data.length||parsed.data.length>100)throw Error('Mỗi lượt cần từ 1 đến 100 review.');
   const rows=parsed.data.map((r,i)=>{const v={text:r.text?.trim()||'',industry:r.industry?.trim()||industry};if(!v.text||v.text.length>5000||!['fashion','beauty'].includes(v.industry))throw Error(`Dòng ${i+2}: nội dung phải có 1–5.000 ký tự; industry là fashion hoặc beauty.`);return v;});
   setBatch(rows);setFilename(file.name);
  }catch(e){setError(e.message);}
 }
 function exportFeedback(format){
  const createdAt=new Date().toISOString();
  const records=results.flatMap((r,i)=>r.predictions.filter(p=>feedback[`${i}:${p.aspect}`]).map(p=>({
   review_index:i+1,text:r.text,industry:r.industry,aspect:p.aspect,predicted_label:p.sentiment,
   human_label:feedback[`${i}:${p.aspect}`],changed:feedback[`${i}:${p.aspect}`]!==p.sentiment,
   model_id:r.model.id,checkpoint:r.model.checkpoint,model_probability_uncalibrated:p.model_probability_uncalibrated,
   truncated:r.truncated,token_count:r.token_count,note:notes[i]||'',annotation_status:'single_reviewer_needs_adjudication',created_at:createdAt,
  })));
  if(!records.length){setNotice('Chọn “Đúng” hoặc sửa nhãn ít nhất một khía cạnh trước khi xuất.');return;}
  if(format==='json')download('review_feedback.json',JSON.stringify({schema_version:1,purpose:'manual_review_feedback_not_gold',records},null,2),'application/json;charset=utf-8');
  else download('review_feedback.csv',Papa.unparse(records.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,safeCell(v)])))),'text/csv;charset=utf-8');
  setNotice(`Đã xuất ${records.length} nhãn được bạn xác nhận. Các nhãn chưa kiểm tra không được đưa vào file.`);
 }
 const visibleResults=results.map((r,i)=>({r,i})).filter(({r})=>filter==='all'||r.predictions.some(p=>p.sentiment===filter));
 const mentioned=current?.predictions.filter(p=>p.sentiment!=='not_mentioned')||[];
 const shown=current?.predictions.filter(p=>showAbsent||p.sentiment!=='not_mentioned')||[];
 return <div className="app">
  <header className="topbar"><a className="brand" href="/" aria-label="Review Lab trang chủ"><span className="brand-mark"><Icon name="spark"/></span>Review <b>Lab</b></a><span className="project">DACN2 <span>/</span> Không gian thử nghiệm</span><div className={`connection ${health?.ready?'ready':''}`}><span className="dot"/>{health?.ready?'Model sẵn sàng':health?'Chưa kết nối model':'Đang kiểm tra API'}</div></header>
  <main>
   <section className="intro"><div><h1>Đọc review.<br/>Hiểu từng khía cạnh.</h1><p>Thử đánh giá thời trang và son môi, xem khách khen chê điều gì rồi kiểm tra lại kết quả.</p></div><div className="model-stamp"><Icon name="spark"/><strong>BamiBERT ABSA</strong><span>13 khía cạnh · 4 nhãn</span><small>{health?.model?`${health.model.max_length} token · ${health.model.device}`:'Dự đoán từ checkpoint của bạn'}</small></div></section>
   {(!health?.ready||healthError)&&<div className="setup-banner" role="status"><div><strong>{healthError?'Chưa kết nối được API':health?.message||'Đang kiểm tra kết nối…'}</strong><p>Đặt model đã giải nén vào <code>models/bamibert</code>, sau đó khởi động lại FastAPI. Bạn vẫn có thể nhập review và chuẩn bị CSV.</p></div><button className="quiet" onClick={checkHealth}><Icon name="refresh"/>Kiểm tra lại</button></div>}
   <div className="workspace">
    <section className="input-panel" aria-labelledby="input-title"><div className="section-head"><h2 id="input-title">Review cần phân tích</h2><span className="step">Đầu vào</span></div>
     <div className="tabs" role="group" aria-label="Cách nhập dữ liệu"><button className={mode==='single'?'selected':''} onClick={()=>setMode('single')}>Nhập review</button><button className={mode==='csv'?'selected':''} onClick={()=>setMode('csv')}>Nạp CSV</button></div>
     <label className="field-label" htmlFor="industry">Ngành sản phẩm</label><select id="industry" value={industry} onChange={e=>setIndustry(e.target.value)}><option value="fashion">Thời trang</option><option value="beauty">Làm đẹp · Son môi</option></select>
     {mode==='single'?<><div className="textarea-label"><label className="field-label" htmlFor="review">Nội dung đánh giá</label><button className="text-button" onClick={()=>setText(EXAMPLES[industry])}>Dùng câu mẫu</button></div><textarea id="review" maxLength={5000} value={text} onChange={e=>setText(e.target.value)} placeholder="Ví dụ: Vải mềm nhưng size hơi nhỏ, giao hàng nhanh…"/><div className="input-meta"><span>Giữ nguyên cách viết của khách</span><span>{text.length.toLocaleString('vi-VN')} / 5.000</span></div></>:<>
      <label className="upload"><Icon name="file"/><strong>{filename||'Chọn file review CSV'}</strong><span>{batch.length?`${batch.length} review đã sẵn sàng`:'Tối đa 100 review · 2 MB'}</span><input type="file" accept=".csv,text/csv" onChange={importCSV}/></label>
      <p className="helper">Cần cột <code>text</code>. Cột <code>industry</code> nhận <code>fashion</code> hoặc <code>beauty</code>; để trống sẽ dùng ngành đang chọn lúc nạp file.</p>
      <button className="text-button" onClick={()=>download('review_template.csv',Papa.unparse([{text:EXAMPLES.fashion,industry:'fashion'},{text:EXAMPLES.beauty,industry:'beauty'}]),'text/csv;charset=utf-8')}>Tải CSV mẫu</button>
      {!!batch.length&&<div className="csv-preview">{batch.slice(0,3).map((r,i)=><p key={i}><span>{industryName(r.industry)}</span>{r.text}</p>)}{batch.length>3&&<small>Và {batch.length-3} review khác</small>}</div>}
     </>}
     <button className="primary analyze" disabled={busy||!health?.ready||(mode==='single'?!text.trim():!batch.length)} onClick={()=>analyze()}>{busy?<><span className="spinner"/>Đang phân tích…</>:<>Phân tích {mode==='csv'&&batch.length?`${batch.length} review`:'review'}<Icon name="arrow"/></>}</button>
     {confirmReplace&&<div className="replace-warning" role="alert"><p>Lượt mới sẽ thay kết quả và phản hồi hiện tại. Hãy xuất phản hồi nếu cần giữ lại.</p><button className="quiet" onClick={()=>setConfirmReplace(false)}>Giữ kết quả</button><button className="quiet" onClick={()=>analyze(true)}>Phân tích lượt mới</button></div>}
     {error&&<p className="error" role="alert">{error}</p>}
     <div className="scope-note"><strong>Phạm vi thử nghiệm</strong><p>Phân tích khía cạnh và cảm xúc. Làm đẹp hiện giới hạn ở son môi. Chưa phát hiện spam hoặc đánh giá giả.</p></div>
    </section>
    <section className="results-panel" aria-labelledby="results-title"><div className="section-head"><h2 id="results-title">Kết quả phân tích</h2>{results.length>0&&<span className="step">{active+1} / {results.length} review</span>}</div>
     {!current?<div className="empty"><div className="review-illustration"><span>Chất vải mềm</span><span>Size hơi chật</span><span>Giá hợp lý</span></div><h3>Mỗi review có nhiều điều để nói</h3><p>Nhập đánh giá rồi chọn “Phân tích review”. Các khía cạnh và cảm xúc sẽ xuất hiện tại đây.</p></div>:<>
      {results.length>1&&<div className="batch-navigation"><label htmlFor="filter">Lọc review</label><select id="filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả ({results.length})</option>{Object.entries(LABELS).filter(([v])=>v!=='not_mentioned').map(([v,l])=><option key={v} value={v}>Có khía cạnh {l.toLowerCase()}</option>)}</select><div className="review-buttons">{visibleResults.map(({i})=><button key={i} className={active===i?'active':''} onClick={()=>setActive(i)} aria-label={`Xem review ${i+1}`} aria-pressed={active===i}>{i+1}</button>)}</div>{!visibleResults.length&&<p>Không có review khớp bộ lọc.</p>}</div>}
      <div className="result-meta"><span>{industryName(current.industry)}</span><span>{current.token_count} token · {current.elapsed_ms} ms</span></div>
      <blockquote>{current.text}</blockquote>
      {current.truncated&&<p className="truncation" role="status">Review vượt {current.model.max_length} token. Model chỉ phân tích phần đầu; kiểm tra kỹ nội dung bị bỏ qua.</p>}
      <div className="aspect-head"><strong>{mentioned.length} khía cạnh được nhắc đến</strong><label><input type="checkbox" checked={showAbsent} onChange={e=>setShowAbsent(e.target.checked)}/>Hiện cả “Không đề cập”</label></div>
      <div className="aspect-list">{shown.map(p=>{const key=`${active}:${p.aspect}`;const corrected=feedback[key]||'';return <article className="aspect-row" key={p.aspect}><div className="aspect-name"><span className={`sentiment-dot ${p.sentiment}`}/><strong>{ASPECTS[p.aspect]||p.aspect}</strong><span className={`sentiment ${p.sentiment}`}>{LABELS[p.sentiment]}</span></div><div className="probability"><div className="probability-track"><span style={{width:`${p.model_probability_uncalibrated*100}%`}}/></div><span>{(p.model_probability_uncalibrated*100).toFixed(1)}%</span></div><div className="correction"><button className={corrected===p.sentiment?'correct checked':'correct'} onClick={()=>setFeedback(f=>({...f,[key]:f[key]===p.sentiment?'':p.sentiment}))}><Icon name="check"/>Đúng</button><select aria-label={`Nhãn bạn kiểm tra cho ${ASPECTS[p.aspect]}`} value={corrected} onChange={e=>setFeedback(f=>({...f,[key]:e.target.value}))}><option value="">Chưa kiểm tra</option>{Object.entries(LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{corrected&&<span className="checked-label">{corrected===p.sentiment?'Đã xác nhận':'Đã sửa nhãn'}</span>}</div></article>;})}</div>
      {!shown.length&&<p className="helper">Model chưa nhận diện khía cạnh nào được nhắc đến. Bật “Hiện cả Không đề cập” để kiểm tra và sửa nhãn.</p>}
      <p className="probability-note">Thanh phần trăm là xác suất đầu ra chưa hiệu chuẩn, không phải tỷ lệ model chắc chắn đúng.</p>
      <label className="field-label" htmlFor="note">Ghi chú khi kiểm tra</label><textarea className="note" id="note" value={notes[active]||''} maxLength={2000} onChange={e=>setNotes(n=>({...n,[active]:e.target.value}))} placeholder="Ví dụ: Có nhắc giá rẻ nhưng model bỏ sót…"/>
     </>}
    </section>
   </div>
   <section className="feedback-bar"><div><strong>{reviewedCount?`${reviewedCount} nhãn đã được kiểm tra`:'Lưu lại những gì bạn kiểm tra'}</strong><p>Chỉ xuất nhãn bạn đã xác nhận hoặc sửa. Phản hồi cần rà soát thêm trước khi dùng làm dữ liệu chuẩn.</p></div><div className="export-buttons"><button className="quiet" disabled={!reviewedCount} onClick={()=>exportFeedback('csv')}><Icon name="download"/>CSV</button><button className="primary" disabled={!reviewedCount} onClick={()=>exportFeedback('json')}><Icon name="download"/>Xuất phản hồi JSON</button></div></section>
   {notice&&<p className="notice" role="status">{notice}</p>}
   <footer><span>Review Lab · Đồ án Chuyên ngành 2</span><span>Phản hồi chỉ giữ trong phiên trang này cho đến khi bạn tải xuống.</span></footer>
  </main>
 </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
