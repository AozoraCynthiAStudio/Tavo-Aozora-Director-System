'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json');
const marker='【Seedream 画面外形】';
const settings=(imageService,extra={})=>({imageService,format:['nai45','nai5'].includes(imageService)?'nai45':'generic',seedreamTransport:'tavo',...extra});
const make=(kind,service,extra={})=>({id:'seedream-beauty',kind,storyInput:'Two adults talk by a window.',request:'Keep the original setting.',targetName:'A',config:settings(service,extra)});
test('Seedream beauty-first rule is emitted once for all director entry modes, and isolated from other engines',()=>{
  for(const [kind,visualOnly,sceneSelection] of [['story_cg',false,undefined],['story_cg',true,'saved-reply'],['character_intro',false,undefined]]){
    for(const [service,extra,expected] of [['seedream',{},true],['hamubox',{hamuboxModel:core.HAMUBOX_DEFAULT},true],['gpt-image',{},false],['nai45',{},false],['nai5',{},false],['generic',{},false],['hamubox',{hamuboxModel:'grok-imagine-image-2.0'},false]]){
      const text=core.buildInstruction({...make(kind,service,extra),sceneSelection},rules,[],{visualOnly});
      assert.equal(text.includes(marker),expected);
      if(expected){
        assert.equal(text.split(marker).length-1,1);
        assert.match(text,/先独立决定.*再将档案中有辨识价值的可见特征自然融入/);
        assert.match(text,/不要求每人的篇幅机械等长/);
        assert.match(text,/自然精修/);
        assert.match(text,/保留真实光源方向|保持真实光源方向/);
        assert.doesNotMatch(text,/Seedream 画面外形字段仅写在同一个/);
      }
    }
  }
});
test('Seedream two distinct designed appearances are compiled without overwriting registered identity or style',async()=>{
  const profiles=[{name:'A',form:'默认形态',identity:'adult woman, dark hair, brown eyes, oval face'},{name:'B',form:'默认形态',identity:'adult woman, blue-black hair, narrow dark eyes, narrow face'}];
  const f=fixture([],profiles);await f.app.load();
  try{
    await f.app.saveConfig(settings('seedream'));const before=structuredClone(f.app.snapshot().profiles);
    const equipment=Object.fromEntries(core.Wardrobe.SLOTS.map(slot=>[slot,null]));
    const appearanceA='An exceptionally beautiful adult woman with dark hair, expressive brown eyes and a graceful oval face; her naturally luminous skin and softly curved lips complement her individual features.';
    const appearanceB='A striking adult woman with blue-black hair, narrow dark eyes, an elegant narrow face and a softly defined jawline; her natural features remain distinctive.';
    const {prep}=await turn(f,{mid:2,body:'Two women talk by a window.',plan:{scene:'Medium two-shot, two women conversing beside a window in warm daylight.',description:'两位女性在窗边聊天。',characters:[{name:'A',identity:profiles[0].identity,portraitAppearance:appearanceA,equipment},{name:'B',identity:profiles[1].identity,portraitAppearance:appearanceB,equipment}]}});
    assert.ok(prep.text.includes(marker));
    assert.ok(f.compiled[0].prompt.includes(appearanceA));assert.ok(f.compiled[0].prompt.includes(appearanceB));
    assert.ok(!f.compiled[0].prompt.includes(marker));
    assert.deepEqual(f.app.snapshot().profiles,before);
    const image=(await f.app.readRecord(2)).images[0];await f.app.generate(2,true,image.id);assert.equal(f.textCalls,0);
    assert.ok(f.compiled.at(-1).prompt.includes(appearanceA));
    let instruction;
    f.tavo.generate=async prompt=>{
      instruction=prompt;
      return JSON.stringify({scene:'Medium two-shot, two women conversing beside a window in warm daylight.',targetAppearances:[appearanceA,appearanceB].map((text,index)=>({index,name:profiles[index].name,form:'默认形态',text}))});
    };
    await f.app.tune(2,image.id,'保留构图，柔化肤色过渡');
    assert.match(instruction,/保留原图瞬间.*不重新选帧/);
    assert.ok(instruction.includes(core.RuleCompiler.seedreamBodyDirection));
    assert.ok(!instruction.includes(core.RuleCompiler.seedreamIntimateDirection));
    assert.ok(!f.compiled.at(-1).prompt.includes('体态与肤质'));
    assert.deepEqual(f.app.snapshot().profiles,before);
  }finally{f.app.close();}
});
test('cross-target transformation uses the same Seedream-only aesthetic rule',()=>{
  const target=core.RuleCompiler.targetAppearanceRule('seedream');
  assert.ok(target.includes(marker));assert.match(target,/真正改善该角色美感与辨识度/);
  for(const other of ['gpt-image','nai45','nai5','generic'])assert.ok(!core.RuleCompiler.targetAppearanceRule(other).includes(marker));
});

test('2.9.4 Seedream strong aesthetic output and non-graphic intimate direction stay isolated',()=>{
  const strong='以顶级游戏角色原画的美术完成度为人物造型基准';
  const intimate='【Seedream 成年亲密场景·电影化表现】';
  for(const [service,extra,expected] of [['seedream',{},true],['hamubox',{hamuboxModel:core.HAMUBOX_DEFAULT},true],['gpt-image',{},false],['nai45',{},false],['nai5',{},false],['generic',{},false],['hamubox',{hamuboxModel:'grok-imagine-image-2.0'},false]]){
    for(const [kind,visualOnly] of [['story_cg',false],['story_cg',true],['character_intro',false]]){
      const text=core.buildInstruction(make(kind,service,extra),rules,[],{visualOnly});
      assert.equal(text.includes(strong),expected);
      assert.equal(text.includes(intimate),expected&&kind==='story_cg');
      assert.equal(text.split('【Seedream 成年人物·体态与肤质】').length-1,expected&&kind==='story_cg'?1:0);
      if(expected&&kind==='story_cg'){
        for(const detail of ['先减少背景留白','肩肘腕、髋膝踝','肤色连贯','写实近景','插画用','表情与身体的松紧'])assert.ok(text.includes(detail),detail);
      }
      if(expected){
        assert.match(text,/第一句必须直接表达已确定的美型基底与独特气质/);
        assert.match(text,/精修的电影或电视剧剧照级生活人像/);
        assert.match(text,/同一身材事实只自然表达一次/);
        assert.match(text,/不强行明星化/);
      }
      if(expected&&kind==='story_cg'){
        assert.match(text,/只有剧情确认成年双方自愿/);
        assert.match(text,/主要参与者自然同框/);
        assert.match(text,/不可为了张力增加裸露、露骨描写或改变原有互动/);
      }
    }
  }
});
