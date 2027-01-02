'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../src/core.cjs');
const rules=require('../src/assets/director-rules.json');
const cfg=s=>({imageService:s,format:['nai5','nai45'].includes(s)?'nai45':'generic'});
const marker='【NAI 5 导演式画面表达】';
const style={id:'test-style',format:'nai5',positive:'game cg, artist:example',negative:'lowres',useNegative:true};
const dna={schema:1,slots:{typeAge:'adult woman, 24 years old',skin:'warm ivory skin',hair:'long chestnut hair',eyes:'brown eyes',face:'oval face',build:'pear-shaped figure, narrow sloped shoulders'}};
const actor={name:'Alice',form:'默认形态',identity:core.DNA.snapshotIdentity(dna),registrationDNA:dna,portraitService:'nai5',equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:'cream knit cardigan',visible:true}]})};
const scene='1girl, medium close-up. She sits in a quiet living room, morning light falls on her face and a book beside her.';
test('V5 native visual direction applies to all director entry paths only; face-design task and other targets retain old rules',()=>{
 for(const service of ['nai5','nai45','gpt-image','seedream','generic']){
  for(const [kind,storyInput,visualOnly] of [['story_cg','A woman reads a book.',false],['story_cg','A woman reads a book.',true],['story_cg','',false],['character_intro','',false]]){
   const text=core.buildInstruction({kind,config:cfg(service),storyInput,targetName:'Alice',sceneSelection:visualOnly?'saved-reply':undefined},rules,[],{visualOnly});
   if(service==='nai5'){
    assert.equal(text.split(marker).length-1,1);assert.match(text,/档案中有辨识价值的可见特征融入设计/);assert.match(text,/不能为了逐项复刻特征而破坏已经确定的整体美感/);assert.match(text,/静态身份事实与服装归各自人物栏/);
    assert.doesNotMatch(text,/背景只用最少线索说明地点/);
   }else assert.doesNotMatch(text,/NAI 5 导演式画面表达|NAI 5 人物画面外形/);
  }
 }
 assert.doesNotMatch(core.RuleCompiler.nai5VisualAesthetic('face'),/NAI 5 导演式画面表达/);
});
test('NAI5 per-frame appearance no longer silently clips at 600 characters, other targets retain their guard',()=>{
 const text='An elegant adult woman with warm ivory skin, long chestnut hair, brown eyes, an oval face and a pear-shaped figure, narrow sloping shoulders. '+('The visible design has a coherent silhouette and a poised presence. '.repeat(9))+'A small mole below her right eye.';
 assert.ok(text.length>600);assert.equal(core.validTargetAppearance(text,'','nai5'),text);assert.equal(core.validTargetAppearance(text,'','gpt-image'),'');
 const normalized=core.normalizedPlan({scene,characters:[{...actor,portraitAppearance:text}]});assert.equal(normalized.characters[0].portraitAppearance,text);
 const previous=core.normalizedPlan({scene,characters:[{...actor,portraitService:'gpt-image',portraitAppearance:text}]});assert.equal(previous.characters[0].portraitAppearance.length,600);
 assert.deepEqual(normalized.characters[0].registrationDNA,core.DNA.snapshot(dna));
});
test('V5 preserves the rendered natural phrase without appending an equivalent archive fragment; retains style, transport, budget and outfit',()=>{
 const text='A graceful 24-year-old woman with warm ivory skin, long chestnut hair, brown eyes, oval face, pear-shaped figure and narrow sloping shoulders.';
 const result=core.compose({scene,characters:[{...actor,portraitAppearance:text}]},style,cfg('nai5'));
 const char=result.sections.characters[0];assert.match(char.identity,/graceful/);assert.match(char.identity,/narrow sloping shoulders/);assert.doesNotMatch(char.identity,/narrow sloped shoulders/);
 assert.match(char.prompt,/cream knit cardigan/);assert.match(result.sections.base,/^game cg, artist:example/);assert.equal(result.syntax,'nai5-pipe');assert.equal(result.budgetAudit.target,1471);assert.match(result.sections.scene,/quiet living room/);
 const bad=core.compose({scene,characters:[{...actor,portraitAppearance:'A 24-year-old woman with broad shoulders'}]},style,cfg('nai5'));
 assert.match(bad.sections.characters[0].identity,/narrow sloped shoulders/);assert.doesNotMatch(bad.sections.characters[0].identity,/broad shoulders/);
});
