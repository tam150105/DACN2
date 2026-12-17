// Explicit, manual live smoke test: may consume Gemini quota. Not in test:integration glob.
require('reflect-metadata');
const {NestFactory}=require('@nestjs/core');const {AppModule}=require('../dist/app.module');
const {ChatController}=require('../dist/chat/chat.controller');
const originalFetch=global.fetch;
global.fetch=async(...args)=>{const response=await originalFetch(...args);if(!response.ok){
 const result=await response.clone().json().catch(()=>({}));
 const key=process.env.GEMINI_API_KEY??'';
 const message=String(result.error?.message??'').split(key||'__no_key__').join('[redacted]').slice(0,600);
 console.log(JSON.stringify({upstreamStatus:response.status,errorCode:result.error?.status,message}));
 }return response;};
(async()=>{const app=await NestFactory.createApplicationContext(AppModule,{logger:false});
 try{const result=await app.get(ChatController).chat({message:process.argv[2]??'Áo thun cotton màu đen size M giá bao nhiêu và còn bao nhiêu chiếc?'},
 {method:'POST',ip:'manual-live-test',headers:{'content-type':'application/json'}},{setHeader(){}});
 console.log(JSON.stringify(result));}
 catch(e){console.log(JSON.stringify({status:e.status,error:e.message}));process.exitCode=1;}
 finally{await app.close();}})();
