'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const Budget=require('../src/prompt-budget.cjs');
const TAG='subtle eye highlights';
const E=()=>Object.fromEntries(core.Wardrobe.SLOTS.map(slot=>[slot,null]));
const actor=(name,eyes,extra={})=>({name,form:'默认形态',identity:'adult woman, black hair, '+eyes,equipment:E(),...extra});
const cfg={imageService:'nai45',format:'nai45'};
const style={format:'nai45',positive:'fine lineart, masterpiece',negative:'lowres',useNegative:true};
const scene='medium close-up, two friends by a window';
const make=(characters,sceneText=scene)=>({scene:sceneText,characters});
const compile=(eyes,sceneText='portrait, woman by a window',options={})=>core.compose(make([actor('Alice',eyes,options.actor)],sceneText),options.style||style,options.config||cfg);
const hits=s=>(String(s).match(/subtle eye highlights/g)||[]).length;

test('only explicit light irises are eligible, including weighted tags, iris phrases and heterochromia',()=>{
 for(const colour of ['pale blue eyes','light green eyes','ice-blue eyes','sky_blue eyes','silver eyes','gray irises','grey eyes','aqua eyes','cyan irises','turquoise eyes','light-colored eyes','light amber eyes','light eyes','1.2::pale green eyes::','eyes are pale blue','eyes are very light green','eyes: silver gray','heterochromia, pale blue left eye, dark brown right eye','heterochromia, pale blue and dark brown eyes']){
  const c=compile(colour);
  assert.equal(hits(c.sections.characters[0].identity),1,colour);
  assert.equal(hits(c.sections.base),0,colour);
 }
 for(const colour of ['blue eyes','green eyes','red eyes','brown eyes','black eyes','deep blue eyes','navy blue eyes','dark gray eyes','dark aqua eyes','eyes are dark gray','pale blue hair, brown eyes','silver hair, olive eyes','light green jacket, black eyes','gray hair and blue eyes','light blue eyeshadow','eyes: pale blue hair','eyes: pale green dress','no light blue eyes','-1::pale gray eyes::','unknown eye colour','deep gray eyes, pale blue eyes']){
  const c=compile(colour);
  assert.equal(hits(c.prompt),0,colour);
 }
});

test('two-person compilation adds only the eligible actor cue, without modifying the stored plan, styles, scene or character separators',()=>{
 const input=make([actor('Alice','pale blue eyes'),actor('Bea','dark brown eyes')]);
 const frozen=structuredClone(input),styleBefore=structuredClone(style);
 const actual=core.compose(input,style,cfg);
 assert.deepEqual(input,frozen);assert.deepEqual(style,styleBefore);
 assert.equal(actual.sections.scene,scene);
 assert.equal(actual.sections.base,style.positive+', '+scene);
 assert.equal(hits(actual.sections.characters[0].prompt),1);
 assert.equal(hits(actual.sections.characters[1].prompt),0);
 assert.equal(actual.prompt.split(' | ').length,3);
 assert.equal(actual.budgetAudit.after.estimate,Budget.risk(actual.prompt).estimate);
 const withoutCue=core.compose(input,{...style,negative:'lowres, eye highlights'},cfg);
 assert.equal(actual.budgetAudit.after.words-withoutCue.budgetAudit.after.words,3);
 assert.equal(actual.budgetAudit.adjusted.filter(a=>a.reason==='light-iris-highlight').length,1);
 const twoLight=make([actor('Alice','silver eyes'),actor('Bea','light green eyes')]);
 const second=core.compose(twoLight,style,cfg);
 assert.equal(hits(second.sections.characters[0].prompt),1);assert.equal(hits(second.sections.characters[1].prompt),1);
 assert.equal(second.budgetAudit.after.words-core.compose(twoLight,{...style,negative:'eye highlights'},cfg).budgetAudit.after.words,6);
});

