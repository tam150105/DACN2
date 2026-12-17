import {test} from 'node:test';import assert from 'node:assert/strict';import {requestCamera} from '../src/store/ar-camera.mjs';
test('permission timeout releases a stream that arrives after the UI gave up',async()=>{
 let resolve,stopped=0;const media={getUserMedia:()=>new Promise(r=>{resolve=r;})};
 await assert.rejects(requestCamera(media,5),/camera-timeout/);
 resolve({getTracks:()=>[{stop:()=>stopped++}]});await new Promise(r=>setTimeout(r,0));assert.equal(stopped,1);
});
test('camera failure is forwarded; successful request never asks for audio',async()=>{
 const denied=Object.assign(new Error('denied'),{name:'NotAllowedError'});await assert.rejects(requestCamera({getUserMedia:()=>Promise.reject(denied)},100),{name:'NotAllowedError'});
 let args;const stream={getTracks:()=>[]};assert.equal(await requestCamera({getUserMedia:a=>{args=a;return Promise.resolve(stream);}},100),stream);assert.equal(args.audio,false);
});
