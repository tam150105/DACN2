import test from 'node:test';
import assert from 'node:assert/strict';
import {cover,guidance} from './geometry.mjs';
const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function face(cx=.5,cy=.44,h=.55){return Array.from({length:478},(_,i)=>({x:cx+(i%2?.12:-.12),y:cy+(i%3?h/2:-h/2),z:0}));}
test('cover mapping handles cropping and portrait frames',()=>{
 assert.deepEqual(cover(1280,720,1280,720),{scale:1,dx:0,dy:0});
 const p=cover(400,600,1280,720);assert.ok(p.dx<0);assert.equal(p.dy,0);
});
test('missing face never becomes ready',()=>assert.equal(guidance(null,null,1000,1000,1000,1000).ready,false));
test('distance, centering and pose block capture',()=>{
 assert.match(guidance(face(.5,.44,.2),matrix,1000,1000,1000,1000).text,/gần/);
 assert.match(guidance(face(.5,.44,.9),matrix,1000,1000,1000,1000).text,/Lùi/);
 assert.equal(guidance(face(.2),matrix,1000,1000,1000,1000).ready,false);
 const yaw=[...matrix];yaw[2]=.5;
 assert.match(guidance(face(),yaw,1000,1000,1000,1000).text,/nhìn thẳng/);
});
test('centered frontal face is geometrically ready',()=>assert.equal(guidance(face(),matrix,1000,1000,1000,1000).ready,true));
