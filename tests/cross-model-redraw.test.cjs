'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');

const services=[['nai45','nai45'],['nai5','nai45'],['generic','generic'],['gpt-image','generic'],['seedream','generic']];
const formatFor=service=>services.find(([s])=>s===service)[1];
const configure=(f,imageService)=>f.app.saveConfig({imageService,format:formatFor(imageService),naiTransport:'tavo',nai5Transport:'tavo',gptImageTransport:'tavo',seedreamTransport:'tavo'});
const emptyEquipment=()=>Object.fromEntries(core.Wardrobe.SLOTS.map(slot=>[slot,null]));
const actors=[
  {name:'Alice',form:'默认形态',identity:'adult woman, brown eyes, black hair',equipment:{...emptyEquipment(),TOP:[{name:'blue cotton shirt',visible:true}]}},
  {name:'Bea',form:'默认形态',identity:'adult woman, green eyes, brown hair',equipment:{...emptyEquipment(),TOP:[{name:'green wool sweater',visible:true}]}}
];
const plan={scene:'medium close-up, two women hold a cup by the window',description:'两位成年女士在窗边拿着杯子。',characters:actors};
const translated='medium close-up, two women stand beside the window and hold a cup';
function inputOf(prompt){return JSON.parse(prompt.slice(prompt.lastIndexOf('\n')+1));}
function adaptReply(scene=translated,faces){return JSON.stringify({scene,...(faces?{faces}:{})});}
function sourceFields(plan){return plan.characters.map(({nai5Face,...actor})=>actor);}
const targets={
  nai45:'nai45-pipe',
  nai5:'nai5-pipe',
  generic:'generic-natural-language',
  'gpt-image':'seedream-natural-language',
  seedream:'seedream-natural-language'
};

test('all twenty cross-model directions convert once, preserve the original frame/characters, then add and redraw without re-conversion',async()=>{
  for(const [sourceService] of services){
    const f=fixture();await f.app.load();
    try{
      await configure(f,sourceService);
      await turn(f,{mid:2,body:'两个成年人站在窗边拿着杯子。',plan});
      const original=(await f.app.readRecord(2)).images[0],message=structuredClone(f.messages.get(2));
      const calls=[];
      f.tavo.generate=async prompt=>{
        const data=inputOf(prompt);
        assert.equal(data.sourceService,sourceService);
        assert.equal(data.scene,original.plan.scene);
        assert.deepEqual(data.characters.map(c=>c.name),original.plan.characters.map(c=>c.name));
        assert.doesNotMatch(prompt,/两个成年人站在窗边拿着杯子/);
        calls.push(data.targetService);
        return adaptReply();
      };
      for(const [target] of services){
        if(target===sourceService)continue;
        await configure(f,target);
        const added=(await f.app.generate(2,true,original.id)).images.at(-1);
        assert.equal(added.languageAudit.redrawAdaptation.status,'converted',sourceService+' -> '+target);
        assert.equal(core.imageSeedService(added),target);
        assert.equal(added.syntax,targets[target]);
        assert.deepEqual(added.plan,original.plan);
        assert.match(added.prompt,/stand beside the window/);
        const sameSource=(await f.app.generate(2,true,original.id)).images.at(-1);
        assert.equal(sameSource.languageAudit.redrawAdaptation.status,'reused');
        const rerolled=(await f.app.generate(2,true,added.id,null,'replace')).images.find(i=>i.replacesImageId===added.id);
        assert.equal(rerolled.languageAudit.redrawAdaptation.status,'reused');
        assert.deepEqual(rerolled.plan,original.plan);
        assert.match(rerolled.prompt,/stand beside the window/);
      }
      assert.equal(calls.length,4);
      await configure(f,sourceService);
      const normal=(await f.app.generate(2,true,original.id)).images.at(-1);
      assert.equal(normal.languageAudit.redrawAdaptation,undefined);
      assert.equal(calls.length,4);
      assert.deepEqual(f.messages.get(2),message);
      assert.deepEqual((await f.app.readRecord(2)).images.find(i=>i.id===original.id),original);
    }finally{f.app.close();}
  }
});

