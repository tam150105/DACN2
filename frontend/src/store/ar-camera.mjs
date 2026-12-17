// Browsers may leave permission requests pending indefinitely. Late streams must
// be released after our UI has already timed out.
export function requestCamera(mediaDevices,timeoutMs=15000){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>{settled=true;reject(new Error('camera-timeout'));},timeoutMs);
  mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720}},audio:false}).then(stream=>{
   if(settled){stream.getTracks().forEach(t=>t.stop());return;}settled=true;clearTimeout(timer);resolve(stream);
  },error=>{if(settled)return;settled=true;clearTimeout(timer);reject(error);});
 });
}
