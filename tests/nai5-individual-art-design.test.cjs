'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const cfg=s=>({imageService:s,format:['nai5','nai45'].includes(s)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo'});
const style={id:'individual-test',format:'nai5',name:'test',positive:'game cg',negative:'lowres',useNegative:true};
const form='默认形态';
const equip=core.Wardrobe.normalizeEquipment({TOP:[{name:'linen shirt',visible:true}]});
const actors=[
 {name:'Ada',form,identity:'adult woman, chestnut hair, brown eyes, soft oval face',portraitAppearance:'A refined adult woman with chestnut hair, softly contoured oval face and warm brown eyes.',portraitService:'nai5',equipment:equip},
 {name:'Bea',form,identity:'person',portraitAppearance:'An elegant adult woman with waist-length blue-black hair, narrow dark eyes and a long narrow face and thin lips.',portraitService:'nai5',appearanceOverrides:{hair:'waist-length straight blue-black hair, blunt bangs and jaw-length sidelocks'},equipment:equip}
];
const scene='2girls, medium close-up, two women sitting side by side near a window.';
test('V5 design guidance is per-character, includes nonhuman characters and budget-responsive single/multiple subjects',()=>{
 for(const service of ['nai5','nai45','seedream','gpt-image','generic']){
  for(const kind of ['story_cg','character_intro']){
   const prompt=core.buildInstruction({kind,targetName:'Ada',storyInput:kind==='story_cg'?'Two women sit.':'',config:cfg(service),style},rules,[]);
   if(service==='nai5'){
    assert.match(prompt,/让特征服务于美感而不是用特征清单推导美貌/);assert.match(prompt,/男女、人类或非人类/);
    assert.match(prompt,/单人画面预算充裕时/);assert.match(prompt,/不按人数硬均分/);assert.match(prompt,/每位必须分别写一行完整的「画面外形：」/);
    assert.match(prompt,/不能用人物类别标签代替外貌设计/);assert.match(prompt,/1471/);
   }else assert.doesNotMatch(prompt,/让特征服务于美感而不是用特征清单推导美貌|不按人数硬均分|每位必须分别写一行完整的「画面外形：」/);
  }
 }
});
test('bare person in a V5 draft uses matching registered facts; without a profile the explicit female type and current hair facts are used, not invented DNA',()=>{
 const input='<ad-visual>\n场景：'+scene+'\n人物：Bea\n外貌：person\n画面外形：'+actors[1].portraitAppearance+'\n本轮外貌：'+JSON.stringify(actors[1].appearanceOverrides)+'\n</ad-visual>';
 const req={kind:'story_cg',config:cfg('nai5')};
 const loose=core.readDirectorOutput(input,req,[]).plan.characters[0];
 assert.match(loose.identity,/^girl, /);assert.match(loose.identity,/blunt bangs/);assert.equal(loose.portraitAppearance,actors[1].portraitAppearance);assert.equal(loose.registrationDNA,undefined);
 const known={name:'Bea',form,identity:'adult woman, narrow dark eyes, long narrow face, thin lips'};
 const registered=core.readDirectorOutput(input,req,[known]).plan.characters[0];
 assert.equal(registered.identity,known.identity);
 assert.equal(core.readDirectorOutput(input,{...req,config:cfg('nai45')},[]).plan.characters[0].identity,'person');
 assert.equal(core.validTargetAppearance('person','','nai5'),'');
 assert.equal(core.validTargetAppearance('person','','gpt-image'),'person');
});
test('actual app preserves independent designed captions, exposes visual descriptions in audit, retains outfit, style, and 1471 budget; redraw no text calls',async()=>{
 const f=fixture([],[],[style]);await f.app.load();
 try{
  await f.app.saveConfig({...cfg('nai5'),styleId:style.id});
  await turn(f,{mid:2,body:'两名角色坐在窗边。',plan:{scene,characters:actors}});
  const record=await f.app.readRecord(2), image=record.images[0];
  assert.equal(image.sections.characters.length,2);
  assert.match(image.sections.characters[0].identity,/softly contoured (?:soft )?oval face/);assert.match(image.sections.characters[1].identity,/narrow dark eyes/);
  assert.match(image.sections.characters[1].identity,/blunt bangs/);assert.doesNotMatch(image.sections.characters[1].identity,/\bperson\b/);
  assert.match(image.sections.characters[1].identity,/^girl,/);assert.match(image.sections.base,/2girls|2 female characters/);
  assert.equal(record.directorOutputAudit.directorPlan.characters[1].portraitAppearance,actors[1].portraitAppearance);
  assert.equal(record.directorOutputAudit.directorPlan.characters[1].appearanceStatus,'designed');
  const report=core.generationRecord(record,image);assert.equal(report.directorPlan.characters[1].appearanceStatus,'designed');assert.equal(report.directorPlan.characters[1].portraitAppearance,actors[1].portraitAppearance);
  assert.equal(image.budgetAudit.target,1471);assert.equal(image.style.positive,style.positive);
  assert.deepEqual(f.app.snapshot().profiles,[]);assert.equal(f.textCalls,0);
  const again=(await f.app.generate(2,true,image.id)).images.at(-1);
  assert.equal(again.prompt,image.prompt);assert.equal(f.textCalls,0);
 }finally{f.app.close();}
});

