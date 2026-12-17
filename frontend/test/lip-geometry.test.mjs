import {test} from 'node:test';import assert from 'node:assert/strict';
import {OUTER_LIP,INNER_LIP,lipRings,lipstickShades,renderLipstick} from '../src/store/lip-geometry.mjs';
test('only supported lipstick color variants enter AR; inactive and unrelated skincare stay out',()=>{
 const product={industry:'beauty',name:'[DEMO] Son kem nhung',variants:[{_id:'a',active:true,options:{color:'Đỏ đất'}},{_id:'b',active:false,options:{color:'Cam đào'}},{_id:'c',active:true,options:{color:'Unknown'}}]};
 assert.equal(lipstickShades(product).length,1);assert.equal(lipstickShades(product)[0].hex,'#a33f3f');
 assert.deepEqual(lipstickShades({...product,name:'Kem dưỡng'}),[]);assert.deepEqual(lipstickShades({...product,industry:'fashion'}),[]);
});
test('lip rings are separate and invalid/offscreen/absent geometry never paints',()=>{
 const points=Array.from({length:478},()=>({x:.5,y:.5}));points[61]={x:.4,y:.5};points[291]={x:.6,y:.5};
 const rings=lipRings(points);assert.equal(rings.length,2);assert.equal(rings[0].length,20);assert.equal(rings[1].length,20);
 assert.equal(OUTER_LIP.some(i=>INNER_LIP.includes(i)),false);
 assert.equal(lipRings(null),null);points[78].x=NaN;assert.equal(lipRings(points),null);points[78].x=2;assert.equal(lipRings(points),null);
});
test('render clips with evenodd to keep mouth interior clear; original view never tints',()=>{
 const calls=[];const ctx=new Proxy({},{get:(_,key)=>(...args)=>calls.push([key,...args]),set:(_,key,value)=>{calls.push([key,value]);return true;}});
 const canvas={width:400,height:300,getContext:()=>ctx},points=Array.from({length:478},()=>({x:.5,y:.5}));points[61].x=.4;points[291].x=.6;
 renderLipstick(canvas,{},points,{hex:'#a33f3f',amount:.5,original:false});assert.ok(calls.some(c=>c[0]==='clip'&&c[1]==='evenodd'));assert.equal(calls.filter(c=>c[0]==='closePath').length,2);
 calls.length=0;renderLipstick(canvas,{},points,{hex:'#a33f3f',amount:.5,original:true});assert.equal(calls.some(c=>c[0]==='fillRect'),false);assert.ok(calls.some(c=>c[0]==='drawImage'));
});
