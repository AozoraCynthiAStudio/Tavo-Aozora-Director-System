
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const {createProvider}=require('../src/provider.cjs');
const services=['nai45','nai5','generic','gpt-image','seedream'];
const style5={id:'test5',name:'test5',format:'nai5',positive:'limited palette, game cg',negative:'lowres',useNegative:true};
const style45={id:'test45',name:'test45',format:'nai45',positive:'delicate lineart',negative:'lowres',useNegative:true};
const styles=[style5,style45];
const dna={schema:1,slots:{typeAge:'adult woman, 24 years old',hair:'blue-black hair',eyes:'narrow near-black hooded eyes',face:'long narrow face with flat brows and thin lips',build:'slender build'}};
const actor={name:'Alice',form:'默认形态',identity:core.DNA.snapshotIdentity(dna),registrationDNA:dna,equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:'blue work jacket',visible:true}]}),nai5Face:{eyesBrows:'narrow hooded eyes',faceJaw:'long narrow face'}};
const pretty='adult woman, 24 years old, blue-black hair, expressive narrow near-black hooded eyes, refined proportions on a long face with flat brows and thin lips, slender build, elegant and composed';
const compact='adult woman, 24 years old, blue-black hair, narrow near-black hooded eyes, long narrow face, flat brows, thin lips, slender build';
const body='她在工作室里修理一台老式台灯。';
const scene='medium close-up, a woman repairs an old brass desk lamp on a scratched wooden table, cool daylight, tools arranged on the desktop';
const plan={scene,description:body,characters:[actor]};
const sourcePlan={...plan,characters:[{...actor,portraitAppearance:pretty}]};
const profile={name:actor.name,form:actor.form,identity:actor.identity,registrationDNA:dna,nai5Face:actor.nai5Face};
const set=(f,imageService,extra={})=>f.app.saveConfig({imageService,format:['nai5','nai45'].includes(imageService)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo',...extra});
const reply=(text,frame=scene)=>JSON.stringify({scene:frame,targetAppearances:[{index:0,name:'Alice',form:'默认形态',text}]});
const target=(p,i=0)=>JSON.parse(p.slice(p.lastIndexOf('\n')+1));
function png(){const b=Buffer.alloc(24);b.set([137,80,78,71,13,10,26,10]);b.writeUInt32BE(64,16);b.writeUInt32BE(64,20);return b;}
function zipped(){
 const b=png(),name=Buffer.from('image.png'),local=Buffer.alloc(30+name.length+b.length),central=Buffer.alloc(46+name.length),end=Buffer.alloc(22);
 local.writeUInt32LE(0x04034b50,0);local.writeUInt32LE(b.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(name.length,26);name.copy(local,30);b.copy(local,30+name.length);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt32LE(b.length,20);central.writeUInt32LE(b.length,24);central.writeUInt16LE(name.length,28);name.copy(central,46);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,10);end.writeUInt16LE(1,8);end.writeUInt32LE(central.length,12);end.writeUInt32LE(local.length,16);return Buffer.concat([local,central,end]);
}
test('new NAI5 director actual native wire uses coherent per-actor visual expression without duplicating known face, style and DNA unchanged',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{calls.push(JSON.parse(opt.body));return new Response(zipped(),{headers:{'Content-Type':'application/zip'}});});
 const f=fixture([], [profile], styles);t.after(()=>f.app.close());
 f.tavo.file.save=async(name,data,opts={})=>{const pointer='files/'+(opts.scope||'chat')+'/'+name;f.files.set('1:'+name,data);f.files.set('1:'+pointer,data);return pointer;};
 f.provider.generate=createProvider(f.tavo,core).generate;
 await f.app.load();await set(f,'nai5',{nai5Transport:'direct',styleId:style5.id});
 await f.app.saveGenerationSettings((await f.app.generationSettings()).relay,'mock-key-fixture-long-enough','https://api.yihan.art/api/ai/generate-image','thirdparty');
 const before=structuredClone(f.app.snapshot().profiles);
 const turnResult=await turn(f,{mid:2,body,plan:sourcePlan});
 assert.match(turnResult.prep.text,/画面外形.*实际要成图/);
 const original=(await f.app.readRecord(2)).images[0];
 const caption=calls[0].parameters.v4_prompt.caption.char_captions[0].char_caption;
 assert.match(caption,/refined proportions/);assert.match(caption,/expressive narrow near-black hooded eyes/);
 assert.equal((caption.match(/narrow near-black hooded eyes/g)||[]).length,1);assert.match(caption,/long narrow face/);assert.doesNotMatch(caption,/\blong face with flat brows/);assert.match(caption,/24 years old/);assert.match(caption,/slender build/);assert.match(caption,/blue work jacket/);
 assert.equal(original.requestAudit.wireAudit.v4Prompt.caption.char_captions[0].char_caption,caption);
 assert.deepEqual(original.plan.characters[0].registrationDNA,core.DNA.snapshot(dna));
 assert.deepEqual(f.app.snapshot().profiles,before);
 assert.equal(original.plan.characters[0].portraitService,'nai5');
 assert.equal(f.textCalls,0);
 await f.app.generate(2,true,original.id);assert.equal(f.textCalls,0);
 assert.equal(calls[1].parameters.v4_prompt.caption.char_captions[0].char_caption,caption);
});