test('do not add for eyes that are closed, covered, off-frame or seen from behind, nor duplicate eye highlights',()=>{
 for(const text of ['portrait, closed eyes','portrait, eyes are closed','portrait, eyes out of frame','portrait, eyes are cropped out','portrait, face not visible','medium shot, from behind','close-up of hands, on a desk','waist-down shot','close-up of the mouth','portrait, sunglasses','portrait, blindfolded','portrait, soft catchlights','portrait, highlights in her eyes']){
  assert.equal(hits(compile('pale blue eyes',text).sections.characters[0].identity),0,text);
 }
 for(const feature of ['closed eyes','eyes are hidden','hair over eyes','catchlights','eyes are sparkling','glossy eyes','eyes with subtle highlights','soft glints in her eyes','soft glints in her pale blue eyes','eyes tightly shut']){
  assert.equal(hits(compile('pale blue eyes, '+feature).sections.characters[0].identity),0,feature);
 }
 const existing=compile('pale blue eyes, subtle eye highlights');
 assert.equal(hits(existing.sections.characters[0].identity),1);
 assert.equal(existing.budgetAudit.adjusted.filter(a=>a.reason==='light-iris-highlight').length,0);
 const global=compile('pale blue eyes','portrait, woman by a window',{style:{...style,positive:'masterpiece, subtle eye highlights'}});
 assert.equal(hits(global.sections.characters[0].identity),0);assert.equal(hits(global.sections.base),1);
 const negative=compile('pale blue eyes','portrait, woman by a window',{style:{...style,negative:'catchlights'}});
 assert.equal(hits(negative.sections.characters[0].identity),0);
 const covered=compile('pale blue eyes','portrait, woman by a window',{actor:{equipment:{...E(),ACCESSORIES:[{name:'sunglasses',visible:true}]}}});
 assert.equal(hits(covered.sections.characters[0].identity),0);
});

test('per-actor visible cues do not leak to the companion and current appearance overrides beat registered colour',()=>{
 const same=make([actor('Alice','pale blue eyes'),actor('Bea','pale green eyes')],'medium close-up, Alice has closed eyes while Bea looks toward the window');
 const c=core.compose(same,style,cfg);
 assert.equal(hits(c.sections.characters[0].identity),0);
 assert.equal(hits(c.sections.characters[1].identity),1);
 const rel=core.compose(make([actor('Alice','pale blue eyes',{relation:'eyes closed'}),actor('Bea','pale green eyes')]),style,cfg);
 assert.equal(hits(rel.sections.characters[0].identity),0);
 assert.equal(hits(rel.sections.characters[1].identity),1);
 const registrationDNA={schema:1,slots:{typeAge:'adult woman',hair:'black hair',eyes:'pale blue eyes'}};
 const dark=compile('pale blue eyes','portrait, woman by a window',{actor:{registrationDNA,appearanceOverrides:{eyes:'dark brown eyes'}}});
 assert.match(dark.sections.characters[0].identity,/dark brown eyes/);assert.equal(hits(dark.prompt),0);
 const light=compile('dark brown eyes','portrait, woman by a window',{actor:{registrationDNA:{schema:1,slots:{typeAge:'adult woman',eyes:'dark brown eyes'}},appearanceOverrides:{eyes:'light green eyes'}}});
 assert.match(light.sections.characters[0].identity,/light green eyes/);assert.equal(hits(light.prompt),1);
 const reference=compile('brown eyes','portrait, woman by a window',{actor:{referenceCharacter:'Silver Eyes (original)'}});
 assert.equal(hits(reference.prompt),0);
});

