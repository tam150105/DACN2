import {cover,guidance} from './geometry.mjs';
const $=id=>document.getElementById(id),stage=$('stage'),video=$('video'),canvas=$('mesh'),ctx=canvas.getContext('2d');
let tracker,Vision,stream,animation,active=false,starting=false,epoch=0,lastFrame=-1,lastDetection=0,heldSince=0,previous,ready=false,lastImageUrl,lastLandmarks=null,testImage=null,testPoints=null;
const post=(type,extra={})=>window.parent.postMessage({isStreamlitMessage:true,type,...extra},'*');
const send=value=>post('streamlit:setComponentValue',{value,dataType:'json'});
const resize=()=>{canvas.width=stage.clientWidth;canvas.height=stage.clientHeight;post('streamlit:setFrameHeight',{height:stage.offsetHeight+2});};
new ResizeObserver(resize).observe(stage);
window.addEventListener('message',event=>{if(event.source===window.parent&&event.data?.type==='streamlit:render')resize();});
post('streamlit:componentReady',{apiVersion:1});resize();
function status(text,detail){$('instruction').textContent=text;if(detail!==undefined)$('detail').textContent=detail;if(!$('intro').hidden)$('intro-description').textContent=text+(detail?' '+detail:'');}
function resetHold(){lastLandmarks=null;heldSince=0;previous=null;ready=false;$('hold-progress').style.width='0';$('capture').disabled=true;document.querySelector('.oval').classList.remove('ready');}
function stop(){epoch++;active=false;starting=false;cancelAnimationFrame(animation);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;$('stop').disabled=true;resetHold();}
function fail(text){stop();stage.classList.add('error');$('intro').hidden=false;$('start').disabled=false;status(text,'Bạn có thể cấp quyền camera trong trình duyệt hoặc thử bằng ảnh.');}
async function init(mode='VIDEO'){
 if(!tracker){Vision=await import('./assets/vision_bundle.mjs');const files=await Vision.FilesetResolver.forVisionTasks(new URL('./assets/wasm',import.meta.url).href);tracker=await Vision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('./assets/face_landmarker.task',import.meta.url).href,delegate:'CPU'},numFaces:2,runningMode:mode,outputFacialTransformationMatrixes:true,minFaceDetectionConfidence:.6,minFacePresenceConfidence:.6,minTrackingConfidence:.6});}
 else await tracker.setOptions({runningMode:mode});
}
function draw(points,vw,vh){ctx.clearRect(0,0,canvas.width,canvas.height);if(!points)return;
 const fit=stage.classList.contains('photo-test')?Math.min(canvas.width/vw,canvas.height/vh):null;
 const {scale,dx,dy}=fit?{scale:fit,dx:(canvas.width-vw*fit)/2,dy:(canvas.height-vh*fit)/2}:cover(canvas.width,canvas.height,vw,vh);const xy=p=>[canvas.width-(p.x*vw*scale+dx),p.y*vh*scale+dy];
 ctx.fillStyle='#fff9';for(const p of points.slice(0,468)){const[x,y]=xy(p);ctx.beginPath();ctx.arc(x,y,1.05,0,Math.PI*2);ctx.fill();}
 // Midpoints of actual tessellation edges densify the display, not health measurements.
 ctx.fillStyle='#ffffff65';for(const edge of Vision.FaceLandmarker.FACE_LANDMARKS_TESSELATION){const a=points[edge.start],b=points[edge.end];if(!a||!b)continue;const[x,y]=xy({x:(a.x+b.x)/2,y:(a.y+b.y)/2});ctx.fillRect(x-.5,y-.5,1,1);}
 ctx.strokeStyle='#ffffffc0';ctx.lineWidth=1.1;ctx.beginPath();for(const edge of Vision.FaceLandmarker.FACE_LANDMARKS_FACE_OVAL){const a=xy(points[edge.start]),b=xy(points[edge.end]);ctx.moveTo(...a);ctx.lineTo(...b);}ctx.stroke();
}
function tick(now){if(!active)return;animation=requestAnimationFrame(tick);if(video.readyState<2||video.currentTime===lastFrame||now-lastDetection<120)return;lastFrame=video.currentTime;lastDetection=now;
 try{const result=tracker.detectForVideo(video,now);draw(result.faceLandmarks?.[0],video.videoWidth,video.videoHeight);
 if(result.faceLandmarks?.length!==1){resetHold();status(result.faceLandmarks?.length?'Chỉ để một khuôn mặt trong khung':'Đưa khuôn mặt vào khung','Lưới chỉ xuất hiện khi model tìm thấy mặt.');return;}
 const g=guidance(result.faceLandmarks[0],result.facialTransformationMatrixes?.[0]?.data,canvas.width,canvas.height,video.videoWidth,video.videoHeight);
 if(!g.ready){resetHold();status(g.text,'Điều chỉnh vị trí để chuẩn bị chụp.');return;}
 lastLandmarks=result.faceLandmarks[0].map(p=>[p.x,p.y]);
 const stable=previous&&Math.hypot(g.center.x-previous.x,g.center.y-previous.y)<.012&&Math.abs(g.faceHeight-previous.size)<.02;previous={...g.center,size:g.faceHeight};
 if(!stable)heldSince=now;const held=Math.min(1,(now-heldSince)/1800);ready=held>=1;$('hold-progress').style.width=`${held*100}%`;$('capture').disabled=!ready;document.querySelector('.oval').classList.toggle('ready',ready);status(ready?'Sẵn sàng chụp':'Giữ yên…',ready?'Nhấn Chụp ảnh hoặc bật tự chụp.':'Giữ mặt trong khung khoảng 2 giây.');if(ready&&$('auto').checked)capture();
 }catch{fail('Không theo dõi được khuôn mặt. Hãy bật lại camera.');}}
