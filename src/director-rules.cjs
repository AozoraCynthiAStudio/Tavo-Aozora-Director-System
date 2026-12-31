'use strict';
// One concern per rule. The compiler selects only the rules relevant to this turn.
const clean=value=>String(value??'').trim();
const CLEAR_SUBJECT_KEY='clearSubjectDefinition';
const ADULT_GATE_KEY='adultGate';
const ADULT_DETAIL_KEYS=['adultFraming','adultSurface','adultInsertion','adultVolume','adultPresence','adultPlayer'];
const ADULT_KEYS=[ADULT_GATE_KEY,...ADULT_DETAIL_KEYS];
const REQUIRED=['requestBoundary','sceneComposition',CLEAR_SUBJECT_KEY,'scaleDifference','castComposition','narrativeBridge','sceneSingle','identityContinuity','wardrobeState','characterDesign','nai45Format','nai5Format','genericFormat','qualityPolicy',...ADULT_KEYS];
function validateCatalog(catalog={}){
 const missing=REQUIRED.filter(key=>!clean(catalog[key]));
 const legacy=Object.entries(catalog).filter(([,value])=>/<cg-prompt\b|<cg-design\b/i.test(clean(value))).map(([key])=>key);
 if(missing.length||legacy.length)throw Error('单Scene规则目录无效：'+(missing.length?'缺少 '+missing.join(', '):'')+(legacy.length?'；含旧Action规则 '+legacy.join(', '):''));
 return true;
}
const fixedAction='先锁定玩家已明确的动作、瞬间和画面要求。谁在做什么、相对位置、身体朝向、接触点和动作阶段，已指定的都要保留。机位、景别和可见反应只在玩家留白的范围内安排。';
function selectionPriority(savedReply=false){
 const events=savedReply
  ?'只从已保存正文确认发生的事件中选景。'
  :'只从本轮会实际写进正文的事件中选景。';
 return events+'单有愿望、假设、提议或面向以后可能发生的计划不触发。成人情节已经结束并进入后续生活场景时，按本轮当前事件选景。符合成人画面适用范围，且玩家未锁定具体瞬间时，优先选择最有表现力的一帧：比较关键互动是否清楚、姿态是否有张力、反应是否可见。已确立的体量在构图自然可见时可纳入比较，保持动作和裁切成立。表现力始终服从剧情事实和玩家明确要求。';
}
function nextTurnCatalog(catalog={},request={}){
 const pictureRequest=clean(request.request);
 return {...catalog,
  requestBoundary:'【下一轮选景】结合上文、已知人物状态和玩家本轮剧情，理解本轮要推进的事件。'+fixedAction+(pictureRequest?'优先落实玩家明确的画面要求，结合剧情决定其余细节。':'选最值得呈现的一个关键动作、转折或人物互动。')+selectionPriority()+'确定一帧后，把该机位、可见反应和已确定的动作写进同一份 Scene。',
  narrativeBridge:'【定格与正文】在正文前输出唯一画面块，一次写定英文场景、入镜人物及定格当下的状态和穿着。正文让同一幕自然发生，随后可以继续推进。正文结尾的持久状态变化单独记录。'
 };
}
function savedReplyCatalog(catalog={}){
 return {...catalog,
  requestBoundary:'【事后补图模式·画面选择】只为对应的已保存回复选择一张图、同一时空中的一个定格。理解玩家画面要求后分三种情况：没有具体画面要求时，梳理正文已发生的事件→判断情节性质与选景重点→选定关键瞬间；指定的具体事件或时刻在正文出现过时，先定位该瞬间，固定当时的人物、动作、位置、状态与穿着；只有玩家指定了具体画面内容且正文没有出现过时，才跳过正文选景，按要求设计一张独立画面。独立画面以本次要求和已确认人物资料为依据，不改写原正文，不将该画面记作已经发生的剧情，不更新长期人物、身体或衣着状态。只指定人物、机位、景别或裁切等部分维度，不等于指定了正文外的事件；固定这些维度后，其余部分仍从正文实际事件中选择。成人选景优先级仅用于正文选景，不能给独立画面另造剧情。'+fixedAction+selectionPriority(true),
  narrativeBridge:'【已保存正文的画面对应】正文选景必须对应一个实际瞬间，依事件先后还原当时的人物、动作、位置、时间、表情和穿着，不拼接前后阶段。独立画面仅按玩家本次要求与已确认人物资料安排；未指定且不冲突的身份与状态保持延续，不把愿望、计划或旧画面改写成正文事实。两种画面都先锁定内容，再使用同一套机位、景别、裁切、可见反应和适用的成人画面规则。后续视觉表现规则中的“所选剧情瞬间”，在独立画面模式下指本次明确指定的同一帧，不能据此替换玩家画面或将其变成正文事件。表现规则不能反过来改写事件或玩家要求。只输出视觉块，不得续写、改写、复述、总结或输出任何剧情正文；不输出判定或分析过程。方案结果摘要仅写在视觉块的导演记录字段；独立画面的本轮事件摘要须注明“独立画面，非正文事件”。',
  qualityPolicy:clean(catalog.qualityPolicy).replace('来自所选剧情瞬间','符合所选正文瞬间；独立画面则符合本次画面要求及已确认的人物资料')
 };
}
// Shared visual judgement for natural-language targets, never a style preset or final rendering tag.
// The NAI4.5 target deliberately remains on its existing concise factual pipeline.
const aestheticCharacter='人物遵守身份、年龄、五官差异、瞳色、体型、装束和特殊造型；将已有特征组织成协调自然、气质鲜明的视觉表现，美貌设定优先保持美型，避免同义强调造成无依据的夸张或不同角色同脸同体型。已登记的稳定DNA不改写。';
const antiTemplateCharacter='【反模板】身份、性格、气质不是固定的视觉模板：不凭标签套用俗套的五官、体型、姿态、表情、装束或妆容，不从单一特征推断整套外貌或情绪，也不因年龄、性别或职业套同一张脸和身材。结合具体人物与当前情境表达其有辨识度的美感；明确事实、情绪、特殊造型和玩家要求优先。';
const antiTemplateScene='环境、物品、主题和题材也不是固定模板：结合具体地点、时代、用途、叙事重点与所选画风，选择适合本帧、自然协调且有辨识度的构图、光色、材质和布局；不把同一套视觉套路机械套到不同场景。保持已确定内容和性质，不为漂亮而改写事件或消除独特特征。';
function visualAesthetic(service,scope='scene'){
 if(service==='nai45')return '';
 const marker=service==='nai5'?'NAI 5 通用审美':'通用视觉审美';
 if(scope==='face')return '【'+marker+'·人物】'+aestheticCharacter+antiTemplateCharacter+' 仅在本次允许补充的五官范围内表达，不改变其他已确定特征。';
 return '【'+marker+'】剧情事实、玩家明确要求、已定镜头和选定画风优先，审美只决定允许范围内的呈现方式。'+aestheticCharacter+antiTemplateCharacter+' 环境与物品符合地点、时代、用途和现状，空间布局、尺度、材质、摆放可信且有视觉设计感；主体清楚、构图有层次，光线和色彩与情绪协调。破旧、恐怖或其他特殊题材保持原有性质，不擅自美化成另一种场景。'+antiTemplateScene+' 画风决定美术媒介与风格，不强套写实、电影感、固定色调、脸型或身材。用精炼英文短句与适量标签表达实际可见效果，不重复堆词，不把本审美指令原样写入提示词。'+(service==='nai5'?'\n'+nai5PictureDirection:'');
}
// V5 has a native natural-language director. The archival DNA and transport are unchanged.
const nai5PictureDirection='【NAI 5 导演式画面表达】先在脑中确定已选定格的整体画面、视觉焦点和叙事气质，再以自然英文描述观者实际看到的成图；不是把人物档案或 NAI 4.5 标签配方逐项朗读。档案是稳定视觉事实库。主动完成美术构思：以顶级商业游戏原画的美术完成度为审美基准，从每位角色的具体人设、可见特征和当前情境构思这个瞬间的独特魅力，不分男女，先让人物以符合年龄与身份、自然协调且有吸引力的形象呈现，再准确体现其区别于他人的特征；明确的普通、疲惫、粗犷、年长、特殊或非美型设定始终优先，魅力不等于改变容貌、年龄、体型或性格。把这种魅力落实在画面确实能画出来的形、色、光与材质上：整体五官关系、轮廓与比例、具有辨识度的造型、自然的姿态线条、衣料结构与光影响应等，根据本帧实际需要取舍，避免同质化的美型模板。心理、性格、气质只用于内部美术判断，不将其翻译成凭空指定的神情，不以难以读懂的凝视、深不可测的神情等抽象修辞代替可见内容；剧情明确需要表情时，使用自然明确、可以直接画出来的表现，未指定则不为了美观强加表情或重复强调凝视。不要统一成摆拍、精修人像或刻意展示身体的模板。人物、环境、物件与光线共同构成同一帧；用位置、朝向、光线落点、材质响应、轮廓、空间层次等具体关系表现各自的美感。按高完成度游戏CG的标准审视整体：主体是否清晰美观、人物造型及五官是否协调且有区别、画面视觉重心和色彩是否统一、空间与材质是否有真实质感；凡是仅符合条目却构成别扭或套路化的画面，应在不改变事实的前提下重新组织可见关系。在已确认的动作与镜头允许的范围内选择最有表现力的细节，不添加无依据的动作、情绪、服装变化、身体暴露或光效，不为展示魅力改变剧情与裁切。只写本帧可见且有叙事或辨识价值的信息，避免把所有美感维度机械复述或堆满预算。不用一套固定的商业照片或电影光效模板；具体笔触、媒介和色调服从画风。明确人数、景别和必要视觉特征可用简洁标签，其余使用自然英语。';
function nai5VisualAesthetic(scope='scene'){return visualAesthetic('nai5',scope);}
function targetAppearanceRule(service){
 if(service==='nai5')return '【NAI 5 人物画面外形】在每位清晰主体自己的「画面外形」中，写实际要成图的可见人物形象。以档案及当前外貌变化为事实库，先理解身份、年龄、性格、气质与本帧状态，再把可见脸型、眼型与瞳色、发型发色、肤色、骨架体型、独有辨识点和已有补充五官自然组织成协调、可辨识的英文外貌描述；不按档案槽位顺序复述，不把眼眉鼻唇颧骨和下颌机械拆成清单。男女均从该角色自身的吸引力出发，不是先机械列完特征再追加美化词。以高完成度商业游戏角色原画为基准，结合当前镜头审视五官之间、脸部与发型之间、身体轮廓与姿态之间的整体协调和角色区别，直接写成符合年龄、设定和状态的协调、有辨识度的形象；已有美貌或英俊设定必须在最终英文里得到具体呈现，未要求普通或特殊外貌时也不要放任画面出现缺乏美术设计的默认脸。保留明确的普通、粗犷、年纪、疲态等事实，不把窄眼写成疲态、不把丰满写成宽肩、不擅自改年龄、体型或独特特征。不强制任何固定五官、妆容、魅力类型或表情；改变镜头时优先调整表现方式，而非角色身份。保留所有当前可见的稳定关键身份事实与本帧明确覆盖；不可见特征不写。可用简洁标签锚定明确形态，用完整自然英文描写可见的整体脸部、轮廓及造型关系，不把性格和气质写成抽象神情描述；没有必要固定字数，不凭空添加五官或用同一美型模板。在「画面外形」描写本帧可见的完整形象，不写衣着、动作、情绪或画风；服装继续交给装备栏。剧情确有的可见表情、姿态、动作、衣料与环境形成的具体美感由 Scene 或已有关系栏表达，不能在人物外形中再重复一遍抽象神情，保持事实和动作归属，不重复静态档案。这个字段只作用于当前成图，不写回档案或正文。';
 if(service==='nai45')return '目标 NAI 4.5 只保留本帧可见的简洁英文事实标签（年龄、瞳色、发型、肤色、体型、辨识点和明确指定的外观）。合并同义特征，去掉仅来自其他模型的审美修饰、画风或画师、额外美型描述；画风由当前预设补全。保留玩家明确提出的审美或外貌要求，不擅自改动事实。Scene 同样用短标签及必要动作短句。';
 return '在每位清晰主体自己的「画面外形」中，写实际要成图的可见人物外貌，用一到两句简洁英文或短语，包含本帧有效的身份事实和审美表现。设定美貌时明确呈现符合该人物气质的可见美感，不按性格或身份套固定面孔，不放大局部特征或堆叠同义形容词。完整继承本帧可见的稳定年龄、眼型、颜色、发型、脸部结构、真实骨架及体型、独有标记和明确本帧覆盖；当前镜头看不见的部位不写。若已有补充五官，将其可见特征协调合并，人物数量变化也不能省掉这些身份事实。丰满或高挑不意味着肩宽。用人物特有的具体表达，而非重复原始身份后追加美化口号。只写人物外貌，衣着由装备栏保持，参与动作的物件与环境在 Scene 交代。该栏仅用于当前目标模型的成图，不写进登记DNA、外貌覆盖、装备或正文。';
}
function compileRuleLayers(request,catalog={}, {castLimit}={}){
 validateCatalog(catalog);
 const isCharacter=request.kind==='character_intro',isNai=request.config?.format!=='generic';
 const adultKeys=isCharacter?[]:ADULT_KEYS;
 const keys=['requestBoundary','sceneComposition',CLEAR_SUBJECT_KEY,'scaleDifference',...(isNai?['castComposition']:[]),...(request.storyInput?['narrativeBridge']:[]),'sceneSingle','identityContinuity','wardrobeState',...(isCharacter?['characterDesign']:[]),request.config?.imageService==='nai5'?'nai5Format':isNai?'nai45Format':'genericFormat','qualityPolicy',...adultKeys];
 return keys.map((key,i)=>{
  let text=catalog[key];
  if(request.config?.imageService==='nai5'){
   if(key==='sceneComposition')text=text.replace('背景只用最少线索说明地点，保留影响人物的主光与动作所需的道具；略去布景装饰和无关环境细节。','环境服务于当前动作和氛围；保留可见的地点、主光、具有叙事价值的物件与适当空间层次，省略无关细节，不机械压缩为最少线索。');
   if(key==='castComposition')text=text.replace('每人保留辨识度最高的特征，精简背景、服饰小件和次要动作。','每人保留当前可见的稳定辨识特征与实际装束；在画幅允许时让环境和关键物件参与叙事，不为压缩词数删去有意义的细节。');
   if(key==='sceneSingle')text=text.replace('唯一英文Scene依次写景别与裁切边界、画面焦点及主要动作、简短的地点与光线。用一条具体的动作句说明谁对谁做什么和关键接触点，直接描述画面中的可见线索和实际入画区域。','唯一英文Scene用必要镜头与人数标签锚定裁切，再以自然语言组织完整定格：画面焦点、主要动作及人物关系、地点、光源及可见环境。用具体画面语言写清动作归属和关键接触点，让构图、光线与物件支持叙事。');
  }
  if(key==='nai5Format')text+='\n\n'+visualAesthetic('nai5');
  if(key==='genericFormat'&&request.config?.imageService!=='nai45')text+='\n\n'+visualAesthetic(request.config?.imageService||'generic');
  if(key==='castComposition'&&castLimit!=null){
   if(castLimit>2&&request.config?.imageService!=='nai5')text+=' 玩家明确指定多人同框，按指定人数安排，保留主要人物与互动，并尽量精简场景及人物词。';
   text+=' 本帧最多 '+castLimit+' 位清晰主体。先根据本幕主要互动选择主体，Scene 人数标签与独立人物栏都只计算这些主体。其余参与者通过自然延伸到画外的必要局部交代动作；局部不得露出可辨认的脸或足以构成独立人物的身体，不单独建立人物栏或增加人数标签。';
  }
  return {name:String(i+1).padStart(2,'0')+'-'+key,text,stage:key===ADULT_GATE_KEY?'gate':ADULT_DETAIL_KEYS.includes(key)?'conditional-detail':'core'};
 });
}
function buildAdultContext(catalog={},options={}){
 const kind=options.kind||'story_cg';
 // Initial character design remains outside the adult system. A selected
 // source image may be tuned/animated with the same one-pass Gate flow.
 if(kind==='character_intro'&&options.sourceImage!==true)return '';
 validateCatalog(catalog);
 const parts=[
  '【成人画面共用定义】',
  clean(catalog[CLEAR_SUBJECT_KEY]),
  clean(catalog[ADULT_GATE_KEY]),
  ...ADULT_DETAIL_KEYS.map(key=>clean(catalog[key]))
 ];
 return parts.join('\n\n');
}
module.exports={visualAesthetic,targetAppearanceRule,nai5VisualAesthetic,CLEAR_SUBJECT_KEY,ADULT_GATE_KEY,ADULT_DETAIL_KEYS,ADULT_KEYS,REQUIRED,validateCatalog,nextTurnCatalog,savedReplyCatalog,compileRuleLayers,buildAdultContext};
