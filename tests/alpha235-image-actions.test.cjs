'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Core=require('../src/core.cjs');
const {fixture,turn}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const stage=fs.readFileSync(path.join(__dirname,'../src/ui/stage.html'),'utf8');
const menu=fs.readFileSync(path.join(__dirname,'../src/ui/menu.html'),'utf8');
const controller=fs.readFileSync(path.join(__dirname,'../src/ui/controller.js'),'utf8');
const reader=fs.readFileSync(path.join(__dirname,'../src/ui/reader.js'),'utf8');
const appSource=fs.readFileSync(path.join(__dirname,'../src/app.cjs'),'utf8');
const empty=()=>({HEAD:null,TOP:[],LOWER:null,FULL:null,LEGWEAR:null,FOOTWEAR:null,HAND:null,ACCESSORIES:null});
const plan=(scene='medium shot, 1girl, a woman sitting beside a window, looking outside')=>({scene,description:'她坐在窗边望向窗外。',characters:[{name:'林清雪',form:'默认形态',identity:'adult woman, long black hair, brown eyes',equipment:empty()}]});
function count(text,part){return String(text).split(part).length-1;}

test('alpha235: a text-only assistant reply has no automatic image call; clicking supplement makes one director-text call and one image call',async()=>{
 const f=fixture();let textCalls=0,seen='';
 try{
  await f.app.load();
  const body='她结束了工作，走到窗边，望着夜色中的街道。';
  await turn(f,{mid:2,input:'继续',body,plan:null});
  assert.equal(f.calls,0,'ordinary text-only reply must not call the image provider');
  assert.equal(await f.app.readRecord(2),null,'ordinary text-only reply must not create an empty visual record');
  f.tavo.generate=async prompt=>{
   textCalls++;seen=String(prompt);const id=seen.match(/<ad-visual id="([^"]+)"/)?.[1];assert.ok(id,'supplement prompt must carry a unique visual id');
   return Core.VisualProtocol.format(plan(),id)+'\n<ad-wardrobe id="'+id+'">{"updates":[]}</ad-wardrobe>';
  };
  await f.app.supplement(2,'镜头靠近一些，突出她望向窗外的神情。');
  const record=await f.app.readRecord(2);
  assert.equal(textCalls,1,'supplement should make exactly one existing director text request');
  assert.equal(f.calls,1,'supplement should submit exactly one image request');
  assert.equal(record.status,'done');assert.equal(record.kind,'story_cg');assert.equal(record.images.length,1);
  assert.match(record.images[0].prompt,/looking outside/);
  assert.match(seen,/事后补图模式/);assert.match(seen,/不得续写、改写、复述、总结或输出任何剧情正文/);
  assert.equal(count(seen,rules.adultGate),1,'supplement uses the same single-pass rule set');
  assert.equal(Core.storyText(f.messages.get(2).content),body,'supplement must not rewrite the visible saved story');
 }finally{f.app.close();}
});

test('alpha235: story-CG adjustment works without registration DNA and remains image-local',async()=>{
 const f=fixture();let textCalls=0,seen='';
 try{
  await turn(f,{mid:235,body:'她坐在窗边，望着窗外。',plan:plan()});
  const before=await f.app.readRecord(235),source=before.images[0];
  assert.ok(source);assert.equal(source.plan.characters[0].registrationDNA,undefined);
  f.tavo.generate=async prompt=>{textCalls++;seen=String(prompt);return JSON.stringify({scene:'medium close-up, a woman sitting beside a window, turning her face toward the camera, calm expression',changes:[{index:0,identity:'adult woman, long black hair, amber eyes'}],dnaChanges:[],wardrobeUpdates:[]});};
  await f.app.tune(235,source.id,'让她转过脸看向镜头，眼睛改成琥珀色。');
  const after=await f.app.readRecord(235),candidate=after.images.at(-1);
  assert.equal(textCalls,1);assert.equal(after.images.length,2);
  assert.match(candidate.prompt,/turning her face toward the camera/);
  assert.match(candidate.prompt,/amber eyes/);
  assert.equal(source.plan.characters[0].identity,'adult woman, long black hair, brown eyes');
  assert.equal(candidate.plan.characters[0].identity,'adult woman, long black hair, amber eyes');
  assert.deepEqual(f.app.snapshot().profiles,[],'image adjustment must not write formal character profiles');
  assert.match(seen,/调整玩家当前选中的图片/);
 }finally{f.app.close();}
});

