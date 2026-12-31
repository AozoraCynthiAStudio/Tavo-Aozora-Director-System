'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,turn,core}=require('./helpers/equipment-fixture.cjs');
const Official=require('../src/official-direct.cjs'),Transport=require('../src/api-transport.cjs');
const {createProvider}=require('../src/provider.cjs'),Budget=require('../src/prompt-budget.cjs');
const POS='1.5::clearly defined dark pupils, natural iris shading::',NEG='2::glowing eyes, white pupils::';
const E=()=>core.Wardrobe.normalizeEquipment({});
const actor=(name,identity,extra={})=>({name,form:'默认形态',identity:'adult woman, black hair, '+identity,equipment:E(),...extra});
const cfg={imageService:'nai5',format:'nai45'};
const style={id:'test-nai5',name:'test NAI5',format:'nai5',positive:'game cg',negative:'lowres',useNegative:true};
const plan=(actors,scene='medium close-up, two women at the window')=>({scene,characters:actors});
const single=(identity,scene='portrait, one adult woman at the window',extra={})=>plan([actor('Alice',identity,extra)],scene);
const includes=(s,t)=>String(s||'').includes(t);
const count=(s,t)=>String(s||'').split(t).length-1;
const light=actor('Alice','light amber eyes'),dark=actor('Bea','deep blue eyes');
const guard=async()=>{};
const KEY='mock-only-test-credential';

test('NAI5 applies the exact confirmed positive weight and scoped negative to only the eligible visible light-iris character',()=>{
 const frame=plan([light,dark]),before=structuredClone(frame),styleBefore=structuredClone(style);
 const c=core.compose(frame,style,cfg);
 assert.equal(count(c.sections.characters[0].identity,POS),1);
 assert.equal(c.sections.characters[0].negativePrompt,NEG);
 assert.equal(count(c.sections.characters[1].identity,POS),0);
 assert.equal(c.sections.characters[1].negativePrompt,undefined);
 assert.equal(c.nai5NegativeFallback,undefined);
 assert.equal(c.options.negativePrompt,'lowres');
 assert.equal(c.sections.base,style.positive+', '+frame.scene+'.');
 assert.equal(c.prompt.split(' | ').length,3);
 assert.equal(c.budgetAudit.after.estimate,Budget.nai5Risk(c.sections).estimate);
 assert.equal(c.budgetAudit.prompt,c.prompt);
 assert.deepEqual(frame,before);assert.deepEqual(style,styleBefore);
 assert.equal(c.renderAudit.adjusted.filter(a=>a.reason.startsWith('nai5-light-iris')).length,2);
 for(const colour of ['pale blue eyes','sky blue eyes','silver irises','gray eyes','aqua eyes','light green eyes','heterochromia, pale blue left eye, dark brown right eye']){
  assert.match(core.compose(single(colour),style,cfg).prompt,/1\.5::clearly defined dark pupils, natural iris shading::/,colour);
 }
});

test('dark, ambiguous, invisible and explicitly special eyes are not changed; do not infer eye colour from hair or clothing',()=>{
 for(const colour of ['dark blue eyes','brown eyes','blue eyes','green eyes','black eyes','pale blue hair, brown eyes','light gray jacket, dark eyes','light blue eyes, white pupils','light blue eyes, glowing eyes','glowing pale blue eyes','luminous light green eyes','pale blue eyes, luminous irises','light amber eyes, star-shaped pupils','pale blue eyes, slit pupils','pale blue irises, pupilless','pale eyes, cybernetic eyes']){
  const c=core.compose(single(colour),style,cfg);
  assert(!includes(c.prompt,POS),colour);assert.equal(c.sections.characters[0].negativePrompt,undefined,colour);
 }
 for(const scene of ['portrait, eyes closed','portrait, sunglasses','portrait, face hidden','hands-only close-up','from behind','portrait, glowing eyes','portrait, eyes emit light','portrait, white pupils']){
  const c=core.compose(single('light amber eyes',scene),style,cfg);
  assert(!includes(c.prompt,POS),scene);assert.equal(c.sections.characters[0].negativePrompt,undefined,scene);
 }
 const named=core.compose(plan([light,actor('Bea','pale blue eyes')],'medium close-up, Alice has eyes closed while Bea looks at the window'),style,cfg);
 assert(!includes(named.sections.characters[0].identity,POS));assert(includes(named.sections.characters[1].identity,POS));
 const special=core.compose(plan([light,actor('Bea','pale blue eyes, glowing pupils')]),style,cfg);
 assert(includes(special.sections.characters[0].identity,POS));assert(!includes(special.sections.characters[1].identity,POS));
 const overridden=core.compose(single('pale blue eyes',undefined,{registrationDNA:{schema:1,slots:{typeAge:'adult woman',eyes:'pale blue eyes'}},appearanceOverrides:{eyes:'dark brown eyes'}}),style,cfg);
 assert(!includes(overridden.prompt,POS));
});