test('a converted image can itself be the source of a different model, without losing the canonical original or using an old style',async()=>{
  const styles=services.map(([service,format])=>({id:'test-'+service,name:service,format:service==='nai5'?'nai5':service==='seedream'?'seedream':service==='gpt-image'?'gpt-image':format,positive:'test style '+service.replace('-', ' '),useNegative:false}));
  const f=fixture([],[],styles);await f.app.load();
  try{
    await configure(f,'nai45');await f.app.saveConfig({styleId:'test-nai45'});
    await turn(f,{mid:2,body:'两位朋友在窗边。',plan:{...plan,scene:plan.scene+', test style nai45'}});
    const original=(await f.app.readRecord(2)).images[0];
    assert.doesNotMatch(original.plan.scene,/test style nai45/);
    const calls=[];
    f.tavo.generate=async prompt=>{const data=inputOf(prompt);calls.push(data);return adaptReply(data.targetService==='nai5'?translated:'medium close-up, two women share a cup beside the window');};
    await configure(f,'nai5');await f.app.saveConfig({styleId:'test-nai5'});
    const first=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.match(first.prompt,/test style nai5/);
    assert.doesNotMatch(first.prompt,/test style nai45/);
    await configure(f,'gpt-image');await f.app.saveConfig({styleId:'test-gpt-image'});
    const second=(await f.app.generate(2,true,first.id)).images.at(-1);
    assert.equal(calls.length,2);
    assert.equal(calls[1].sourceService,'nai5');
    assert.equal(calls[1].scene,first.languageAudit.redrawAdaptation.scene);
    assert.deepEqual(second.plan,original.plan);
    assert.doesNotMatch(second.prompt,/test style nai5|test style nai45/);
    await configure(f,'nai5');
    const again=(await f.app.generate(2,true,second.id)).images.at(-1);
    assert.equal(again.languageAudit.redrawAdaptation.status,'reused');
    assert.equal(calls.length,2);
  }finally{f.app.close();}
});

test('cross-model NAI5 supplements eligible visible faces in the one conversion request and retains per-character assignments in the cache',async()=>{
  const profiles=actors.map(({equipment,...a})=>a);
  profiles[0].nai5Face={faceJaw:'oval jaw'};
  const f=fixture([],profiles);await f.app.load();
  try{
    await configure(f,'nai45');
    await turn(f,{mid:2,body:'两位成年人拿着杯子。',plan});
    const original=(await f.app.readRecord(2)).images[0],originalProfiles=structuredClone(f.app.snapshot().profiles);
    await configure(f,'nai5');
    let text=0;
    f.tavo.generate=async prompt=>{
      text++;
      const data=inputOf(prompt);
      assert.deepEqual(data.missingFaces.map(x=>x.name),['Bea']);
      assert.equal(data.cast[0].face.faceJaw,'oval jaw');
      const {index,name,form}=data.missingFaces[0];
      return adaptReply(translated,[{index,name,form,faceJaw:'square jaw'},{index:0,name:'Bea',form,faceJaw:'wrong actor'}]);
    };
    const n5=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(text,1);
    assert.deepEqual(sourceFields(n5.plan),sourceFields(original.plan));
    assert.deepEqual(n5.plan.characters.map(x=>x.nai5Face?.faceJaw),['oval jaw','square jaw']);
    assert.match(n5.sections.characters[0].identity,/oval jaw/);
    assert.match(n5.sections.characters[1].identity,/square jaw/);
    assert.doesNotMatch(n5.prompt,/wrong actor/);
    assert.deepEqual(f.app.snapshot().profiles,originalProfiles);
    await f.app.load();
    const again=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(text,1);
    assert.deepEqual(again.plan.characters.map(x=>x.nai5Face?.faceJaw),['oval jaw','square jaw']);
    await configure(f,'nai45');
    f.tavo.generate=async prompt=>{text++;assert.equal(inputOf(prompt).targetService,'nai45');assert.equal(inputOf(prompt).missingFaces,undefined);return adaptReply();};
    const back=(await f.app.generate(2,true,n5.id)).images.at(-1);
    assert.equal(text,2);
    assert.doesNotMatch(back.prompt,/oval jaw|square jaw/);
    assert.deepEqual(sourceFields(back.plan),sourceFields(original.plan));
  }finally{f.app.close();}
});

