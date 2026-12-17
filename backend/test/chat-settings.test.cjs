require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {CHAT_PROVIDERS,parseChatSelection,chatSettingsResult}=require('../dist/chat/chat-providers');

test('chatbot accepts every curated provider/model pair and rejects mismatches or extra fields',()=>{
 for(const p of CHAT_PROVIDERS)for(const m of p.models)assert.deepEqual(parseChatSelection({provider:p.id,model:m.id}),{provider:p.id,model:m.id});
 for(const body of [null,[],{}, {provider:'google',model:'gpt-5-mini'}, {provider:'openai',model:'unknown'},
 {provider:'openai',model:'gpt-5-mini',shopId:'other'}, {provider:{$ne:''},model:'gpt-5-mini'},
 {provider:'custom',model:'test',baseUrl:'http://localhost'}])assert.throws(()=>parseChatSelection(body),{status:400});
});
test('settings expose key presence only and never claim a verified live connection',()=>{
 const previous=process.env.GEMINI_API_KEY;
 try{process.env.GEMINI_API_KEY='secret-test-key';const result=chatSettingsResult();
 assert.equal(result.providers.find(p=>p.id==='google').apiKeyConfigured,true);
 assert.equal(JSON.stringify(result).includes('secret-test-key'),false);
 assert.equal(result.connectionVerified,false);assert.equal(result.chatAvailable,false);
 }finally{if(previous===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=previous;}
});
