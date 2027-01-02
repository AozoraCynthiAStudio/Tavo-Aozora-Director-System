'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const cfg=s=>({imageService:s,format:['nai5','nai45'].includes(s)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
const style={id:'charm-test',format:'nai5',name:'test',positive:'game cg, artist:example',negative:'lowres',useNegative:true};
const actors=[{name:'Alice',gender:'adult woman, 28 years old',hair:'long chestnut hair',eyes:'brown eyes',face:'oval face',build:'pear-shaped figure, narrow sloped shoulders',outfit:'cream knit cardigan',charm:'An elegant, approachable woman with long chestnut hair, brown eyes, oval face and an upright pear-shaped figure, narrow sloping shoulders.'},{name:'Jon',gender:'adult man, 30 years old',hair:'short black hair',eyes:'gray eyes',face:'long narrow face',build:'slender build',outfit:'dark wool jacket',charm:'A composed, handsome man with short black hair, gray eyes, a long narrow face and a slender build, quietly attentive.'}].map(x=>{const registrationDNA={schema:1,slots:{typeAge:x.gender,hair:x.hair,eyes:x.eyes,face:x.face,build:x.build}};return {name:x.name,form:'默认形态',registrationDNA,identity:core.DNA.snapshotIdentity(registrationDNA),portraitAppearance:x.charm,portraitService:'nai5',nai5Face:{faceJaw:x.face},equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:x.outfit,visible:true}]})};});
const scene='1girl, 1boy, medium close-up. Two adults sit beside a cafe window; she turns naturally toward him with a gentle smile while he listens calmly, warm window light falls over their hands and the wooden table.';
const frame={scene,description:'两位成年人坐在咖啡馆窗边交谈。',characters:actors};
test('charm guidance is V5-only, explicitly covers all genders and protects ordinary traits and framing while planning shared budget',()=>{
 for(const service of ['nai5','nai45','gpt-image','seedream','generic']){
  const instruction=core.buildInstruction({kind:'story_cg',storyInput:frame.description,config:cfg(service),style},rules,actors);
  if(service==='nai5'){
   assert.equal(instruction.split('【NAI 5 导演式画面表达】').length-1,1);
   assert.match(instruction,/男女、人类或非人类/);assert.match(instruction,/独特魅力/);assert.match(instruction,/普通、粗犷、年长/);assert.match(instruction,/构图、姿态关系、环境与自然光影/);assert.match(instruction,/顶级商业游戏原画/);assert.match(instruction,/不将其翻译成凭空指定的神情/);assert.match(instruction,/不虚构剧情、动作、光效或妆容/);assert.match(instruction,/有视觉重心、光色协调/);assert.match(instruction,/不能为了逐项复刻特征而破坏已经确定的整体美感/);
   assert.match(instruction,/导演|光线/);assert.match(instruction,/没有固定分栏上限/);assert.match(instruction,/【NAI 5 软预算】Full 正面提示词按约1471/);
  }else assert.doesNotMatch(instruction,/不分男女，先让人物|主动完成美术构思|顶级商业游戏原画|不将其翻译成凭空指定的神情/);
 }
 assert.doesNotMatch(core.RuleCompiler.nai5VisualAesthetic('face'),/主动完成美术构思/);
});
test('mixed-gender actual app uses the whole-picture rule and preserves independent captions, style, stable archive and existing budget',async()=>{
 const profiles=actors.map(({name,form,identity,registrationDNA,nai5Face})=>({name,form,identity,registrationDNA,nai5Face}));
 const f=fixture([],profiles,[style]);await f.app.load();try{
  await f.app.saveConfig({...cfg('nai5'),styleId:style.id});
  const saved=structuredClone(f.app.snapshot().profiles);
  const {prep}=await turn(f,{mid:2,body:frame.description,plan:frame});assert.match(prep.text,/主动完成美术构思/);
  const image=(await f.app.readRecord(2)).images[0];assert.equal(image.syntax,'nai5-pipe');assert.equal(image.budgetAudit.target,1471);assert.equal(image.sections.characters.length,2);assert.equal(image.style.positive,style.positive);
  assert.match(image.sections.characters[0].identity,/elegant, approachable/);assert.match(image.sections.characters[1].identity,/composed, handsome/);assert.match(image.sections.characters[0].outfit,/cream knit cardigan/);assert.match(image.sections.characters[1].outfit,/dark wool jacket/);assert.match(image.sections.base,/warm window light/);
  assert.deepEqual(f.app.snapshot().profiles,saved);assert.equal(f.textCalls,0);const repeat=(await f.app.generate(2,true,image.id)).images.at(-1);assert.equal(repeat.prompt,image.prompt);assert.equal(f.textCalls,0);
 }finally{f.app.close();}
});