test('alpha235: story-CG DNA changes remain image-local and cannot detach an existing DNA snapshot',async()=>{
 const f=fixture();
 const dna={schema:1,slots:{typeAge:'adult woman, 24 years old',hair:'long black hair',eyes:'brown eyes'}};
 const sourcePlan={scene:'medium shot, 1girl, standing beside a window',characters:[{name:'林清雪',form:'默认形态',identity:Core.DNA.snapshotIdentity(dna),registrationDNA:dna,equipment:empty()}]};
 try{
  await turn(f,{mid:236,body:'她站在窗边。',plan:sourcePlan});
  const before=await f.app.readRecord(236),source=before.images[0];
  f.tavo.generate=async()=>JSON.stringify({changes:[{index:0,identity:'adult woman, silver hair'}],wardrobeUpdates:[]});
  await f.app.tune(236,source.id,'把头发改成银色');
  const retained=await f.app.readRecord(236);
  assert.equal(retained.images.length,2);
  assert.equal(f.calls,2);
  assert.deepEqual(retained.images[0].plan.characters[0].registrationDNA,source.plan.characters[0].registrationDNA);
  f.tavo.generate=async()=>JSON.stringify({dnaChanges:[{index:0,slots:{hair:'long silver hair'}}],wardrobeUpdates:[]});
  await f.app.tune(236,source.id,'把头发改成银色');
  const after=await f.app.readRecord(236),candidate=after.images.at(-1);
  assert.equal(after.images.length,3);assert.match(candidate.prompt,/long silver hair/);
  assert.match(source.plan.characters[0].identity,/long black hair/);
  assert.deepEqual(f.app.snapshot().profiles,[]);
 }finally{f.app.close();}
});

test('alpha235: reroll/add can recover the selected image plan when the parent record has no root plan',async()=>{
 const f=fixture();
 try{
  const sourcePlan=plan('medium shot, 1girl, holding a bright red umbrella at a rainy station');
  await turn(f,{mid:237,body:'她在雨中的车站等车。',plan:sourcePlan});
  const first=await f.app.readRecord(237),source=first.images[0];
  await f.store.mutateRecord(237,r=>({...r,plan:null}));
  await f.app.generate(237,true,source.id,null,'append');
  const after=await f.app.readRecord(237);
  assert.equal(after.images.length,2);
  assert.equal(after.plan.scene,source.plan.scene);
  assert.match(f.compiled.at(-1).prompt,/bright red umbrella/);
 }finally{f.app.close();}
});

