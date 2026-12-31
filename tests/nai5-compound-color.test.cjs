'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../src/core.cjs');
const dna={schema:1,slots:{typeAge:'24-year-old woman',height:'166 cm',skin:'porcelain skin',hair:'waist-length straight blue-black hair',hairDetail:'blunt bangs, jaw-length sidelocks, blunt low ponytail',eyes:'narrow near-black hooded eyes',face:'long narrow face with flat brows and thin lips',build:'slender straight build with a long neck'}};
const a={name:'test',form:'默认形态',registrationDNA:dna,identity:core.DNA.snapshotIdentity(dna),portraitService:'nai5',equipment:core.Wardrobe.normalizeEquipment({TOP:[{name:'white lab coat',visible:true}]})};
const p='A tall, slender 24-year-old woman with porcelain-pale skin and a long narrow face; flat straight brows set low over narrow near-black hooded eyes, a thin mouth, a fine nose with a slightly drooping tip. Her black-blue straight hair runs to her waist in a blunt-cut low ponytail, blunt bangs ending at brow level, two straight sidelocks cut at the jaw; a high long neck and narrow shoulders give her body an unadorned straight line.';
const style={id:'test',positive:'game cg',negative:'lowres',format:'nai5'};
function compose(text,service='nai5',actor=a){
 return core.compose({scene:'1girl, medium close-up, standing in laboratory',characters:[{...actor,portraitAppearance:text,portraitService:service}]},style,{imageService:service,format:service==='nai5'?'nai45':'generic'});
}
const audit=r=>r.languageAudit.targetAppearance.characters[0].status;
test('real V5 compound color word-order false positive no longer drops entire appearance',()=>{
 for(const variant of ['black-blue','blue-black','black–blue','black']){
  const r=compose(p.replace('black-blue',variant));
  assert.equal(audit(r),'applied',variant);assert.match(r.sections.characters[0].identity,/fine nose with a slightly drooping tip/);
  assert.match(r.sections.characters[0].identity,/blue-black|black-blue|black–blue/);
  assert.equal(r.budgetAudit.target,1471);assert.equal(r.syntax,'nai5-pipe');
 }
});
test('V5 rejects genuinely different single and compound colors, even when one compound component overlaps',()=>{
 for(const variant of ['red','red-black','green-blue','silver-gray']){
  const r=compose(p.replace('black-blue',variant));
  assert.equal(audit(r),'factual-fallback',variant);assert.match(r.sections.characters[0].identity,/blue-black hair/);
  assert.doesNotMatch(r.sections.characters[0].identity,/fine nose with a slightly drooping tip/);
 }
});
test('explicit single color changes still trigger fallback and other target behavior remains unchanged',()=>{
 const single=structuredClone(a); single.registrationDNA.slots.hair='waist-length straight black hair';single.identity=core.DNA.snapshotIdentity(single.registrationDNA);
 assert.equal(audit(compose(p.replace('black-blue','red'),'nai5',single)),'factual-fallback');
 assert.equal(audit(compose(p,'gpt-image')),'factual-fallback');
});