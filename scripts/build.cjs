'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.join(root,'dist/plugin');fs.mkdirSync(path.join(out,'ui'),{recursive:true});
// Remove only obsolete generated UI copies when rebuilding an existing output folder.
for(const name of ['controller.js','image-memory.js','reader.js','reader.css','stage.css','menu.css','status.css','workspace.css']){const file=path.join(out,'ui',name);if(fs.existsSync(file))fs.unlinkSync(file);}
function read(p){return require('./read-ui-source.cjs').read(root,p);}
function save(p,text){const dest=path.join(out,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,text);}
function wrap(p){const source=read(p);new vm.Script(source,{filename:p});return '(()=>{const module={exports:{}},exports=module.exports;\n'+source+'\nreturn module.exports;})()';}
const marketplaceCopy=fs.readFileSync(path.join(root,'docs/marketplace-copy.md'),'utf8').replace(/^\uFEFF/,'');
const marketplaceName=marketplaceCopy.match(/^# (.+)$/m)?.[1];
const detailStart=marketplaceCopy.indexOf('## 简介');
const detailEnd=marketplaceCopy.indexOf('## 封面素材',detailStart+1);
if(!marketplaceName||detailStart<0||detailEnd<0)throw Error('docs/marketplace-copy.md 缺少插件名称或简介区段');
const marketplaceDescription=marketplaceCopy.slice(detailStart+'## 简介'.length,detailEnd).trim();
const assets={rules:JSON.parse(read('src/assets/director-rules.json')),styles:JSON.parse(read('src/assets/styles.json'))};
const entry='// Built from independent source modules; do not edit generated output.\n(function(){\nconst DirectorProtocolBoundary='+wrap('src/protocol-boundary.cjs')+';\nconst DirectorPhysicalState='+wrap('src/physical-state.cjs')+';\nconst DirectorDNA='+wrap('src/identity-dna.cjs')+';\nconst DirectorWardrobe='+wrap('src/wardrobe.cjs')+';\nconst DirectorVisualProtocol='+wrap('src/visual-protocol.cjs')+';\nconst DirectorStatus='+wrap('src/status.cjs')+';\nconst DirectorBudget='+wrap('src/prompt-budget.cjs')+';\nconst DirectorGeneric='+wrap('src/generic-expression.cjs')+';\nconst DirectorAdapters='+wrap('src/prompt-adapters.cjs')+';\nconst DirectorHeight='+wrap('src/height-anchor.cjs')+';\nconst DirectorBodyRelations='+wrap('src/body-relations.cjs')+';\nconst DirectorProjection='+wrap('src/render-projection.cjs')+';\nconst DirectorPromptValidation='+wrap('src/prompt-validation.cjs')+';\nconst DirectorRules='+wrap('src/director-rules.cjs')+';\nconst Core='+wrap('src/core.cjs')+';\nconst {createStore}='+wrap('src/storage.cjs')+';\nconst DirectorAvatar='+wrap('src/avatar.cjs')+';\nconst DirectorDynamicSettings='+wrap('src/dynamic-settings.cjs')+';\nconst DirectorApiTransport='+wrap('src/api-transport.cjs')+';\nconst DirectorOfficial='+wrap('src/official-direct.cjs')+';\nconst DirectorHamubox='+wrap('src/hamubox-direct.cjs')+';\nconst {createProvider}='+wrap('src/provider.cjs')+';\nconst DirectorMotion='+wrap('src/motion-prompt.cjs')+';\nconst {createApp}='+wrap('src/app.cjs')+';\nconst Assets='+JSON.stringify(assets)+';\n'+read('src/entry.js')+'\n})();';
new vm.Script(entry,{filename:'entry.js'});save('entry.js',entry);
for(const p of ['ui/settings-notifications.js','ui/modal-focus.js','ui/avatar-picker.js','ui/frame-layout.js','ui/scroll-hints.js','ui/status-skin.js','ui/controller.js','ui/image-memory.js','ui/reader.js','ui/phantom.js','ui/workbench.js'])new vm.Script(read('src/'+p),{filename:p});
// Ship the mounted fragment self-contained: the current host omitted the external-resource fragment entirely.
// Authoring remains modular; bundling removes the runtime resource-loading dependency.
save('ui/panel.html',require('./deduplicate-panel.cjs')('<!-- Original Aozora stage markup/layout retained; runtime isolated. -->\n<style>\n'+read('src/ui/stage.css')+'\n'+read('src/ui/workbench.css')+'\n'+read('src/ui/card-surface.css')+'\n'+read('src/ui/card-theme.css')+'\n'+read('src/ui/frame.css')+'\n'+read('src/ui/reader.css')+'\n'+read('src/ui/viewer.css')+'\n'+read('src/ui/launcher.css')+'\n'+read('src/ui/status.css')+'\n'+read('src/ui/popups.css')+'\n'+read('src/ui/feedback.css')+'\n'+read('src/ui/scroll-hints.css')+'\n'+read('src/ui/avatar-picker.css')+'\n'+read('src/ui/settings-notifications.css')+'\n'+read('src/ui/tutorial.css')+'\n'+read('src/ui/gallery.css')+'\n</style>\n'+read('src/ui/menu.html')+'\n'+read('src/ui/stage.html')+'\n<script>\n'+'window.ADirectorAvatar='+wrap('src/avatar.cjs')+';\n'+read('src/ui/modal-focus.js')+'\n'+read('src/ui/tutorial.js')+'\n'+read('src/ui/settings-notifications.js')+'\n'+read('src/ui/avatar-picker.js')+'\n'+read('src/ui/frame-layout.js')+'\n'+read('src/ui/status-skin.js')+'\n'+'window.ADirectorGif='+wrap('src/vendor/gifenc.cjs')+';\n'+read('src/ui/motion-export.js')+'\n'+read('src/ui/image-memory.js').replace(/<\/script/gi,'<\\/script')+'\n</script>\n<script>\n'+read('src/ui/reader.js').replace(/<\/script/gi,'<\\/script')+'\n</script>\n<script>\n'+read('src/ui/gallery.js')+'\n'+read('src/ui/controller.js').replace(/<\/script/gi,'<\\/script')+'\n</script>\n<script>\n'+read('src/ui/phantom.js').replace(/<\/script/gi,'<\\/script')+'\n</script>\n<script>\n'+read('src/ui/workbench.js').replace(/<\/script/gi,'<\\/script')+'\n</script>\n<script>\n'+read('src/ui/scroll-hints.js').replace(/<\/script/gi,'<\\/script')+'\n</script>'));
for(const name of ['scene','character','cancel']){const dest=path.join(out,'assets',name+'-ui29.png');fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,'src/assets/icons',name+'.png'),dest);}
const legacyGuide=path.join(out,'assets/tutorial');
for(const entry of [...fs.readdirSync(path.join(root,'src/assets/tutorial')),'card-actions.png']){
  const obsolete=path.join(legacyGuide,entry);
  if(fs.existsSync(obsolete)&&fs.statSync(obsolete).isFile())fs.unlinkSync(obsolete);
}
for(const unused of ['launcher.jpg','settings.jpg']){
  const obsolete=path.join(out,'assets/guide',unused);
  if(fs.existsSync(obsolete))fs.unlinkSync(obsolete);
}
fs.cpSync(path.join(root,'src/assets/guide'),path.join(out,'assets/guide'),{recursive:true});
const oldMarketplaceIcon=path.join(out,'assets','marketplace-icon.png');if(fs.existsSync(oldMarketplaceIcon))fs.unlinkSync(oldMarketplaceIcon);
const coverSource=path.join(root,'src/assets/marketplace/cover.png'),coverOutput=path.join(out,'cover.png');if(!fs.existsSync(coverSource))throw Error('缺少商城封面：src/assets/marketplace/cover.png');fs.copyFileSync(coverSource,coverOutput);
const version=JSON.parse(read('package.json')).version;
const manifest={specVersion:2,id:'com.aozora.director',name:{$t:'plugin.name'},version,author:'Aozora',description:{$t:'plugin.description'},cover:'cover.png',releaseNotes:"- 全面重构 NAI5 导演规则：以自然语言组织人物、动作、构图、光影与材质，提升商业游戏 CG 的美术完成度。\n- 强化 NAI5 人物独特美感与反模板表现，减少同脸、机械复述档案和不自然的抽象神情。\n- 优化 NAI5 提示词预算，在场景构建前规划正面提示词总量，保留原有超限处理机制。\n- 恢复跨模型生图转换，首次切换时适配目标模型，同模型重抽不重复调用文本 AI。\n- 优化 NAI4.5 和 NAI5 浅色瞳孔表现，修复临时外形覆盖稳定身份特征的问题，弱化强制体型差异规则。\n- 优化 GPT Image、Seedream 与通用链路的基础审美及反模板规则。\n- 修复 NAI5 同义复合发色误判导致人物外形回退的问题；修复 yihan.art 接口兼容问题。\n- NAI5 内置画风暂时仅保留「清透质感游戏 CG」，保留玩家自定义画风，其他画风经过测试后再加入。",entry:'entry.js',localization:{defaultLocale:'zh-CN',resources:{'zh-CN':'locales/zh-CN.json'}},permissions:['input','message','generate','variable','file','network'],contributes:{inputActions:[{id:'next-director',label:'导演下一幕',icon:'assets/scene-ui29.png'},{id:'character-director',label:'设计人物外观',icon:'assets/character-ui29.png'},{id:'cancel-director',label:'取消本轮任务',icon:'assets/cancel-ui29.png'}],sidebar:[{id:'open-settings',label:'Aozora导演系统 · 设置'}],htmlFragments:[{id:'director-stage',src:'ui/panel.html',mount:'/chat/body/end'}]}};
save('manifest.json',JSON.stringify(manifest,null,2)+'\n');save('locales/zh-CN.json',JSON.stringify({'plugin.name':marketplaceName,'plugin.description':marketplaceDescription},null,2));
save('THIRD_PARTY_NOTICES.txt',read('THIRD_PARTY_NOTICES.txt'));save('ASSET_PROVENANCE.json',read('src/assets/provenance.json'));
const hashes={};function walk(dir){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){const full=path.join(dir,ent.name);if(ent.isDirectory())walk(full);else hashes[path.relative(out,full).replaceAll('\\','/')]=crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');}}walk(out);
fs.writeFileSync(path.join(root,'dist/build-report.json'),JSON.stringify({version:manifest.version,files:hashes,entryBytes:Buffer.byteLength(entry),stageGeometry:'Original 19:13 photo stage retained',runtimeTested:false,imagesGenerated:true},null,2));
console.log(JSON.stringify({output:out,version:manifest.version,files:Object.keys(hashes).length,entryBytes:Buffer.byteLength(entry)}));