async function start(){if(starting||active)return;starting=true;const token=++epoch;$('start').disabled=true;stage.classList.remove('error','captured','photo-test');$('snapshot').hidden=true;$('use-photo').hidden=true;testImage=null;testPoints=null;status('Đang nạp model nhận diện…','Model và camera chạy trên thiết bị, không gửi video ra ngoài.');
 try{await init('VIDEO');if(token!==epoch)return;if(!navigator.mediaDevices?.getUserMedia)throw Object.assign(new Error(),{name:'NotSupportedError'});
 const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});if(token!==epoch){camera.getTracks().forEach(t=>t.stop());return;}stream=camera;video.srcObject=stream;await video.play();active=true;starting=false;lastFrame=-1;heldSince=0;previous=null;$('intro').hidden=true;$('retake').hidden=true;$('stop').disabled=false;$('start').disabled=false;send(null);animation=requestAnimationFrame(tick);
 }catch(error){const names={NotAllowedError:'Camera đang bị chặn quyền.',NotFoundError:'Không tìm thấy camera trên thiết bị.',NotReadableError:'Camera đang bận ở ứng dụng khác.',NotSupportedError:'Trình duyệt chưa hỗ trợ camera ở trang này.'};fail(names[error.name]||'Không nạp được camera/model. Kiểm tra assets local.');}}
