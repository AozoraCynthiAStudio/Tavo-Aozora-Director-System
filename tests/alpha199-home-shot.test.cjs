'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Core=require('../src/core.cjs'),rules=require('../src/assets/director-rules.json');
const html=fs.readFileSync(path.join(__dirname,'../src/ui/menu.html'),'utf8');
function prompt(shot,request=''){
 return Core.buildInstruction({id:'shot199',kind:'story_cg',request,config:{format:'nai45',shot,maxActors:2,ratio:'api'},storyInput:'继续剧情',style:{positive:'game cg'}},rules,[]);
}
test('alpha225: near framing remains a strong priority but cannot redesign the action',()=>{
 const text=prompt('near');
 assert.match(text,/本轮镜头范围：近景优先/);
 assert.match(text,/只扩大到读懂主要动作所需的最小范围/);
 assert.match(text,/开阔地点只说明所在空间/);
 assert.match(text,/不要用含糊的 medium distance 代替人物裁切/);
 assert.doesNotMatch(text,/必须近景构图/);
 assert.match(text,/场景：medium close-up, waist-up framing, 1girl/);
});
test('alpha225: full framing is a selectable composition preference',()=>{
 const text=prompt('full');
 assert.match(text,/本轮镜头范围：全身/);
 assert.match(text,/场景：full-body shot, head-to-toe framing, 1girl/);
});
test('alpha225: explicit natural-language camera request overrides the selected shot mode',()=>{
 const text=prompt('near','两个人全部入镜，能看到鞋子和脚下地面');
 assert.match(text,/两个人全部入镜，能看到鞋子和脚下地面/);
 assert.match(text,/玩家明确指定的机位、景别、只拍的身体部位、不露脸要求和入镜人物优先/);
});
test('alpha199: homepage contains the original functional seed editor, not a second unsynced copy',()=>{
 const home=html.indexOf('<div id="studio-home"'),frame=html.indexOf('<div id="studio-frame-panel"');
 const seed=html.indexOf('id="studio-seed"');
 assert(home>=0&&seed>home&&seed<frame);
 for(const id of ['studio-seed','ad-director-seed','ad-director-seed-fixed','ad-director-seed-save','local-seed-hint'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(html,/id="studio-home-quick-size"/);
 for(const pair of ['1216,832','832,1216','1024,1024'])assert.equal((html.match(new RegExp('data-studio-size="'+pair+'"','g'))||[]).length,2);
 assert.match(html,/近景优先/);
 assert.match(html,/全身优先/);
});


test('near preference preserves a purposeful full-body plan and does not interpret body states as camera requests',()=>{
 const action={scene:'full-body shot, head-to-toe framing, a dancer balances on one foot and raises both arms',characters:[]};
 const near={scene:'medium close-up, waist-up framing, a taller person beside a shorter person',characters:[]};
 const config={shot:'near'};
 assert.deepEqual(Core.applyShotPreference(action,{config,request:'拍舞者落地的瞬间'}),action);
 for(const request of ['全身发抖','全身脱光','full-body trembling']){
   assert.deepEqual(Core.applyShotPreference(near,{config,request}),near);
 }
 assert.match(Core.applyShotPreference(near,{config,request:'全身入镜，能看到鞋子'}).scene,/^full-body shot/);
 assert.match(Core.applyShotPreference(near,{config,request:'全身'}).scene,/^full-body shot/);
});

test('height differences are owned by the planned frame and are never appended',()=>{
 const equipment=Object.fromEntries(Core.Wardrobe.SLOTS.map(slot=>[slot,null]));
 const characters=[{name:'A',identity:'adult woman, 182 cm tall',equipment},{name:'B',identity:'adult woman, 155 cm tall',equipment}];
 const cfg={format:'nai45'};
 const near=Core.compose({scene:'medium close-up, waist-up framing, two women talk',characters},{},cfg);
 assert.doesNotMatch(near.prompt,/staggered shoulder heights/);
 assert.doesNotMatch(near.prompt,/\bheight difference\b|full-body|head-to-toe|182 cm|155 cm/);
 const written=Core.compose({scene:'medium close-up, waist-up framing, B looks up at A',characters},{},cfg);
 assert.match(written.prompt,/B looks up at A/);
 assert.doesNotMatch(written.prompt,/staggered shoulder heights|height difference/);
 const seated=Core.compose({scene:'medium close-up, A sits while B stands beside her, seated A raises a cup',characters},{},cfg);
 assert.doesNotMatch(seated.prompt,/staggered shoulder heights/);
 const full=Core.compose({scene:'full-body shot, two women dance',characters},{},cfg);
 assert.match(full.prompt,/full-body shot/);
 assert.doesNotMatch(full.prompt,/height difference|staggered shoulder heights/);
});

test('NAI 4.5 expresses neutral sheer hosiery as skin-colored pantyhose without changing saved equipment',()=>{
 const equipment={...Object.fromEntries(Core.Wardrobe.SLOTS.map(slot=>[slot,null])),LEGWEAR:[{name:'sheer flesh-colored pantyhose'}]};
 const plan={scene:'medium shot, a woman adjusting her sheer flesh-colored pantyhose',characters:[{name:'A',identity:'adult woman',equipment}]};
 const compiled=Core.compose(plan,{},{format:'nai45'});
 assert.match(compiled.sections.scene,/sheer skin-colored pantyhose/);
 assert.match(compiled.sections.characters[0].outfit,/sheer skin-colored pantyhose/);
 assert.equal(equipment.LEGWEAR[0].name,'sheer flesh-colored pantyhose');
 const dark={...equipment,LEGWEAR:[{name:'sheer black pantyhose'}]};
 assert.match(Core.compose({...plan,characters:[{name:'A',identity:'adult woman',equipment:dark}]},{},{format:'nai45'}).sections.characters[0].outfit,/sheer black pantyhose/);
});