test('respect user-provided exact weighted and equivalent descriptors without repeating any component',()=>{
 const c=core.compose(single('light amber eyes'),{...style,positive:style.positive+', '+POS,negative:style.negative+', '+NEG},cfg);
 assert.equal(count(c.prompt,'clearly defined dark pupils'),1);assert.equal(count(c.prompt,'natural iris shading'),1);
 assert.equal(count(c.options.negativePrompt,'glowing eyes'),1);assert.equal(c.sections.characters[0].negativePrompt,undefined);
 assert(!c.renderAudit.adjusted.some(a=>a.reason.startsWith('nai5-light-iris')));
 const partial=core.compose(single('light amber eyes, well-defined dark pupils'),{...style,negative:'lowres, glowing eyes'},cfg);
 assert(includes(partial.sections.characters[0].identity,'1.5::natural iris shading::'));
 assert(!includes(partial.sections.characters[0].identity,POS));assert.equal(partial.sections.characters[0].negativePrompt,'2::white pupils::');
 const conflict=core.compose(single('light blue eyes'),{...style,positive:'game cg, glowing eyes'},cfg);
 assert(!includes(conflict.prompt,POS));assert.equal(conflict.sections.characters[0].negativePrompt,undefined);
});

test('only NAI5 receives the system pupil/iris correction; NAI4.5 highlighter and manually authored terms remain intact',()=>{
 for(const [service,format] of [['nai45','nai45'],['official','nai45'],['relay','nai45'],['generic','generic'],['seedream','generic'],['gpt-image','generic'],['hamubox','generic']]){
  const c=core.compose(single('light amber eyes'),{}, {imageService:service,format,width:832,height:1216});
  assert(!includes(c.prompt,POS),service);assert.equal(c.sections.characters[0].negativePrompt,undefined,service);
  if(format==='nai45')assert(includes(c.prompt,'subtle eye highlights'),service);
 }
 const manual=core.compose(single('light amber eyes, '+POS),{format:'nai45',useNegative:true,negative:NEG},{imageService:'nai45',format:'nai45'});
 assert(includes(manual.prompt,POS));assert.equal(manual.options.negativePrompt,NEG);
 const over=core.compose(single('silver eyes'),{...style,positive:'illustration '+('very long deliberate style detail '.repeat(280))},cfg);
 assert(includes(over.prompt,POS));assert.equal(over.budgetAudit.overBudget,true);assert.equal(over.budgetAudit.after.estimate,Budget.nai5Risk(over.sections).estimate);
});

