
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const {createProvider}=require('../src/provider.cjs');
const rules=require('../src/assets/director-rules.json');
const services=['nai5','gpt-image','seedream','generic'];
const cfg=s=>({imageService:s,format:['nai45','nai5'].includes(s)?'nai45':'generic',naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
const set=(f,s,extra={})=>f.app.saveConfig({...cfg(s),...extra});
const style5={id:'v5-fixture',format:'nai5',positive:'limited palette, game cg',negative:'lowres',useNegative:true};
const style45={id:'v45-fixture',format:'nai45',positive:'clean lineart',negative:'lowres',useNegative:true};
const styles=[style5,style45];
const dnas=[
 {schema:1,slots:{typeAge:'adult woman, 34 years old',height:'175 cm tall',skin:'fair skin',hair:'long chestnut hair',hairDetail:'side-swept bangs',eyes:'brown eyes',face:'oval face',build:'pear-shaped figure, narrow sloped shoulders',extra1:'mole below right eye'}},
 {schema:1,slots:{typeAge:'adult woman, 28 years old',height:'165 cm tall',skin:'pale skin',hair:'long blue-black hair',hairDetail:'blunt bangs',eyes:'narrow near-black hooded eyes',face:'long narrow face with flat brows and thin lips',build:'slender build'}}
];
const faces=[{faceJaw:'gentle rounded chin'},{eyesBrows:'sharp inner eye corners, level upper lids, tapered brow tails',noseLips:'straight nose bridge, small delicate tip, defined cupid bow',faceJaw:'subtle high cheekbones, angular jawline'}];
const E=name=>core.Wardrobe.normalizeEquipment({TOP:[{name,visible:true}]});
const actors=dnas.map((registrationDNA,i)=>({name:i?'Bea':'Alice',form:'默认形态',identity:core.DNA.snapshotIdentity(registrationDNA),registrationDNA,nai5Face:faces[i],equipment:E(i?'blue knit cardigan':'gray cotton coat')}));
const profiles=actors.map(({name,form,identity,registrationDNA,nai5Face})=>({name,form,identity,registrationDNA,nai5Face}));
const partial=['An elegant adult woman with chestnut hair, poised expression','A composed adult woman with long blue-black hair, narrow near-black hooded eyes, refined appearance'];
const body='两位成年人在工作室检查一本旧书，肩线与体型按各自的原有设定。';
const scene='medium close-up, two adult women sit beside a worn oak table and examine an open book';
const plan=(indexes=[0,1],service='nai5',texts=partial)=>({scene:indexes.length===1?'medium close-up, a woman examines an open book beside a worn oak table':scene,characters:indexes.map(i=>({...actors[i],portraitAppearance:texts[i],portraitService:service}))});
const protocolPlan=(indexes=[0,1])=>plan(indexes);
const hasFacts=(prompt,i,v5=false)=>{
 if(i===0){
  assert.match(prompt,/34 years old/);assert.match(prompt,/long chestnut hair/);assert.match(prompt,/side-swept bangs/);
  assert.match(prompt,/pear-shaped figure/);assert.match(prompt,/narrow sloped shoulders/);assert.match(prompt,/mole below right eye/);
  assert.doesNotMatch(prompt,/broad shoulders|wide shoulders/);
  if(v5)assert.match(prompt,/gentle rounded chin/);
 }else{
  assert.match(prompt,/28 years old/);assert.match(prompt,/long blue-black hair/);
  assert.match(prompt,/narrow near-black hooded eyes/);assert.match(prompt,/long narrow face/);assert.match(prompt,/flat brows/);assert.match(prompt,/thin lips/);assert.match(prompt,/blunt bangs/);
  if(v5)for(const fact of ['sharp inner eye corners','level upper lids','tapered brow tails','straight nose bridge','small delicate tip','defined cupid bow','subtle high cheekbones','angular jawline'])assert.ok(prompt.includes(fact),fact);
  else assert.doesNotMatch(prompt,/sharp inner eye corners|tapered brow tails|small delicate tip|angular jawline/);
 }
};
const portraitPrompt=(image,index)=>image.syntax==='seedream-natural-language'?image.sections.characters[index].prompt:image.sections.characters[index].identity;
test('actual app new single and two-person scenes preserve visible DNA, local aesthetics and NAI5 face slots across four natural targets, no extra text request',async()=>{
 for(const service of services){
  const f=fixture([],profiles,styles);await f.app.load();
  try{
   await set(f,service);const before=structuredClone(f.app.snapshot().profiles);
   await turn(f,{mid:2,body:'一位成年人坐在桌边看书。',plan:protocolPlan([1])});
   const single=(await f.app.readRecord(2)).images[0],one=portraitPrompt(single,0);
   hasFacts(one,1,service==='nai5');assert.match(one,/refined appearance/);
   await turn(f,{mid:4,body,plan:protocolPlan()});
   const dual=(await f.app.readRecord(4)).images[0],p0=portraitPrompt(dual,0),p1=portraitPrompt(dual,1);
   hasFacts(p0,0,service==='nai5');hasFacts(p1,1,service==='nai5');
   assert.match(p0,/poised expression/);assert.match(p1,/refined appearance/);
   assert.equal((p1.match(/narrow near-black hooded eyes/g)||[]).length,1);
   assert.match(dual.prompt,/worn oak table|old oak table/);assert.match(dual.prompt,/gray cotton coat/);assert.match(dual.prompt,/blue knit cardigan/);
   assert.deepEqual(dual.plan.characters.map(x=>x.registrationDNA),dnas.map(d=>core.DNA.snapshot(d)));
   assert.deepEqual(f.app.snapshot().profiles,before);assert.equal(f.textCalls,0);
   const again=(await f.app.generate(4,true,dual.id)).images.at(-1);assert.equal(f.textCalls,0);
   assert.equal(again.prompt,dual.prompt);
  }finally{f.app.close();}
 }
});
test('compiled photo and natural targets reject explicit shoulder, age, hair/eye conflicts and malformed presentation; valid partial ones restore visible facts',()=>{
 for(const service of services){
  const conflict=plan([0],service,['A 34-year-old woman with long chestnut hair, broad shoulders, pear-shaped figure']);
  const rendered=core.compose(conflict,{},cfg(service));assert.match(rendered.prompt,/narrow sloped shoulders/);assert.doesNotMatch(rendered.prompt,/broad shoulders/);
  assert.equal(rendered.languageAudit.targetAppearance.characters[0].status,'factual-fallback',service);
  const badAge=core.compose(plan([0],service,['A 25-year-old woman, elegant brown eyes']),{},cfg(service));
  assert.match(badAge.prompt,/34 years old/);assert.doesNotMatch(badAge.prompt,/25-year-old/);
  const bad=core.compose(plan([0],service,['artist:fixture, broad shoulders']),{},cfg(service));
  assert.doesNotMatch(bad.prompt,/artist:fixture/);assert.match(bad.prompt,/mole below right eye/);
  const local=core.compose(plan([0],service),{},cfg(service));assert.match(local.prompt,/poised expression/);assert.match(local.prompt,/mole below right eye/);assert.match(local.prompt,/34 years old/);
  const changed=plan([1],service,['','A composed woman with long blue-black hair and pale eyes']);
  changed.characters[0].appearanceOverrides={hair:'short red hair',eyes:'green eyes'};
  const updated=core.compose(changed,{},cfg(service));assert.match(updated.prompt,/short red hair/);assert.match(updated.prompt,/green eyes/);assert.doesNotMatch(updated.prompt,/blue-black hair|near-black hooded eyes/);
  if(service==='nai5')assert.doesNotMatch(updated.prompt,/sharp inner eye corners|level upper lids/);
 }
});
test('explicit hand-only cropping is respected by all upgraded targets even if their temporary appearance describes the full face',()=>{
 for(const service of services){
  const x=plan([0],service);x.scene='close-up of hands, hands only, face out of frame, hands hold an open book';
  const result=core.compose(x,{},cfg(service));
  assert.equal(result.renderAudit.crop,'hands');assert.doesNotMatch(result.sections.characters[0].prompt,/mole below right eye|rounded chin|oval face|brown eyes|long chestnut hair/);
  assert.match(result.prompt,/hands/);
 }
});
test('actual all twenty cross-model conversion directions preserve target-local facts and cached redraw; 4.5 receives only its concise facts',async()=>{
 const all=['nai45',...services];
 for(const from of all){
  const f=fixture([],profiles,styles);await f.app.load();
  try{
   await set(f,from);await turn(f,{mid:2,body,plan:protocolPlan()});
   const original=(await f.app.readRecord(2)).images[0];let conversions=0;
   f.tavo.generate=async instruction=>{
    conversions++;
    const data=JSON.parse(instruction.slice(instruction.lastIndexOf('\n')+1));assert.equal(data.sourceService,from);
    return JSON.stringify({scene,targetAppearances:actors.map((a,index)=>({index,name:a.name,form:a.form,text:data.targetService==='nai45'?a.identity:partial[index]}))});
   };
   for(const to of all.filter(x=>x!==from)){
    await set(f,to);const converted=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(converted.languageAudit.redrawAdaptation.status,'converted');
    if(to==='nai45'){
     assert.doesNotMatch(converted.prompt,/refined appearance|poised expression|sharp inner eye corners|angular jawline/);
    }else{
     hasFacts(portraitPrompt(converted,0),0,to==='nai5');hasFacts(portraitPrompt(converted,1),1,to==='nai5');
    }
    assert.deepEqual(converted.plan.characters.map(c=>c.registrationDNA),original.plan.characters.map(c=>c.registrationDNA));
    const cached=(await f.app.generate(2,true,converted.id)).images.at(-1);
    assert.equal(cached.languageAudit.redrawAdaptation.status,'reused');assert.equal(cached.prompt,converted.prompt);
   }
   assert.equal(conversions,4);
  }finally{f.app.close();}
 }
});
test('scope of model budget/group and optional scale instruction does not reintroduce 4.5 budget or force body contrast',()=>{
 for(const service of ['nai45',...services]){
  const request={kind:'story_cg',config:cfg(service),storyInput:body};
  const instruction=core.buildInstruction(request,rules,profiles);
  assert.match(instruction,/只有玩家明确要求或当前情节确实需要且可见时/);
  assert.doesNotMatch(instruction,/谁更宽厚或更纤细|肩线更高或谁抬眼|在已选画幅内写可见差异/);
  if(service==='nai45')assert.match(instruction,/【NAI 软预算】整份正面提示词建议约512以内/);
  else assert.doesNotMatch(instruction,/【NAI 软预算】|普通 Scene 写约55至75个英文词/);
  if(service==='nai5')assert.match(instruction,/【NAI 5 软预算】Full 正面提示词按约1471/);
 }
 const third={...actors[0],name:'Cora',form:'默认形态'};
 const p={scene:'wide shot, 3girls, three adult women compare books',characters:[...actors,third]};
 const v5=core.compose(p,style5,cfg('nai5')),v45=core.compose(p,style45,cfg('nai45'));
 assert.equal(v5.budgetAudit.target,1471);assert.equal(v45.budgetAudit.target,512);
 assert.ok(!v5.renderAudit.removed.some(x=>x.reason==='group-framing-appearance'));
 assert.ok(v45.renderAudit.removed.some(x=>x.reason==='group-framing-appearance'));
 assert.match(v5.prompt,/oval face/);assert.match(v5.prompt,/175 cm tall/);
});

test('long photo target with reconciled appearance does not fall back to the old generic compression schema or add a text call',()=>{
 for(const service of ['gpt-image','seedream']){
  const x=plan([0],service);
  const extra=Array.from({length:100},(_,i)=>'visual fact '+i).join(', ');
  x.scene+=', '+extra;
  const r=core.compose(x,{},cfg(service));
  assert.match(r.prompt,/poised expression/);assert.match(r.prompt,/narrow sloped shoulders/);
  assert.equal(core.frameCompressionPrompt(r,{}),'');
 }
});
