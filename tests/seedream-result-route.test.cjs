'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generate}=require('../src/hamubox-direct.cjs');
const endpoint='https://relay.example/v1/images/generations', imageUrl='https://relay.example/v1/tasks/task_1/artifacts/image/content', manifest='https://relay.example/v1/tasks/task_1/artifacts', signed='https://cdn.example/result.png?signature=abc';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX4sAAAAASUVORK5CYII=','base64');
const spec={seedreamProtocol:'sync',seedreamConnection:{endpoint,model:'seedream-5.5-overseas',key:'test-key'},prompt:'A quiet studio',hamuboxResolution:'1.5k',options:{aspectRatio:'1:1'}};
const submitted=(url=imageUrl,headers={})=>Response.json({data:[{url}]},{headers});
const unavailable=()=>Response.json({error:{code:'artifact_not_ready',message:'Task artifacts are not ready'}},{status:409});
const list=(items=[{key:'image',mime_type:'image/png',delivery_required:true,delivery:{download_url:signed,expires_at:9999999999}}])=>Response.json({code:'success',data:{id:'task_1',artifacts:items}});
function fixture(t,responses){
  const calls=[], store=new Map();
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options});assert.ok(responses.length,'unexpected extra fetch');
    return responses.shift();
  });
  return {calls,store,tavo:{variable:{get:async name=>store.get(name),set:async(name,value)=>store.set(name,value)}}};
}
const flush=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
test('normal sync response stays on direct URL and preserves existing pixel request',async t=>{
  const f=fixture(t,[submitted(),new Response(png)]);
  const r=await generate(f.tavo,spec,async()=>{});
  assert.equal(r.data,'data:image/png;base64,'+png.toString('base64'));
  assert.equal(f.calls.length,2);
  assert.equal(JSON.parse(f.calls[0].options.body).size,'1536x1536');
  assert.equal(f.calls[1].options.headers,undefined);
  assert.equal(r.directAudit.download.route,'direct');
  assert.equal(f.store.size,0);
});
test('409 download falls back to original manifest, caches successful route, and uses it on next request',async t=>{
  const f=fixture(t,[submitted(),unavailable(),list(),new Response(png),submitted(),list(),new Response(png)]);
  const a=await generate(f.tavo,spec,async()=>{});
  assert.equal(a.directAudit.response.status,200);
  assert.equal(a.directAudit.download.initialStatus,409);
  assert.equal(a.directAudit.download.route,'artifacts');
  assert.equal(f.calls[2].url,manifest);
  assert.equal(f.calls[2].options.headers.Authorization,'Bearer test-key');
  assert.equal(f.calls[2].options.headers['X-Senjix-Response-Version'],'1');
  assert.equal(f.calls[3].url,signed); assert.equal(f.calls[3].options.headers,undefined);
  assert.equal(f.calls[3].options.credentials,'omit');
  const b=await generate(f.tavo,spec,async()=>{});
  assert.equal(b.directAudit.download.route,'artifacts');
  assert.deepEqual(f.calls.map(x=>x.url),[endpoint,imageUrl,manifest,signed,endpoint,manifest,signed]);
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,2);
  assert.ok(!JSON.stringify(Array.from(f.store.entries())).includes('test-key'));
});
test('request ID recovers an original task without resubmitting',async t=>{
  const opaque='https://cdn.example/pending.png';
  const f=fixture(t,[submitted(opaque,{'X-Oneapi-Request-Id':'req_1'}),unavailable(),Response.json({code:'success',data:{id:'task_1',status:'completed'}}),list(),new Response(png)]);
  const r=await generate(f.tavo,spec,async()=>{});
  assert.equal(f.calls[2].url,'https://relay.example/v1/tasks/by-request/req_1');
  assert.equal(r.directAudit.taskId,'task_1');
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,1);
});
test('no task receipt: retry the same original URL only after artifact_not_ready',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const opaque='https://cdn.example/pending.png';
  const f=fixture(t,[submitted(opaque),unavailable(),new Response(png)]);
  const pending=generate(f.tavo,spec,async()=>{});
  await flush();t.mock.timers.tick(5000);
  const r=await pending;
  assert.equal(r.directAudit.download.directAttempts,2);
  assert.deepEqual(f.calls.map(x=>x.url),[endpoint,opaque,opaque]);
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,1);
});
test('pending or expired signed delivery refreshes the manifest of the same original task',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const f=fixture(t,[submitted(),unavailable(),list([{key:'image',mime_type:'image/png',delivery_required:true}]),list(),new Response(png)]);
  const pending=generate(f.tavo,spec,async()=>{});
  await flush();t.mock.timers.tick(5000);
  const r=await pending;
  assert.equal(r.directAudit.download.manifestAttempts,2);
  assert.deepEqual(f.calls.map(x=>x.url),[endpoint,imageUrl,manifest,manifest,signed]);
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,1);
});
test('learned route failure falls back to direct without new generation; different API config starts direct',async t=>{
  const f=fixture(t,[submitted(),unavailable(),list(),new Response(png),submitted(),Response.json({code:'broken',message:'unavailable'},{status:500}),new Response(png),submitted(),new Response(png)]);
  await generate(f.tavo,spec,async()=>{});
  const b=await generate(f.tavo,spec,async()=>{});
  assert.equal(b.directAudit.download.route,'direct');
  assert.equal(f.calls[6].url,imageUrl);
  const c=await generate(f.tavo,{...spec,seedreamConnection:{...spec.seedreamConnection,model:'other-model'}},async()=>{});
  assert.equal(c.directAudit.download.route,'direct');
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,3);
});
test('generation POST 409 never retries or fetches artifacts',async t=>{
  const f=fixture(t,[unavailable()]);
  await assert.rejects(generate(f.tavo,spec,async()=>{}),e=>e.code==='artifact_not_ready'&&e.imageStage==='http-submit');
  assert.equal(f.calls.length,1);
});
test('base64 result bypasses both URL routes',async t=>{
  const f=fixture(t,[Response.json({data:[{b64_json:png.toString('base64')}]})]);
  const r=await generate(f.tavo,spec,async()=>{});
  assert.equal(r.data,'data:image/png;base64,'+png.toString('base64'));
  assert.equal(f.calls.length,1);
});

test('provider entry point downloads delayed artifact and saves one verified image with the route audit',async t=>{
  const {createProvider}=require('../src/provider.cjs');
  const core=require('../src/core.cjs');
  const f=fixture(t,[submitted(),unavailable(),list(),new Response(png)]);
  const saved=[];
  f.tavo.file={
    save:async(name,data,opts)=>{saved.push({name,data,opts});return 'files/global/'+name;},
    exists:async()=>true,
    load:async()=>png.toString('base64')
  };
  const result=await createProvider(f.tavo,core).generate({...spec,hamuboxDirect:true},{id:'delayed',filename:'ad_image_delayed.png'},async()=>{});
  assert.equal(saved.length,1);
  assert.equal(result.pointer,'files/global/ad_image_delayed.png');
  assert.equal(result.requestAudit.response.status,200);
  assert.equal(result.requestAudit.download.route,'artifacts');
  assert.equal(f.calls.filter(x=>x.options.method==='POST').length,1);
});