test('all twenty cross-model pairs target-specific appearance and cached redraw; NAI4.5 returns compact facts, no source beauty or higher model five-facial words',async()=>{
 for(const from of services){
  const f=fixture([], [profile], styles);await f.app.load();
  try{
   await set(f,from);
   await turn(f,{mid:2,body,plan:from==='nai45'?plan:sourcePlan});
   const original=(await f.app.readRecord(2)).images[0],before=structuredClone(original.plan);
   let calls=0;
   f.tavo.generate=async prompt=>{
    calls++;const data=target(prompt);
    assert.equal(data.sourceService,from);assert.equal(data.characters[0].identity,original.plan.characters[0].identity);
    assert.match(prompt,/targetAppearances/);
    if(data.targetService==='nai45'){
      assert.match(prompt,/目标 NAI 4.5 只保留/);assert.equal(data.characters[0].sourceAppearance,undefined);
      return reply(compact,'medium close-up, 1girl, old brass desk lamp, scratched wooden table, cool daylight, repairing lamp');
    }
    return reply(pretty);
   };
   for(const to of services.filter(x=>x!==from)){
    await set(f,to);
    const converted=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(converted.languageAudit.redrawAdaptation.appearanceStatus,'converted',from+' -> '+to);
    assert.equal(converted.languageAudit.redrawAdaptation.targetService,to);
    assert.deepEqual(converted.plan.characters[0].registrationDNA,before.characters[0].registrationDNA);
    assert.equal(converted.plan.characters[0].identity,before.characters[0].identity);
    assert.match(converted.prompt,/blue-black hair/);assert.match(converted.prompt,/blue work jacket/);assert.match(converted.prompt,/old brass desk lamp/);
    if(to==='nai45'){
      assert.doesNotMatch(converted.sections.characters[0].identity,/elegant and composed|refined proportions/);
      assert.match(converted.sections.characters[0].identity,/long narrow face/);
    }else assert.match(converted.prompt,/refined proportions/);
    const reused=(await f.app.generate(2,true,converted.id)).images.at(-1);
    assert.equal(reused.languageAudit.redrawAdaptation.status,'reused');
    assert.equal(reused.prompt,converted.prompt);
   }
   assert.equal(calls,4);
   assert.deepEqual((await f.app.readRecord(2)).images.find(x=>x.id===original.id),original);
  }finally{f.app.close();}
 }
});

test('scope guards: NAI4.5 ignores NAI5 presentation, rejects missing age or injected style, non-visible faces remain cropped',()=>{
 const tagged={...sourcePlan,characters:[{...sourcePlan.characters[0],portraitService:'nai5'}]};
 const base45=core.compose(tagged,style45,{format:'nai45',imageService:'nai45'});
 assert.doesNotMatch(base45.sections.characters[0].identity,/refined proportions|elegant and composed/);
 assert.match(base45.sections.characters[0].identity,/long narrow face/);
 const off=core.compose({...tagged,scene:'close-up of hands, hands only, face out of frame, both hands hold a cup'},style5,{format:'nai45',imageService:'nai5'});
 assert.doesNotMatch(off.sections.characters[0].identity,/eyes|face|brows|lips/);
 assert.equal(core.validTargetAppearance('beautiful face, black hair',actor.identity),'');
 assert.equal(core.validTargetAppearance(compact+', artist:test',actor.identity),'');
});

