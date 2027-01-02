'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./helpers/equipment-fixture.cjs');
const fs=require('node:fs'),path=require('node:path');
const shipped=require('../src/assets/styles.json');
const modern=shipped.find(s=>s.id==='nai5_modern_anime_cg');
const clear=shipped.find(s=>s.id==='nai5_signature_cg');
test('2.8.4 upgrade adds the modern NAI5 preset without altering current style or custom styles',async()=>{
 const custom={...modern,id:'user-modern',name:'我的现代动漫 CG',positive:modern.positive+', custom lighting'};
 const f=fixture([],[],shipped);
 await f.tavo.variable.set('aozora_director_v1.styles',[...shipped.filter(s=>s.id!==modern.id),custom],'global');
 await f.tavo.variable.set('aozora_director_v1.config',{imageService:'nai5',format:'nai45',styleId:clear.id,styleIds:{nai5:clear.id}},'chat');
 await f.tavo.variable.set('aozora_director_v1.nai5FinalBuiltinStyleV1',true,'global');
 try{
  await f.app.load();
  const snapshot=f.app.snapshot();
  assert.equal(snapshot.config.styleId,clear.id);
  assert.deepEqual(snapshot.styles.find(s=>s.id===clear.id),clear);
  assert.deepEqual(snapshot.styles.find(s=>s.id===custom.id),custom);
  assert.deepEqual(snapshot.styles.find(s=>s.id===modern.id),modern);
  await f.app.load();
  assert.equal(f.app.snapshot().styles.filter(s=>s.id===modern.id).length,1);
  await f.app.saveConfig({styleId:modern.id});
  assert.equal(f.app.snapshot().config.styleId,modern.id);
  await f.app.restoreDefaultStyles();
  assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===modern.id),modern);
  assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===custom.id),custom);
 }finally{f.app.close();}
});
test('modern anime CG cover is bundled for preset cards and home artwork',()=>{
 const root=path.join(__dirname,'..');
 const cover=fs.readFileSync(path.join(root,'src/assets/style-cover-nai5-modern-anime-cg.jpg'));
 const source=require('../scripts/read-ui-source.cjs').read(root,'src/ui/controller.js');
 assert.ok(source.includes('"nai5_modern_anime_cg":"data:image/jpeg;base64,'+cover.toString('base64')+'"'));
 assert.ok(source.includes("'nai5_signature_cg','nai5_modern_anime_cg'"));
 assert.equal(modern.name,'简约动漫 CG');assert.match(modern.negative,/^clone, cloned face, /);
 assert.equal(modern.format,'nai5');
 assert.equal(modern.useNegative,true);
});
