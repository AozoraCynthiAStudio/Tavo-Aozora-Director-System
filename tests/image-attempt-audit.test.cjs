'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs'),{createProvider}=require('../src/provider.cjs');
const plain={prompt:'Two ceramic cups on a shelf.',format:'generic',syntax:'generic-natural-language',options:{}};
const job={id:'image_current'},guard=async()=>{};
const reject502=()=>Object.assign(Error('HTTP 502: Upstream service temporarily unavailable'),{statusCode:502});
async function fail(operation){try{await operation;}catch(e){return e;}throw Error('expected a rejected attempt');}
// Run the shipped log collector and export formatter; only the host download/DOM are stubbed.
function captureUi(){
 const source=fs.readFileSync(path.join(__dirname,'../src/ui/controller.js'),'utf8');
 function block(start,end){const a=source.indexOf(start),b=source.indexOf(end,a);assert(a>=0&&b>a);return source.slice(a,b);}
 const scope={core,logs:[],tavo:{file:{export:async(name,data)=>{scope.report=JSON.parse(data);}}},$:()=>({closest:()=>({hidden:true})})};
 vm.runInNewContext(block('let logSequence=0;','  function errorLabel')+block('function writeLog(event)','  function closeStage()')+
  '\nthis.event=e=>writeLog(e); this.export=()=>downloadLog(logs);',scope);return scope;
}
const plan={scene:'An adult artist arranges a clay vase in a studio.',description:'画师在桌边整理陶瓶。',characters:[{name:'画师',identity:'adult artist with short brown hair',equipment:Object.fromEntries(core.Wardrobe.SLOTS.map(s=>[s,null]))}]};
test('add picture on an existing NAI card: exported generic HTTP 502 has exactly the new host call, original success remains selectable',async()=>{
 const f=fixture(),ui=captureUi();const base=f.provider.generate;let submitted;
 f.provider.generate=async(spec,j,g)=>{const v=await base(spec,j,g);return {...v,requestAudit:{method:'novelai-direct',submittedAt:11,extraBody:{seed:91},promptTransportAudit:{prompt:'PRIOR_ONLY',syntax:'nai45-pipe'}},verification:{status:'prompt-fields-confirmed'},seedVerification:{status:'matched',returnedSeed:91},metadata:{metadataStorage:'PRIOR_PNG_CHUNK'},providerFields:['old-only'],timings:{metadataStartedAt:10}};};
 f.app.subscribe(e=>ui.event(e));await f.app.load();
 try{
  await f.app.saveConfig({imageService:'generic',format:'nai45'});
  await turn(f,{plan,body:'画师在桌边整理陶瓶。'});const old=(await f.app.readRecord(2)).images[0];assert(old);
  await f.app.saveConfig({imageService:'generic',format:'generic'});
  f.tavo.image={generate:async(p,o)=>{submitted={p,o:structuredClone(o)};throw reject502();}};
  f.provider.generate=createProvider(f.tavo,core).generate;
  const start=Date.now(),failure=await fail(f.app.generate(2,true,old.id));assert.equal(failure.statusCode,502);assert(submitted);
  const r=await f.app.readRecord(2);assert.equal(r.images.length,1);assert.equal(r.currentImageId,old.id);assert.deepEqual(r.images[0].requestAudit,old.requestAudit);
  await ui.export();const logs=ui.report.tasks,filtered=logs.filter(x=>x.status==='failed'&&x.diagnostics?.errorStatus===502);
  assert.equal(filtered.length,1);const d=filtered[0].diagnostics,a=d.requestAudit;
  assert.equal(a.attemptId,r.jobId);assert.notEqual(r.jobId,old.id);assert(a.submittedAt>=start);assert.equal(a.promptTransportAudit.syntax,'generic-natural-language');
  assert.equal(a.promptTransportAudit.prompt,submitted.p);assert.deepEqual(JSON.parse(JSON.stringify(a.promptTransportAudit.options)),submitted.o);
  assert.equal(a.promptTransportAudit.downstreamProviderPayload,'UNKNOWN_HOST_CONTROLLED');assert.equal(a.method,'tavo.image.generate');assert.equal(d.errorStatus,502);assert.match(d.errorDetail,/Upstream service/);
  assert.equal(d.seedVerification.returnedSeed,null);assert.equal(d.verification.status,'unknown');assert.equal(d.metadataStorage,null);assert.equal(d.providerFields,null);assert.doesNotMatch(JSON.stringify(d),/PRIOR_ONLY|PRIOR_PNG_CHUNK|nai45-pipe|metadataStartedAt|old-only/);
  assert(logs.some(x=>x.status==='done'&&x.diagnostics?.requestAudit?.submittedAt===11));
  // A later failure BEFORE submission must get a separate job and never re-report the 502.
  const bad=await fail(f.app.generate(2,true,'missing-id',null,'replace'));assert.match(bad.message,/已不存在/);
  await ui.export();const pre=ui.report.tasks.find(x=>x.diagnostics?.stage==='not-submitted');assert(pre);assert.notEqual(pre.diagnostics.attemptId,r.jobId);
  assert.equal(pre.diagnostics.requestAudit,null);assert.equal(pre.diagnostics.errorStatus,null);assert.equal(pre.diagnostics.metadataStorage,null);
 }finally{f.app.close();}
});
test('first image failure and hosted service variants record real host options, bindings and error without returning any image facts',async()=>{
 for(const [flags,method] of [[{},'tavo.image.generate'],[{gptImageViaTavo:true},'gpt-image-via-tavo'],[{seedreamViaTavo:true},'seedream-via-tavo']]){
  let wire;const provider=createProvider({image:{generate:async(p,o)=>{wire=structuredClone(o);throw {message:'temporary failure',response:{status:502,data:{error:{message:'current remote failure',code:'UPSTREAM'}}}};}}},core);
  const e=await fail(provider.generate({...plain,...flags,options:{size:'512x512'}},job,guard));const a=e.attempt.requestAudit;
  assert.equal(e.source,method);assert.equal(e.statusCode,502);assert.equal(e.details,'current remote failure');assert.equal(e.code,'UPSTREAM');assert.equal(a.submissionState,'submitted-to-host');assert.deepEqual(a.promptTransportAudit.options,wire);
  const d=core.Status.recordDiagnostics({jobId:job.id,status:'failed',imageAttempt:e.attempt,images:[]},false);
  assert.equal(d.seedVerification.returnedSeed,null);assert.equal(d.metadataStorage,null);assert.equal(d.providerFields,null);
 }
});
test('direct providers preserve actual POST body/route/status on rejection and never log key, headers or reference bytes',async t=>{
 const key='private-test-credential',png=Buffer.alloc(24);png.set([137,80,78,71,13,10,26,10]);png.writeUInt32BE(64,16);png.writeUInt32BE(64,20);const data=png.toString('base64');
 const reference='files/global/reference.png',url='https://example.invalid/v1/images/generations';
 let sent; t.mock.method(globalThis,'fetch',async(u,o)=>{sent={url:u,body:JSON.parse(o.body)};return Response.json({error:{code:'TEMP',message:'service unavailable '+key}},{status:502});});
 const conn={endpoint:url,model:'test-model',key};
 const cases=[
  ['novelai-direct',{officialDirect:true,staticDirect:true,directProvider:'official'},{}],
  ['novelai-compatible-direct',{officialDirect:true,staticDirect:false,directProvider:'thirdparty'},{referenceImages:[reference]}],
  ['openai-compatible-direct',{officialDirect:true,staticDirect:true,directProvider:'thirdparty',directSettings:{apiFormat:'openai'}},{}],
  ['hamubox-direct',{hamuboxDirect:true},{}],
  ['seedream-sync',{hamuboxDirect:true,seedreamConnection:conn,seedreamProtocol:'sync'},{referenceImages:[reference]}],
  ['seedream-async',{hamuboxDirect:true,seedreamConnection:conn},{referenceImages:[reference]}],
  ['gpt-image-direct',{hamuboxDirect:true,gptImageConnection:conn,gptImageEdit:true,gptImageSize:'512x512'},{referenceImages:[reference]}]
 ];
 for(const [method,flags,opts] of cases){
  sent=null;const tgt={variable:{get:async()=>flags.officialDirect?{apiKey:key,apiFormat:'native',thirdParty:{url:'https://example.invalid/v1',apiKey:key}}:key},file:{load:async(_p,o)=>o.encoding==='base64'?data:'data:image/png;base64,'+data}};
  const err=await fail(createProvider(tgt,core).generate({...plain,...flags,options:opts},job,guard));assert(sent,method+' '+err.message);
  const a=err.attempt.requestAudit,w=a.wireAudit;assert.equal(err.statusCode,502);assert.match(err.details,/service unavailable/);
  assert.equal(a.method,method);assert.equal(a.submissionState,'http-dispatch-attempted');assert.equal(w.method,'POST');assert.equal(w.endpoint,sent.url);assert.equal(w.body.model,sent.body.model);assert.equal(w.input,plain.prompt);
  assert.doesNotMatch(JSON.stringify([a,err.message,err.details]),new RegExp(key+'|'+data.slice(0,16)));assert.equal(w.imagePayloadIncluded,(opts.referenceImages||[]).length>0);
 }
});
test('preflight, storage uncertainty and legacy/missing audit do not invent a submission or inherit another image',async()=>{
 let submitted=0;const onSubmitted=()=>submitted++;
 let err=await fail(createProvider({variable:{get:async()=>null}},core).generate({...plain,officialDirect:true,staticDirect:true},job,guard,()=>{},onSubmitted));assert.equal(submitted,0);
 assert.equal(err.attempt.requestAudit.submittedAt,null);assert.equal(err.attempt.requestAudit.submissionState,'not-submitted');assert(!err.attempt.requestAudit.wireAudit);
 err=await fail(createProvider({image:{generate:async()=>({path:'files/chat/missing.png'})},file:{exists:async()=>false}},core).generate(plain,job,guard,()=>{},onSubmitted));assert.equal(submitted,1);
 assert.equal(err.code,'IMAGE_STORAGE_FAILED');assert.equal(err.attempt.stage,'save-or-verify');assert(err.attempt.requestAudit.submittedAt);
 const legacy=core.Status.recordDiagnostics({status:'failed',jobId:'missing',currentImageId:'old',images:[{id:'old',seed:109,metadata:{metadataStorage:'x'},requestAudit:{method:'OLD'}}]},false);
 assert.equal(legacy.requestAudit,null);assert.equal(legacy.submissionState,'unknown');assert.equal(legacy.seedVerification.returnedSeed,null);
});

