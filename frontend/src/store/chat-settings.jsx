import React,{useEffect,useState} from 'react';
import {authRequest} from './auth';
import './chat-settings.css';
import {ChatPanel} from './chatbot';

export function ChatSettings(){
 const [data,setData]=useState(null),[provider,setProvider]=useState(''),[model,setModel]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{const c=new AbortController();setError('');authRequest('/api/seller/chatbot-settings',undefined,c.signal).then(value=>{setData(value);setProvider(value.provider);setModel(value.model);}).catch(e=>{if(e.name!=='AbortError')setError(e.message);});return()=>c.abort();},[reload]);
 const selected=data?.providers.find(p=>p.id===provider);
 const changed=data&&(provider!==data.provider||model!==data.model);
 async function save(e){e.preventDefault();setSaving(true);setError('');setNotice('');try{const value=await authRequest('/api/seller/chatbot-settings',{provider,model});setData(value);setNotice('Đã lưu nhà cung cấp và model cho shop.');}catch(e){setError(e.message);}finally{setSaving(false);}}
 return <section className="chat-settings" id="chatbot-settings" aria-labelledby="chat-settings-title">
  <div className="chat-settings-heading"><div><h2 id="chat-settings-title">Cài đặt chatbot AI</h2><p>Chọn dịch vụ và model dùng để hỏi đáp, hướng dẫn và tư vấn.</p></div><span className="chat-status">{data?.chatAvailable?'Có thể chat thử':'Chưa bật chatbot'}</span></div>
  {error&&<div role="alert" className="message error">{error} {!data&&<button className="secondary" onClick={()=>setReload(x=>x+1)}>Thử lại</button>}</div>}
  {!data&&!error?<p role="status">Đang tải cấu hình…</p>:data&&<form onSubmit={save}>
   <div className="chat-settings-fields"><label>Nhà cung cấp API<select value={provider} disabled={saving} onChange={e=>{const p=data.providers.find(x=>x.id===e.target.value);setProvider(p.id);setModel(p.models[0].id);setNotice('');}}>{data.providers.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>Model<select value={model} disabled={saving} onChange={e=>{setModel(e.target.value);setNotice('');}}>{selected?.models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label></div>
   <div className="chat-key-status"><strong>{selected?.apiKeyConfigured?'Đã cấu hình API key · Chưa kiểm tra kết nối':'Chưa cấu hình API key'}</strong><p>Đặt <code>{selected?.keyEnv}</code> trong <code>backend/.env</code>, rồi khởi động lại backend. Không nhập key vào trình duyệt.</p></div>
   <p className="chat-settings-note">Lưu cấu hình không gọi API. Gửi câu hỏi sẽ dùng hạn mức của nhà cung cấp. Hiện đã triển khai Gemini; OpenAI và Claude mới hỗ trợ lưu cấu hình.</p>
   <div className="chat-settings-actions"><button className="primary" disabled={saving||!changed}>{saving?'Đang lưu…':'Lưu cấu hình'}</button><a href={selected?.docs} target="_blank" rel="noreferrer">Tài liệu {selected?.name} ↗</a></div>
   {notice&&<p role="status" className="chat-save-notice">{notice}</p>}
  </form>}
  {data?.chatAvailable&&<ChatPanel key={`${data.provider}:${data.model}`} shopId={data.shopId} inline/>}
  <p className="chat-settings-note">BamiBERT phân tích đánh giá vẫn sử dụng model đã huấn luyện của dự án.</p>
 </section>;
}
