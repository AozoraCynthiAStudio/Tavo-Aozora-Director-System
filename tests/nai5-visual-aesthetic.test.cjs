'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const catalog=require('../src/assets/director-rules.json');
const marker='【NAI 5 通用审美】',faceMarker='【NAI 5 通用审美·人物】';
const style5={id:'test-nai5',name:'NAI5 test',format:'nai5',positive:'game cg, limited palette',negative:'lowres',useNegative:true};
const style45={id:'test-nai45',name:'NAI4.5 test',format:'nai45',positive:'fine lineart',negative:'lowres',useNegative:true};
const dna={schema:1,slots:{typeAge:'adult woman, 45 years old',height:'175 cm tall',hair:'short gray hair',eyes:'pale blue eyes',face:'angular face',build:'stocky build'}};
const actor={name:'Alice',form:'默认形态',identity:core.DNA.snapshotIdentity(dna),registrationDNA:dna,equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:'worn blue work jacket',visible:true}]})};
const body='她在老旧的木桌前修理一盏铜制旧台灯，工具摆在桌面，冷色的日光从窗户照进来。';
const scene='medium close-up, one adult woman repairs an old brass desk lamp on a worn wooden desk, tools beside the lamp, dusty workshop, cool daylight';
const frame={scene,description:body,characters:[actor]};
const count=(text,tag)=>String(text).split(tag).length-1;
const set=(f,imageService)=>f.app.saveConfig({imageService,format:['nai5','nai45'].includes(imageService)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo',...(['nai5','nai45'].includes(imageService)?{styleId:imageService==='nai5'?style5.id:style45.id}:{})});
function assertAesthetic(prompt){
 assert.equal(count(prompt,marker),1);
 for(const pattern of [/剧情事实、玩家明确要求、已定镜头和选定画风优先/,/年龄、五官差异、瞳色、体型、装束和特殊造型/,/气质鲜明/,/美貌设定优先保持美型/,/避免同义强调造成无依据的夸张/,/环境与物品符合地点、时代、用途和现状/,/空间布局、尺度、材质、摆放可信/,/主体清楚、构图有层次/,/光线和色彩与情绪协调/,/破旧、恐怖或其他特殊题材保持原有性质/,/不强套写实、电影感、固定色调、脸型或身材/,/不把本审美指令原样写入提示词/,/已登记的稳定DNA不改写/]){
  assert.match(prompt,pattern);
 }
}

test('shared NAI5 whole-picture aesthetic is inserted once for story, character, saved reply and independent scenes, not other models',()=>{
 const original=structuredClone(catalog);
 for(const [kind,storyInput,visualOnly,sceneSelection] of [['story_cg',body,false,undefined],['character_intro','',false,undefined],['story_cg',body,true,'saved-reply'],['story_cg','',false,undefined]]){
  for(const [service,format] of [['nai5','nai45'],['nai45','nai45'],['generic','generic'],['seedream','generic'],['gpt-image','generic']]){
   const request={id:'fixture',kind,storyInput,targetName:'Alice',sceneSelection,request:'保留破旧工作室和修理台灯的情节',config:{imageService:service,format},style:style5};
   const text=core.buildInstruction(request,catalog,[],{visualOnly});
   if(service==='nai5')assertAesthetic(text);
   else assert.equal(count(text,marker),0,service+' '+kind);
   assert.equal(count(text,faceMarker),0);
  }
 }
 assert.deepEqual(catalog,original);
});

test('actual story preparation includes the full visual rule, preserves selected object and person facts, and does not call text again on redraw',async()=>{
 const profile={name:actor.name,form:actor.form,identity:actor.identity,registrationDNA:dna,nai5Face:{faceJaw:'angular jawline'}};
 const f=fixture([],[profile],[style5,style45]);await f.app.load();
 try{
  await set(f,'nai5');
  const before=structuredClone(f.app.snapshot().profiles);
  const {prep}=await turn(f,{mid:2,input:'继续修理台灯',body,plan:frame});
  assertAesthetic(prep.text);
  const source=(await f.app.readRecord(2)).images[0];
  assert.equal(source.syntax,'nai5-pipe');
  assert.match(source.sections.base,/old brass desk lamp/);
  assert.match(source.sections.base,/worn wooden desk/);
  assert.match(source.sections.base,/dusty workshop/);
  assert.match(source.sections.base,/cool daylight/);
  assert.match(source.sections.characters[0].identity,/45 years old/);
  assert.match(source.sections.characters[0].identity,/stocky build/);
  assert.match(source.sections.characters[0].identity,/angular face/);
  assert.match(source.sections.characters[0].outfit,/worn blue work jacket/);
  assert.doesNotMatch(source.prompt,/NAI 5 通用审美|空间布局|主体清楚/);
  assert.equal(source.style.positive,style5.positive);
  assert.equal(f.textCalls,0);
  await f.app.generate(2,true,source.id);
  assert.equal(f.textCalls,0);assert.equal(f.calls,2);
  assert.deepEqual((await f.app.readRecord(2)).images[0].plan,source.plan);
  assert.deepEqual(f.app.snapshot().profiles,before);
 }finally{f.app.close();}
});

test('actual character candidate uses the full rule and the existing V5 face task gets only the shared character rule',async()=>{
 const f=fixture([],[],[style5,style45]);await f.app.load();
 try{
  await set(f,'nai5');
  f.setInput('');await f.app.queueNext({kind:'character_intro',targetName:'Alice',request:'保留成年人物原本的体型、年龄和脸型'});
  const input=await f.tavo.input.get();f.messages.set(1,{id:1,role:'user',content:input});
  const event={generationId:'aesthetic-char',chatId:1,source:'reply',text:input};await f.app.prepare(event);
  assertAesthetic(event.text);
  let faceCalls=0;
  f.tavo.generate=async prompt=>{
   faceCalls++;
   assert.equal(count(prompt,faceMarker),1);
   assert.equal(count(prompt,marker),0);
   assert.match(prompt,/气质鲜明/);
   assert.match(prompt,/避免同义强调造成无依据的夸张/);
   assert.match(prompt,/仅在本次允许补充的五官范围/);
   assert.doesNotMatch(prompt,/环境与物品符合地点/);
   return JSON.stringify({eyesBrows:'slightly upturned almond eyes',faceJaw:'angular jawline'});
  };
  event.text=core.VisualProtocol.format(frame,'protocol');f.app.success(event);
  f.messages.set(2,{id:2,index:2,role:'assistant',content:event.text});
  await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});
  const image=(await f.app.readRecord(2)).images[0];
  assert.equal(image.kind,'character_intro');assert.equal(faceCalls,1);assert.equal(f.calls,1);
  assert.equal(image.plan.characters[0].registrationDNA.slots.typeAge,dna.slots.typeAge);
  assert.equal(image.plan.characters[0].registrationDNA.slots.build,dna.slots.build);
  assert.equal(image.plan.characters[0].nai5Face.faceJaw,'angular jawline');
  assert.deepEqual(f.app.snapshot().profiles,[]);
  await f.app.generate(2,true,image.id);
  assert.equal(faceCalls,1);
 }finally{f.app.close();}
});

