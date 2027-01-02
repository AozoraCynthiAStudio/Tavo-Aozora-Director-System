'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./helpers/equipment-fixture.cjs');
const shipped=require('../src/assets/styles.json');
const fine=shipped.find(s=>s.id==='nai5_refined_anime_cg'),retro=shipped.find(s=>s.id==='aozora_nai5_retro_anime_cg_20270101');
const crypto=require('node:crypto');
test('2.8.9 adds exactly the five approved preset styles and preserves exact refined anime test',()=>{
 assert.equal(shipped.filter(s=>s.format==='nai5').length,5);
 assert.equal(crypto.createHash('sha256').update(JSON.stringify([fine.positive,fine.negative])).digest('hex'),'be043b99c93a5df7396fd3835e2fba6aec7b6a6bd072759f45705ec7f351a6ab');
 assert.match(retro.positive,/beautiful anime face, delicate facial features, expressive eyes, natural lip contours/);
 assert.match(retro.negative,/^clone, cloned face, /);
});
test('upgrade adds missing stock styles, upgrades only original unmodified retro file, preserves edited custom and selection across reload',async()=>{
 const prior=shipped.filter(s=>s.id!==fine.id&&s.id!==retro.id);
 const old={...retro,positive:"2::ultra-detailed ::, 1.7::anime coloring ::, 1.6::masterpiece, best quality ::, 1.5::very aesthetic, detailed digital painting, beautiful detailed eyes ::, 1.4::polished illustration, highly detailed shading, vibrant colors, rich color palette, dynamic lighting, dramatic lighting, soft skin shading, smooth gradients, intricate details, detailed anatomy ::, 1.3::sharp lineart, clean lineart, thick outlines, painterly shading, cel shading, subsurface scattering, high contrast, beautiful skin highlights, detailed hair, layered hair, detailed clothing, intricate fabric folds ::, 1.2::saturated colors, warm lighting, soft shadows, depth of field, professional illustration, high resolution ::, very aesthetic, masterpiece, no text",negative:"lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, dithering, halftone, screentone, multiple views, logo, watermark, negative space, blank page, oversaturated, bad hands, deformed limbs, cross-eyed, bad proportions, missing fingers, missing limbs, poorly drawn hands, bad anatomy, unfinished, flat color, bad feet, fewer digits, bad perspective, bad face, text, signature"};
 for(const edited of [false,true]){
  const custom={...old,...(edited?{positive:old.positive+', custom detail'}:{})};
  const f=fixture([],[],shipped);
  await f.tavo.variable.set('aozora_director_v1.styles',[...prior,custom],'global');
  await f.tavo.variable.set('aozora_director_v1.nai5ThreeBuiltinStylesV1',true,'global');
  await f.tavo.variable.set('aozora_director_v1.config',{imageService:'nai5',format:'nai45',styleId:'nai5_signature_cg',styleIds:{nai5:'nai5_signature_cg'}},'chat');
  try{await f.app.load();let state=f.app.snapshot();
   assert.equal(state.config.styleId,'nai5_signature_cg');
   assert.deepEqual(state.styles.find(s=>s.id===fine.id),fine);
   assert.deepEqual(state.styles.find(s=>s.id===retro.id),edited?custom:retro);
   assert.equal(state.styles.filter(s=>s.format==='nai5').length,5);
   await f.app.load();assert.deepEqual(f.app.snapshot().styles,state.styles);
  }finally{f.app.close();}
 }
});

test('NAI5 defaults to refined anime and preserves an explicit simple anime choice',async()=>{
 const simple=shipped.find(s=>s.id==='nai5_modern_anime_cg');
 const f=fixture([],[],shipped);
 try{await f.app.load();await f.app.saveConfig({imageService:'nai5',format:'nai45'});
  assert.equal(f.app.snapshot().config.styleId,fine.id);
  await f.app.saveConfig({styleId:simple.id});await f.app.load();
  assert.equal(f.app.snapshot().config.styleId,simple.id);
 }finally{f.app.close();}
});

test('2.9.0 orders cached NAI5 stock presets and preserves player styles and selected preset',async()=>{
 const order=['nai5_refined_anime_cg','nai5_signature_cg','nai5_modern_anime_cg','nai5_dimensional_painterly_cg','aozora_nai5_retro_anime_cg_20270101'];
 const prior=shipped.filter(s=>s.format!=='nai5').concat(order.slice(1,4).concat(order[0],order[4]).map(id=>shipped.find(s=>s.id===id)));
 const custom={...fine,id:'player-cg',name:'Custom CG',positive:'custom prompt'};
 const f=fixture([],[],shipped);
 await f.tavo.variable.set('aozora_director_v1.styles',[custom,...prior],'global');
 await f.tavo.variable.set('aozora_director_v1.nai5FiveBuiltinStylesV1',true,'global');
 await f.tavo.variable.set('aozora_director_v1.config',{imageService:'nai5',format:'nai45',styleId:order[1],styleIds:{nai5:order[1]}},'chat');
 try{await f.app.load();
  assert.deepEqual(f.app.availableStyles().map(s=>s.id),[...order,custom.id]);
  assert.equal(f.app.snapshot().config.styleId,order[1]);
  assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===custom.id),custom);
  await f.app.load();assert.deepEqual(f.app.availableStyles().map(s=>s.id),[...order,custom.id]);
 }finally{f.app.close();}
});