test('successful conversion survives replacement, image failure, reload, and duplicate clicks; failures retain the current audit',async()=>{
  const f=fixture();await f.app.load();
  try{
    await configure(f,'nai45');await turn(f,{mid:2,body:'两位朋友在窗边。',plan});
    const original=(await f.app.readRecord(2)).images[0];
    await configure(f,'nai5');
    const real=f.provider.generate;let dispatched=0,text=0;
    f.tavo.generate=async()=>{text++;await new Promise(resolve=>setTimeout(resolve,10));return adaptReply();};
    f.provider.generate=async(...args)=>{
      dispatched++;
      if(dispatched===1)throw Object.assign(Error('mock failure'),{attempt:{jobId:args[1].id,stage:'http-submit',requestAudit:{method:'tavo',submissionState:'submitted',prompt:args[0].prompt}}});
      return real(...args);
    };
    const failed=await Promise.allSettled([f.app.generate(2,true,original.id),f.app.generate(2,true,original.id)]);
    assert.equal(failed.filter(x=>x.status==='rejected').length,2);
    assert.equal(text,1);assert.equal(dispatched,1);
    const record=await f.app.readRecord(2);
    assert.equal(record.imageAttempt.languageAudit.redrawAdaptation.status,'converted');
    assert.match(core.Status.recordDiagnostics(record,false).requestAudit.prompt,/stand beside the window/);
    assert.equal(core.Status.recordDiagnostics(record,false).languageAudit.redrawAdaptation.status,'converted');
    assert.equal(record.redrawAdaptations.length,1);
    await f.app.load();
    const converted=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(converted.languageAudit.redrawAdaptation.status,'reused');
    await configure(f,'seedream');
    const replaced=(await f.app.generate(2,true,converted.id,null,'replace')).images.find(i=>i.replacesImageId===converted.id);
    assert.equal(text,2);
    await configure(f,'nai5');
    const restored=(await f.app.generate(2,true,replaced.id)).images.at(-1);
    assert.equal(text,2);assert.equal(restored.languageAudit.redrawAdaptation.status,'reused');
  }finally{f.app.close();}
});

test('invalid conversion falls back without changing the frame and is not cached; same-model redraw remains text-free',async()=>{
  const f=fixture();await f.app.load();
  try{
    await configure(f,'nai45');await turn(f,{mid:2,body:'两位朋友在窗边。',plan});
    const original=(await f.app.readRecord(2)).images[0];
    await configure(f,'nai5');
    let text=0;
    f.tavo.generate=async()=>{text++;return adaptReply('full-body shot, four women beside a window');};
    const fallback=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(fallback.languageAudit.redrawAdaptation.status,'fallback');
    assert.equal(fallback.languageAudit.redrawAdaptation.reason,'invalid-response');
    assert.match(fallback.languageAudit.warning,/未完成/);
    assert.match(fallback.prompt,/medium close-up/);
    assert.equal((await f.app.readRecord(2)).redrawAdaptations,undefined);
    await f.app.generate(2,true,fallback.id);assert.equal(text,1);
    f.tavo.generate=async()=>{text++;return adaptReply();};
    assert.equal((await f.app.generate(2,true,original.id)).images.at(-1).languageAudit.redrawAdaptation.status,'converted');
    assert.equal(text,2);
  }finally{f.app.close();}
});

test('same logical model across transport changes, no visible faces, and inherited three-character frames stay within their original boundaries',async()=>{
  const f=fixture([],actors.map(({equipment,...a})=>a));await f.app.load();
  try{
    await configure(f,'nai45');
    const backPlan={...plan,scene:'medium close-up, from behind, two women stand by the window'};
    await turn(f,{mid:2,body:'两位朋友在窗边背对镜头。',plan:backPlan});
    const original=(await f.app.readRecord(2)).images[0];
    let text=0;
    f.tavo.generate=async()=>{text++;throw Error('same model must not call text');};
    const relay=(await f.app.generationSettings(undefined,'nai45')).relay;
    await f.app.saveGenerationSettings(relay,'mock-test-fixture-key-long-enough','https://relay.example/native/ai/generate-image','thirdparty');
    await f.app.saveConfig({imageService:'relay',format:'nai45'});
    await f.app.generate(2,true,original.id);
    assert.equal(text,0);
    await configure(f,'nai5');
    f.tavo.generate=async prompt=>{
      text++;const data=inputOf(prompt);assert.equal(data.missingFaces,undefined);
      return adaptReply('medium close-up, from behind, two women stand beside the window');
    };
    const converted=(await f.app.generate(2,true,original.id)).images.at(-1);
    assert.equal(text,1);
    assert.equal(converted.languageAudit.redrawAdaptation.status,'converted');
    assert.ok(converted.plan.characters.every(c=>!Object.keys(c.nai5Face||{}).length));
    f.tavo.generate=async prompt=>{const data=inputOf(prompt);if(data.actor)return '{}';throw Error('unexpected');};
    const third={name:'Cara',form:'默认形态',identity:'adult woman, blond hair',equipment:emptyEquipment()};
    const three={scene:'medium close-up, 3girls, three adult women stand by a window',characters:[...actors,third]};
    await turn(f,{mid:4,body:'三位成年朋友站在窗边。',plan:three});
    const source=(await f.app.readRecord(4)).images[0];
    await configure(f,'nai45');
    f.tavo.generate=async()=>adaptReply('medium close-up, 3girls, three adult women stand beside a window');
    const target=(await f.app.generate(4,true,source.id)).images.at(-1);
    assert.equal(target.languageAudit.redrawAdaptation.status,'converted');
    assert.equal(target.plan.characters.length,3);
    assert.equal(target.sections.characters.length,3);
  }finally{f.app.close();}
});