test('alpha235: card and history gate adjustment and motion on source capabilities',()=>{
 assert.match(stage,/id="addock-tune"[^>]*aria-label="调整当前画面"/);
 assert.doesNotMatch(stage,/addock-intro-tune/);
 assert.match(menu,/id="addock-tune-dialog"/);
 assert.match(menu,/id="addock-tune-method"/);
 assert.match(controller,/\$\('addock-tune'\)\.hidden=!supportsTune\(item\)/);
 assert.match(controller,/motion:'addock-motion'/);
 assert.match(reader,/canEditSource\?\[/);
 assert.match(reader,/canRequestMotion\?\[/);
 assert.match(reader,/tune:'addock-tune',motion:'addock-motion'/);
});

test('alpha235: no-plan supplement action is wired from both current card and history detail to the same app.supplement entry',()=>{
 assert.match(controller,/canSupplementBody=emptyVisual&&!canRecoverPlan&&!!story/);
 assert.match(controller,/canSupplementBody\?openSupplement\(mid\)/);
 assert.match(controller,/app\.supplement\(target\.mid,request\)/);
 assert.match(controller,/if\(action==='supplement'\)\{openSupplement\(messageId\);return;\}/);
 assert.match(reader,/supplement=action==='add'&&!record\?\.plan&&!item&&recoverableScene/);
 assert.match(appSource,/async function supplement\(mid,sceneRequest=''/);
 assert.match(appSource,/return generate\(key,true,null,plan,'append',\{supplement:true/);
});

test('character tuning submits a valid candidate even when visible fields remain the same',async()=>{
 const f=fixture();
 try{
  await f.app.load();
  const equipment=Core.Wardrobe.normalizeEquipment(empty());
  const registrationDNA=Core.DNA.snapshot({hair:'long black hair',eyes:'brown eyes'});
  const actor={name:'林清雪',form:'默认形态',identity:Core.DNA.snapshotIdentity(registrationDNA),registrationDNA,equipment};
  const sourcePlan={scene:'medium close-up, woman by the window',characters:[actor]};
  f.messages.set(238,{id:238,role:'assistant',content:'静态画面。'});
  await f.store.mutateRecord(238,r=>({...r,kind:'character_intro',plan:sourcePlan,images:[{id:'source',kind:'character_intro',plan:sourcePlan}]}));
  f.tavo.generate=async()=>JSON.stringify({dnaChanges:[],wardrobeUpdates:[]});
  await f.app.tune(238,'source','把头发稍微修短');
  const after=await f.app.readRecord(238);
  assert.equal(f.calls,1);
  assert.equal(after.images.length,2);
  assert.equal(after.images[0].id,'source');
  assert.deepEqual(after.images[0].plan,sourcePlan);
  assert.deepEqual(f.app.snapshot().profiles,[]);
 }finally{f.app.close();}
});

test('legacy flat story appearance accepts a slot edit without registration',async()=>{
 const f=fixture();
 try{
  await turn(f,{mid:362,body:'她坐在窗边，望着窗外。',plan:plan()});
  const source=(await f.app.readRecord(362)).images[0];
  assert.equal(source.plan.characters[0].registrationDNA,undefined);
  f.tavo.generate=async()=>JSON.stringify({dnaChanges:[{index:0,slots:{hair:'silver hair'}}]});
  const edited=await f.app.tune(362,source.id,'改成银发');
  assert.equal(edited.images.length,2);
  assert.equal(edited.images[0].plan.characters[0].identity,source.plan.characters[0].identity);
  assert.equal(edited.images[1].plan.characters[0].identity,'adult woman, brown eyes, silver hair');
  assert.deepEqual(f.app.snapshot().profiles,[]);
 }finally{f.app.close();}
});

test('a legacy character candidate can be edited without pulling identity from the parent plan',async()=>{
 const f=fixture();
 try{
  await f.app.load();
  const parent=plan(),source=plan();
  source.characters[0].form='便装';
  f.messages.set(363,{id:363,role:'assistant',content:'候选画面。'});
  await f.store.mutateRecord(363,r=>({...r,kind:'character_intro',plan:parent,images:[{id:'old',kind:'character_intro',plan:source}]}));
  f.tavo.generate=async()=>JSON.stringify({dnaSnapshots:[{index:0,registrationDNA:{schema:1,slots:{hair:'silver hair'}}}]});
  const result=await f.app.tune(363,'old','改成银发');
  assert.equal(f.calls,1);
  assert.equal(result.images[1].plan.characters[0].form,'便装');
  assert.equal(result.images[1].plan.characters[0].identity,'adult woman, brown eyes, silver hair');
  assert.equal(result.images[0].plan.characters[0].identity,source.characters[0].identity);
 }finally{f.app.close();}
});

test('a flat model reply updates only stated traits in a structured candidate',async()=>{
 const f=fixture();
 try{
  await f.app.load();
  const source=plan();
  source.characters[0].registrationDNA=Core.DNA.snapshot({hair:'long black hair',eyes:'brown eyes'});
  f.messages.set(364,{id:364,role:'assistant',content:'候选画面。'});
  await f.store.mutateRecord(364,r=>({...r,kind:'character_intro',plan:source,images:[{id:'current',kind:'character_intro',plan:source}]}));
  f.tavo.generate=async()=>JSON.stringify({changes:[{index:0,identity:'silver hair'}]});
  const result=await f.app.tune(364,'current','改成银发');
  const slots=result.images[1].plan.characters[0].registrationDNA.slots;
  assert.equal(slots.hair,'silver hair');
  assert.equal(slots.eyes,'brown eyes');
  assert.deepEqual(f.app.snapshot().profiles,[]);
 }finally{f.app.close();}
});

test('a typo in a slot key is repaired without discarding useful edits',async()=>{
 const f=fixture();
 try{
  await turn(f,{mid:365,body:'她坐在窗边，望着窗外。',plan:plan()});
  const source=(await f.app.readRecord(365)).images[0];
  f.tavo.generate=async()=>JSON.stringify({scene:'medium shot, a woman by the window, looking at a book',description:23,changes:[{index:99},{index:0,unused:true}],dnaChanges:[{index:99,slots:{hair:'red hair'}},{index:0,slots:{hiar:'silver hair',unknown:'unused',eyes:12}}]});
  const edited=await f.app.tune(365,source.id,'改成银发，低头看书');
  assert.equal(edited.images.length,2);
  assert.match(edited.images[1].plan.scene,/looking at a book/);
  assert.match(edited.images[1].plan.characters[0].identity,/brown eyes, silver hair/);
 }finally{f.app.close();}
});

test('the model can rewrite appearance and scene together from the selected prompt',async()=>{
 const f=fixture();
 try{
  const sourcePlan=plan();
  sourcePlan.characters[0].registrationDNA=Core.DNA.snapshot({typeAge:'adult woman',hair:'long black hair',build:'soft curvy body, full bust'});
  await turn(f,{mid:367,body:'她坐在窗边。',plan:sourcePlan});
  const source=(await f.app.readRecord(367)).images[0];
  f.tavo.generate=async prompt=>{
   assert.match(prompt,/full bust/);
   assert.match(prompt,/人物改为A罩杯/);
   return JSON.stringify({scene:'medium shot, a woman waits on a train platform at night',changes:[{index:0,identity:'adult woman, long black hair, soft curvy body, small A-cup bust'}]});
  };
  const result=await f.app.tune(367,source.id,'人物改为A罩杯');
  assert.match(f.compiled.at(-1).prompt,/train platform at night/);
  assert.match(f.compiled.at(-1).prompt,/small A-cup bust/);
  assert.doesNotMatch(f.compiled.at(-1).prompt,/full bust/);
  assert.match(result.images.at(-1).plan.characters[0].identity,/long black hair/);
  assert.match(result.images[0].plan.characters[0].identity,/full bust/);
 }finally{f.app.close();}
});
