'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,core}=require('./helpers/equipment-fixture.cjs');

test('registration uses independent Chat Completions without retrying through Tavo',async t=>{
 const f=fixture();await f.app.load();
 t.after(()=>f.app.close());
 const registrationDNA=core.DNA.snapshot({hair:'brown hair',eyes:'green eyes'});
 const actor={name:'林',form:'默认形态',identity:'brown hair, green eyes',registrationDNA,referenceCharacter:'Sample Work · Sample Character'};
 await f.store.mutateRecord(2,r=>({...r,images:[{id:'candidate',kind:'character_intro',plan:{characters:[actor]}}]}));
 await f.app.saveAuxiliaryTextSettings({enabled:true,url:'https://example.test',model:'small-text',key:'test-key'});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls++;
   assert.equal(url,'https://example.test/v1/chat/completions');
   assert.equal(options.redirect,'error');
   assert.equal(options.headers.Authorization,'Bearer test-key');
   assert.equal(JSON.parse(options.body).model,'small-text');
   return calls===1
      ?new Response(JSON.stringify({choices:[{message:{content:'{}'}}]}))
      :new Response('',{status:429});
 });
 const job=await f.app.registerCharacter(2,'candidate','林','默认形态');
 await f.app.confirmRegistration(job.id,job.proposal.identity);
 const original=f.app.snapshot().profiles[0];
 assert.equal(original.referenceCharacter,actor.referenceCharacter);
 const edited=await f.app.editProfile(original,{name:'林',form:'默认形态',aliases:'',slots:{hair:'silver hair'}});
 assert.equal(edited.registrationDNA.slots.hair,'silver hair');
 assert.equal(edited.registrationDNA.slots.eyes,'green eyes');
 const registered=core.reuseRegisteredIdentity({scene:'woman in a garden',characters:[actor]},{},[edited]).plan.characters[0];
 assert.equal(registered.referenceCharacter,actor.referenceCharacter);
 assert.equal(registered.identity,'silver hair, green eyes');
 await assert.rejects(f.app.registerCharacter(2,'candidate','林','默认形态'),/辅助文本 API 请求失败：HTTP 429/);
 assert.equal(f.textCalls,0);
 assert.equal(calls,2);
 assert.equal((await f.app.auxiliaryTextSettings()).key,undefined);
});

test('design reference is included in the host turn and in the rendered actor prompt',async()=>{
 const f=fixture();await f.app.load();
 try{
   f.setInput('她走进花园。');
   await f.app.queueNext({kind:'character_intro',targetName:'林',targetForm:'觉醒',referenceCharacter:'Sample Work · Sample Character'});
   const draft=await f.tavo.input.get();
   assert.match(draft,/觉醒 \| 参考对象：Sample Work · Sample Character \| 自动生成/);
   assert.equal(core.cleanDirectorInput(draft),'她走进花园。');
   const event={generationId:'g1',chatId:1,source:'reply',text:await f.tavo.input.get()};
   await f.app.prepare(event);
   assert.match(event.text,/Sample Work · Sample Character/);
   assert.equal(f.textCalls,0);
   const equipment=Object.fromEntries(core.Wardrobe.SLOTS.map(slot=>[slot,null]));
   const compiled=core.compose({scene:'woman in a garden',characters:[{name:'林',form:'觉醒',identity:'silver hair',referenceCharacter:'Sample Work · Sample Character',equipment}]},{},{format:'generic'});
   assert.match(compiled.prompt,/silver hair/);
   assert.match(compiled.prompt,/Sample Work · Sample Character/);
 }finally{f.app.close();}
});

test('connection test uses Anthropic Messages and does not save the draft connection',async t=>{
 const f=fixture();await f.app.load();t.after(()=>f.app.close());
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls++;
   assert.equal(url,'https://example.test/custom/messages');
   assert.equal(options.headers['x-api-key'],'fixture-key');
   assert.equal(options.headers['anthropic-version'],'2023-06-01');
   assert.equal(options.headers.Authorization,undefined);
   const body=JSON.parse(options.body);
   assert.equal(body.max_tokens,32);
   assert.deepEqual(body.messages,[{role:'user',content:'请只回复 OK。'}]);
   return new Response(JSON.stringify({content:[{type:'text',text:'OK'}]}));
 });
 await f.app.testAuxiliaryTextSettings({url:'https://example.test/custom/messages',model:'fixture-model',key:'fixture-key'});
 assert.equal(calls,1);
 assert.deepEqual(await f.app.auxiliaryTextSettings(),{enabled:false,url:'',model:'',configured:false});
});

test('Ark Plan base URL uses Chat Completions and surfaces browser transport failure',async t=>{
 const f=fixture();await f.app.load();t.after(()=>f.app.close());
 let attempts=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   attempts++;
   assert.equal(url,'https://ark.cn-beijing.volces.com/api/plan/v3/chat/completions');
   assert.equal(options.headers.Authorization,'Bearer sk-ant-fixture');
   assert.equal(options.headers['x-api-key'],undefined);
   assert.equal(JSON.parse(options.body).model,'ark-code-latest');
   throw new TypeError('Failed to fetch');
 });
 await assert.rejects(f.app.testAuxiliaryTextSettings({
   url:'https://ark.cn-beijing.volces.com/api/plan/v3',model:'ark-code-latest',key:'sk-ant-fixture'
 }),/方舟套餐直连受网络或跨域策略限制/);
 assert.equal(attempts,1);
});

test('an explicit Responses endpoint is retained and reads output text',async t=>{
 const f=fixture();await f.app.load();t.after(()=>f.app.close());
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls++;
   assert.equal(url,'https://example.test/v1/responses');
   const body=JSON.parse(options.body);
   assert.equal(body.input,'请只回复 OK。');
   assert.equal(body.store,false);
   assert.equal(body.messages,undefined);
   return new Response(JSON.stringify({output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'OK'}]}]}));
 });
 await f.app.testAuxiliaryTextSettings({url:'https://example.test/v1/responses',model:'fixture-model',key:'fixture-key'});
 assert.equal(calls,1);
});
