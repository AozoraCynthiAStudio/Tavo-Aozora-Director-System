'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const cfg=s=>({imageService:s,format:['nai5','nai45'].includes(s)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
const short={id:'short-budget',name:'short',format:'nai5',positive:'game cg',negative:'lowres',useNegative:true};
const long={id:'long-budget',name:'long',format:'nai5',positive:'game cg, '+('refined illustration, cinematic lighting, '.repeat(24)),negative:'lowres',useNegative:true};
const old={id:'legacy-budget',name:'legacy',format:'nai45',positive:'clean lineart',negative:'lowres',useNegative:true};
const styles=[short,long,old];
const marker='【NAI 5 软预算】';
const planned=text=>Number(text.match(/以约 (\d+) Token 作为 Scene/)?.[1]);
const dna={schema:1,slots:{typeAge:'adult woman, 24 years old',hair:'long chestnut hair',eyes:'brown eyes',face:'oval face'}};
const actor={name:'Alice',form:'默认形态',identity:core.DNA.snapshotIdentity(dna),registrationDNA:dna,nai5Face:{faceJaw:'rounded chin'},equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:'cream knit cardigan',visible:true}]})};
const scene='1girl, medium close-up, a woman reads a book at a quiet cafe, warm window light';
const frame={scene,description:'她在咖啡馆靠窗读书。',characters:[actor]};
const profile={name:actor.name,form:actor.form,identity:actor.identity,registrationDNA:dna,nai5Face:actor.nai5Face};
test('NAI5 uses rough positive-style occupancy and shared remaining budget; long negative does not consume positive allocation',()=>{
 const small=core.nai5PlanningInstruction(short,cfg('nai5')),large=core.nai5PlanningInstruction(long,cfg('nai5'));
 assert.ok(planned(small)>planned(large));assert.ok(planned(large)>0);assert.ok(planned(small)<1471);
 assert.match(large,/当前所选画风约占 \d+ Token，剩余约 \d+ Token/);assert.match(large,/没有固定分栏上限/);assert.match(large,/超限，沿用现有整体估算及压缩兜底/);
 assert.equal(core.nai5PlanningInstruction({...short,negative:'bad quality, '.repeat(1000)},cfg('nai5')),small);
 assert.match(core.nai5PlanningInstruction({...long,positive:'high detail, '.repeat(1000)},cfg('nai5')),/剩余空间有限/);
 assert.doesNotMatch(core.nai5PlanningInstruction({...long,positive:'high detail, '.repeat(1000)},cfg('nai5')),/以约 0 Token/);
 assert.equal(core.nai5PlanningInstruction(short,cfg('nai45')),'');
});
test('director instruction receives one budget before scene rules in all V5 modes, not other services',()=>{
 for(const [kind,storyInput,visualOnly] of [['story_cg','A woman reads a book.',false],['story_cg','A woman reads a book.',true],['character_intro','',false],['story_cg','',false]]){
  for(const service of ['nai5','nai45','gpt-image','seedream','generic']){
   const text=core.buildInstruction({kind,storyInput,targetName:'Alice',config:cfg(service),style:long},rules,[profile],{visualOnly});
   if(service==='nai5'){
    assert.equal(text.split(marker).length-1,1);assert.ok(text.indexOf(marker)<text.indexOf('【画面选择】')||text.indexOf(marker)<text.indexOf('【动作焦点优先取景】'));
    assert.equal(planned(text),planned(core.nai5PlanningInstruction(long,cfg('nai5'))));
   }else assert.doesNotMatch(text,/NAI 5 软预算|预规划目标/);
  }
 }
});
test('actual app supplies selected style budget at preparation, rerolls reuse original and first cross-conversion supplies current target style',async()=>{
 const f=fixture([],[profile],styles);await f.app.load();
 try{
  await f.app.saveConfig({...cfg('nai5'),styleId:long.id});
  const {prep}=await turn(f,{mid:2,body:frame.description,plan:frame});
  assert.equal(planned(prep.text),planned(core.nai5PlanningInstruction(long,cfg('nai5'))));
  const image=(await f.app.readRecord(2)).images[0];assert.equal(image.budgetAudit.target,1471);assert.doesNotMatch(image.prompt,/预规划目标|Token/);
  const before=f.textCalls;await f.app.generate(2,true,image.id);assert.equal(f.textCalls,before);
  await f.app.saveConfig({...cfg('nai45'),styleId:old.id});
  await turn(f,{mid:4,body:frame.description,plan:frame});const source=(await f.app.readRecord(4)).images[0];
  await f.app.saveConfig({...cfg('nai5'),styleId:short.id});
  let calls=0;f.tavo.generate=async prompt=>{calls++;assert.equal(planned(prompt),planned(core.nai5PlanningInstruction(short,cfg('nai5'))));assert.equal(JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1)).targetService,'nai5');return JSON.stringify({scene});};
  const next=(await f.app.generate(4,true,source.id)).images.at(-1);assert.equal(calls,1);assert.equal(next.budgetAudit.target,1471);assert.equal(next.languageAudit.redrawAdaptation.status,'converted');
  await f.app.generate(4,true,next.id);assert.equal(calls,1);
 }finally{f.app.close();}
});
