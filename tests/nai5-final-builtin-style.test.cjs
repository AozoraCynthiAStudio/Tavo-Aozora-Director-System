'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./helpers/equipment-fixture.cjs');
const shipped=require('../src/assets/styles.json');
const retired=require('./fixtures/nai5-retired-soft-gradient.json');
const setup=async data=>{
 const f=fixture([],[],shipped);
 await f.tavo.variable.set('aozora_director_v1.styles',data,'global');
 await f.tavo.variable.set('aozora_director_v1.config',{imageService:'nai5',format:'nai45',styleId:retired.id,styleIds:{nai5:retired.id}},'chat');
 await f.app.load();return f;
};
test('NAI5 ships five curated V5 styles; upgrading removes only unmodified retired built-in and selects surviving style',async()=>{
 assert.deepEqual(shipped.filter(s=>s.format==='nai5').map(s=>s.id),['nai5_refined_anime_cg','nai5_signature_cg','nai5_modern_anime_cg','nai5_dimensional_painterly_cg','aozora_nai5_retro_anime_cg_20270101']);
 const custom={...retired,id:'player-custom',name:'My own style'};
 const f=await setup([...shipped,retired,custom]);try{
  assert.deepEqual(f.app.availableStyles().map(s=>s.id),['nai5_refined_anime_cg','nai5_signature_cg','nai5_modern_anime_cg','nai5_dimensional_painterly_cg','aozora_nai5_retro_anime_cg_20270101','player-custom']);
  assert.equal(f.app.snapshot().config.styleId,'nai5_refined_anime_cg');
  assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===custom.id),custom);
  assert.equal(f.app.snapshot().styles.filter(s=>s.format==='nai45').length,shipped.filter(s=>s.format==='nai45').length);
 }finally{f.app.close();}
});
test('Final upgrade preserves edited or renamed retired stock preset as a player custom style',async()=>{
 for(const patch of [{positive:retired.positive+', customized'},{name:'My gradient'},{useNegative:false}]){
  const edited={...retired,...patch};const f=await setup([...shipped,edited]);try{
   assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===edited.id),edited);
  }finally{f.app.close();}
 }
});
