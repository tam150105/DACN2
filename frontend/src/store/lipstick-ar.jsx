import React,{useCallback,useEffect,useRef,useState} from 'react';
import {displayName,money} from './catalog';
import {lipstickShades,renderLipstick} from './lip-geometry.mjs';
import {requestCamera} from './ar-camera.mjs';
import './lipstick-ar.css';

export function LipstickAR({product,selectedId,onSelect,onBack,demo=false}){
 const shades=lipstickShades(product),[shadeId,setShadeId]=useState(()=>shades.find(s=>s.id===selectedId)?.id||shades[0]?.id),[amount,setAmount]=useState(.65),[original,setOriginal]=useState(false);
 const [mode,setMode]=useState('idle'),[status,setStatus]=useState('Chọn màu, rồi bật camera để thử.'),[error,setError]=useState('');
 const shade=shades.find(s=>s.id===shadeId)||shades[0];
 const video=useRef(null),canvas=useRef(null),resources=useRef({epoch:0,frame:0,stream:null,tracker:null,image:null,url:null,points:null}),settings=useRef(null);
 settings.current={hex:shade?.hex||'#a33f3f',amount,original};
 const stop=useCallback((update=true)=>{const r=resources.current;r.epoch++;cancelAnimationFrame(r.frame);r.stream?.getTracks().forEach(t=>t.stop());r.stream=null;r.tracker?.close();r.tracker=null;r.points=null;r.image=null;if(r.url)URL.revokeObjectURL(r.url);r.url=null;
  if(video.current)video.current.srcObject=null;const c=canvas.current;c?.getContext('2d').clearRect(0,0,c.width,c.height);
  if(update){setMode('idle');setStatus('Camera đã tắt. Bạn có thể bật lại hoặc thử bằng ảnh.');}
 },[]);
 useEffect(()=>{const hide=()=>{if(document.hidden)stop();};const leave=()=>stop(false);document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);stop(false);};},[stop]);
 useEffect(()=>{const r=resources.current;if(mode==='photo'&&r.image&&canvas.current)renderLipstick(canvas.current,r.image,r.points,settings.current);},[shadeId,amount,original,mode]);
 async function tracker(mode,epoch){
  const {FaceLandmarker,FilesetResolver}=await import('@mediapipe/tasks-vision');
  if(resources.current.epoch!==epoch)return null;
  const files=await FilesetResolver.forVisionTasks('/ar/wasm');
  const task=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:'/ar/face_landmarker.task',delegate:'CPU'},runningMode:mode,numFaces:2,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6});
  if(resources.current.epoch!==epoch){task.close();return null;}resources.current.tracker=task;return task;
 }
 function size(width,height){const scale=Math.min(1,960/Math.max(width,height));canvas.current.width=Math.round(width*scale);canvas.current.height=Math.round(height*scale);}
 async function start(){
  stop(false);const r=resources.current,epoch=r.epoch;setMode('loading');setError('');setStatus('Đang chuẩn bị camera và nhận diện môi…');
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('secure');
   const stream=await requestCamera(navigator.mediaDevices);
   if(r.epoch!==epoch){stream.getTracks().forEach(t=>t.stop());return;}r.stream=stream;video.current.srcObject=stream;await video.current.play();
   const task=await tracker('VIDEO',epoch);if(!task)return;size(video.current.videoWidth,video.current.videoHeight);setMode('camera');
   let lastTime=-1,lastDetection=-Infinity,lastFaceState='';
   const tick=now=>{
    if(r.epoch!==epoch)return;
    try{if(video.current.readyState>=2){
     if(video.current.currentTime!==lastTime&&now-lastDetection>=100){lastTime=video.current.currentTime;lastDetection=now;const result=task.detectForVideo(video.current,now);const faces=result.faceLandmarks||[];r.points=faces.length===1?faces[0]:null;
      const state=faces.length===1?'Đã nhận diện môi · Di chuyển nhẹ để thử màu':faces.length>1?'Chỉ để một khuôn mặt trong khung':'Đưa mặt vào khung, nhìn thẳng và đủ sáng';if(state!==lastFaceState){lastFaceState=state;setStatus(state);}
     }
     renderLipstick(canvas.current,video.current,r.points,settings.current);
    }r.frame=requestAnimationFrame(tick);}catch{stop();setError('Nhận diện bị gián đoạn. Hãy bật lại camera hoặc thử bằng ảnh.');}
   };r.frame=requestAnimationFrame(tick);
  }catch(e){if(r.epoch!==epoch)return;stop();setError(e.message==='secure'?'Camera trực tiếp cần HTTPS hoặc localhost. Bạn có thể thử bằng ảnh trên thiết bị.':e.message==='camera-timeout'?'Trình duyệt chưa mở được camera. Kiểm tra yêu cầu cấp quyền hoặc mở trang này bằng Chrome/Edge; bạn vẫn có thể thử bằng ảnh.':e.name==='NotAllowedError'?'Chưa được cấp quyền camera. Hãy cho phép trong trình duyệt hoặc thử bằng ảnh.':e.name==='NotFoundError'?'Thiết bị chưa có camera khả dụng. Bạn có thể thử bằng ảnh.':'Không khởi động được camera/model. Kiểm tra quyền camera, đóng ứng dụng đang dùng camera rồi thử lại.');}
 }
 async function photo(file){
  if(!file)return;stop(false);const r=resources.current,epoch=r.epoch;setError('');setMode('loading');setStatus('Đang nhận diện môi trong ảnh…');
  try{if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Ảnh JPG, PNG hoặc WebP tối đa 10 MB.');
   const image=new Image(),url=URL.createObjectURL(file);r.url=url;image.src=url;await image.decode();if(r.epoch!==epoch)return;
   if(image.width*image.height>24000000)throw new Error('Ảnh quá lớn; chọn ảnh dưới 24 megapixel.');
   const task=await tracker('IMAGE',epoch);if(!task)return;const faces=task.detect(image).faceLandmarks||[];
   if(faces.length!==1)throw new Error('Cần ảnh rõ đúng một khuôn mặt.');size(image.width,image.height);r.image=image;r.points=faces[0];
   if(!renderLipstick(canvas.current,image,r.points,settings.current))throw new Error('Chưa nhận diện rõ vùng môi. Thử ảnh nhìn thẳng, đủ sáng.');
   setMode('photo');setStatus('Ảnh thử trên thiết bị · Camera đã tắt');
  }catch(e){if(r.epoch!==epoch)return;stop();setError(e.message?.startsWith('Ảnh')||e.message?.startsWith('Cần')||e.message?.startsWith('Chưa')?e.message:'Không xử lý được ảnh; thử ảnh JPG rõ mặt.');}
 }
 function choose(s){setShadeId(s.id);onSelect(s.variant);}
 return <section className="lip-ar" aria-label="Thử màu son AR"><div className="lip-ar-heading"><div><span>Phòng thử son</span><h3>{displayName(product)}</h3></div><button type="button" className="secondary" onClick={()=>{stop();onBack();}}>{demo?'Về shop':'Về chi tiết sản phẩm'}</button></div>
 <div className="lip-ar-layout"><div><div className={`lip-ar-stage ${mode==='idle'?'is-idle':''}`}>
  <video ref={video} playsInline muted className="lip-ar-video"/><canvas ref={canvas} className={mode==='camera'?'mirrored':''}/>
  {mode==='idle'&&<div className="lip-ar-idle"><svg viewBox="0 0 180 110" width="150" aria-hidden="true"><path d="M15 56Q45 32 70 38Q90 12 110 38Q140 32 165 56Q90 126 15 56Z" fill={shade?.hex} opacity=".85"/><path d="M15 56Q90 76 165 56Q90 45 15 56Z" fill="#fff" opacity=".7"/></svg><h4>Một sắc son, một diện mạo mới</h4><p>Bật camera hoặc chọn ảnh rõ mặt để thử.</p></div>}
  {mode==='loading'&&<div className="lip-ar-loading" role="status">Đang chuẩn bị…</div>}
  {(mode==='camera'||mode==='photo')&&<span className="lip-ar-view-label">{original?'Ảnh gốc':'Màu mô phỏng'}</span>}
 </div><p className="lip-ar-status" role="status">{status}</p>{error&&<p className="message error" role="alert">{error}</p>}
 <div className="lip-ar-camera-actions"><button type="button" className="primary" disabled={mode==='loading'} onClick={start}>{mode==='camera'?'Bật lại camera':'Bật camera'}</button><button type="button" className="secondary" disabled={mode==='idle'} onClick={()=>stop()}>Tắt / xóa ảnh</button><label className="secondary lip-ar-photo">Thử bằng ảnh<input type="file" accept="image/jpeg,image/png,image/webp" disabled={mode==='loading'} onChange={e=>{photo(e.target.files?.[0]);e.target.value='';}}/></label></div>
 <p className="lip-ar-private">Camera và ảnh chỉ xử lý trên trình duyệt. Không tải lên máy chủ, không lưu ảnh. Camera tự tắt khi rời trang hoặc đóng phòng thử.</p></div>
 <div className="lip-ar-controls"><h4>Chọn màu thử</h4><div className="lip-ar-shades">{shades.map(s=><button type="button" key={s.id} aria-pressed={shade?.id===s.id} onClick={()=>choose(s)}><span style={{background:s.hex}}/>{s.name}{!demo&&s.variant.stock===0&&<small>Hết hàng</small>}</button>)}</div>
 <div className="lip-ar-selection"><strong>{shade?.name}</strong><span>{demo?'Bảng màu demo':shade&&money(shade.variant.price)}</span></div>
 <label className="lip-ar-range">Độ đậm màu <span>{Math.round(amount*100)}%</span><input type="range" min="0" max="100" value={Math.round(amount*100)} onChange={e=>setAmount(Number(e.target.value)/100)}/></label>
 <button type="button" className="secondary" aria-pressed={original} onClick={()=>setOriginal(x=>!x)}>{original?'Xem màu mô phỏng':'So sánh với ảnh gốc'}</button>
 <p className="lip-ar-disclaimer">Màu hiển thị mang tính mô phỏng. Các màu thử demo chưa hiệu chuẩn theo hãng; kết quả phụ thuộc ánh sáng, camera và màu môi tự nhiên.</p><p className="lip-ar-private">Thử màu không xác nhận độ phù hợp hoặc an toàn của thành phần sản phẩm.</p></div></div>
 </section>;
}
