export function cover(width,height,videoWidth,videoHeight) {
  const scale=Math.max(width/videoWidth,height/videoHeight);
  return {scale,dx:(width-videoWidth*scale)/2,dy:(height-videoHeight*scale)/2};
}
export function guidance(landmarks,matrix,width,height,videoWidth,videoHeight) {
  if(!landmarks?.length)return {ready:false,text:'Đưa khuôn mặt vào khung'};
  const t=cover(width,height,videoWidth,videoHeight);
  const project=p=>({x:width-(p.x*videoWidth*t.scale+t.dx),y:p.y*videoHeight*t.scale+t.dy});
  const bounds=landmarks.slice(0,468).map(project);
  const left=Math.min(...bounds.map(p=>p.x)),right=Math.max(...bounds.map(p=>p.x));
  const top=Math.min(...bounds.map(p=>p.y)),bottom=Math.max(...bounds.map(p=>p.y));
  const cx=(left+right)/2,cy=(top+bottom)/2;
  const faceHeight=(bottom-top)/height;
  if(faceHeight<.40)return {ready:false,text:'Đưa mặt gần camera hơn'};
  if(faceHeight>.77)return {ready:false,text:'Lùi xa camera một chút'};
  if(Math.abs(cx/width-.5)>.11||Math.abs(cy/height-.44)>.12)return {ready:false,text:'Đặt mặt vào giữa khung oval'};
  if(left<0||right>width||top<0||bottom>height)return {ready:false,text:'Đưa toàn bộ khuôn mặt vào khung'};
  if(matrix?.length===16){
    const pitch=Math.atan2(matrix[6],matrix[10])*180/Math.PI;
    const yaw=Math.atan2(-matrix[2],Math.hypot(matrix[0],matrix[1]))*180/Math.PI;
    const roll=Math.atan2(matrix[1],matrix[0])*180/Math.PI;
    if(Math.abs(yaw)>13)return {ready:false,text:'Quay mặt nhìn thẳng camera'};
    if(Math.abs(roll)>12)return {ready:false,text:'Giữ đầu thẳng, không nghiêng sang bên'};
    if(pitch>15)return {ready:false,text:'Cúi đầu xuống một chút'};
    if(pitch< -15)return {ready:false,text:'Ngẩng đầu lên một chút'};
  }
  return {ready:true,text:'Giữ yên…',center:{x:cx/width,y:cy/height},faceHeight};
}