test('NAI5 native and supported compatibility structures keep Base untouched and pass only matched character negative captions',()=>{
 const c=core.compose(plan([light,dark]),style,cfg);
 const native=Official.staticRequestBody(c,{width:832,height:1216});
 assert(Official.applyNativeNaiCaptions(native,c));
 assert.equal(native.input,c.sections.base);
 assert.equal(native.parameters.negative_prompt,'lowres');
 assert.equal(native.parameters.v4_negative_prompt.caption.base_caption,'lowres');
 assert.deepEqual(native.parameters.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.deepEqual(native.parameters.v4_prompt.caption.char_captions.map(x=>x.char_caption),c.sections.characters.map(x=>x.prompt));
 assert.equal(native.parameters.v4_prompt.use_order,true);assert.equal(native.parameters.v4_prompt.use_coords,false);
 for(const [kind,url] of [['native',Official.ENDPOINT],['native-json','https://relay.invalid/v1/nai/generate-image'],['openai','https://relay.invalid/v1/images/generations'],['nai-task','https://api.hamubox.com/v1/novelai/tasks']]){
  const wrapped=Transport.body(native,kind,url),params=wrapped.payload?.parameters||wrapped.nai||wrapped.parameters;
  assert.deepEqual(params.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,''],kind);
  assert.equal(wrapped.payload?.input||wrapped.input||wrapped.prompt,c.sections.base,kind);
 }
 // A 4.5 transport ignores even an accidental negative field.
 const old=core.compose(single('light amber eyes'),{}, {imageService:'nai45',format:'nai45'});
 old.sections.characters[0].negativePrompt=NEG;
 const body=Official.staticRequestBody(old,{width:832,height:1216});
 assert(Official.applyNativeNaiCaptions(body,old));assert.equal(body.parameters.v4_negative_prompt.caption.char_captions[0].char_caption,'');
});

test('host boundary submits a compatible global negative only when safe, and accurately logs mixed-character omissions',async()=>{
 const cases=[
 [single('light amber eyes'),true],
 [plan([light,actor('Bea','silver eyes')]),true],
 [plan([light,dark]),false],
 [plan([light,actor('Bea','silver eyes, glowing pupils')]),false],
 [plan([light],'medium close-up, 2girls, two women at a window'),false]
 ];
 for(const [frame,global] of cases){
  const c=core.compose(frame,style,cfg),before=structuredClone(c.options);
  let supplied;
  const tavo={image:{generate:async(prompt,options)=>{supplied={prompt,options};return {path:'files/chat/mock.png',seed:12};}},file:{exists:async()=>true,load:async()=>null}};
  const result=await createProvider(tavo,core).generate(c,{id:'mock-job'},guard);
  assert.equal(supplied.prompt,c.prompt);
  assert.equal(supplied.options.negativePrompt,global?'lowres, '+NEG:'lowres');
  assert.equal(result.requestAudit.promptTransportAudit.negativePrompt,supplied.options.negativePrompt);
  assert.equal(result.requestAudit.characterNegativeTransport,global?'host-global-compatible-fallback':'host-character-negatives-not-submitted');
  assert.equal(result.requestAudit.promptTransportAudit.downstreamProviderPayload,'UNKNOWN_HOST_CONTROLLED');
  assert.deepEqual(c.options,before);
  assert.equal(supplied.options.extraBody.v4_negative_prompt,undefined);
 }
});

function png(){const b=Buffer.alloc(24);b.set([137,80,78,71,13,10,26,10]);b.writeUInt32BE(64,16);b.writeUInt32BE(64,20);return b;}
function zipped(){
 const b=png(),name=Buffer.from('image.png'),local=Buffer.alloc(30+name.length+b.length),central=Buffer.alloc(46+name.length),end=Buffer.alloc(22);
 local.writeUInt32LE(0x04034b50,0);local.writeUInt32LE(b.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(name.length,26);name.copy(local,30);b.copy(local,30+name.length);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt32LE(b.length,20);central.writeUInt32LE(b.length,24);central.writeUInt16LE(name.length,28);name.copy(central,46);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,10);end.writeUInt32LE(local.length,16);return Buffer.concat([local,central,end]);
}

