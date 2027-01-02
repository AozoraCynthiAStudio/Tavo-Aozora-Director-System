'use strict';
const Official=typeof require==='function'?require('./official-direct.cjs'):DirectorOfficial;
const endpoint='https://api.hamubox.com/v1/image/generations';
const CoreRules=typeof require==='function'?require('./core.cjs'):Core;
const keyName='aozora_hamubox_key_v1';

async function generate(tavo,compiled,guard,onSubmitted=()=>{}){
  const gpt=!!compiled.gptImageConnection;
  const connection=compiled.gptImageConnection||compiled.seedreamConnection;
  const url=connection?.endpoint||endpoint;
  const key=connection?connection.key:await tavo.variable.get(keyName,'global');
  if(!key)throw Object.assign(Error('请在静态 API 设置中保存生图 API Key'),{code:'IMAGE_API_CONFIG'});
  const model=compiled.hamuboxModel??CoreRules.HAMUBOX_DEFAULT;
  if(!Object.hasOwn(CoreRules.HAMUBOX_MODELS,model))throw Error('不支持的 Hamubox 模型');
  const seedream=model===CoreRules.HAMUBOX_DEFAULT;
  const {aspectRatio,referenceImages=[]}=compiled.options||{};
  const images=[];
  for(const pointer of (seedream&&!gpt)||compiled.gptImageEdit?referenceImages:[]){
    await guard();
    const data=await tavo.file.load(pointer,{encoding:'dataUrl'});
    if(typeof data!=='string'||!/^data:image\/(png|jpeg|webp);base64,/i.test(data))throw Error('无法读取所选参考图');
    images.push(data);
  }
  const resolution=seedream?(compiled.hamuboxResolution||'1k'):'1K';
  const sync=!!connection&&compiled.seedreamProtocol==='sync';
  const body=gpt?{model:connection.model,prompt:compiled.prompt,size:compiled.gptImageSize,n:1,...(compiled.gptImageEdit?{images:images.map(image_url=>({image_url}))}:{})}:sync?{model:connection.model,prompt:compiled.prompt,size:CoreRules.seedreamSize(resolution,aspectRatio),response_format:'url',output_format:'png',...(images.length?{image:images}: {})}:{model:connection?.model||model,prompt:compiled.prompt,resolution,...(aspectRatio?{aspect_ratio:aspectRatio}:{}),...(seedream?{output_format:'png'}:{}),...(images.length?{images}:{})};
  const headers={Authorization:'Bearer '+key,Accept:'application/json'};
  const controller=new AbortController(), signal=controller.signal;
  const timer=setTimeout(()=>controller.abort(),gpt?300000:180000);
  let taskId='',audit=null,imageStage='http-submit';
  const auditMethod=gpt?'gpt-image-direct':connection?(sync?'seedream-sync':'seedream-async'):'hamubox-direct';
  const contentRejection=/content[_ -](?:policy[_ -]violation|moderation|filter)|moderation[_ -]blocked|safety[_ -](?:system|violation|rejection)|responsibleaipolicyviolation|blocked by (?:the )?(?:safety|moderation)|内容审核|安全审核/i;
  function providerError(code,message,statusCode){
    const sourceCode=String(code||'').replaceAll(key,'[已隐藏]').slice(0,80);
    const detail=String(message||'').replaceAll(key,'[已隐藏]').slice(0,300);
    const providerCode=gpt&&contentRejection.test(sourceCode+' '+detail)?'GPT_IMAGE_CONTENT_REJECTED':sourceCode;
    return Object.assign(Error([statusCode?'图片服务返回 HTTP '+statusCode:'',sourceCode,detail].filter(Boolean).join(' · ')||'图片任务失败'),{statusCode,code:providerCode||undefined});
  }
  async function request(address,options){
    await guard();
    if(options?.method==='POST'){
      // Capture the actual submit body. Never copy reference-image bytes or headers into history.
      const {image,images:references,...plain}=body;
      const safeBody={...plain,...(image?{image:image.map(()=> '[图片数据已省略]')}:{ }),
        ...(references?{images:references.map(v=>typeof v==='string'?'[图片数据已省略]':{image_url:'[图片数据已省略]'})}:{ })};
      audit={method:auditMethod,endpoint:url,model:body.model,resolution:body.resolution||body.size,referenceCount:images.length,submittedAt:Date.now(),
        wireAudit:{schema:'aozora-provider-wire-audit-v1',capturePoint:'immediately-before-fetch',method:'POST',endpoint:url,model:body.model,
          contentType:'application/json',input:body.prompt,body:safeBody,imagePayloadIncluded:images.length>0}};
      onSubmitted();
    }else imageStage=options?.headers?'poll':'download';
    const response=await fetch(address,{...options,signal,redirect:'error',credentials:'omit'});
    if(audit&&options?.method==='POST')audit.response={status:response.status};
    if(!response.ok){
      const fallback=response.clone?.();
      const failure=await response.json().catch(()=>null);
      const detail=failure?.error?.message||failure?.message||(typeof failure?.error==='string'?failure.error:'')||
        (fallback?await fallback.text().catch(()=>''):'');
      throw providerError(failure?.error?.code||failure?.code,detail,response.status);
    }
    return response;
  }
  const resultRouteKey='aozora_image_result_routes_v1';
  const routeKey=JSON.stringify([url,body.model,auditMethod]);
  const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(value)?value:'';
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const sameOrigin=urlValue=>{
    try{const u=new URL(urlValue,new URL(url).origin);
      return u.protocol==='https:'&&u.origin===new URL(url).origin&&!u.username&&!u.password?u:null;
    }catch{return null;}
  };
  async function rememberedRoutes(){
    try{
      const saved=await tavo.variable?.get?.(resultRouteKey,'global');
      return saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
    }catch{return {};}
  }
  async function rememberRoute(route,previous){
    if(previous===route||(!previous&&route==='direct'))return;
    try{
      const saved=await rememberedRoutes();
      await tavo.variable?.set?.(resultRouteKey,Object.fromEntries(Object.entries({...saved,[routeKey]:route}).slice(-50)),'global');
    }catch{/* A storage failure must not discard a valid image. */}
  }
  function readyBytes(responseBytes){
    if(!(responseBytes.length>=4&&responseBytes[0]===255&&responseBytes[1]===216&&responseBytes[2]===255))Official.pngDimensions(responseBytes);
    return responseBytes;
  }
  async function getImage(address,options){
    if(typeof address!=='string'||!/^https:\/\//i.test(address))throw Error('图片服务未返回有效的图片');
    const response=await request(address,options);
    return readyBytes(new Uint8Array(await response.arrayBuffer()));
  }
  const pendingArtifact=error=>error?.statusCode===409&&error?.code==='artifact_not_ready';
  async function getArtifacts(taskRef,requestRef,downloadAudit){
    const origin=new URL(url).origin;
    const taskHeaders={...headers,'X-Senjix-Response-Version':'1'};
    let id=taskRef, lastError;
    for(let attempt=0;attempt<6;attempt++){
      if(attempt)await pause(5000);
      await guard();
      if(signal.aborted)throw Object.assign(Error('aborted'),{name:'AbortError'});
      downloadAudit.manifestAttempts++;
      try{
        if(!id&&requestRef){
          const lookup=await (await request(origin+'/v1/tasks/by-request/'+requestRef,{headers:taskHeaders})).json();
          if(lookup?.code!=='success')throw Error('原图片任务查询失败');
          id=validId(lookup.data?.id);
          if(!id)throw Error('原图片任务未返回有效 ID');
          if(['failed','canceled'].includes(lookup.data?.status))throw Error('原图片任务未完成：'+lookup.data.status);
        }
        if(!id)throw Error('服务未提供原任务 ID，不能查询产物');
        taskId=id;
        const manifestPath='/v1/tasks/'+id+'/artifacts';
        const listing=await (await request(origin+manifestPath,{headers:taskHeaders})).json();
        if(listing?.code!=='success'||listing.data?.id!==id)throw Error('图片产物清单与原任务不匹配');
        const data=listing.data;
        if(data.result_receipt?.state==='expired')throw Error('原任务图片已过期');
        const items=Array.isArray(data.artifacts)?data.artifacts:[];
        const item=items.find(x=>/^image\//i.test(String(x?.mime_type||'')))||(items.length===1?items[0]:null);
        if(!item){lastError=Error('原图片产物尚未准备好');continue;}
        const ticket=item.delivery;
        if(item.delivery_required||ticket){
          const address=ticket?.download_url;
          if(!address||(ticket.expires_at&&Number(ticket.expires_at)<=Date.now()/1000)){lastError=Error('图片下载签名尚未准备好');continue;}
          // Do not forward the service Authorization or cookies to signed result URLs.
          downloadAudit.signedAttempts++;
          return await getImage(address);
        }
        const content=sameOrigin(item.content_url);
        const artifactKey=typeof item.key==='string'&&/^[A-Za-z0-9][A-Za-z0-9._~-]{0,127}$/.test(item.key)?item.key:'';
        if(!content||!artifactKey||content.pathname!==manifestPath+'/'+artifactKey+'/content'){lastError=Error('产物未提供可用的下载地址');continue;}
        downloadAudit.signedAttempts++;
        return await getImage(content.href,{headers:taskHeaders});
      }catch(error){
        if(error.name==='AbortError'||signal.aborted)throw error;
        if(!pendingArtifact(error)&&![401,403,404].includes(error.statusCode))throw error;
        lastError=error;
      }
    }
    throw lastError||Error('原图片产物始终未准备好，请先核对服务端记录');
  }
  async function downloadResult(item,task,submit){
    const info={route:null,directAttempts:0,manifestAttempts:0,signedAttempts:0};
    if(audit)audit.download=info;
    // Store only non-secret task/request identifiers, never the result URL or credentials.
    const header=name=>submit.headers?.get?.(name);
    let originalTaskId=validId(header('X-Task-Id'))||validId(task.task_id)||validId(taskId);
    const originalRequestId=validId(header('X-Oneapi-Request-Id'))||validId(task.meta?.request_id);
    const returned=sameOrigin(item?.url);
    const fromPath=returned?.pathname.match(/^\/v1\/tasks\/([A-Za-z0-9_-]{1,200})\/artifacts(?:\/|$)/)?.[1];
    originalTaskId=originalTaskId||validId(fromPath);
    if(originalTaskId)info.originalTaskId=originalTaskId;
    if(originalRequestId)info.originalRequestId=originalRequestId;
    if(!sync||!seedream||gpt){info.route='direct';return getImage(item?.url);}
    const previous=(await rememberedRoutes())[routeKey];
    const canQuery=!!(originalTaskId||originalRequestId);
    const hasManifest=!!(fromPath||task?.result?.artifacts_url||header('X-Task-Id'));
    async function direct(){
      info.route='direct';info.directAttempts++;
      return getImage(item?.url);
    }
    async function artifacts(){
      info.route='artifacts';
      return getArtifacts(originalTaskId,originalRequestId,info);
    }
    async function finish(route,bytes){
      await rememberRoute(route,previous);return bytes;
    }
    if(previous==='artifacts'&&canQuery){
      try{return await finish('artifacts',await artifacts());}
      catch(error){if(error.name==='AbortError'||signal.aborted)throw error;await guard();}
      return finish('direct',await direct());
    }
    try{return await finish('direct',await direct());}
    catch(error){
      if(error.name==='AbortError'||signal.aborted)throw error;
      await guard();
      if(canQuery&&(hasManifest||pendingArtifact(error))){
        info.initialErrorCode=error.code??null;info.initialStatus=error.statusCode??null;
        return finish('artifacts',await artifacts());
      }
      if(!pendingArtifact(error))throw error;
      // No original task/request identifier: retry only the same issued URL, never invent a task.
      info.initialErrorCode=error.code;info.initialStatus=error.statusCode;
      for(let retry=0;retry<12;retry++){
        await pause(5000);await guard();
        try{return await finish('direct',await direct());}
        catch(next){if(!pendingArtifact(next))throw next;error=next;}
      }
      throw error;
    }
  }
  try{
    const submit=await request(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
    let task=await submit.json();
    if(task?.error)throw providerError(task.error.code,task.error.message);
    const direct=Array.isArray(task.data)&&!!(task.data[0]?.url||task.data[0]?.b64_json);
    if(!direct){
    if(gpt&&url===CoreRules.GPT_IMAGE_OFFICIAL_ENDPOINT)throw Error('OpenAI 官方生图接口未返回图片数据');
    taskId=task.id||task.task_id||'';
    if(typeof taskId!=='string'||!/^[A-Za-z0-9_-]+$/.test(taskId))throw Error('图片服务未返回可识别的图片或任务 ID，请核对生图接口协议');
    while(['queued','in_progress','unknown'].includes(task.status)){
      await new Promise(resolve=>setTimeout(resolve,5000));
      task=await (await request(url+'/'+taskId,{headers})).json();
    }
    if(task.status==='failed'&&typeof task.error?.message==='string')throw providerError(task.error.code||'HAMUBOX_TASK_FAILED',task.error.message);
    if(task.status!=='completed')throw Error('Hamubox 任务未完成，状态：'+String(task.status||'未知'));
    }
    const item=direct?task.data[0]:task.outputs?.[0];
    let bytes;
    if(typeof item?.b64_json==='string')bytes=Official.decode(item.b64_json);
    else{
      bytes=await downloadResult(item,task,submit);
    }
    const jpeg=bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    if(!jpeg)Official.pngDimensions(bytes);
    const mime=jpeg?'image/jpeg':'image/png';
    return {data:'data:'+mime+';base64,'+Official.encode(bytes),imageExtension:jpeg?'jpg':'png',directAudit:{...audit,taskId,actualCostUsd:task.usage?.actual_cost_usd??null}};
  }catch(error){
    if(error.name==='AbortError'){const timeout=Error('Hamubox 等待或下载超时'+(taskId?'，可在站内查询任务 '+taskId:'，请先核对站内是否已创建任务'));timeout.details=error.message;error=timeout;}
    else if(taskId)error.message+='（任务 '+taskId+'）';
    if(audit){error.directAudit={...audit,taskId};error.imageStage=imageStage;}
    throw error;
  }finally{clearTimeout(timer);}
}
module.exports={generate,keyName};