function finishCapture(image,landmarks,label='Đã chụp ảnh'){
 $('snapshot').src=image;$('snapshot').hidden=false;stop();ctx.clearRect(0,0,canvas.width,canvas.height);
 stage.classList.remove('photo-test');stage.classList.add('captured');$('use-photo').hidden=true;$('retake').hidden=false;
 status(label,'Kiểm tra vùng mặt ở bên dưới rồi nhấn phân tích.');
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 send({image,landmarks,id:Date.now()});
}
function capture(){
 if(!active||!ready||!lastLandmarks)return;
 if(performance.now()-lastDetection>400){resetHold();status('Giữ yên để kiểm tra lại khuôn mặt');return;}
 const shot=document.createElement('canvas'),s=Math.min(1,1280/video.videoWidth);
 shot.width=Math.round(video.videoWidth*s);shot.height=Math.round(video.videoHeight*s);
 shot.getContext('2d').drawImage(video,0,0,shot.width,shot.height);
 finishCapture(shot.toDataURL('image/jpeg',.92),lastLandmarks);
}
$('use-photo').onclick=()=>{
 if(!testImage||!testPoints)return;
 const shot=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(testImage.width,testImage.height));
 shot.width=Math.round(testImage.width*scale);shot.height=Math.round(testImage.height*scale);
 shot.getContext('2d').drawImage(testImage,0,0,shot.width,shot.height);
 finishCapture(shot.toDataURL('image/jpeg',.92),testPoints,'Đã chọn ảnh');testImage=null;testPoints=null;
};
$('start').onclick=start;$('capture').onclick=capture;$('retake').onclick=()=>{send(null);if(window.isSecureContext){start();}else{stop();stage.classList.remove('captured','photo-test');$('snapshot').hidden=true;ctx.clearRect(0,0,canvas.width,canvas.height);$('intro').hidden=false;status('Chụp lại bằng điện thoại','Nhấn Chụp bằng điện thoại hoặc chọn một ảnh rõ mặt.');}};$('stop').onclick=()=>{stop();ctx.clearRect(0,0,canvas.width,canvas.height);$('intro').hidden=false;$('start').disabled=false;status('Camera đã tắt','Bạn có thể bật lại bất cứ lúc nào.');};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.requestFullscreen();}catch{status('Không mở được toàn màn hình','Bạn vẫn có thể dùng camera trong khung hiện tại.');}};
document.addEventListener('fullscreenchange',resize);window.addEventListener('pagehide',()=>{stop();tracker?.close();if(lastImageUrl)URL.revokeObjectURL(lastImageUrl);});document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||starting)){stop();$('intro').hidden=false;$('start').disabled=false;status('Camera đã tạm tắt khi rời trang','Nhấn Bật camera để tiếp tục.');}});
async function readPhoto(file,fromPhone=false){if(!file)return;stop();if(file.size>10*1024*1024){fail('Ảnh tối đa 10 MB.');return;}try{status('Đang tìm khuôn mặt trong ảnh…');await init('IMAGE');if(lastImageUrl)URL.revokeObjectURL(lastImageUrl);lastImageUrl=URL.createObjectURL(file);const image=new Image();image.src=lastImageUrl;await image.decode();if(image.width*image.height>24000000)throw new Error();$('snapshot').src=lastImageUrl;$('snapshot').hidden=false;$('intro').hidden=true;stage.classList.add('captured','photo-test');const faces=tracker.detect(image).faceLandmarks;testImage=image;testPoints=faces?.length===1?faces[0].map(p=>[p.x,p.y]):null;$('use-photo').hidden=!testPoints;draw(faces?.[0],image.width,image.height);$('retake').hidden=false;status(testPoints?(fromPhone?'Ảnh từ điện thoại · đã tìm thấy mặt':'Ảnh thử · lưới điểm nhận diện thật'):'Cần đúng một khuôn mặt trong ảnh',testPoints?'Nhấn Dùng ảnh này để cắt mặt và phân tích.':'Chụp rõ một mặt, nhìn thẳng, đủ sáng.');}catch{fail('Không đọc/nhận diện được ảnh thử.');}}
$('file').onchange=event=>readPhoto(event.target.files[0]);
$('phone-shot').onchange=event=>readPhoto(event.target.files[0],true);
if(!window.isSecureContext){$('start').hidden=true;status('Chụp ảnh bằng điện thoại','Mở camera điện thoại để chụp, sau đó chọn Dùng ảnh này để phân tích. Camera trực tiếp có lưới cần HTTPS.');}