test('real app generate/add/redraw entrypoint uses native direct wire captions and keeps old plans/cross-model conversion unchanged',async t=>{
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opt)=>{calls.push(JSON.parse(opt.body));return new Response(zipped(),{headers:{'Content-Type':'application/zip'}});});
 const base45={id:'style45',name:'style45',format:'nai45',positive:'game cg',negative:'lowres',useNegative:true};
 const f=fixture([],[],[style,base45]);t.after(()=>f.app.close());
 f.tavo.file.save=async(name,data,opts={})=>{const pointer='files/'+(opts.scope||'chat')+'/'+name;f.files.set('1:'+name,data);f.files.set('1:'+pointer,data);return pointer;};
 f.provider.generate=createProvider(f.tavo,core).generate;
 await f.app.load();
 await f.app.saveConfig({...cfg,nai5Transport:'direct',styleId:style.id});
 await f.app.saveGenerationSettings((await f.app.generationSettings()).relay,KEY,'https://api.yihan.art/api/ai/generate-image','thirdparty');
 const frame=plan([light,dark]);
 await turn(f,{mid:2,body:'两位成年朋友在窗边。',plan:frame});
 const first=(await f.app.readRecord(2)).images[0],original=structuredClone(first.plan);
 assert.equal(first.requestAudit.characterNegativeTransport,'native-character-captions');
 assert.deepEqual(calls[0].parameters.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.deepEqual(first.requestAudit.wireAudit.v4NegativePrompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.deepEqual(core.generationRecord(await f.app.readRecord(2),first).finalPrompt.characterNegatives,[NEG,'']);
 assert(!includes(JSON.stringify(first.plan),POS));assert(!includes(JSON.stringify(first.plan),NEG));
 const redraw=(await f.app.generate(2,true,first.id)).images.at(-1);
 assert.deepEqual(redraw.plan,original);assert.equal(f.textCalls,0);
 assert.equal(count(redraw.prompt,POS),1);assert.equal(calls.length,2);
 await f.app.saveConfig({imageService:'nai45',format:'nai45',naiTransport:'direct',styleId:'style45'});
 await f.app.saveGenerationSettings((await f.app.generationSettings()).relay,KEY,'https://api.yihan.art/api/ai/generate-image','thirdparty');
 let text=0;
 f.tavo.generate=async()=>{text++;return JSON.stringify({scene:frame.scene});};
 const back45=(await f.app.generate(2,true,first.id)).images.at(-1);
 assert.equal(text,1);assert(includes(back45.prompt,'subtle eye highlights'));assert(!includes(back45.prompt,POS));assert(!includes(JSON.stringify(calls.at(-1)),NEG));
 await f.app.saveConfig({...cfg,nai5Transport:'direct',styleId:style.id});
 const back5=(await f.app.generate(2,true,back45.id)).images.at(-1);
 assert.equal(text,2);assert(includes(back5.prompt,POS));assert(!includes(back5.prompt,'subtle eye highlights'));
 assert.deepEqual(calls.at(-1).parameters.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.deepEqual(back5.plan,original);
 assert(!includes(JSON.stringify((await f.app.readRecord(2)).redrawAdaptations),POS));
 assert(!includes(JSON.stringify((await f.app.readRecord(2)).redrawAdaptations),NEG));
});

test('a failed NAI5 direct request reports the actual current grouped negative captions without stale audit',async t=>{
 let sent;
 t.mock.method(globalThis,'fetch',async(url,opt)=>{sent=JSON.parse(opt.body);return Response.json({error:{message:'fixture unauthorized'}},{status:401});});
 const compiled=core.compose(plan([light,dark]),style,cfg);
 Object.assign(compiled,{staticDirect:true,officialDirect:true});
 const host={variable:{get:async()=>({provider:'thirdparty',thirdParty:{url:'https://relay.invalid/v1/images/generations',apiKey:KEY}})},file:{load:async()=>null}};
 const error=await createProvider(host,core).generate(compiled,{id:'current-neg',filename:'mock.png'},guard).catch(e=>e);
 assert.equal(error.attempt.jobId,'current-neg');
 assert.equal(error.attempt.requestAudit.characterNegativeTransport,'native-character-captions');
 assert.deepEqual(sent.nai.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.deepEqual(error.attempt.requestAudit.wireAudit.body.nai.v4_negative_prompt.caption.char_captions.map(x=>x.char_caption),[NEG,'']);
 assert.equal(error.attempt.requestAudit.wireAudit.body.nai.negative_prompt,'lowres');
});
