'use strict';
// Only synthetic prompts, credentials, fetch and files. No real network calls.
const {test}=require('node:test'),assert=require('node:assert/strict');
const Official=require('../src/official-direct.cjs'),{createProvider}=require('../src/provider.cjs');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const YIHAN='https://api.yihan.art/api/ai/generate-image',KEY='fake-test-credential-not-real',GUARD=async()=>{};
const CORS_ALLOW=new Set(['authorization','content-type','x-requested-with','x-request-id']);
function mockCors(url,options){
 if(new URL(url).hostname!=='api.yihan.art')return;
 const requested=Object.keys(options.headers).map(x=>x.toLowerCase()).filter(x=>x!=='accept');
 if(requested.some(x=>!CORS_ALLOW.has(x)))throw TypeError('Failed to fetch');
}
function png(){const b=Buffer.alloc(24);b.set([137,80,78,71,13,10,26,10]);b.writeUInt32BE(64,16);b.writeUInt32BE(64,20);return b;}
function zipped(){
 const b=png(),name=Buffer.from('image.png'),local=Buffer.alloc(30+name.length+b.length),central=Buffer.alloc(46+name.length),end=Buffer.alloc(22);
 local.writeUInt32LE(0x04034b50,0);local.writeUInt32LE(b.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(name.length,26);name.copy(local,30);b.copy(local,30+name.length);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt32LE(b.length,20);central.writeUInt32LE(b.length,24);central.writeUInt16LE(name.length,28);name.copy(central,46);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,10);end.writeUInt32LE(local.length,16);
 return Buffer.concat([local,central,end]);
}
function host(address,provider='thirdparty'){
 return {variable:{get:async()=>({provider,apiKey:KEY,apiFormat:'native',thirdParty:{url:address,apiKey:KEY}})},file:{load:async()=>png().toString('base64'),save:async()=> 'files/global/example.png'}};
}
function spec(syntax){
 return {syntax,format:'nai45',prompt:'A quiet painting studio.',requestedSeed:123,staticDirect:true,officialDirect:true,
   sections:{base:'A quiet painting studio.',characters:[]},options:{negativePrompt:'lowres'}};
}
const job={id:'image_demo',filename:'example.png'};
test('NAI4.5 & NAI5 Yihan cross-origin submit omits the disallowed header alone; equivalent relay payload unchanged',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{calls.push({url,headers:opt.headers,body:JSON.parse(opt.body)});mockCors(url,opt);return new Response(zipped(),{headers:{'Content-Type':'application/zip'}});});
 for(const syntax of ['nai45-pipe','nai5-pipe']){
   const compiled=spec(syntax);
   const y=await Official.generate(host(YIHAN),compiled,job,GUARD),relay=await Official.generate(host('https://other.invalid/ai/generate-image'),compiled,job,GUARD);
   assert(y.path);assert(relay.path);
   const [a,b]=calls.slice(-2);assert.equal(a.url,YIHAN);assert.deepEqual(a.body,b.body);
   assert.equal(a.body.model,syntax==='nai5-pipe'?'nai-diffusion-5-full':'nai-diffusion-4-5-full');assert.equal(a.body.parameters.n_samples,1);
   assert.equal(Object.hasOwn(a.headers,'Idempotency-Key'),false);assert.equal(b.headers['Idempotency-Key'],'aozora-'+job.id);
   const {['Idempotency-Key']:_,...unchanged}=b.headers;assert.deepEqual(a.headers,unchanged);
   assert.equal(a.headers.Accept,'application/zip');assert.equal(a.headers['Content-Type'],'application/json');assert.equal(a.headers.Authorization,'Bearer '+KEY);
 }
 assert.equal(calls.length,4);
});
test('only exact Yihan hostname is affected; official, lookalike relay, and NAI4.5 img2img maintain their respective header behavior',async t=>{
 const calls=[];t.mock.method(globalThis,'fetch',async(url,opt)=>{calls.push({url,opt});mockCors(url,opt);return Response.json({error:{message:'test rejection'}},{status:401});});
 for(const [address,provider,hasKey] of [[YIHAN,'thirdparty',false],['https://api.yihan.art.example.invalid/ai/generate-image','thirdparty',true],[Official.ENDPOINT,'official',false]]){
   await assert.rejects(Official.generate(host(address,provider),spec('nai5-pipe'),job,GUARD),/HTTP 401/);
   assert.equal(Object.hasOwn(calls.at(-1).opt.headers,'Idempotency-Key'),hasKey);
 }
 await assert.rejects(Official.generate(host(YIHAN),{...spec('nai45-pipe'),staticDirect:false,options:{referenceImages:['files/global/neutral.png']}},job,GUARD),/HTTP 401/);
 assert.equal(Object.hasOwn(calls.at(-1).opt.headers,'Idempotency-Key'),false);assert.equal(JSON.parse(calls.at(-1).opt.body).action,'img2img');assert.equal(calls.length,4);
});
test('a network failure after the Yihan header-compatible submit is reported once, not automatically retried',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async(url,opt)=>{calls++;mockCors(url,opt);throw TypeError('Failed to fetch');});
 const thrown=await createProvider(host(YIHAN),core).generate(spec('nai5-pipe'),job,GUARD).catch(e=>e);
 assert.equal(thrown.code,'IMAGE_NETWORK_FAILED');assert.equal(thrown.statusCode,null);assert.equal(thrown.attempt.stage,'http-submit');assert.equal(thrown.attempt.requestAudit.wireAudit.endpoint,YIHAN);assert.match(thrown.details,/Failed to fetch/);assert.equal(calls,1);
});
test('configured NAI4.5 and NAI5 host app entry point completes real provider/ZIP/save path under Yihan CORS mock',async t=>{
 const actual=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{actual.push({url,body:JSON.parse(opt.body),headers:opt.headers});mockCors(url,opt);return new Response(zipped(),{headers:{'Content-Type':'application/zip'}});});
 for(const service of ['nai45','nai5']){
   const f=fixture([],[],require('../src/assets/styles.json'));t.after(()=>f.app.close());
   f.tavo.file.save=async(name,data,opts={})=>{const pointer='files/'+(opts.scope||'chat')+'/'+name;f.files.set('1:'+name,data);f.files.set('1:'+pointer,data);return pointer;};
   f.provider.generate=createProvider(f.tavo,core).generate;
   await f.app.load();
   await f.app.saveConfig({imageService:service,format:'nai45',naiTransport:'direct',nai5Transport:'direct'});
   await f.app.saveGenerationSettings((await f.app.generationSettings()).relay,KEY,YIHAN,'thirdparty');
   const equip=core.Wardrobe.normalizeEquipment({});
   const plan={scene:'1girl, an adult artist arranges a ceramic bowl at the studio table',description:'成年画师在工作室桌边整理陶碗。',characters:[{name:'Artist',identity:'adult artist',equipment:equip}]};
   await turn(f,{input:'画师准备开始工作。',body:plan.description,plan});
   const row=await f.app.readRecord(2);assert.equal(row.status,'done');assert.equal(row.images.length,1);
   assert.equal(row.images[0].requestAudit.wireAudit.endpoint,YIHAN);assert.equal(row.images[0].requestAudit.wireAudit.model,service==='nai5'?'nai-diffusion-5-full':'nai-diffusion-4-5-full');
   assert.equal(actual.at(-1).url,YIHAN);assert(!Object.hasOwn(actual.at(-1).headers,'Idempotency-Key'));
 }
 assert.equal(actual.length,2);
});
