import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnnotationStorage} from '../src/annotation/storage.mjs';

test('primary storage bypasses full legacy quota without changing old copies',async()=>{
 const old=new Map([['batch','old notes']]),current=new Map();
 const legacy={getItem:k=>old.get(k)??null,setItem:()=>{throw Error('QuotaExceededError');}};
 const store=createAnnotationStorage({read:async k=>current.get(k)??null,write:async(k,v)=>current.set(k,v)},legacy);
 assert.equal(await store.read('batch'),'old notes');
 await store.write('batch','new draft');
 assert.equal(await store.read('batch'),'new draft');
 assert.equal(old.get('batch'),'old notes');
 assert.equal(await store.backupOnce('backup','preserve me'),true);
 assert.equal(await store.backupOnce('backup','new value'),false);
 assert.equal(await store.read('backup'),'preserve me');
});

test('unavailable primary preserves legacy fallback and propagates total write failure',async()=>{
 const old=new Map([['human','human work']]);
 const primary={read:async()=>{throw Error('unavailable');},write:async()=>{throw Error('unavailable');}};
 const legacy={getItem:k=>old.get(k)??null,setItem:(k,v)=>old.set(k,v)};
 const store=createAnnotationStorage(primary,legacy);
 assert.equal(await store.read('human'),'human work');
 assert.equal(await store.backupOnce('human','replacement'),false);
 await store.write('draft','draft text');assert.equal(old.get('draft'),'draft text');
 legacy.setItem=()=>{throw Error('quota');};
 await assert.rejects(()=>store.write('another','text'),/quota/);
});
