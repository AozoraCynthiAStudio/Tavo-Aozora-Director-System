'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture}=require('./helpers/equipment-fixture.cjs');
const shipped=require('../src/assets/styles.json');
const preset=shipped.find(x=>x.id==='nai45_japanese_semireal_cg');
const oldPositive="game cg, 0.85::hyperrealistic face::, subtle nose, delicate mouth, defined pupils, 0.8::soft lineart::, colored lineart, soft shadows, 1.15::fabric texture detail::, 1.15::subsurface scattering::, 1.1::saturated colors::, artist:bm94199, 1.3::artist:ruanjia::, 1.3::artist:jiaopiupiu::, 0.9::artist:shal.e::, 0.8::artist:ru zhai::";
const oldNegative="2::artist collaboration::, white background, blank background, pure black background, empty dark background, washed out, overexposed, flat lighting, cluttered background, 1.5::heavy makeup::, eyeshadow, 1.2::thick eyeliner::, heavy blush, excessive blush, sharp nose, pointy nose, distorted facial features, asymmetrical eyes, 1.2::distorted mouth::, 1.2::malformed teeth::, shared facial features, duplicated traits, feature bleed, duplicated facial mark, hazy, foggy, soft focus, bloom, blurry, watermark, signature, username, text, bad anatomy, bad proportions, deformed, photorealistic male portrait, live-action actor face, feminine male face, girlish male face, female-looking boy, overly feminine boy, old male face, rugged realistic male face";
test('2.6.7 only removes fixed facial features from Japanese semi-real CG',()=>{
  assert.equal(preset.positive,oldPositive.replace('0.85::hyperrealistic face::, subtle nose, delicate mouth, defined pupils, ',''));
  assert.equal(preset.negative,oldNegative.replace('sharp nose, pointy nose, ',''));
});
test('2.6.7 upgrades unchanged stock style but preserves custom prompts, cover, toggle and custom styles',async()=>{
  for(const patch of [{},{positive:'custom positive'},{negative:'custom negative'}]){
    const original={...preset,positive:oldPositive,negative:oldNegative,cover:'data:image/jpeg;base64,AAA=',useNegative:false,...patch};
    const custom={...preset,id:'custom-japanese',positive:'custom'};
    const f=fixture([],[],shipped);
    await f.tavo.variable.set('aozora_director_v1.styles',[...shipped.map(s=>s.id===preset.id?original:s),custom],'global');
    await f.tavo.variable.set('aozora_director_v1.nai45JapaneseSemirealStyleV1',true,'global');
    try{
      await f.app.load();
      const expected=Object.keys(patch).length?original:{...original,positive:preset.positive,negative:preset.negative};
      const actual=()=>f.app.snapshot().styles.find(s=>s.id===preset.id);
      assert.deepEqual(actual(),expected);
      assert.deepEqual(f.app.snapshot().styles.find(s=>s.id===custom.id),custom);
      assert.equal(await f.tavo.variable.get('aozora_director_v1.nai45JapaneseSemirealFaceV2','global'),true);
      assert.deepEqual((await f.tavo.variable.get('aozora_director_v1.styles','global')).find(s=>s.id===preset.id),expected);
      await f.app.load();
      assert.deepEqual(actual(),expected);
    }finally{f.app.close();}
  }
});
