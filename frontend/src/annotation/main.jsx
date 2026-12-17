import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ASPECTS,OPTIONS,blank,complete,needsReview,choose,fillEmpty,validateImport,exportData,exportCSV,mergeAIDraft,migrateRevision} from './model.mjs';
import './style.css';
import {annotationBatch} from './datasets.mjs';
import {annotationStorage} from './storage.mjs';

const GROUPS={moisturizer:'Kem dưỡng',serum:'Serum',sunscreen:'Chống nắng'};
const BATCH=annotationBatch(window.location.search);
const DATA_URL=BATCH.data;
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function App(){
 const [dataset,setDataset]=useState(null),[annotations,setAnnotations]=useState({}),[index,setIndex]=useState(0),[active,setActive]=useState(0),[filter,setFilter]=useState('all'),[name,setName]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[saved,setSaved]=useState(''),[help,setHelp]=useState(false);
 const history=useRef([]),importRef=useRef(null);
 useEffect(()=>{let alive=true;fetch(DATA_URL).then(r=>{if(!r.ok) throw Error('Không đọc được bộ review.');return r.json();}).then(async data=>{
  if(!alive)return;
  let records={},initialIndex=0,reviewer='',hasStored=false,migrationMessage='';
  try{const stored=JSON.parse(await annotationStorage.read('may-annotations:'+data.dataset_id)||'null');if(stored){hasStored=true;records=validateImport(stored,data);initialIndex=Math.max(0,Math.min(data.records.length-1,stored.cursor??0));reviewer=typeof stored.reviewer==='string'?stored.reviewer:'';}}catch{setError('Không đọc được bản lưu cũ. Dữ liệu lưu chưa bị ghi đè; hãy tải lại trang hoặc khôi phục JSON.');return;}
  if(!hasStored&&BATCH.previous){
   try{
    let previousText=null,previousConfig=BATCH.previous;
    for(const candidate of [BATCH.previous,...(BATCH.previousAlternatives??[])]){
     const text=await annotationStorage.read('may-annotations:'+candidate.dataset_id);
     if(text){previousText=text;previousConfig=candidate;break;}
    }
    if(previousText){
     const responses=await Promise.all([fetch(previousConfig.data),fetch(previousConfig.draft)]);
     if(responses.some(r=>!r.ok))throw Error('Không đọc được dữ liệu phiên bản cũ.');
     const [previousDataset,previousDraft]=await Promise.all(responses.map(r=>r.json()));
     if(!alive)return;
     const previousPayload=JSON.parse(previousText);
     const migrated=migrateRevision(previousPayload,previousDataset,previousDraft,data);
     const backupKey='may-annotations:before-validation-v2:'+previousConfig.dataset_id;
     await annotationStorage.backupOnce(backupKey,previousText);
     records=migrated.annotations;
     reviewer=typeof previousPayload.reviewer==='string'?previousPayload.reviewer:'';
     migrationMessage=`Đã chuyển ${migrated.preserved} câu bạn chỉnh sang bản mới. Bản cũ giữ nguyên để tra lại${migrated.retired?`, gồm ${migrated.retired} câu đã thay`:''}. `;
    }
   }catch(e){setError('Chưa chuyển được bản lưu cũ: '+e.message+' Bản cũ chưa bị ghi đè.');return;}
  }
  try{
   const response=BATCH.draft?await fetch(BATCH.draft):null;
   if(response?.ok){
    const merged=mergeAIDraft(records,await response.json(),data);
    if(!alive)return;
    if(merged.added){
     const backupKey='may-annotations:before-ai-draft:'+data.dataset_id;
     await annotationStorage.backupOnce(backupKey,JSON.stringify({...exportData(data,records),cursor:initialIndex,reviewer}));
     records=merged.annotations;
     setMessage(`${migrationMessage}Đã nạp ${merged.added} bản nháp AI vào câu trống. Nhãn/ghi chú bạn đã điền được giữ nguyên. Hãy xem và xác nhận từng câu.`);
    }
   }
  }catch(e){if(alive)setMessage('Chưa nạp được nháp AI: '+e.message+'. Bản lưu của bạn vẫn được giữ nguyên.');}
  if(!alive)return;
  setAnnotations(records);setIndex(initialIndex);setName(reviewer);setDataset(data);
 }).catch(e=>setError(e.message));return()=>{alive=false;};},[]);
 useEffect(()=>{
  if(!dataset)return;
  let alive=true;
  const payload={...exportData(dataset,annotations),cursor:index,reviewer:name};
  setSaved('Đang lưu…');
  annotationStorage.write('may-annotations:'+dataset.dataset_id,JSON.stringify(payload))
   .then(()=>{if(alive)setSaved('Đã lưu trên trình duyệt');})
   .catch(()=>{if(alive)setSaved('Chưa lưu được — hãy xuất JSON');});
  return()=>{alive=false;};
 },[dataset,annotations,index,name]);
 const record=dataset?.records[index],current=annotations[record?.pilot_id]??blank();
 function update(next){if(!record)return;history.current.push({id:record.pilot_id,before:annotations[record.pilot_id],index,active});if(history.current.length>50)history.current.shift();setAnnotations(old=>({...old,[record.pilot_id]:{...next,updated_at:new Date().toISOString()}}));setMessage('');}
 function pick(value,aspectIndex=active){update(choose(current,ASPECTS[aspectIndex][0],value));setActive(Math.min(7,aspectIndex+1));}
 function fill(){update(fillEmpty(current));setMessage('Đã điền các mục còn trống là Không đề cập. Bạn vẫn có thể sửa.');}
 function undo(){const entry=history.current.pop();if(!entry){setMessage('Chưa có thao tác để hoàn tác.');return;}setAnnotations(old=>{const next={...old};if(entry.before)next[entry.id]=entry.before;else delete next[entry.id];return next;});setIndex(entry.index);setActive(entry.active);setMessage('Đã hoàn tác.');}
 function navigate(next){setIndex(Math.max(0,Math.min((dataset?.records.length??1)-1,next)));setActive(0);setMessage('');}
 function finish(){if(!complete(current)){setActive(ASPECTS.findIndex(([key])=>!current.labels[key]));setMessage('Còn mục chưa chọn. Bấm F sau khi đã đọc để điền các mục còn lại là Không đề cập.');return;}if(!name.trim()){setMessage('Nhập tên người gán ở phía trên trước khi xác nhận.');return;}update({...current,reviewed:true,reviewer:name.trim()});if(index<dataset.records.length-1)navigate(index+1);else setMessage('Đã đến review cuối. Hãy xuất JSON để sao lưu kết quả.');}
 useEffect(()=>{function keydown(e){const tag=e.target?.tagName;if(['INPUT','TEXTAREA','SELECT'].includes(tag)||e.isComposing||!dataset||help)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const option=OPTIONS.find(([, ,key])=>key===e.key);if(option){e.preventDefault();pick(option[0]);}
  else if(e.key.toLowerCase()==='f'){e.preventDefault();fill();}
  else if(e.key==='ArrowDown'){e.preventDefault();setActive(n=>Math.min(7,n+1));}
  else if(e.key==='ArrowUp'){e.preventDefault();setActive(n=>Math.max(0,n-1));}
  else if(e.key==='Enter'){e.preventDefault();finish();}
  else if(e.key==='ArrowRight'){e.preventDefault();navigate(index+1);}
  else if(e.key==='ArrowLeft'){e.preventDefault();navigate(index-1);}
 }window.addEventListener('keydown',keydown);return()=>window.removeEventListener('keydown',keydown);});
 async function importFile(event){const file=event.target.files?.[0];event.target.value='';if(!file)return;try{if(file.size>5_000_000)throw Error('File quá lớn. Chọn JSON đã xuất từ công cụ này.');const next=validateImport(JSON.parse(await file.text()),dataset);if(Object.keys(annotations).length&&!window.confirm('Thay bản lưu trên trình duyệt bằng file JSON này? Hãy xuất JSON hiện tại nếu cần giữ lại.'))return;setAnnotations(next);history.current=[];setMessage('Đã khôi phục từ JSON.');}catch(e){setMessage('Không nhập được: '+e.message);}}
 if(!dataset)return <main className="annotation-loading"><h1>Gán nhãn skincare</h1><p role="status">{error||`Đang mở ${BATCH.count} review…`}</p></main>;
 const done=dataset.records.filter(r=>annotations[r.pilot_id]?.reviewed).length;
 const uncertain=dataset.records.filter(r=>needsReview(annotations[r.pilot_id])).length;
 const draftCount=dataset.records.filter(r=>annotations[r.pilot_id]?.label_origin==='ai_draft'&&!annotations[r.pilot_id]?.reviewed).length;
 const currentAI=['ai_draft','ai_assisted_human_reviewed'].includes(current.label_origin);
 const visible=dataset.records.map((r,i)=>({r,i})).filter(({r})=>filter==='all'||(filter==='pending'&&!annotations[r.pilot_id]?.reviewed)||(filter==='uncertain'&&needsReview(annotations[r.pilot_id]))||(filter==='qc'&&annotations[r.pilot_id]?.notes?.includes('[QC nội dung]'))||(filter==='ai'&&annotations[r.pilot_id]?.label_origin==='ai_draft'&&!annotations[r.pilot_id]?.reviewed));
 return <div className="annotation-app">
  <header className="annotation-top"><div className="annotation-brand"><span className="brand-dot" aria-hidden="true"/><div><h1>Gán nhãn skincare</h1><span>Đọc một câu. Chọn bằng phím.</span></div></div><div className="annotation-tools"><label>Người gán<input aria-label="Tên người gán" value={name} onChange={e=>setName(e.target.value)} placeholder="Nhập tên của bạn" maxLength={80}/></label><button onClick={()=>setHelp(true)}>Hướng dẫn</button><button onClick={()=>importRef.current.click()}>Nhập JSON</button><button className="export" onClick={()=>download(JSON.stringify(exportData(dataset,annotations),null,2),'skincare-annotations.json','application/json')}>Xuất JSON</button><button onClick={()=>download(exportCSV(dataset,annotations),'skincare-annotations.csv','text/csv;charset=utf-8')}>Xuất CSV</button><input hidden ref={importRef} type="file" accept=".json,application/json" onChange={importFile}/></div></header>
  <nav className="annotation-batches" aria-label="Chọn đợt gán nhãn"><a href="/annotate.html" aria-current={BATCH.id==='1'?'page':undefined}>Pilot · 300 review gốc</a><a href="/annotate.html?batch=2" aria-current={BATCH.id==='2'?'page':undefined}>Đợt 2 · 500 review mới</a><a href="/annotate.html?batch=train5000-1" aria-current={BATCH.id.startsWith('train5000-')?'page':undefined}>Train 5.000 · bổ sung</a>{BATCH.id.startsWith('train5000-')&&<label>Lô bổ sung <select aria-label="Lô bổ sung train skincare" value={BATCH.id} onChange={e=>{window.location.href=`/annotate.html?batch=${e.target.value}`;}}>{Array.from({length:9},(_,i)=><option key={i} value={`train5000-${i+1}`}>Lô {i+1} · {i===8?220:500} câu</option>)}</select></label>}<a href="/annotate.html?batch=skincare15000-1" aria-current={BATCH.id.startsWith('skincare15000-')?'page':undefined}>Skincare · 15.000 mới</a>{BATCH.id.startsWith('skincare15000-')&&<label>Lô 15k <select aria-label="Lô skincare 15000" value={BATCH.id} onChange={e=>{window.location.href=`/annotate.html?batch=${e.target.value}`;}}>{Array.from({length:30},(_,i)=><option key={i} value={`skincare15000-${i+1}`}>Lô {i+1} · 500 câu</option>)}</select></label>}<a href="/annotate.html?batch=validation" aria-current={BATCH.id==='validation'?'page':undefined}>Validation · 750 review</a><a href="/annotate.html?batch=manual5000check" aria-current={BATCH.id==='manual5000check'?'page':undefined}>Rà nhãn thủ công · mẫu 100</a>{(BATCH.id.startsWith('train5000-')||BATCH.id.startsWith('skincare15000-'))&&(BATCH.previous?.href||BATCH.archived)&&<a href={BATCH.archived?BATCH.currentHref:BATCH.previous.href}>{BATCH.archived?'Về bản v2':'Xem bản trước'}</a>}{BATCH.originalHref&&<a href={BATCH.originalHref}>Bản gốc r4</a>}<span>{BATCH.archived?'Bản cũ lưu để đối chiếu · công việc cũ vẫn giữ nguyên':dataset.revision_summary??(BATCH.id.startsWith('train5000-')?'4.220 câu có nháp tự động · chưa duyệt · mục tiêu train 5.000':BATCH.id==='validation'?'Nháp cần rà · chưa phải nhãn chuẩn · test giữ riêng':BATCH.id==='2'?'Có nháp AI để dò lại · giữ nguyên câu bạn đã điền':BATCH.id==='manual5000check'?'100 câu kiểm tra nhãn đề xuất từ lượt đọc thủ công · chưa xác nhận, chưa dùng train':'12 câu loại được quản lý trong bộ dữ liệu QC')}</span></nav>
  <nav className="annotation-batches" aria-label="Lô mới hướng tới 35.000"><a href="/annotate.html?batch=skincare35000-1" aria-current={BATCH.id.startsWith('skincare35000-')?'page':undefined}>Skincare · 15.216 bổ sung</a>{BATCH.id.startsWith('skincare35000-')&&<label>Chọn lô <select aria-label="Lô skincare bổ sung 35000" value={BATCH.id} onChange={e=>{window.location.href=`/annotate.html?batch=${e.target.value}`;}}>{Array.from({length:31},(_,i)=><option key={i} value={`skincare35000-${i+1}`}>Lô {i+1} · {i===30?216:500} câu</option>)}</select></label>}<a href="/annotate.html?batch=skincare35delta-final100" aria-current={BATCH.id==='skincare35delta-final100'?'page':undefined}>Delta 10.650 · mẫu 100</a></nav>
  <nav className="annotation-batches" aria-label="Lô mới hướng tới 50.000"><a href="/annotate.html?batch=skincare50delta-1" aria-current={BATCH.id.startsWith('skincare50delta-')?'page':undefined}>Skincare · 50.000 bổ sung (15k mới)</a>{BATCH.id.startsWith('skincare50delta-')&&<label>Chọn lô <select aria-label="Lô skincare bổ sung 50000" value={BATCH.id} onChange={e=>{window.location.href=`/annotate.html?batch=${e.target.value}`;}}>{Array.from({length:30},(_,i)=><option key={i} value={`skincare50delta-${i+1}`}>Lô {i+1} · 500 câu</option>)}</select></label>}</nav>
  <div className="annotation-progress"><strong>{done}<span> / {dataset.records.length} đã xác nhận</span></strong><progress max={dataset.records.length} value={done}/><span>{uncertain} câu cần phân xử</span><span className="draft-count">{draftCount} nháp AI chưa duyệt</span><small aria-live="polite">{saved}</small></div>
  <div className="compact-queue"><label>Lọc review<select aria-label="Lọc review" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="pending">Chưa xác nhận</option><option value="uncertain">Cần phân xử</option><option value="qc">Kiểm tra nội dung</option><option value="ai">Nháp AI</option></select></label><span>{visible.length} câu</span><button disabled={!visible.length} onClick={()=>{const next=visible.find(v=>v.i>index)??visible[0];if(next)navigate(next.i);}}>Mở câu tiếp trong bộ lọc</button></div>
  <main className="annotation-workspace">
   <aside className="annotation-queue"><label htmlFor="queue-filter">Danh sách review</label><select id="queue-filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="pending">Chưa xác nhận</option><option value="uncertain">Cần phân xử</option><option value="qc">Kiểm tra nội dung</option><option value="ai">Nháp AI</option></select><div className="queue-grid">{visible.map(({r,i})=><button key={r.pilot_id} className={[i===index?'current':'',annotations[r.pilot_id]?.reviewed?'done':'',annotations[r.pilot_id]?.label_origin==='ai_draft'&&!annotations[r.pilot_id]?.reviewed?'ai-draft':'',needsReview(annotations[r.pilot_id])?'uncertain':''].join(' ')} aria-label={`Mở review ${i+1}`} aria-current={i===index?'true':undefined} onClick={()=>navigate(i)}>{i+1}</button>)}</div><p>Chỉ lưu trên trình duyệt này. Xuất JSON để sao lưu hoặc chuyển máy.</p></aside>
   <section className="annotation-reading"><div className="reading-meta"><span>{GROUPS[record.group]}</span><span>{record.pilot_id}</span></div><h2>{record.product_name}</h2><blockquote>{record.content}</blockquote><details><summary>Ghi chú & bằng chứng</summary><label>Bằng chứng<textarea value={current.evidence} onChange={e=>update({...current,evidence:e.target.value,reviewed:false})} placeholder="Chép đoạn hỗ trợ nhãn nếu cần…"/></label><label>Ghi chú<textarea value={current.notes} onChange={e=>update({...current,notes:e.target.value,reviewed:false})} placeholder="Ca mơ hồ, chưa dùng, ngoài phạm vi…"/></label></details><p className="reading-hint">Chỉ gán theo nội dung. “Sản phẩm tốt” chưa đủ để suy hiệu quả hoặc hợp da.</p></section>
   <section className="annotation-labels" aria-label="Chọn nhãn cho 8 khía cạnh"><div className="labels-title"><div><h2>8 khía cạnh</h2><span>Phím ↑ ↓ đổi mục. Chọn nhãn sẽ tự xuống mục tiếp.</span></div><button className="undo" onClick={undo} title="Ctrl Z">Hoàn tác</button></div>
    {currentAI&&<div className="ai-draft-notice"><strong>{current.reviewed?'Đã duyệt từ nháp AI':'AI nháp — chưa duyệt'}</strong><span>Kiểm tra nhãn và ghi chú trước khi bấm Enter xác nhận.</span></div>}
    {current.notes?.includes('[QC nội dung]')&&<div className="ai-draft-notice" role="status"><strong>Cần kiểm tra nội dung trước khi giữ câu</strong><span>{current.notes.replace('[AI nháp — chưa duyệt] ','').replace('[QC nội dung] ','')}</span></div>}
    <div className="labels-legend"><span>Phím tắt</span>{OPTIONS.map(([value,label,key])=><span key={value}><kbd>{key}</kbd>{label}</span>)}</div>
    <div className="aspect-list">{ASPECTS.map(([key,title,hint],i)=><div key={key} className={'aspect-row '+(i===active?'active':'')} onClick={()=>setActive(i)}><button className="aspect-name" onClick={()=>setActive(i)} title={hint}><span>{i+1}</span><strong>{title}</strong><small>{hint}</small></button><div role="group" aria-label={title} className="aspect-options">{OPTIONS.map(([value,label])=><button key={value} className={value+(current.labels[key]===value?' selected':'')} aria-pressed={current.labels[key]===value} aria-label={`${title}: ${label}`} onClick={e=>{e.stopPropagation();pick(value,i);}}>{label}</button>)}</div></div>)}</div>
    <div className="annotation-actions"><button className="fill" onClick={fill}>Các mục còn trống: Không đề cập <kbd>F</kbd></button><div className="navigation"><button disabled={index===0} onClick={()=>navigate(index-1)}>Câu trước</button><button onClick={()=>navigate(index+1)} disabled={index===dataset.records.length-1}>Bỏ qua</button><button className="finish" onClick={finish}>Lưu & câu tiếp <kbd>Enter</kbd></button></div><p role="status" aria-live="polite">{message||'Tự lưu từng thay đổi. “Lưu & câu tiếp” xác nhận bạn đã đọc review.'}</p></div>
   </section>
  </main>
  {help&&<div className="annotation-modal" onClick={()=>setHelp(false)}><section role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={e=>e.stopPropagation()}><button className="close-help" autoFocus onClick={()=>setHelp(false)}>Đóng</button><h2 id="help-title">Gán nhanh bằng bàn phím</h2><ol><li>Đọc review. Bấm vào khía cạnh có nhận xét hoặc dùng ↑ ↓.</li><li><kbd>0</kbd> không đề cập; <kbd>1</kbd> tiêu cực; <kbd>2</kbd> trung lập; <kbd>3</kbd> tích cực; <kbd>4</kbd> cần phân xử.</li><li>Bấm <kbd>F</kbd> để điền mục còn trống là Không đề cập, sau khi đã đọc cả câu. Nhãn đã chọn được giữ nguyên.</li><li>Bấm <kbd>Enter</kbd> để xác nhận và sang câu tiếp; <kbd>Ctrl Z</kbd> hoàn tác.</li></ol><p>Trung lập là có đề cập nhưng không rõ thái độ. Ô trống là chưa gán. Review thiếu quà tặng hoặc nghi chính hãng có thể nằm ngoài 8 khía cạnh: ghi chú, đừng ép thành đóng gói/giao hàng.</p><p>Dữ liệu được lưu cục bộ, không gửi cho AI hay backend. Xuất JSON để giữ bản sao; CSV mở bằng UTF-8 trong Excel. Kết quả gán cá nhân chưa phải bộ gold đã phân xử độc lập.</p></section></div>}
 </div>;
}
createRoot(document.getElementById('root')).render(<App/>);
