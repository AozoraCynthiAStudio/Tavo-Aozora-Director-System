
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const services=['nai45','nai5','generic','gpt-image','seedream'];
const format=s=>['nai45','nai5'].includes(s)?'nai45':'generic';
const settings=s=>({imageService:s,format:format(s),naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
const set=(f,s)=>f.app.saveConfig(settings(s));
const count=(v,tag)=>String(v).split(tag).length-1;
const marker='【反模板】';
const E=top=>core.Wardrobe.normalizeEquipment({TOP:[{name:top,visible:true}]});
const dnas=[
 {schema:1,slots:{typeAge:'adult woman, 42 years old',hair:'short silver hair',eyes:'deep brown eyes',face:'angular face',build:'broad shoulders'}},
 {schema:1,slots:{typeAge:'adult man, 59 years old',hair:'short dark hair',eyes:'blue eyes',face:'round face',build:'stocky build'}}
];
const concise=['adult woman, 42 years old, short silver hair, deep brown eyes, angular face, broad shoulders','adult man, 59 years old, short dark hair, blue eyes, round face, stocky build'];
const visual=['adult woman, 42 years old, short silver hair, thoughtful expressive deep brown eyes, dignified angular face, broad shoulders','adult man, 59 years old, short dark hair, amused bright blue eyes, gentle rounded face, stocky build'];
const actors=dnas.map((registrationDNA,i)=>({name:i?'Bea':'Alice',form:'默认形态',registrationDNA,identity:core.DNA.snapshotIdentity(registrationDNA),portraitAppearance:visual[i],equipment:E(i?'plaid coat':'gray work jacket')}));
const profiles=actors.map(({name,form,registrationDNA,identity},i)=>({name,form,registrationDNA,identity,nai5Face:{faceJaw:i?'round jaw':'angular jaw'}}));
const body='两位成年人在旧修理间检查一台黄铜台灯，工具和旧木桌是场景的组成部分。';
const scene='medium close-up, two adults inspecting an old brass desk lamp on a scratched wooden work table, tools arranged beside it, cool daylight through a dusty window';
const plan={scene,description:body,characters:actors};
const targetRows=service=>actors.map((a,index)=>({index,name:a.name,form:a.form,text:(service==='nai45'?concise:visual)[index]}));
function check(prompt,service,scope='scene'){
 if(service==='nai45'){
  assert.equal(count(prompt,marker),0);
  assert.doesNotMatch(prompt,/【NAI 5 通用审美|【通用视觉审美/);
  return;
 }
 assert.equal(count(prompt,marker),1);
 assert.match(prompt,/身份、性格、气质不是固定的视觉模板/);
 assert.match(prompt,/不凭标签套用俗套的五官、体型、姿态、表情、装束或妆容/);
 assert.match(prompt,/明确事实、情绪、特殊造型和玩家要求优先/);
 assert.match(prompt,/不因年龄、性别或职业套同一张脸和身材/);
 if(scope==='scene'){
  assert.match(prompt,/环境、物品、主题和题材也不是固定模板/);
  assert.match(prompt,/具体地点、时代、用途、叙事重点与所选画风/);
  assert.match(prompt,/构图、光色、材质和布局/);
  assert.match(prompt,/保持已确定内容和性质/);
 }else assert.doesNotMatch(prompt,/环境、物品、主题和题材/);
}
test('common anti-template rule for four target models, every director mode, isolated NAI4.5 and NAI5 face-only companion',()=>{
 for(const service of services){
  for(const [kind,storyInput,visualOnly,sceneSelection] of [['story_cg',body,false,undefined],['story_cg',body,true,'saved-reply'],['story_cg','',false,undefined],['character_intro','',false,undefined]]){
   const request={id:'test',kind,storyInput,request:'保留台灯和磨损的桌子',targetName:'Alice',sceneSelection,config:settings(service)};
   const instruction=core.buildInstruction(request,rules,profiles,{visualOnly});
   check(instruction,service);
   if(service==='gpt-image'||service==='seedream')assert.doesNotMatch(instruction,/成年女性精致漂亮|成年男性按年龄和气质呈现清秀/);
  }
 }
 check(core.RuleCompiler.nai5VisualAesthetic('face'),'nai5','face');
 assert.equal(core.RuleCompiler.visualAesthetic('nai45'),'');
 assert.match(core.RuleCompiler.targetAppearanceRule('nai45'),/目标 NAI 4.5 只保留本帧可见的简洁英文事实标签/);
 for(const service of services.filter(s=>s!=='nai45')){
  const text=core.RuleCompiler.targetAppearanceRule(service);
  assert.match(text,/画面外形.*实际要成图/);
  assert.doesNotMatch(text,/窄眼和清冷/);
 }
});
test('actual prepared story uses distinct visual presentation, environment and objects for all five targets with unchanged DNA, no added text on redraw',async()=>{
 for(const service of services){
  const f=fixture([],profiles);await f.app.load();
  try{
   await set(f,service);const initial=structuredClone(f.app.snapshot().profiles);
   const {prep}=await turn(f,{mid:2,body,plan});check(prep.text,service);
   const image=(await f.app.readRecord(2)).images[0];
   assert.equal(f.textCalls,0);
   assert.match(image.prompt,/old brass desk lamp/);assert.match(image.prompt,/scratched wooden work table/);
   assert.match(image.prompt,/cool daylight/);assert.match(image.prompt,/gray work jacket/);assert.match(image.prompt,/plaid coat/);
   assert.match(image.prompt,/42 years old/);assert.match(image.prompt,/59 years old/);
   assert.match(image.prompt,/broad shoulders/);assert.match(image.prompt,/stocky build/);
   if(service==='nai45')assert.doesNotMatch(image.prompt,/dignified angular face|gentle rounded face|thoughtful expressive|amused bright/);
   else {
    assert.match(image.prompt,/dignified angular face/);assert.match(image.prompt,/gentle rounded face/);
    assert.match(image.prompt,/thoughtful expressive deep brown eyes/);assert.match(image.prompt,/amused bright blue eyes/);
   }
   assert.doesNotMatch(image.prompt,/反模板|气质不是固定的视觉模板/);
   assert.deepEqual(image.plan.characters.map(c=>c.registrationDNA),dnas.map(d=>core.DNA.snapshot(d)));
   assert.deepEqual(f.app.snapshot().profiles,initial);
   await f.app.generate(2,true,image.id);assert.equal(f.textCalls,0);
  }finally{f.app.close();}
 }
});
test('actual 20 cross-model routes include shared anti-template instruction only for natural-language target, keep separate appearance and cache',async()=>{
 for(const from of services){
  const f=fixture([],profiles);await f.app.load();
  try{
   await set(f,from);await turn(f,{mid:2,body,plan});const original=(await f.app.readRecord(2)).images[0];
   let text=0;
   f.tavo.generate=async instruction=>{
    text++;
    const data=JSON.parse(instruction.slice(instruction.lastIndexOf('\n')+1));
    assert.equal(data.sourceService,from);check(instruction,data.targetService);
    if(data.targetService==='nai45')assert.match(instruction,/去掉仅来自其他模型的审美修饰/);
    return JSON.stringify({scene,targetAppearances:targetRows(data.targetService)});
   };
   for(const to of services.filter(s=>s!==from)){
    await set(f,to);
    const image=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(image.languageAudit.redrawAdaptation.status,'converted');
    assert.equal(image.languageAudit.redrawAdaptation.appearanceStatus,'converted');
    if(to==='nai45')assert.doesNotMatch(image.prompt,/dignified angular face|gentle rounded face|thoughtful expressive|amused bright/);
    else {assert.match(image.prompt,/dignified angular face/);assert.match(image.prompt,/gentle rounded face/);}
    assert.deepEqual(image.plan.characters.map(c=>c.registrationDNA),original.plan.characters.map(c=>c.registrationDNA));
    const again=(await f.app.generate(2,true,image.id)).images.at(-1);
    assert.equal(again.languageAudit.redrawAdaptation.status,'reused');assert.equal(again.prompt,image.prompt);
   }
   assert.equal(text,4);
  }finally{f.app.close();}
 }
});
test('actual supplement, new-scene and ordinary tune carry one shared rule in all natural targets, not NAI4.5, without extra text requests',async()=>{
 for(const service of services){
  const f=fixture([],profiles);await f.app.load();
  try{
   await set(f,service);f.messages.set(2,{id:2,index:2,role:'assistant',content:body});
   let countText=0;
   f.tavo.generate=async instruction=>{countText++;check(instruction,service);return core.VisualProtocol.format(plan,'protocol');};
   await f.app.supplement(2,'保留旧台灯及两人的自然状态');
   const image=(await f.app.readRecord(2)).images[0];assert.equal(countText,1);
   await f.app.tune(2,image.id,'同一情节从侧方取景',{method:'new-scene'});assert.equal(countText,2);
   f.tavo.generate=async instruction=>{countText++;check(instruction,service);return JSON.stringify({scene:scene+', side view',targetAppearances:targetRows(service)});};
   await f.app.tune(2,image.id,'稍微改变取景方向');assert.equal(countText,3);
   assert.equal(f.messages.get(2).content,body);
   const latest=(await f.app.readRecord(2)).images.at(-1);
   assert.match(latest.prompt,/side view/);
   if(service==='nai45')assert.doesNotMatch(latest.prompt,/dignified angular face|gentle rounded face/);
   else assert.match(latest.prompt,/dignified angular face/);
  }finally{f.app.close();}
 }
});
test('actual character candidate and existing single NAI5 face design use scope-appropriate anti-template rules',async()=>{
 const f=fixture();await f.app.load();
 try{
  await set(f,'nai5');f.setInput('');await f.app.queueNext({kind:'character_intro',targetName:'Alice',request:'照原有设定设计角色'});
  const input=await f.tavo.input.get();f.messages.set(1,{id:1,role:'user',content:input});
  const e={generationId:'anti-template-character',chatId:1,source:'reply',text:input};await f.app.prepare(e);check(e.text,'nai5');
  let calls=0;
  f.tavo.generate=async instruction=>{calls++;check(instruction,'nai5','face');return JSON.stringify({faceJaw:'defined jawline'});};
  e.text=core.VisualProtocol.format({...plan,scene:'medium close-up, a woman in the workshop',characters:[actors[0]]},'protocol');
  f.app.success(e);f.messages.set(2,{id:2,index:2,role:'assistant',content:e.text});
  await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});
  const image=(await f.app.readRecord(2)).images[0];assert.equal(calls,1);assert.match(image.prompt,/dignified angular face/);
  assert.deepEqual(f.app.snapshot().profiles,[]);
  await f.app.generate(2,true,image.id);assert.equal(calls,1);
 }finally{f.app.close();}
});
