// MediaPipe Face Landmarker lip contours; the inner ring excludes teeth and mouth.
export const OUTER_LIP=[61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];
export const INNER_LIP=[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95];
const colors={'do dat':'#a33f3f','hong dat':'#ad5968','cam dao':'#dc7e69','do':'#b62c45','hong':'#c85d83','cam':'#d26c43'};
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim();
export function lipstickShades(product){
 if(product?.industry!=='beauty'||!/(^|\s)son(\s|$)/i.test(product.name||''))return [];
 return (product.variants||[]).filter(v=>v.active&&typeof v.options?.color==='string'&&colors[normalize(v.options.color)])
 .map(v=>({id:v._id,name:v.options.color,hex:colors[normalize(v.options.color)],variant:v}));
}
export function lipRings(points){
 if(!points||points.length<410)return null;
 const valid=i=>Number.isFinite(points[i]?.x)&&Number.isFinite(points[i]?.y)&&points[i].x>=0&&points[i].x<=1&&points[i].y>=0&&points[i].y<=1;
 if(![...OUTER_LIP,...INNER_LIP].every(valid))return null;
 const width=Math.hypot(points[61].x-points[291].x,points[61].y-points[291].y);
 if(width<.025||width>.65)return null;
 return [OUTER_LIP.map(i=>({x:points[i].x,y:points[i].y})),INNER_LIP.map(i=>({x:points[i].x,y:points[i].y}))];
}
export function lipPath(ctx,rings,width,height){
 ctx.beginPath();for(const ring of rings){ring.forEach((p,i)=>i?ctx.lineTo(p.x*width,p.y*height):ctx.moveTo(p.x*width,p.y*height));ctx.closePath();}
}
export function renderLipstick(canvas,source,points,{hex,amount,original}){
 const ctx=canvas.getContext('2d');ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const rings=lipRings(points);if(!rings||original||!/^#[0-9a-f]{6}$/i.test(hex))return Boolean(rings);
 ctx.save();lipPath(ctx,rings,canvas.width,canvas.height);ctx.clip('evenodd');
 // Multiply keeps the source lip texture; a restrained color pass restores hue.
 ctx.fillStyle=hex;ctx.globalCompositeOperation='multiply';ctx.globalAlpha=Math.max(0,Math.min(1,amount))*.75;ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.globalCompositeOperation='soft-light';ctx.globalAlpha=Math.max(0,Math.min(1,amount))*.35;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();return true;
}
