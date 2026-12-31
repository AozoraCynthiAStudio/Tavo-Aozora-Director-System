'use strict';
// Synthetic host and one neutral scene. No Tavo or image endpoint contacted.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let pw;try{pw=require('playwright')}catch{pw=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'tests/browser.cjs'),'utf8'),fixture=vm.runInNewContext(source.match(/const fixture=(\x60[^]*?\x60);\s*new/)[1]);
const wrap=s=>'(function(tavo){'+s+'})(window.__facade);',entry=fs.readFileSync(path.join(root,'dist/plugin/entry.js'),'utf8'),panel=fs.readFileSync(path.join(root,'dist/plugin/ui/panel.html'),'utf8').replace(/<script>([^]*?)<\/script>/g,(_,s)=>'<script>'+wrap(s)+'</script>');
const out=path.join(root,'dist','budget-ui');fs.mkdirSync(out,{recursive:true});
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1216" height="832"><rect width="100%" height="100%" fill="#344351"/><rect x="150" y="100" width="400" height="460" rx="8" fill="#c3b6a0"/><path d="M0 690 L1216 570 V832 H0Z" fill="#242e39"/></svg>';
const overlaps=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
(async()=>{
 const browser=await pw.chromium.launch({channel:'msedge',headless:true});
 try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:width===1280?920:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://director.test/**',r=>r.fulfill(r.request().url().includes('/files/')?{contentType:'image/svg+xml',body:svg}:{contentType:'text/html',body:'<html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="background:#151622; margin:0"><header style="height:56px;background:#293344;color:white;padding:12px">Tavo · MOCK CHAT</header><script>'+fixture+'</script><script>'+wrap(entry)+'</script>'+panel+'</body></html>'}));
  await page.goto('http://director.test');await page.waitForFunction(()=>window.__ADirectorUI&&!document.getElementById('ad-launcher').disabled);await page.waitForTimeout(100);
  if(await page.locator('#ad-guide-skip').isVisible())await page.locator('#ad-guide-skip').click();
  await page.evaluate(async()=>{
    const f=window.__facade,core=window.__ADirectorCore,app=window.__ADirectorApp;
    f.file.exists=async p=>window.__files.has(p)||p==='files/global/test.png';
    f.file.url=(n,s)=>'/files/'+s+'/'+n;
    f.message.update=async p=>window.__messages.set(Number(p.id),{...window.__messages.get(Number(p.id)),...p});
    f.message.find=async()=>({items:[...window.__messages.values()].filter(m=>m.role==='assistant')});
    f.generate=async()=>'FAIL';
    f.image.generate=async(p,o)=>{window.__imageCalls.push({p,o});await window.__holdImage;return {path:'files/global/test.png',seed:123};};
    await app.saveConfig({imageService:'nai45',format:'nai45',naiTransport:'tavo',autoGenerate:false});
    await app.queueNext({kind:'story_cg'});
    const prep={generationId:'budget-g',chatId:1,text:'继续'};
    await app.prepare(prep);
    const id=prep.text.match(/<ad-wardrobe id="([^"]+)"/)[1];
    const outfit=core.Wardrobe.normalizeEquipment({});
    const plan={scene:'1girl, medium shot, adult artist in a studio, '+Array.from({length:550},(_,i)=>'detail'+i).join(' '),description:'画师在工作室整理画作。',characters:[{name:'Artist',identity:'adult woman',equipment:outfit}]};
    const ev={generationId:'budget-g',chatId:1,text:'画师在工作室整理画作。\n'+core.VisualProtocol.format(plan,id)+'\n<ad-wardrobe id="'+id+'">{"updates":[]}</ad-wardrobe>'};
    app.success(ev);window.__messages.set(2,{id:2,index:2,role:'assistant',content:ev.text});
    await app.onSaved({chatId:1,message:{id:2,role:'assistant'}});
    await window.__ADirectorUI.openStage('2');
    window.__holdImage=new Promise(r=>window.__releaseImage=r);
  });
  await page.evaluate(()=>{window.__first=window.__ADirectorApp.generate(2,true).catch(e=>String(e));});
  await page.waitForSelector('#ad-prompt-budget-warning:visible',{timeout:4000});
  const info=await page.evaluate(()=>{
    const n=document.querySelector('#ad-prompt-budget-warning'),b=x=>{const r=x.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
    return {warning:b(n),stage:b(document.querySelector('#addock-stage')),state:b(document.querySelector('#ad-card-state .ad-status-sign')),actions:b(document.querySelector('.addock-actions')),style:getComputedStyle(n).pointerEvents,phase:document.querySelector('#ad-card-state').dataset.phase,caption:n.innerText,anchor:n.parentNode.id};
  });
  assert.equal(info.caption,'提示词超限，画质可能下降');assert.equal(info.style,'none');assert.equal(info.phase,'generating');assert.equal(info.anchor,'addock-stage');
  assert(info.warning.x>=info.stage.x&&info.warning.y>=info.stage.y+20&&info.warning.x+info.warning.width<=info.stage.x+info.stage.width+1&&info.warning.y+info.warning.height<=info.stage.y+info.stage.height+1);
  assert(!overlaps(info.warning,info.actions),'action collision');assert(!overlaps(info.warning,info.state),'generation sign collision');
  await page.screenshot({path:path.join(out,'card-'+width+'.png')});
  await page.evaluate(async()=>{window.__releaseImage();await window.__first;});await page.waitForFunction(()=>!!window.__ADirectorApp.snapshot().latestImage);
  await page.evaluate(()=>{window.__holdImage=new Promise(r=>window.__releaseImage=r);window.__second=window.__ADirectorApp.generate(2,true,window.__ADirectorApp.snapshot().latestImage.id).catch(e=>String(e));});
  await page.waitForFunction(()=>document.querySelector('#ad-card-state').dataset.pixels==='true'&&document.querySelector('#ad-card-state').dataset.phase==='generating'&&document.querySelector('#ad-prompt-budget-warning')&&!document.querySelector('#ad-prompt-budget-warning').hidden);
  await page.screenshot({path:path.join(out,'existing-'+width+'.png')});
  const collision=await page.evaluate(()=>{const b=n=>{const r=n?.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};return [b(document.querySelector('#ad-prompt-budget-warning')),b(document.querySelector('#ad-card-state:not([hidden]) .ad-status-sign')),b(document.querySelector('.addock-actions'))]});
  assert(!overlaps(collision[0],collision[1]));assert(!overlaps(collision[0],collision[2]));
  if(width===390){
    await page.evaluate(async()=>{await window.__ADirectorUI.openReader('2');});
    await page.waitForFunction(()=>document.querySelector('#ad-prompt-budget-warning')?.parentNode?.classList.contains('ar-stage'));
    const rr=await page.locator('#ad-prompt-budget-warning').boundingBox();const rs=await page.locator('.ar-stage').boundingBox();
    assert(rr.y>=rs.y&&rr.y+rr.height<=rs.y+rs.height+1);await page.screenshot({path:path.join(out,'reader-390.png')});
    await page.click('#ar-image',{force:true});
    await page.waitForFunction(()=>document.querySelector('#ad-prompt-budget-warning')?.parentNode?.id==='addock-fullview-image-wrap');
    const viewerWarning=await page.locator('#ad-prompt-budget-warning').boundingBox();
    const viewerControls=await page.locator('#addock-fullview-return-bottom').boundingBox();
    assert(!overlaps(viewerWarning,viewerControls));await page.screenshot({path:path.join(out,'viewer-390.png')});
    await page.click('#addock-fullview-return-bottom');
    await page.waitForSelector('#ar-close:visible');await page.click('#ar-close');
    await page.waitForFunction(()=>document.querySelector('#ad-reader').hidden&&!document.querySelector('#addock-fullview').open);
    await page.evaluate(()=>window.__ADirectorUI.openStage('2'));
  }
  // Switching to an unrelated record hides the notice without changing the task.
  await page.evaluate(async()=>{window.__messages.set(4,{id:4,index:4,role:'assistant',content:'另一幕。'});await window.__ADirectorUI.openStage('4');});
  assert.equal(await page.locator('#ad-prompt-budget-warning').isVisible(),false);
  await page.evaluate(async()=>{await window.__ADirectorUI.openStage('2');});
  await page.waitForTimeout(5100);
  assert.equal(await page.locator('#ad-prompt-budget-warning').count(),0);
  await page.evaluate(async()=>{window.__releaseImage();await window.__second;});
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS width='+width,JSON.stringify(info));await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
