'use strict';
// One concern per rule. The compiler selects only the rules relevant to this turn.
const PhysicalState=typeof require==='function'?require('./physical-state.cjs'):DirectorPhysicalState;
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
const nai5PictureDirection='【NAI 5 导演式画面表达】先完成整体美术决策：按剧情、镜头、角色身份和所选画风，构思一张真正好看、有视觉重心、光色协调的画面。以顶级商业游戏原画的美术完成度为审美基准，不是要求统一画风。主动完成美术构思：先塑造符合设定、自然漂亮或英俊、有自身魅力的角色，再将档案中有辨识价值的可见特征融入设计，不能为了逐项复刻特征而破坏已经确定的整体美感。明确的普通、粗犷、年长、特殊外貌或非人类设定优先；不把不同人都加工成同一个美型模板。不将其翻译成凭空指定的神情，不虚构剧情、动作、光效或妆容。场景写实际可见的构图、姿态关系、环境与自然光影，画风由预设决定。先审美、再融合、最后检查辨识度。按镜头与剩余预算灵活决定篇幅，突出有魅力、有辨识度、能改善成图的细节；场景、动作和材质也可以具体描写，避免无意义的堆词和重复。';
const seedreamBodyDirection=[
 '【Seedream 成年人物·体态与肤质】仅当本帧所有参与者明确成年且有裸露或亲密情节时应用，涉及互动须确认自愿。沿用各自的美型设计、年龄、骨架、体量与辨识点。画面外形只写可见的形体比例和固有肤质，姿态、表情和现场受光写在 Scene。按景别挑最能改善画面的细节，用自然英文融入已有句子，不逐条翻译或另列检查表。',
 '体态：从实际承重处看肩、胸廓和骨盆如何平衡，受力一侧稳，放松处顺重力自然垂落。弯身时内侧轻收、外侧舒展，保留自然起伏，不强拗腰背或拉长四肢。相叠时沿肩肘腕、髋膝踝核对归属和关节朝向，只写可见部分。手掌顺着接触面的弧度落下，手指松紧符合用力程度；受压处有轻微形变和贴合的窄阴影，离开处轮廓自然分开。',
 '肌肤：保留各自肤色和特殊纹理，无依据时沿用自然偏白皙的基调。脸、颈、躯干和四肢在同一光源下肤色连贯，明暗顺着体积柔和过渡，亮部保留肤色，暗部透出环境色。写实近景保留细微肌理与柔润光泽，插画用所选画风的色块和边缘表现体积。避免全身油亮、蜡感磨皮或刻意强化毛孔；汗水、潮红和压痕仅按剧情依据和实际范围呈现。',
 '表情：脸入镜时保持五官结构与本人气质。按各自情绪选择眼神、眉间或唇部一两处细微变化，让表情与身体的松紧相呼应，不默认看镜头、夸张张嘴或让双方做同一种表情。'
].join('\n');
const seedreamIntimateDirection=[
 '【Seedream 成年亲密场景·电影化表现】只有剧情确认成年双方自愿且本轮确有亲密情节时应用。指定瞬间、机位、局部裁切、第一人称、遮挡和衣着优先，不可为了张力增加裸露、露骨描写或改变原有互动。',
 '自由选帧时，在同一事件中选重心稳定、动作与回应能同时读懂的一瞬。自动近景按本条取代通用规则中对另一人只留局部的建议：先减少背景留白，让主要参与者自然同框，保留读懂支撑与接触所需的身体轮廓，不强求全身。沿动作方向组织画面，让前后轮廓错开，不为露脸扭转身体。Scene 按人物分别写清谁支撑在哪里、谁触碰谁、对方如何回应，不拼接不同瞬间。',
 seedreamBodyDirection
].join('\n');
function nai5VisualAesthetic(scope='scene'){return visualAesthetic('nai5',scope);}
function targetAppearanceRule(service){
 if(service==='seedream')return "【Seedream 画面外形】每位清晰主体必须在自己的「画面外形」中写实际要成图的人。以高完成度的人物美术设计为目标：先独立决定符合身份、年龄、气质且漂亮、英俊或具有独特魅力的角色造型，再将档案中有辨识价值的可见特征自然融入整体设计；不是从生硬的档案标签逐项推导一张普通生活照，也不为了字面复刻某个细节破坏整体美感。明确普通、粗犷、成熟、年长、特殊外貌、种族和玩家指定的造型优先。不同角色分别决定五官搭配、轮廓与体态，不借同一张漂亮模板，也不为区分角色强造相反特征。美型意图必须落实到具体可见的英文外貌：例如协调的面部轮廓与五官比例、眼睛和眉毛的自然形态与神采、精致自然的鼻唇组合、发丝与健康肤质、符合本人骨架和体量的身形线条；挑选真正改善该角色美感与辨识度的细节，不强制所有人逐项罗列。特征的表述、程度和呈现方式可以自然调整，保留已确认的年龄感、发色瞳色、脸型及识别点、肤色与身材倾向，不以漂亮为由缩减原有体量、抹除特殊造型或套用固定脸。用直接描绘最终造型的自然英文，一至数句有详有略，每个清晰人物最多600英文字符；单人近景可写得更具体，双人或多人按画面主次、可见范围灵活分配，不漏掉任何清晰主体，不要求每人的篇幅机械等长。仅描写镜头可见的外貌，不用 person、girl、boy 或空泛的 beautiful 替代设计；避免重复档案后加一句美化口号。服装、动作、位置、妆容及光照留给对应字段，明确不露脸时不描述画外五官。同一人物保留辨识度和已确定的五官结构；本轮外形不写回登记DNA或正文。所选画风决定媒介：写实人像的目标是精心塑造和自然精修过的高级人像效果，而非相机随手直出；保持可信的皮肤细节、自然健康的肤色和柔和光泽，不强制冷白皮、网红妆、滤镜脸、统一年轻化或改脸。仅在新选景且玩家留白、真实场景允许时，Scene 可选择让可见面部、眼神和体态好看的机位与柔和受光，保持真实光源方向、环境色温、动作、情绪和已有妆容，不另造光效或剧情；跨模型重抽或已锁定镜头时不得改动原机位与光照。 对写实人物，这不是可选建议：以顶级游戏角色原画的美术完成度为人物造型基准，以专业精修的电影或电视剧剧照级生活人像为摄影呈现基准。先构思一位理想化、出众而自然、在真实世界可信的摄影角色，再让档案特征在其脸、身形和气质上恰当地显现。每位「画面外形」的第一句必须直接表达已确定的美型基底与独特气质，例如 an exceptionally beautiful adult woman with graceful, harmonious facial features and a distinctive gentle presence 或 a strikingly handsome adult man with refined, individually designed features；根据该人物的实际设定自然改写，不固定套用示例句式，也不把年龄、身份、发色清单当作开头的全部内容。明确普通、特殊或年长人物以符合设定的独特魅力为美术目标，不强行明星化。随后用具体而协调的五官、神采、发型和体态表现这种美感，不只在原始档案后追加漂亮之类的口号。丰满体型可以有漂亮匀称的曲线和自然腰线，保留原有体量与骨架，不把局部丰满误解为整体厚重，也不要反向统一成纤细体型。同一身材事实只自然表达一次，避免同义重复加重。写实摄影的精修感来自细腻真实的肤质、健康自然的色泽、柔和而有层次的面部受光和恰当的镜头质感，不靠塑料皮肤、重滤镜、固定红唇或统一妆容。生活场景仍可生活化，无需棚拍或明星身份；不同画风选择保留其媒介与独立艺术特点。";
 if(service==='nai5')return '【NAI 5 人物画面外形】在每位清晰主体自己的「画面外形」中写实际要成图的人。先独立完成美型与人物造型决策，再把可见的身份特征融入已确定的美术形象，让特征服务于美感而不是用特征清单推导美貌。男女、人类或非人类均按身份和年龄设计，每人有自己的漂亮、英俊或恰当的独特魅力；明确的普通、粗犷、年长、特殊外貌、种族、体型及玩家要求必须尊重。用具体自然英文直接描述最终角色，不限制句数；依据景别与预算有详有略。可按需要细写脸部轮廓、眼睛、眉毛、鼻唇等具有辨识度或魅力的可见五官，以及发型、肤色和体态，把细节自然融入已决定的美型形象；允许自然调整特征的措辞、程度和表现方式，使其与整体美感协调，不要求逐项字面复制。不要机械罗列所有五官或所有档案特征，不靠强造反差区分不同人。单人画面预算充裕时可充分描述真正有美术价值的可见特征；多人按画面主次、景别及可见细节弹性分配，不按人数硬均分，每个清晰人物都应有充分的个体设计。以已登记档案和本帧明确变化为依据，不改写角色身份、年龄、发色瞳色、关键体型或独有标记，也不要为一个清秀特征夸张其形态。不能只返回 person、girl、boy、other。只写外形，服装、动作、位置与光照各归对应字段；同一事实不重复。美术设计只作用当帧，不回写档案。';
 if(service==='nai45')return '目标 NAI 4.5 只保留本帧可见的简洁英文事实标签（年龄、瞳色、发型、肤色、体型、辨识点和明确指定的外观）。合并同义特征，去掉仅来自其他模型的审美修饰、画风或画师、额外美型描述；画风由当前预设补全。保留玩家明确提出的审美或外貌要求，不擅自改动事实。Scene 同样用短标签及必要动作短句。';
 return '在每位清晰主体自己的「画面外形」中，写实际要成图的可见人物外貌，用一到两句简洁英文或短语，包含本帧有效的身份事实和审美表现。设定美貌时明确呈现符合该人物气质的可见美感，不按性格或身份套固定面孔，不放大局部特征或堆叠同义形容词。完整继承本帧可见的稳定年龄、眼型、颜色、发型、脸部结构、真实骨架及体型、独有标记和明确本帧覆盖；当前镜头看不见的部位不写。若已有补充五官，将其可见特征协调合并，人物数量变化也不能省掉这些身份事实。丰满或高挑不意味着肩宽。用人物特有的具体表达，而非重复原始身份后追加美化口号。只写人物外貌，衣着由装备栏保持，参与动作的物件与环境在 Scene 交代。该栏仅用于当前目标模型的成图，不写进登记DNA、外貌覆盖、装备或正文。';
}
// Independent NAI 5 scene direction. Only the eligibility gate and persisted state are shared.
const nai5Composition='【动作焦点优先取景】根据玩家指定的人物、镜头与情节先决定谁在做什么。双人或多人优先让直接参与动作的人同框，利用前后层次、视线、动作和受光区分主次。次要人物可少写，不因提示词预算裁掉互动者。按实际画幅安排站位与角度，横图利用左右关系，竖图可用纵深或对角线，避免生硬排队。环境服务于当前动作和氛围，保留必要的空间线索和道具。特写、局部、第一人称、遮挡、不露脸和明确人数要求优先。';
const nai5Near='本轮镜头范围：近景优先。近景只减少环境占比和无效留白，让人物占据画幅。按动作自由选择景别，允许全身同框，无须裁掉头脚或其他人物。不要把近景偏好直接翻译成固定镜头标签。明确取景要求优先。';
const nai5AdultRules={
 adultFraming:[
  '【NAI 5 成人取景与选帧】仅在上述适用范围内生效。玩家锁定的人物、人数、动作阶段、视角、遮挡与裁切优先。自动选帧时，在同一事件真实发生的瞬间中，优先选最有性感张力的一帧。比较哪一刻关键接触与相关器官自然可见、发力与承受的方向清楚、身形曲线与反应相互呼应。优先这些同时成立的瞬间，避开动作尚未展开或已经松开的过渡帧。不得拼接阶段、改变衣着或虚构动作。指定瞬间直接保留。',
  '双人或多人默认让所有直接参与动作的人同框，每人全身或绝大部分身体入镜。让人物占满主要画幅，沿动作轴安排构图，保留躯干、重心和参与动作的四肢。先找能错开轮廓、看清接触点和自然可见反应的角度，再按需要退开，避免把另一人默认裁成画外的手或身体碎片。全身模式保留头脚。明确要求特写、局部、第一人称或限定人数时按要求取景。按实际可辨认的人物建立人物栏和人数标签。',
  '在唯一英文 Scene 开头写实际人数、一个景别与视角。按空间顺序写明每人的朝向、支撑、动作对象与接触位置，相关器官首次出现用明确英文解剖名词说明归属和连接。调整相机减少遮挡，保留真实遮挡与背向，不为露脸或展示部位扭转人物。'
 ].join('\n'),
 adultSurface:[
  '【NAI 5 动作与空间】先在心里摆好人物，再用英文描述画面，不输出分析。双人用画面左右或前后区分，以床沿、墙面等已有支点确定重心。多人先交代核心互动，再把其余参与者逐一接到明确对象上。让相邻人物的轮廓有错落，留出看清关键动作的空间，不把参与者排成一列。',
  '给每个动作写清谁在发力、用哪个部位、接触谁的哪里、对方怎样承受。同一接触由一句话说清两端，随后写同一时刻的反应。交叉肢体从肩或髋追到手脚，避免连续使用含混代词。顶、抵、贴、蹭、摩擦只描写外部接触，保留衣料层次、真实间距和受力痕迹，不推断进入。'
 ].join('\n'),
 adultInsertion:'【NAI 5 动作阶段】只有明确要求或已确认发生进入时才表现该动作。锁定双方身份、已有身体结构、实际参与部位、目标与深度，不增添器官或改换执行者、手指、道具。未确认结构时不猜。明确阶段优先。正在进入而未规定深度时，若姿势与可见范围允许，可选中途定格，用 partially inserted 等明确当前阶段，并在同一句写出可见边界、外露部分及归属。只有已明确深度或到底时才写相应状态。遮挡处通过前后层次和身体反应交代，不透视内部，不把进入与退出写成连续过程。',
 adultVolume:[
  '【NAI 5 尺寸与比例】适用于所有已明确成年的参与者，包括 NPC。仅当角色确有阴茎且相关部位可见时使用。按姓名和形态区分归属，不能因性别、身材、身份或动作要求补造器官。逐人依次采用本帧明确要求、本人已保存尺寸、角色卡或世界书设定、上下文中的明确程度描述、普通基准。具体数值优先于同一来源的模糊描述，可超出预设范围。不要为展示尺寸更改裁切、遮挡或衣着。',
  '统一按勃起长度理解，15 cm 为创作基准，区间下限含、上限不含。'+PhysicalState.nai5SizeGuide+'。结合整句理解程度、比喻、否定及变化方向。没有具体数值时采用对应参考值，不随机跳档。单独说粗细只调整粗细。勃起、松弛、部分遮挡及透视缩短不改变档位，非勃起时按实际状态呈现，不套用勃起长度。',
  '长度、粗细与阴囊大小分别服从明确设定。未独立指定的粗细和阴囊体量随本人长度档协调变化，保留细长、短粗等独立特征。尺寸独立于身高、肌肉和骨架。允许瘦小纤细的成年角色具有超大尺寸，不要缩小器官或放大身体来消除反差，不修改人物 DNA。',
  '在英文 Scene 中将明确归属、解剖名词和尺寸写成一句自然语言。勃起且可见时结合一个程度描述与一个长度值，可用自然英文说明实际长度与视觉量感，按本人的明确设定或参考值落笔，不列出范围、档位名或其他备选。粗细和阴囊仅写可见部分。可借同一景深已有的身体参照说明长度与围度，避免孤立标签、堆叠近义词、虚构接触或把局部可见长度当成总长。已有接触允许用受压、撑开或轮廓隆起表现体量，明确受力来源和形变位置。'
 ].join('\n'),
 adultPresence:[
  '【NAI 5 人物表现】从性格与本帧情绪出发，给每位参与者分别选反应和强度。对视、避开目光、眼睑与嘴角变化可以和颈肩、指尖的用力相互呼应。情绪明确时优先让反应清楚可读，强烈反应允许夸张到失神或明显的动漫式表情。不同人物可以一方主动、一方紧绷或放松，避免复制同一张脸。脸不在画面里就让姿态说话。不要为表情改变朝向。',
  '【NAI 5 动态与细节】用同一瞬间的受力和惯性表现运动。沿发力方向写重心与腰背弧线，让发梢、衣摆或汗滴的滞后显示速度。允许依画风夸张透视、动作幅度、软组织受压变形与轮廓回弹，保留骨架连接、支点和肢体归属。动线顺着动作走，不盖住接触点。安静或克制时用细小的肌肉张力与手势。预算充裕时，双人和多人也可同时细写各自的表情、动作、身材曲线、接触形变和光影质感，把细节落实到具体人物，用相互关联的自然英文分句写进同一行 Scene。预算紧时先删装饰与重复修饰，保留参与者、动作关系和最有表现力的反应。',
  '让光线沿身体转折表现体积，以接触阴影分清重叠处。按现场选择汗滴、湿润高光或布料褶皱，避免所有效果一起叠满。英文可以像这样组织同一帧的因果关系：Her weight rests on one palm, the cushion dipping beneath it, loose strands of hair still sweeping sideways. 仅参考写法，不照搬人物、道具和动作。'
 ].join('\n'),
 adultPlayer:'【NAI 5 成片复核】玩家指定的瞬间、克制程度、较小尺寸、干净画面、遮挡、隔衣和不露出均优先。只在心中检查一次：人数标签、实际可见人物和人物栏是否一致，动作能否从支点读到接触再读到反应，镜头是否误裁参与者，体量与形变是否属于正确人物。修正冲突后只交付既定格式，不输出候选镜头或检查过程。'
};
const nai5AdultTitles=ADULT_DETAIL_KEYS.map(key=>nai5AdultRules[key].match(/^【([^】]+)】/)[1]);
function compileRuleLayers(request,catalog={}, {castLimit}={}){
 validateCatalog(catalog);
 const isCharacter=request.kind==='character_intro',isNai=request.config?.format!=='generic';
 const adultKeys=isCharacter?[]:ADULT_KEYS;
 const keys=['requestBoundary','sceneComposition',CLEAR_SUBJECT_KEY,'scaleDifference',...(isNai?['castComposition']:[]),...(request.storyInput?['narrativeBridge']:[]),'sceneSingle','identityContinuity','wardrobeState',...(isCharacter?['characterDesign']:[]),request.config?.imageService==='nai5'?'nai5Format':isNai?'nai45Format':'genericFormat','qualityPolicy',...adultKeys];
 return keys.map((key,i)=>{
  let text=catalog[key];
  if(request.config?.imageService==='nai5'){
   if(key==='sceneComposition')text=nai5Composition;
   if(!isCharacter&&ADULT_DETAIL_KEYS.includes(key))text=nai5AdultRules[key];
   if(key==='castComposition')text=text.replace('每人保留辨识度最高的特征，精简背景、服饰小件和次要动作。','每人保留当前可见的稳定辨识特征与实际装束；在画幅允许时让环境和关键物件参与叙事，不为压缩词数删去有意义的细节。');
   if(key==='sceneSingle')text=text.replace('唯一英文Scene依次写景别与裁切边界、画面焦点及主要动作、简短的地点与光线。用一条具体的动作句说明谁对谁做什么和关键接触点，直接描述画面中的可见线索和实际入画区域。','唯一英文Scene用必要镜头与人数标签锚定裁切，再以自然语言组织完整定格：画面焦点、主要动作及人物关系、地点、光源及可见环境。用具体画面语言写清动作归属和关键接触点，让构图、光线与物件支持叙事。');
  }
  if(key==='nai5Format')text+='\n\n'+visualAesthetic('nai5');
  if(key==='genericFormat'&&request.config?.imageService!=='nai45')text+='\n\n'+visualAesthetic(request.config?.imageService||'generic');
  if(key==='castComposition'&&castLimit!=null){
   if(request.config?.imageService==='nai5'){
    text+=' 按玩家限定，本帧最多 '+castLimit+' 位清晰主体。优先满足点名与构图要求，按最终可辨认的人物统计，勿自行添加额外人物。';
   }else{
    if(castLimit>2)text+=' 玩家明确指定多人同框，按指定人数安排，保留主要人物与互动，并尽量精简场景及人物词。';
    text+=' 本帧最多 '+castLimit+' 位清晰主体。先根据本幕主要互动选择主体，Scene 人数标签与独立人物栏都只计算这些主体。其余参与者通过自然延伸到画外的必要局部交代动作；局部不得露出可辨认的脸或足以构成独立人物的身体，不单独建立人物栏或增加人数标签。';
   }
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
  ...ADULT_DETAIL_KEYS.map(key=>options.imageService==='nai5'
    ? key==='adultFraming'?'【NAI 5 原图调整】锁定原图瞬间、景别、参与者和遮挡。只按本次明确要求改变相应内容，不重新选帧。':nai5AdultRules[key]
    :clean(catalog[key]))
 ];
 return parts.join('\n\n');
}
module.exports={seedreamBodyDirection,seedreamIntimateDirection,nai5Near,nai5AdultTitles,visualAesthetic,targetAppearanceRule,nai5VisualAesthetic,CLEAR_SUBJECT_KEY,ADULT_GATE_KEY,ADULT_DETAIL_KEYS,ADULT_KEYS,REQUIRED,validateCatalog,nextTurnCatalog,savedReplyCatalog,compileRuleLayers,buildAdultContext};
