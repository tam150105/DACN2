import React,{useEffect,useRef,useState} from 'react';
import {authRequest} from './auth';
import './chatbot.css';

export function ChatPanel({shopId,onProduct,inline=false}){
 const [messages,setMessages]=useState([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef(null),log=useRef(null);
 useEffect(()=>()=>pending.current?.abort(),[]);
 useEffect(()=>{log.current?.scrollTo({top:log.current.scrollHeight,behavior:'instant'});},[messages,busy]);
 async function send(e){e.preventDefault();if(busy||!text.trim())return;
  const question=text.trim(),previous=messages;const c=new AbortController();pending.current=c;
  setBusy(true);setError('');setMessages([...previous,{role:'user',text:question}]);setText('');
  try{const answer=await authRequest('/api/chat',{message:question,history:previous.slice(-10).map(m=>({role:m.role,text:m.text.slice(0,4000)})),...(shopId?{shopId}:{})},c.signal);
   setMessages([...previous,{role:'user',text:question},{role:'model',text:answer.text,sources:answer.sources,model:answer.model}]);
  }catch(e){if(e.name!=='AbortError'){setError(e.status===429?'Hết hạn mức Gemini hoặc giới hạn chat thử. Kiểm tra quota API rồi thử lại.':e.message);setMessages(previous);setText(question);}}
  finally{setBusy(false);pending.current=null;}
 }
 return <div className={`chat-panel ${inline?'chat-panel-inline':''}`}>
  <div className="chat-scope">{shopId?'Tư vấn từ catalog của shop':'Tư vấn từ catalog công khai của Mây'} · Gemini</div>
  <p className="chat-privacy">Tin nhắn và dữ liệu sản phẩm công khai được gửi đến Google Gemini để trả lời. Không nhập mật khẩu hoặc thông tin thanh toán.</p>
  <div className="chat-log" ref={log} role="log" aria-label="Cuộc trò chuyện" aria-live="polite">
   {!messages.length&&<div className="chat-welcome"><h3>Bạn đang tìm gì hôm nay?</h3><p>Thử hỏi giá, tồn kho, hoặc gợi ý một chiếc áo theo ngân sách.</p>{['Có áo nào dưới 200.000đ không?','Tôi cần son đi học, bạn tư vấn giúp nhé.'].map(q=><button type="button" key={q} onClick={()=>setText(q)}>{q}</button>)}</div>}
   {messages.map((m,i)=><div className={`chat-message chat-message-${m.role}`} key={i}><span>{m.role==='user'?'Bạn':'Trợ lý Mây'}</span><p>{m.text}</p>{m.sources?.length>0&&<details><summary>Sản phẩm đã tra cứu ({m.sources.length})</summary>{m.sources.map(p=>onProduct?<button key={p.productId} type="button" onClick={()=>onProduct(p.productId)}>{p.name}</button>:<span className="chat-source" key={p.productId}>{p.name}</span>)}</details>}{m.model&&<small>{m.model}</small>}</div>)}
   {busy&&<p role="status" className="chat-thinking">Đang tra catalog và hỏi Gemini…</p>}
  </div>
  {error&&<p className="chat-error" role="alert">{error}</p>}
  <form onSubmit={send} className="chat-form"><label htmlFor={inline?'seller-chat-message':'store-chat-message'} className="chat-input-label">Nhập câu hỏi</label><textarea id={inline?'seller-chat-message':'store-chat-message'} rows="2" maxLength="2000" value={text} onChange={e=>setText(e.target.value)} disabled={busy} placeholder="Bạn muốn tìm sản phẩm nào?"/><div><small>{text.length}/2.000</small><button className="primary" disabled={busy||!text.trim()}>{busy?'Đang trả lời…':'Gửi câu hỏi'}</button></div></form>
  <p className="chat-disclaimer">AI có thể nhầm. Kiểm tra lại giá, phân loại và tồn kho trước khi mua. Hội thoại chỉ giữ trong phiên trang này.</p>
 </div>;
}
export function StoreChatbot({onProduct,shopId}){
 const [open,setOpen]=useState(false),[status,setStatus]=useState(null);
 useEffect(()=>{const c=new AbortController();authRequest('/api/chat/status',undefined,c.signal).then(setStatus).catch(()=>{});return()=>c.abort();},[]);
 return <div className="store-chatbot">{open&&<section className="chat-window" aria-label="Trợ lý mua sắm AI"><header><h2>Hỏi Mây</h2><button aria-label="Đóng chatbot" onClick={()=>setOpen(false)}>×</button></header>{status?.available?<ChatPanel key={shopId||"marketplace"} shopId={shopId} onProduct={onProduct}/>:<p className="chat-error">Chatbot chưa sẵn sàng. Hãy kiểm tra kết nối backend và API key Gemini.</p>}</section>}<button className="chat-launcher" aria-expanded={open} onClick={()=>setOpen(x=>!x)}>{open?'Đóng trò chuyện':'✧ Hỏi Mây AI'}</button></div>;
}
