'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const cfg={imageService:'nai5',format:'nai45',nai5Transport:'tavo'};
const equipment=name=>({TOP:[{name}]});
const A=equipment('black tailored blazer'),B=equipment('white lace dress');
const names=['Ada','Bea'],form='默认形态';
const profiles=[{name:'Ada',form,identity:'adult woman, long brown hair, brown eyes, oval face',nai5Face:{noseLips:'exaggerated bulbous nose'}},{name:'Bea',form,identity:'adult woman, long blue-black hair, narrow dark eyes, long narrow face',nai5Face:{faceJaw:'deep hollow cheeks'}}];
const scene='2girls, medium close-up, two women sit side by side on a sofa';
const a='A beautiful adult woman with long brown hair, brown eyes and a softly shaped oval face.';
const b='A refined, beautiful adult woman with long blue-black hair, narrow dark eyes and an elegant long narrow face.';
const raw='<ad-visual>\n场景：'+scene+'\n人物：Ada\n画面外形：'+a+'\n人物：Bea\n画面外形：'+b+'\n装备：'+JSON.stringify(A)+'\n关系：left of center\n</ad-visual>\n<ad-visual>\n人物：Bea\n装备：'+JSON.stringify(B)+'\n关系：right of center\n</ad-visual>\n<ad-wardrobe>\n'+JSON.stringify([{name:'Ada',equipment:A},{name:'Bea',equipment:B}])+'\n</ad-wardrobe>';
test('NAI5 malformed standalone split actor blocks recover named matching wardrobe; do not merge in story or other targets',()=>{
 const result=core.readDirectorOutput(raw,{kind:'story_cg',storyInput:'',config:cfg},profiles);
 assert.equal(result.plan.characters[0].equipment.TOP[0].name,'black tailored blazer');
 assert.equal(result.plan.characters[1].equipment.TOP[0].name,'white lace dress');
 assert.equal(result.plan.characters[1].relation,'right of center');
 const c=core.compose(result.plan,{},cfg);assert.match(c.sections.characters[0].prompt,/black tailored blazer/);assert.match(c.sections.characters[1].prompt,/white lace dress/);assert.doesNotMatch(c.sections.characters[1].prompt,/black tailored blazer/);
 for(const req of [{kind:'story_cg',storyInput:'story',config:cfg},{kind:'story_cg',storyInput:'',config:{imageService:'nai45',format:'nai45'}}]){
  assert.equal(core.readDirectorOutput(raw,req,profiles).plan.characters[1].equipment.TOP[0].name,'black tailored blazer');
 }
});
test('complete per-character artistic design dominates automatic face lists, preserves identity and no additional text calls on redraw',async()=>{
 const f=fixture([],profiles);await f.app.load();
 try{
  await f.app.saveConfig(cfg);
  const plan={scene,characters:profiles.map((p,i)=>({...p,portraitAppearance:i?b:a,portraitService:'nai5',equipment:core.Wardrobe.normalizeEquipment(i?B:A)}))};
  await turn(f,{mid:2,body:'两人坐在沙发上。',plan});
  const image=(await f.app.readRecord(2)).images[0];
  assert.match(image.sections.characters[0].prompt,/beautiful adult woman/);assert.match(image.sections.characters[1].prompt,/refined, beautiful adult woman/);
  assert.doesNotMatch(image.prompt,/exaggerated bulbous nose|deep hollow cheeks/);
  assert.match(image.sections.characters[1].prompt,/blue-black hair/);assert.equal(image.budgetAudit.target,1471);
  assert.equal(f.textCalls,0);
  const again=(await f.app.generate(2,true,image.id)).images.at(-1);assert.equal(again.prompt,image.prompt);assert.equal(f.textCalls,0);
 }finally{f.app.close();}
});
