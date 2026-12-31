'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const equipment=core.Wardrobe.normalizeEquipment({});
const characters=['Alice','Bea','Cara'].map(name=>({name,identity:'adult woman',equipment}));
const prose='Alice 和 Cara 在桌边讨论一幅画，Bea 从旁边递来一杯茶。';
const three={scene:'medium shot, 3girls, three artists discuss a painting',description:prose,characters};
const two={scene:'medium shot, 2girls, Alice shows Cara a painting, a hand enters the frame with a tea cup',description:prose,characters:[characters[0],characters[2]]};
async function fresh(t,{autoGenerate=true,answer=two,hold}={}){
 const f=fixture();await f.app.load();await f.app.saveConfig({imageService:'nai45',format:'nai45',autoGenerate});
 const calls=[];f.tavo.generate=async(prompt,opt)=>{
   if(String(prompt).includes('【成人规则入口预审】'))return 'FAIL';
   calls.push({prompt,opt});if(hold)await hold;
   return core.VisualProtocol.format(answer,'mock');
 };
 t.after(()=>f.app.close());return {f,calls};
}
test('automatic three-subject framing re-directs once based on the principal interaction; preserves prose, stores a normal marker, submits exactly once',async t=>{
 const {f,calls}=await fresh(t);
 await turn(f,{input:'继续。',body:prose,plan:three});
 const r=await f.app.readRecord(2),m=f.messages.get(2);
 assert.equal(calls.length,1);assert.match(calls[0].prompt,/最重要的互动与动作焦点/);assert.match(calls[0].prompt,/不能随意从人物列表截取前两位/);
 assert.equal(calls[0].opt.context,false);assert.equal(f.calls,1);assert.equal(r.status,'done');
 assert.deepEqual(r.plan.characters.map(c=>c.name),['Alice','Cara']);assert.match(r.plan.scene,/hand enters the frame/);
 assert.equal(core.storyText(m.content),prose);assert.equal(core.readFailure(m.content),null);assert.equal(core.readSaved(m.content).requestId,r.requestId);
 const persisted=await f.store.get('requests','chat',{});assert.deepEqual(persisted[r.requestId].plan.characters.map(c=>c.name),['Alice','Cara']);
 await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});assert.equal(f.calls,1);assert.equal(calls.length,1);
});
test('repair with auto-generation off leaves ready, while explicit three-person request is neither reduced nor re-directed',async t=>{
 const {f,calls}=await fresh(t,{autoGenerate:false});await turn(f,{input:'继续',body:prose,plan:three});
 const r=await f.app.readRecord(2);assert.equal(r.status,'ready');assert.equal(calls.length,1);assert.equal(f.calls,0);
 await f.app.generate(2,true);assert.equal(f.calls,1);
 await f.app.saveConfig({autoGenerate:true});await turn(f,{mid:4,input:'请让三人同框。',body:prose,plan:three});
 const manual=await f.app.readRecord(4);assert.equal(manual.status,'done');assert.equal(manual.images[0].plan.characters.length,3);assert.equal(calls.length,1);assert.equal(f.calls,2);
 await f.app.generate(4,true,manual.images[0].id);assert.equal(f.calls,3);assert.equal(f.compiled.at(-1).sections.characters.length,3);assert.equal(calls.length,1);
});
test('second invalid camera plan remains a truthful failure without image calls or repeated repair',async t=>{
 const {f,calls}=await fresh(t,{answer:three});await turn(f,{input:'继续',body:prose,plan:three});
 const r=await f.app.readRecord(2);assert.equal(r.status,'failed');assert.equal(r.errorCode,'DIRECTOR_PLAN_MISSING');assert.match(r.error,/自动重新选景未完成/);
 assert.equal(calls.length,1);assert.equal(f.calls,0);assert.equal(core.storyText(f.messages.get(2).content),prose);
 await f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});assert.equal(calls.length,1);
});
test('duplicate save events share the pending repair; source edit during repair must not bind the stale plan',async t=>{
 let release;const hold=new Promise(r=>release=r);const {f,calls}=await fresh(t,{hold});
 const first=turn(f,{input:'继续',body:prose,plan:three});for(let i=0;i<30&&!calls.length;i++)await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 const duplicate=f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 f.messages.get(2).content='这是已经修改的正文。';release();await Promise.all([first,duplicate]);assert.equal(f.calls,0);assert.equal(f.messages.get(2).content,'这是已经修改的正文。');
});
test('duplicate save while repair is pending results in one auxiliary call and one committed image',async t=>{
 let release;const hold=new Promise(r=>release=r);const {f,calls}=await fresh(t,{hold});
 const first=turn(f,{input:'继续',body:prose,plan:three});for(let i=0;i<30&&!calls.length;i++)await new Promise(r=>setImmediate(r));assert.equal(calls.length,1);
 const duplicate=f.app.onSaved({chatId:1,message:{id:2,role:'assistant'}});await new Promise(r=>setImmediate(r));release();await Promise.all([first,duplicate]);
 assert.equal(calls.length,1);assert.equal(f.calls,1);assert.equal((await f.app.readRecord(2)).status,'done');
});

test('manually requesting a new automatic camera for saved prose re-directs once only; explicit three-subject supplement may keep all three',async t=>{
 const {f,calls}=await fresh(t);
 let count=0;f.tavo.generate=async(prompt,opt)=>{calls.push({prompt,opt});return core.VisualProtocol.format(++count===1?three:two,'demo');};
 f.messages.set(2,{id:2,index:2,role:'assistant',content:prose});
 await f.app.supplement(2);
 assert.equal(calls.length,2);assert.match(calls[1].prompt,/最重要的互动与动作焦点/);assert.equal(f.calls,1);assert.deepEqual((await f.app.readRecord(2)).images[0].plan.characters.map(c=>c.name),['Alice','Cara']);
 f.messages.set(4,{id:4,index:4,role:'assistant',content:prose});f.tavo.generate=async(prompt,opt)=>{calls.push({prompt,opt});return core.VisualProtocol.format(three,'demo');};
 await f.app.supplement(4,'三人同框');assert.equal(calls.length,3);assert.equal(f.calls,2);assert.equal((await f.app.readRecord(4)).images[0].plan.characters.length,3);
});