test('actual supplement/new scene and tuning use the full NAI5 rule in the existing request only',async()=>{
 const f=fixture([],[],[style5,style45]);await f.app.load();
 try{
  await set(f,'nai5');
  f.messages.set(2,{id:2,index:2,role:'assistant',content:body});
  let calls=0;
  f.tavo.generate=async prompt=>{calls++;assertAesthetic(prompt);return core.VisualProtocol.format(frame,'protocol');};
  await f.app.supplement(2,'保留老旧木桌、铜台灯与工具');
  const first=(await f.app.readRecord(2)).images[0];
  assert.equal(calls,1);assert.match(first.prompt,/old brass desk lamp/);
  await f.app.tune(2,first.id,'同一情节从侧面取景',{method:'new-scene',shot:'near'});
  assert.equal(calls,2);
  f.tavo.generate=async prompt=>{calls++;assertAesthetic(prompt);return JSON.stringify({scene:'medium close-up, side view, one adult woman repairs an old brass desk lamp on a worn wooden desk, tools beside the lamp, dusty workshop, cool daylight',changes:[],wardrobeUpdates:[]});};
  await f.app.tune(2,first.id,'稍微转到侧面');
  assert.equal(calls,3);
  assert.match((await f.app.readRecord(2)).images.at(-1).prompt,/old brass desk lamp/);
  assert.equal(f.messages.get(2).content,body);
 }finally{f.app.close();}
});

test('first cross-model conversion to NAI5 receives rule once; cached conversion, same-model redraw and target 4.5 do not',async()=>{
 const f=fixture([],[],[style5,style45]);await f.app.load();
 try{
  await set(f,'nai45');
  const {prep}=await turn(f,{mid:2,body,plan:frame});assert.equal(count(prep.text,marker),0);
  const source=(await f.app.readRecord(2)).images[0],before=structuredClone(source.plan);
  await set(f,'nai5');
  let calls=0;
  f.tavo.generate=async prompt=>{
   calls++;assertAesthetic(prompt);
   const data=JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1));
   assert.equal(data.targetService,'nai5');assert.match(data.scene,/old brass desk lamp/);
   return JSON.stringify({scene});
  };
  const n5=(await f.app.generate(2,true,source.id)).images.at(-1);
  assert.equal(calls,1);assert.deepEqual(n5.plan,before);
  assert.equal(n5.languageAudit.redrawAdaptation.status,'converted');
  assert.match(n5.prompt,/old brass desk lamp/);
  await f.app.generate(2,true,n5.id);await f.app.generate(2,true,source.id);assert.equal(calls,1);
  await set(f,'nai45');
  f.tavo.generate=async prompt=>{calls++;assert.equal(count(prompt,marker),0);assert.equal(JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1)).targetService,'nai45');return JSON.stringify({scene});};
  const n45=(await f.app.generate(2,true,n5.id)).images.at(-1);
  assert.equal(calls,2);assert.deepEqual(n45.plan,before);
  assert.equal((await f.app.readRecord(2)).images[0].prompt,source.prompt);
 }finally{f.app.close();}
});
