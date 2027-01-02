'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const rules=require('../src/assets/director-rules.json'),state=core.PhysicalState;
const cfg={imageService:'nai5',format:'nai45',shot:'near',nai5Transport:'tavo'};
const subject=(name,form='默认形态')=>({name,form});
const update=(name,value,form)=>({kind:'adultVolume',character:subject(name,form),value});
const saved=(updates,messageId=1)=>({messageId:String(messageId),order:messageId,updates,adultService:'nai5'});
const prompt=(config={},fields={},visualOnly=false)=>core.buildInstruction({
 kind:'story_cg',storyInput:'两名成年人在窗边。',targetName:'Alice',config:{...cfg,...config},...fields
},rules,[],{visualOnly});

test('NAI5 story, saved reply and still use the independent adult rules and a shared near preference',()=>{
 for(const t of [prompt(),prompt({},{sceneSelection:'saved-reply'},true),prompt({},{storyInput:''})]){
  assert.ok(t.includes(rules.adultGate));
  for(const name of core.RuleCompiler.nai5AdultTitles)assert.equal(t.split('【'+name+'】').length,2,name);
  for(const phrase of ['近景只减少环境占比','所有直接参与动作的人同框','绝大部分身体入镜','软组织受压变形','预算充裕时，双人和多人','noticeably larger than average','指定瞬间直接保留','包括 NPC','不按人数硬均分','主要互动者','粗细和阴囊体量','独立于身高','15 cm 为创作基准'])assert.ok(t.includes(phrase),phrase);
  for(const phrase of ['其他人物只露出交代朝向','每位人物只用一个简短英文短语','优先选一位','最小可读区域','medium close-up, waist-up framing','玩家控制角色','对象为 NPC'])assert.ok(!t.includes(phrase),phrase);
  for(const key of core.RuleCompiler.ADULT_DETAIL_KEYS)assert.ok(!t.includes(rules[key]),key);
 }
 assert.ok(prompt().includes('NAI 5 角色尺寸同步'));
 assert.ok(!prompt({},{sceneSelection:'saved-reply'},true).includes('角色尺寸同步'));
 assert.ok(!prompt({},{storyInput:''}).includes('角色尺寸同步'));
});
test('NAI5 keeps full shot, explicit crop, initial character design and source edits distinct',()=>{
 const full=prompt({shot:'full'});
 assert.ok(full.includes('head-to-toe framing')&&!full.includes('近景只减少环境占比'));
 assert.ok(prompt({},{request:'三人同框'}).includes('3 位清晰主体同框'));
 assert.ok(core.applyShotPreference({scene:'two adults standing'},{config:cfg,request:'近景，全身同框'}).scene.includes('head-to-toe framing'));
 const frame={scene:'hands only, fingers clasped'};
 assert.equal(core.applyShotPreference(frame,{config:{...cfg,shot:'full'},request:'只拍手部特写'}),frame);
 const intro=prompt({},{kind:'character_intro',storyInput:''});
 assert.ok(intro.includes('近景只减少环境占比')&&!intro.includes('NAI 5 尺寸与比例'));
 const edit=core.RuleCompiler.buildAdultContext(rules,{imageService:'nai5',sourceImage:true});
 assert.ok(edit.includes('NAI 5 原图调整')&&edit.includes('NAI 5 尺寸与比例')&&!edit.includes('自动选帧时'));
 for(const imageService of ['nai45','generic','gpt-image','seedream']){
  const t=prompt({imageService,format:imageService==='nai45'?'nai45':'generic'});
  assert.ok(t.includes(rules.adultFraming)&&t.includes(rules.adultVolume));
  assert.ok(!t.includes('NAI 5 尺寸与比例')&&!t.includes('近景只减少环境占比'));
 }
});
test('NAI5 six tiers include their reference lengths, exact dimensions stay custom, old profiles stay isolated',()=>{
 const tiers=['small','average','above_average','large','huge','extreme'];
 const custom={custom:'长 31 cm，细长，阴囊偏小'};
 const updates=tiers.map((tier,i)=>update('角色'+i,{tier})).concat(update('角色5',custom,'另一形态'));
 const legacy={messageId:'0',order:0,updates:[update('角色0',{tier:'gigantic'}),update('旧角色',{tier:'large'})]};
 const bundle=state.normalizeBundle({schema:1,events:[legacy,saved(updates),saved([update('角色0',null)],2)]});
 const read=v=>JSON.parse(state.adultInstruction(v,'nai5').split('。').at(-1));
 const before=state.stateBefore(bundle,2),rows=read(before);
 assert.deepEqual(tiers.map((_,i)=>rows.find(r=>r.character.name==='角色'+i&&r.character.form==='默认形态').value.referenceCm),[10,15,18,25,35,45]);
 assert.deepEqual(rows.find(r=>r.character.form==='另一形态').value,custom);
 assert.equal(rows.find(r=>r.character.name==='旧角色').value.referenceCm,25);
 assert.ok(!read(state.replay(bundle)).some(r=>r.character.name==='角色0'));
 assert.equal(state.adultInstruction(before),state.adultInstruction(state.replay({events:[legacy]})));
 assert.deepEqual(state.replay(state.removeEvent(bundle,2)),before);
 const changed=state.renameActor(bundle,subject('角色1'),subject('新名字'));
 assert.ok(read(state.replay(changed)).some(r=>r.character.name==='新名字'));
 assert.ok(!read(state.replay(state.removeActor(changed,subject('新名字')))).some(r=>r.character.name==='新名字'));
 assert.throws(()=>state.validateUpdates([update('A',{tier:'unknown'})],[],'nai5'));
 assert.throws(()=>state.validateUpdates([update('A',{tier:'extreme'})]));
});
test('app persists multiple V5 actors, reads them on the next request, and audits the new director',async()=>{
 const style={id:'test-v5',name:'test',format:'nai5',positive:'game cg',negative:'lowres',useNegative:true};
 const f=fixture([],[],[style]);await f.app.load();
 try{
  await f.app.saveConfig({...cfg,styleId:style.id});
  const updates=[update('成年角色甲',{tier:'extreme'}),update('成年角色乙',{tier:'above_average'})];
  const plan={scene:'1boy, an adult man leans against a window frame',description:'他靠着窗框。',characters:[{name:'甲',identity:'adult man, black hair, green eyes, angular face',equipment:core.Wardrobe.normalizeEquipment({})}]};
  await turn(f,{plan,body:plan.description+'\n<ad-physical-state>'+JSON.stringify({updates})+'</ad-physical-state>'});
  const savedState=await f.store.get('physicalStateV1','chat');
  assert.equal(savedState.events[0]?.adultService,'nai5');
  assert.deepEqual(savedState.events[0].updates,updates);
  const audit=(await f.app.readRecord(2)).directorOutputAudit.adultRules;
  assert.ok(audit.rules.every(r=>r.providedToTextModel));
  assert.equal(audit.gateResult,'UNKNOWN_NOT_EMITTED_BY_OUTPUT_PROTOCOL');
  const next=await turn(f,{mid:4,plan,body:plan.description});
  assert.ok(next.prep.text.includes('"referenceCm":45')&&next.prep.text.includes('"referenceCm":18'));
  assert.doesNotMatch(f.compiled.at(-1).prompt,/referenceCm|角色尺寸同步|成年角色乙/);
 }finally{f.app.close();}
});
