'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const shipped=require('../src/assets/styles.json'),rules=require('../src/assets/director-rules.json');
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const config={imageService:'nai5',format:'nai45',nai5Transport:'tavo'};
const anime=shipped.find(s=>s.id==='nai5_modern_anime_cg'),clear=shipped.find(s=>s.id==='nai5_signature_cg'),painted=shipped.find(s=>s.id==='nai5_dimensional_painterly_cg');
const oldAnime={...anime,name:'现代动漫 CG',negative:anime.negative.replace(/^clone, cloned face, /,'')};
test('2.8.7 upgrade renames and prefixes only stock anime, adds exact tested third preset, preserves custom and selection, idempotent',async()=>{
 const custom={...oldAnime,id:'user-custom',name:'Custom anime',positive:oldAnime.positive+', moonlight'};
 const f=fixture([],[],shipped);
 await f.tavo.variable.set('aozora_director_v1.styles',[...shipped.filter(s=>s.id!==anime.id&&s.id!==painted.id),oldAnime,custom],'global');
 await f.tavo.variable.set('aozora_director_v1.config',{...config,styleId:clear.id,styleIds:{nai5:clear.id}},'chat');
 await f.tavo.variable.set('aozora_director_v1.nai5ModernAnimeCGStyleV1',true,'global');
 try{await f.app.load();const state=f.app.snapshot();
  assert.equal(state.config.styleId,clear.id);
  assert.deepEqual(state.styles.find(s=>s.id===anime.id),anime);assert.deepEqual(state.styles.find(s=>s.id===painted.id),painted);
  assert.deepEqual(state.styles.find(s=>s.id===clear.id),clear);assert.deepEqual(state.styles.find(s=>s.id===custom.id),custom);
  assert.equal(crypto.createHash('sha256').update(painted.positive+'\n'+painted.negative).digest('hex'),'00854997275fbd52357674a5eb3ecff934b0f74966c1f6a8c664dae5bc857fe3');
  await f.app.load();assert.equal(f.app.snapshot().styles.filter(s=>s.id===painted.id).length,1);
  const source=require('../scripts/read-ui-source.cjs').read(path.join(__dirname,'..'),'src/ui/controller.js');
  assert.ok(source.includes('"nai5_dimensional_painterly_cg":"data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'../src/assets/style-cover-nai5-dimensional-painterly-cg.jpg')).toString('base64')+'"'));
 }finally{f.app.close();}
});
test('edited old stock anime is preserved and third preset inserted',async()=>{
 const edited={...oldAnime,positive:oldAnime.positive+', custom detail'};
 const f=fixture([],[],shipped);
 await f.tavo.variable.set('aozora_director_v1.styles',[...shipped.filter(s=>s.id!==anime.id&&s.id!==painted.id),edited],'global');
 try{await f.app.load();assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===anime.id),edited);assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===painted.id),painted);}finally{f.app.close();}
});
test('V5 beauty first allows selective expressive detail, budget not a target, no sentence or per-character quota and other targets not changed',()=>{
 const req={kind:'story_cg',storyInput:'A portrait',config,style:painted};
 const p=core.buildInstruction(req,rules,[]);
 assert.match(p,/先独立完成美型与人物造型决策/);assert.match(p,/不限制句数/);assert.match(p,/眼睛、眉毛、鼻唇/);assert.match(p,/充分细描有表现力/);
 assert.match(p,/多人按.*灵活分配/);assert.match(p,/不按人数硬均分/);assert.match(p,/没有固定分栏上限/);assert.match(p,/不盲目填满/);assert.doesNotMatch(p,/原则上用一两句/);
 for(const s of ['nai45','gpt-image','seedream','generic'])assert.doesNotMatch(core.buildInstruction({...req,config:{imageService:s,format:s==='nai45'?'nai45':'generic'}},rules,[]),/不限制句数|充分细描有表现力/);
});
test('valid long natural portrait is preserved with visible eye, brow, nose and lip details and no extra face design request',async()=>{
 const appearance='An elegant 30-year-old woman with chestnut hair, brown eyes and softly curved brows. Her fine eyelashes accent her composed gaze, the nose has a delicate bridge, her lips form a subtle smile. A balanced silhouette and graceful neck make her feel poised.';
 const form='默认形态',identity='adult woman, 30 years old, chestnut hair, brown eyes',equipment=core.Wardrobe.normalizeEquipment({TOP:[{name:'cream knit cardigan'}]});
 const actor={name:'Ada',form,identity,equipment,portraitAppearance:appearance,portraitService:'nai5',nai5Face:{noseLips:'mechanical graft',faceJaw:'old graft'}};
 const f=fixture([],[],shipped);await f.app.load();
 try{await f.app.saveConfig({...config,styleId:painted.id});await turn(f,{mid:2,body:'人物在窗边。',plan:{scene:'1girl, medium close-up, a woman by the window with warm afternoon light',characters:[actor]}});
 const image=(await f.app.readRecord(2)).images[0];assert.match(image.prompt,/fine eyelashes/);assert.match(image.prompt,/delicate bridge/);assert.match(image.prompt,/subtle smile/);assert.doesNotMatch(image.prompt,/mechanical graft|old graft/);assert.equal(image.budgetAudit.target,1471);assert.equal(f.textCalls,0);
 }finally{f.app.close();}
});