test('other logical models are excluded; existing unified budget evaluates the actual augmented prompt',()=>{
 for(const [service,format] of [['nai5','nai45'],['generic','generic'],['generic','nai45'],['seedream','generic'],['gpt-image','generic'],['hamubox','generic']]){
  assert.equal(hits(compile('silver eyes','portrait, woman by a window',{config:{imageService:service,format}}).prompt),0,service+' '+format);
 }
 for(const service of ['nai45','official','relay']){
  const c=compile('silver eyes','portrait, woman by a window',{config:{imageService:service,format:'nai45',width:832,height:1216}});
  assert.equal(hits(c.prompt),1,service);
 }
 const input=make([actor('Alice','silver eyes')],'portrait, woman by a window');
 let found=false;
 for(let length=100;length<290;length++){
  const longStyle={...style,positive:'fine lineart, '+Array.from({length},(_,i)=>'token'+i).join(' ')};
  const c=core.compose(input,longStyle,cfg);
  const original=core.compose(input,{...longStyle,negative:'eye highlights'},cfg).budgetAudit.after;
  assert.equal(hits(c.prompt),1);
  assert.equal(c.budgetAudit.after.words,original.words+3);
  assert.equal(c.budgetAudit.after.estimate,Budget.risk(c.prompt).estimate);
  assert.equal(c.budgetAudit.overBudget,c.budgetAudit.after.estimate>512);
  if(original.estimate<=512&&Math.round((original.words+3)*1.8)>512){
   found=true;assert.equal(c.budgetAudit.overBudget,true);
   assert.match(c.budgetAudit.warning,/512/);
  }
  if(original.estimate>512)assert.equal(c.budgetAudit.overBudget,true);
 }
 assert.ok(found,'must cover the just-under-budget boundary');
});

test('app generation, same-model redraw and cross-model round-trip submit only the target character cue with no new text requests',async()=>{
 const profiles=[{name:'Alice',form:'默认形态',identity:'adult woman, black hair, pale blue eyes',registrationDNA:{schema:1,slots:{typeAge:'adult woman',hair:'black hair',eyes:'pale blue eyes'}}},{name:'Bea',form:'默认形态',identity:'adult woman, black hair, dark brown eyes'}];
 const f=fixture([],profiles,[{id:'test',name:'test',...style}]);await f.app.load();
 try{
  await f.app.saveConfig({...cfg,naiTransport:'tavo',styleId:'test'});
  await turn(f,{mid:2,body:'两位成年朋友在窗边。',plan:make([actor('Alice','pale blue eyes'),actor('Bea','dark brown eyes')])});
  const first=(await f.app.readRecord(2)).images[0],before=structuredClone(first.plan),registered=structuredClone(f.app.snapshot().profiles);
  assert.equal(hits(first.sections.characters[0].identity),1);assert.equal(hits(first.sections.characters[1].identity),0);
  assert.equal(hits(first.plan.characters[0].identity),0);assert.equal(f.textCalls,0);
  const same=(await f.app.generate(2,true,first.id)).images.at(-1);
  assert.equal(hits(same.prompt),1);assert.deepEqual(same.plan,before);assert.equal(f.textCalls,0);
  let text=0;
  f.tavo.generate=async prompt=>{text++;const data=JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1));assert.equal(data.targetService,'nai5');return JSON.stringify({scene,faces:[]});};
  await f.app.saveConfig({imageService:'nai5',format:'nai45',nai5Transport:'tavo'});
  const n5=(await f.app.generate(2,true,first.id)).images.at(-1);
  assert.equal(hits(n5.prompt),0);assert.equal(text,1);
  f.tavo.generate=async prompt=>{text++;const data=JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1));assert.equal(data.targetService,'nai45');return JSON.stringify({scene});};
  await f.app.saveConfig({...cfg,naiTransport:'tavo'});
  const back=(await f.app.generate(2,true,n5.id)).images.at(-1);
  assert.equal(hits(back.sections.characters[0].identity),1);assert.equal(hits(back.sections.characters[1].identity),0);assert.equal(text,2);
  assert.equal(hits(f.compiled.at(-1).prompt),1);
  assert.deepEqual(f.app.snapshot().profiles,registered);
  assert.deepEqual((await f.app.readRecord(2)).images.find(i=>i.id===first.id).plan,before);
 }finally{f.app.close();}
});