test('post-reply supplement and character candidate use target portrait only, registered facts untouched',async()=>{
 const f=fixture([], [profile], styles);await f.app.load();
 try{
  await set(f,'nai5');
  f.messages.set(2,{id:2,index:2,role:'assistant',content:body});
  let calls=0;
  f.tavo.generate=async prompt=>{calls++;assert.match(prompt,/画面外形.*实际要成图/);return core.VisualProtocol.format(sourcePlan,'protocol');};
  await f.app.supplement(2,'保留台灯和原人物');
  assert.equal(calls,1);assert.match((await f.app.readRecord(2)).images[0].prompt,/refined proportions/);
  assert.equal(f.messages.get(2).content,body);
 }finally{f.app.close();}
});

test('malformed/misattributed target appearance falls back safely; failure diagnostics expose current target presentation and cache prevents second text request',async()=>{
 const f=fixture([], [profile], styles);await f.app.load();
 try{
  await set(f,'nai45');await turn(f,{mid:2,body,plan});
  const original=(await f.app.readRecord(2)).images[0];
  await set(f,'nai5');let texts=0;
  f.tavo.generate=async()=>{texts++;return JSON.stringify({scene,targetAppearances:[{index:0,name:'Wrong name',form:'默认形态',text:pretty}]});};
  const invalid=(await f.app.generate(2,true,original.id)).images.at(-1);
  assert.equal(invalid.languageAudit.redrawAdaptation.appearanceStatus,'fallback');
  assert.doesNotMatch(invalid.prompt,/refined proportions/);
  await set(f,'generic');
  f.tavo.generate=async()=>{texts++;return reply(pretty);};
  const provider=f.provider.generate;let first=true;
  f.provider.generate=async(...args)=>{if(first){first=false;throw Object.assign(Error('mock failure'),{attempt:{jobId:args[1].id,stage:'http-submit',requestAudit:{method:'tavo',submissionState:'submitted',prompt:args[0].prompt}}});}return provider(...args);};
  await assert.rejects(f.app.generate(2,true,original.id));
  const rec=await f.app.readRecord(2);
  assert.match(core.Status.recordDiagnostics(rec,false).requestAudit.prompt,/refined proportions/);
  assert.equal(rec.imageAttempt.languageAudit.redrawAdaptation.appearanceStatus,'converted');
  const recovered=(await f.app.generate(2,true,original.id)).images.at(-1);
  assert.equal(recovered.languageAudit.redrawAdaptation.status,'reused');assert.equal(texts,2);
 }finally{f.app.close();}
});

test('actual character candidate includes the target presentation and uses existing one face design call, never registers the aesthetic expression',async()=>{
 const f=fixture([],[],styles);await f.app.load();
 try{
  await set(f,'nai5');f.setInput('');await f.app.queueNext({kind:'character_intro',targetName:'Alice',request:'原设定的清冷成年人物'});
  const input=await f.tavo.input.get();f.messages.set(1,{id:1,role:'user',content:input});
  const event={generationId:'new-aesthetic-character',chatId:1,source:'reply',text:input};await f.app.prepare(event);
  assert.match(event.text,/画面外形.*实际要成图/);
  let calls=0;
  f.tavo.generate=async prompt=>{calls++;assert.match(prompt,/仅在本次允许补充的五官范围/);return JSON.stringify({faceJaw:'defined jawline'});};
  event.text=core.VisualProtocol.format(sourcePlan,'protocol');f.app.success(event);
  f.messages.set(2,{id:2,index:2,role:'assistant',content:event.text});await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});
  const image=(await f.app.readRecord(2)).images[0];
  assert.equal(calls,1);assert.match(image.prompt,/refined proportions/);assert.match(image.prompt,/defined jawline/);
  assert.equal(image.plan.characters[0].registrationDNA.slots.face,dna.slots.face);
  assert.deepEqual(f.app.snapshot().profiles,[]);
  await f.app.generate(2,true,image.id);assert.equal(calls,1);
 }finally{f.app.close();}
});
