(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const intro = byId('ad-guide-intro');
  const guide = byId('ad-guide');
  const end = byId('ad-guide-end');
  const imagePreview = byId('ad-guide-image');
  const previewImage = imagePreview.querySelector('img');
  const title = byId('ad-guide-title');
  const content = byId('ad-guide-content');
  const prev = byId('ad-guide-prev');
  const next = byId('ad-guide-next');
  const root = '/plugins/com.aozora.director/assets/guide/';
  const shot = (name, alt, caption = '', mark = '') =>
    `<figure class="ad-guide-shot"><div><button type="button" class="ad-guide-image-trigger" aria-label="查看大图：${alt}"><img src="${root + name}.jpg" alt="${alt}"></button>${mark}</div>${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;
  const list = rows =>
    `<ul class="ad-guide-rows">${rows.map(([action, detail]) => `<li><strong>${action}</strong><span>${detail}</span></li>`).join('')}</ul>`;
  const points = (items, ordered = false) => {
    const tag = ordered ? "ol" : "ul";
    return `<${tag} class="ad-guide-points">${items.map(item => `<li>${item}</li>`).join("")}</${tag}>`;
  };
  const note = text => `<p class="ad-guide-note">${text}</p>`;
  const ring = (x, y) => `<i class="ad-guide-ring" style="--guide-x:${x}%;--guide-y:${y}%" aria-hidden="true"></i>`;
  const highlight = (x, y, width, height) =>
    `<i class="ad-guide-highlight" style="--guide-x:${x}%;--guide-y:${y}%;--guide-w:${width}%;--guide-h:${height}%" aria-hidden="true"></i>`;
  const iconRow = (location, actions) =>
    `<div class="ad-guide-tools"><strong>${location}</strong><ul>${actions.map(([id, label, detail]) =>
      `<li><span data-guide-icon="${id}" aria-hidden="true"></span><b>${label}</b><span class="ad-guide-tool-detail">${detail}</span></li>`).join('')}</ul></div>`;
  const steps = [
    ['找到图片展示区', `
      <p>点聊天右下角的悬浮图标展开图片区，再点一次收起。</p>
      <div class="ad-guide-locator ad-guide-demo-grid">
        <div class="ad-guide-demo-source"><h3>聊天右下角</h3>
        ${shot('interface', 'Tavo 聊天界面，悬浮图标位于右下角', '', '<button type="button" id="ad-guide-demo" class="ad-guide-ring" style="--guide-x:91%;--guide-y:75%" aria-controls="ad-guide-demo-stage" aria-expanded="true" aria-label="收起图片展示区"></button>')}</div>
        <div><h3>图片展示区</h3>
        <div id="ad-guide-demo-stage">${shot('stage', '展开后的图片和操作按钮', '')}</div>
        <p id="ad-guide-demo-closed" hidden>图片区已收起。再次点击即可展开。</p></div>
      </div>
      <p class="ad-guide-image-hint">点光圈体验展开和收起。点截图查看大图。</p>
      <div class="ad-guide-compact">
        ${iconRow('卡片右上角', [['characters-button', '人物档案', '查看已登记角色'], ['history-button', '历史', '回看之前的剧情和图片'], ['config', '设置', '配置链路和画风']])}
        ${iconRow('图片下方', [['generate', '重抽', '沿用已有方案，不调用文本 AI'], ['add', '新增', '新增候选不调用文本 AI；<strong class="ad-guide-cost">后续补图调用一次文本 AI</strong>'], ['motion', '动态', '<strong class="ad-guide-cost">调用文本 AI</strong> 规划变化，再用图生图生成变化帧'], ['tune', '编辑', '<strong class="ad-guide-cost">调用文本 AI</strong>，调整当前选中的画面'], ['dna-open', '登记', '<strong class="ad-guide-cost">调用文本 AI</strong> 整理所选人物的外貌档案'], ['keep', '删除', '删除当前选中的图片']])}
      </div>`],
    ['选择生图链路', `
      <p>从卡片齿轮打开设置。在「导演」页点「当前模式」右侧的按钮。</p>
      ${shot('mode-entry', '导演工作台的当前模式按钮', '', highlight(75, 72, 47, 34))}
      ${shot('mode', '当前模式的生图链路列表')}
      ${list([['通用 · Tavo', '沿用 Tavo 的生图配置。'], ['插件直连', '选好模型后，继续配置静态 API。']])}`],
    ['配置静态 API', `
      <p>选好直连模式后，在导演设置里点「静态 API」，填入服务商提供的生图地址和密钥。</p>
      ${shot('api-entry', '导演设置里的静态 API 入口', '', highlight(74, 39, 50, 28))}
      ${shot('api-help', '静态 API 设置里的复制问题按钮')}
      <section class="ad-guide-section">
        <h3>不知道静态 API 地址？</h3>
        ${points(['点「复制问题，去问 AI 或客服」。','粘贴答复，点「分析并填入」。'], true)}
        <p class="ad-guide-aside">也可以直接查服务商文档。</p>
      </section>
      <section class="ad-guide-section">
        <h3>辅助文本 API</h3>
        <p>入口在「静态 API」下方。</p>
        ${points(['补图、编辑、动态和登记可单独配置文本服务。','随剧情一起生成的文本继续走 Tavo。'])}
      </section>`],
    ['尺寸和生成参数', `
      <p>先用当前链路的默认参数试跑。需要特定构图时，再调整尺寸或比例。</p>
      <div class="ad-guide-locator">${shot('dimensions', '当前链路的比例和尺寸设置', '尺寸')}${shot('params', '步数、提示词强度和采样器', '参数')}</div>
      ${note('<strong class="ad-guide-cost">费用提示：调整尺寸或步数可能增加费用。</strong> 修改前请查服务商的计费说明。不同链路的可调项目会有差异。')}`],
    ['生图功能入口', `
      <p>在输入框左侧点「＋」，就能找到导演功能。</p>
      ${shot('composer', '输入框左侧的加号', '', ring(4, 66))}
      ${shot('menu', '展开加号后显示的导演菜单')}
      ${list([['设计人物外观', '给某个角色做一张形象候选图。'], ['导演下一幕', '让下一条消息带一张剧情 CG。']])}`],
    ['设计人物外观', `
      <p>可以先设计主角或自己的形象。</p>
      <h3 class="ad-guide-action-label">1. 填写人物资料</h3>
      ${points(['填故事里的姓名，导演会参考当前对话里的角色设定和世界书内容。', '形态、参考角色和外观要求都可选填。参考角色填「作品名 · 角色名」。'])}
      ${shot('character', '设计人物外观的填写界面')}
      <h3 class="ad-guide-action-label">2. 点「设定下一轮」</h3>
      ${shot('character-submit', '设计人物外观弹窗底部的设定下一轮按钮', '', highlight(80, 44, 29, 57))}
      ${note('看到悬浮图标旁的任务提示就能发送。<br>想改任务，在加号菜单点「取消本轮任务」后重设。删改输入框提示文字，任务仍会保留。')}`
    ],
    ['发送人物任务', `
      <p>看到悬浮图标旁的「下一轮」提示后，选一种方式发送。</p>
      ${shot('pending', '悬浮图标旁的下一轮已设定标记', '悬浮图标旁的已设定提示')}
      ${shot('queued', '输入框里的任务提示文字')}
      ${list([['直接发送任务', '生成指定角色的静态形象图，通常不推进剧情。'], ['写上剧情再发送', '继续故事，同时出一张以指定角色外观为重点的图片。']])}
      ${note('加上剧情时，正文继续推进。想让人物图体现某个服装、动作或场景细节，可以写进外观要求。')}`
    ],
    ['登记角色和头像', `
      <p>选一张满意的人物候选图，点右下方的「人物＋」登记角色。</p>
      ${shot('register-entry', '人物候选图右下方的登记角色按钮', '人物＋ · 登记角色', ring(75, 67))}
      <div class="ad-guide-locator">${shot('register', '人物登记表', '登记表')}${shot('avatar', '头像裁切界面', '裁切头像')}</div>
      <h3>先微调外观</h3>
      <p>选中要改的图，点铅笔写下修改要求。选中新候选后可以接着改，每次都以当前选中的图为基础，原图会保留。</p>
      <h3>核对姓名、形态和参考角色</h3>
      <p>点「选择头像」，裁好头像后确认登记。登记时会<strong class="ad-guide-cost">调用文本 AI</strong> 整理人物外貌。用相同姓名和形态再次登记会更新外貌档案。</p>
      <h3>打开档案查看</h3>
      <p>点卡片右上角的文件夹图标，在人物档案里查看已登记的角色。</p>
      ${shot('profile-entry', '卡片右上角的人物档案、历史和设置图标', '', highlight(24, 49, 25, 66))}`
    ],
    ['导演下一幕', `
      <p>想让下一条回复配图，用「＋」打开「导演下一幕」，设定后发送。</p>
      ${shot('next', '导演下一幕的画面要求和构图设置')}
      <section class="ad-guide-section">
        <h3>推进剧情并出图</h3>
        ${points(['先在聊天输入框写下这一轮要做的事。','打开「导演下一幕」，点「设定下一轮」后发送。'], true)}
        ${points(['<b>通常建议留空。</b> 由导演自动选择最值得画的互动镜头。','<b>有指定镜头。</b> 导演会按要求构思画面，并让接下来的剧情合理包含这一幕。'])}
      </section>
      <section class="ad-guide-section">
        <h3>只出一张静态图</h3>
        ${points(['在「导演下一幕」填写画面要求。','点「设定下一轮」后直接发送，剧情停在当前一轮。'], true)}
      </section>
      ${note('如果追求更可控的生图体验，可以在剧情正文生成后使用「补图」功能。<br><strong class="ad-guide-cost">补图会额外调用一次文本 AI。</strong>')}`],
    ['编辑已经生成的图片', `
      <p>想改现有图，点这张图下方的铅笔。写下想改的地方，再选生成方式。编辑会<strong class="ad-guide-cost">调用文本 AI</strong> 处理修改要求。</p>
      ${shot('edit-entry', '卡片工具栏上的铅笔按钮', '', ring(89, 70))}
      ${shot('edit', '调整当前画面的操作弹窗')}
      ${list([['调整当前画面', '沿用当前场景，修改指定内容。'], ['新场景', '为同一段回复另选一个场景。'], ['图生图', '以当前图片为参考，需要先配置支持图生图的动态链路。']])}`
    ],
    ['给已有回复补图', `
      <p>这条回复当时没设定出图？打开它的卡片，点「＋」打开补图要求。</p>
      ${shot('supplement-entry', '暂无画面的卡片右下角的加号', '', ring(89, 91))}
      ${shot('supplement', '给已生成回复填写补图要求的弹窗')}
      ${note('<strong class="ad-guide-cost">每次后续补图都会额外调用一次文本 AI。</strong><br>可指定画面，留空则从回复正文选景。<br>重抽和新增候选沿用已有方案，不调用文本 AI。')}`
    ],
    ['动态 CG', `
      <p>动态 CG 是用图生图生成变化帧的 CG，需要先配置图生图链路。生成时会先<strong class="ad-guide-cost">调用文本 AI</strong> 规划画面变化，原图和生成的变化帧随后渐变循环。</p>
      ${shot('motion', '动态设置中的图生图链路配置区域')}
      ${list([['先配链路，再点动态', '在设置的「动态」页配置支持图生图的 API。到符合条件的图片下方点波形按钮，填写想看到的动作变化。'], ['先确认费用', '<strong class="ad-guide-cost">NAI 4.5 和 NAI 5 的图生图费用受渠道和参数影响。</strong>建议在你使用的服务上先试参数和费用，再填进插件。其他链路以服务商计费为准。']])}`
    ],
    ['选择画风', `
      <p>画风主要影响画面的用色、光影、质感和笔触。可以先试内置风格，再从设置的「画风」页调整或新建。</p>
      ${shot('styles', '画风管理里的内置画风列表')}
      <section class="ad-guide-special">
        <h3>NAI 4.5 专项说明</h3>
        <p class="ad-guide-aside">以下两点适用于 NAI 4.5。其他模型按各自容量和构图表现调整。</p>
        <section>
          <h4>画风词长度</h4>
          ${points(['自定义正面画风词建议控制在 <b>100 个 T5 token</b> 内。','在 NovelAI 的 V4.5 Full 生图页，单独粘贴画风词，看提示词框底部的容量条。100 token 约占总容量的五分之一。'])}
        </section>
        <section>
          <h4>三人或更多人同框</h4>
          ${points(['NAI 4.5 的提示词容量较紧，导演默认只选最值得画的两人出镜。','需要三人或更多人同框时，请在「画面要求」写明人数。','<strong class="ad-guide-cost">人数越多越容易超出提示词预算，画面质量可能大幅下降。</strong>'])}
        </section>
      </section>`],
    ['固定和收藏 Seed', `
      <p>Seed 是生图的随机种子。在支持固定 Seed 的链路里，可以用它稳定同一套设置下的生成起点。</p>
      ${shot('seed', '导演设置里的 Seed 固定和收藏入口')}
      ${list([['固定 Seed', '适合用同一张图的设置做小幅试验。模型、画风、提示词、尺寸或生成参数变化后，画面也可能改变。'], ['收藏 Seed', '在支持返回 Seed 的图片上打开大图收藏，之后从「Seed」页找到。想继续随机抽图时记得解除固定。']])}`
    ]
  ];
  let index = 0;
  let checked = false;

  function fit() {
    if (guide.open) window.ADirectorFrameLayout.fit(guide, guide.querySelector('.pp-canvas'));
  }

  function showStep(position) {
    index = position;
    const [heading, body] = steps[index];
    title.textContent = heading;
    byId('ad-guide-progress').textContent = `${index + 1} / ${steps.length}`;
    content.innerHTML = body;
    for (const icon of content.querySelectorAll('[data-guide-icon]')) {
      const source = byId('addock-' + icon.dataset.guideIcon)?.querySelector('svg');
      if (source) icon.append(source.cloneNode(true));
    }
    content.scrollTop = 0;
    next.textContent = index === steps.length - 1 ? '完成' : '继续';
    if (!guide.open) window.ADirectorModal.open(guide);
    fit();
    title.focus({preventScroll: true});
    const demo = byId('ad-guide-demo');
    demo?.addEventListener('click', () => {
      const expanded = demo.getAttribute('aria-expanded') !== 'true';
      demo.setAttribute('aria-expanded', String(expanded));
      demo.setAttribute('aria-label', expanded ? '收起图片展示区' : '展开图片展示区');
      byId('ad-guide-demo-stage').hidden = !expanded;
      byId('ad-guide-demo-closed').hidden = expanded;
    });
  }

  function open() {
    if (intro.open || guide.open || end.open) return;
    const settings = byId('ad-settings');
    if (settings.open) settings.close();
    window.ADirectorModal.open(intro);
    byId('ad-guide-start').focus({preventScroll: true});
  }

  async function firstRun(host) {
    if (checked) return;
    checked = true;
    const key = 'aozora_director_tutorial_welcomed';
    try {
      if (await host.variable.get(key, 'global')) return;
      if (!intro.isConnected || document.querySelector('dialog[open]')) {
        checked = false;
        return;
      }
      open();
      await host.variable.set(key, true, 'global');
    } catch {
      // Settings can still open the tutorial if the host has no writable global store.
    }
  }

  byId('ad-guide-start').onclick = () => { intro.close(); showStep(0); };
  byId('ad-guide-skip').onclick = () => intro.close();
  byId('ad-guide-close').onclick = () => guide.close();
  byId('ad-guide-done').onclick = () => end.close();
  byId('ad-guide-end-back').onclick = () => { end.close(); showStep(steps.length - 1); };
  prev.onclick = () => {
    if (index > 0) showStep(index - 1);
    else { guide.close(); open(); }
  };
  next.onclick = () => {
    if (index + 1 < steps.length) showStep(index + 1);
    else { guide.close(); window.ADirectorModal.open(end); byId('ad-guide-done').focus(); }
  };
  content.addEventListener('click', event => {
    const trigger = event.target.closest('.ad-guide-image-trigger');
    if (!trigger) return;
    const source = trigger.querySelector('img');
    previewImage.src = source.currentSrc || source.src;
    previewImage.alt = source.alt;
    window.ADirectorModal.open(imagePreview);
  });
  imagePreview.querySelector('button').onclick = () => imagePreview.close();
  imagePreview.addEventListener('click', event => {
    if (event.target === imagePreview) imagePreview.close();
  });
  imagePreview.addEventListener('close', () => previewImage.removeAttribute('src'));
  new ResizeObserver(fit).observe(guide);
  window.ADirectorGuide = {open, firstRun};
})();
