'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,core}=require('./helpers/equipment-fixture.cjs');

const image='data:image/png;base64,iVBORw0KGgo=';
const auxiliaryKey='global::aozora_director_auxiliary_text_v1';

test('a missing image edit connection leaves the pending task and input untouched',async t=>{
  const f=fixture();
  t.after(()=>f.app.close());
  f.vars.set('chat:1:aozora_director_v1.config',{imageService:'nai45',naiTransport:'tavo'});
  await f.app.load();
  const previous=await f.app.queueNext({kind:'story_cg',request:'上一项任务'});
  const draft=await f.tavo.input.get();
  await assert.rejects(f.app.queueNext({kind:'story_cg',referenceData:image}),/图生图接口/);
  assert.equal(await f.tavo.input.get(),draft);
  assert.deepEqual(f.vars.get('chat:1:aozora_director_v1.pending'),previous);
});

for(const service of ['gpt-image','seedream','nai5','nai45'])test(service+' queues an uploaded image without vision and uses its edit connection',async t=>{
  const f=fixture();
  t.after(()=>f.app.close());
  f.vars.set('chat:1:aozora_director_v1.config',{imageService:service,naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
  if(service==='nai45')f.vars.set('global::aozora_direct_official_v1',{officialGeneration:{width:832,height:1216}});
  if(service==='nai45')f.vars.set('global::aozora_motion_connection_v1',{provider:'thirdparty',thirdParty:{url:'https://edit.example/ai/generate-image',apiKey:'edit-key'}});
  else f.vars.set('global::aozora_reference_edit_v1',{[service]:{endpoint:'https://edit.example/v1/images/edits',model:'edit-model',key:'edit-key',protocol:'sync'}});
  const exists=f.tavo.file.exists,load=f.tavo.file.load;
  f.tavo.file.exists=path=>exists(path.replace(/^files\/chat\/(ad_reference_)/,'$1'));
  f.tavo.file.load=path=>load(path.replace(/^files\/chat\/(ad_reference_)/,'$1'));
  await f.app.load();
  f.setInput('继续');
  f.vars.set(auxiliaryKey,{enabled:true,url:'https://vision.example/v1/chat/completions',model:'vision-model',key:'test-key'});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('Reference uploads must not call the auxiliary API'));
  const queued=await f.app.queueNext({kind:'story_cg',request:'保留原图人物，把背景改成雨夜。',referenceData:image});
  const {pointer}=queued.uploadedReference;
  assert.equal(await f.tavo.file.load(pointer),image);
  const draft=await f.tavo.input.get();
  f.messages.set(1,{id:1,role:'user',content:draft});
  const prep={chatId:1,generationId:'edit',text:draft};
  await f.app.prepare(prep);
  assert.match(prep.text,/上传原图交给图生图模型/);
  assert(!prep.text.includes(image));
  const body='她站在雨夜街道。';
  const id=prep.text.match(/<ad-visual id="([^"]+)"/)[1];
  const text=body+'\n'+core.VisualProtocol.format({scene:'a woman standing in a rain-soaked street, night lighting',description:body,sourceExcerpt:body,characters:[]},id);
  const event={chatId:1,generationId:'edit',text};
  f.app.success(event);
  f.messages.set(2,{id:2,role:'assistant',content:event.text});
  await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});
  assert.equal(f.calls,1);
  const compiled=f.compiled[0];
  assert.deepEqual(compiled.options.referenceImages,[pointer]);
  assert.match(compiled.prompt,/Requested edit: 保留原图人物/);
  if(service==='nai45'){
    assert.equal(compiled.officialDirect,true);
    assert.equal(compiled.staticDirect,false);
    assert.equal(compiled.directProvider,'thirdparty');
    assert.deepEqual([compiled.directSettings.sizeMode,compiled.directSettings.width,compiled.directSettings.height],['custom',832,1216]);
  }else{
    const edit=compiled[{nai5:'nai5EditConnection',seedream:'seedreamConnection','gpt-image':'gptImageConnection'}[service]];
    assert.equal(edit.key,'edit-key');
  }
});

test('Seed favorites retain their original image source across edits and reload',async t=>{
  const f=fixture();
  t.after(()=>f.app.close());
  await f.app.load();
  await f.app.favorite({seed:42},'manual');
  assert.equal(f.app.snapshot().favorites[0].manual,true);
  const source={id:'image-original',messageId:'7',pointer:'files/chat/original.png',seed:42};
  await f.app.favorite(source,'from image');
  await f.app.favorite({...source,id:'image-later',pointer:'files/chat/later.png'},'updated');
  await f.app.load();
  assert.deepEqual(f.app.snapshot().favorites[0].source,{pointer:source.pointer,imageId:source.id,messageId:'7',chatId:'1'});
  assert.equal(f.app.snapshot().favorites[0].note,'updated');
});
