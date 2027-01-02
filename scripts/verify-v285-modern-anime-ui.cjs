'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let pw;try{pw=require('playwright')}catch{pw=require(path.join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(path.join(root,'tests/browser.cjs'),'utf8'),fixture=vm.runInNewContext(source.match(/const fixture=(\x60[^]*?\x60);\s*new/)[1]);
const wrap=s=>'(function(tavo){'+s+'})(window.__facade);',entry=fs.readFileSync(path.join(root,'dist/plugin/entry.js'),'utf8'),panel=fs.readFileSync(path.join(root,'dist/plugin/ui/panel.html'),'utf8').replace(/<script>([^]*?)<\/script>/g,(_,s)=>'<script>'+wrap(s)+'</script>');
const out=path.join(root,'dist','style-ui');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://director.test/**',r=>r.fulfill({contentType:'text/html',body:'<html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0;background:#161822"><script>'+fixture+'</script><script>window.__vars.set("global:aozora_director_tutorial_welcomed",true);</script><script>'+wrap(entry)+'</script>'+panel+'</body></html>'}));
  await page.goto('http://director.test');await page.waitForFunction(version=>__ADirectorUI&&__ADirectorUI.version===version&&!document.getElementById('ad-launcher').disabled,require('../package.json').version);
  await page.evaluate(async()=>{await __ADirectorApp.saveConfig({imageService:'nai5',format:'nai45',naiTransport:'tavo'});__ADirectorUI.settingsDialog('styles')});
  const fine=page.locator('.ad-style-preset-card[data-style-id="nai5_signature_cg"]'),natural=page.locator('.ad-style-preset-card[data-style-id="nai5_modern_anime_cg"]');
  await natural.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>__ADirectorApp.snapshot().config.styleId),'nai5_refined_anime_cg');
  const card=await natural.evaluate(n=>({name:n.innerText,order:[...document.querySelectorAll('#ad-style-cards .ad-style-preset-card')][[...document.querySelectorAll('#ad-style-cards .ad-style-preset-card')].indexOf(n)-1]?.dataset.styleId,src:n.closest('.ad-style-preset').querySelector('img')?.src}));
  assert.match(card.name,/简约动漫\s*CG/);assert.equal(card.order,'nai5_signature_cg');assert(card.src.startsWith('data:image/jpeg;base64,'));
  const exact=fs.readFileSync(path.join(root,'src/assets/style-cover-nai5-modern-anime-cg.jpg')).toString('base64');
  assert.equal(card.src,'data:image/jpeg;base64,'+exact);
  assert.match(await fine.innerText(),/清透质感游戏\s*CG/);
  await natural.click();await page.waitForFunction(()=>__ADirectorApp.snapshot().config.styleId==='nai5_modern_anime_cg');
  assert.equal(await natural.getAttribute('data-active'),'true');
  await natural.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'modern-style-'+width+'.png')});
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS style UI width='+width);
  await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