test('NAI native-JSON and NAI5 task routes preserve the actual encoded structure when their server refuses it',async t=>{
 let sent; t.mock.method(globalThis,'fetch',async(u,o)=>{sent={u,b:JSON.parse(o.body)};return new Response('Upstream service temporarily unavailable',{status:502});});
 for(const [endpoint,syntax,kind] of [['https://example.invalid/v1/nai/generate-image','nai45-pipe','native-json'],['https://api.hamubox.com/v1/novelai/tasks','nai5-pipe','nai-task']]){
  const provider=createProvider({variable:{get:async()=>({thirdParty:{url:endpoint,apiKey:'demo-relay-key'}})}},core);
  const e=await fail(provider.generate({...plain,format:'nai45',syntax,officialDirect:true,staticDirect:true,directProvider:'thirdparty',sections:{base:plain.prompt},options:{}},job,guard));
  assert(sent,kind+' '+e.message);const a=e.attempt.requestAudit;assert.equal(a.wireAudit.apiFormat,kind);assert.deepEqual(a.wireAudit.body,sent.b);
  assert.equal(a.wireAudit.endpoint,sent.u);assert.equal(e.statusCode,502);assert.match(e.details,/Upstream service temporarily unavailable/);
 }
});
test('async polling failure retains the original POST and sanitized upstream error rather than a second submit or poll URL',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{calls.push([url,options.method||'GET']);return calls.length===1?Response.json({id:'demo_task',status:'queued'}):Response.json({error:{code:'TASK_TEMP',message:'poll unavailable'}},{status:503});});
 const promise=fail(createProvider({variable:{get:async()=>'test-private-key'}},core).generate({...plain,hamuboxDirect:true},job,guard));
 await new Promise(r=>setImmediate(r));t.mock.timers.tick(5000);const e=await promise;
 assert.equal(e.statusCode,503);assert.equal(e.attempt.stage,'poll');const a=e.attempt.requestAudit;assert.equal(a.wireAudit.endpoint,calls[0][0]);assert.equal(a.wireAudit.input,plain.prompt);
 assert.equal(a.wireAudit.method,'POST');assert.equal(a.taskId,'demo_task');assert.equal(calls.length,2);assert.equal(calls[1][1],'GET');assert.match(e.details,/poll unavailable/);
});
test('redaction does not modify the submitted values or expose structured secrets, signed URLs or inline reference bytes in a failed report',async()=>{
 const secret='fakePrivateSecretExample',bytes='aW1hZ2VCaW5hcnlFeGFtcGxl';let sent;
 const provider=createProvider({image:{generate:async(_,opt)=>{sent=opt;throw Object.assign(Error('HTTP 502; failed https://example.invalid/link?sig='+secret),{details:{key:secret,Authorization:'Bearer '+secret,body:'image=data:image/png;base64,'+bytes}});}}},core);
 const e=await fail(provider.generate({...plain,options:{extraBody:{key:secret,token:secret},referenceImages:['data:image/png;base64,'+bytes]}},job,guard));
 assert.equal(sent.extraBody.key,secret);assert.equal(sent.referenceImages[0],'data:image/png;base64,'+bytes);
 const dump=JSON.stringify({audit:e.attempt,error:e.message,detail:e.details});assert(!dump.includes(secret));assert(!dump.includes(bytes));assert.equal(e.statusCode,502);
});
