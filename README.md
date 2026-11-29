<p align="center">
  <img src="src/assets/marketplace/cover.png" alt="青空导演系统封面" width="360">
</p>

<h1 align="center">青空导演系统</h1>

<p align="center">给 Tavo 的聊天故事配上剧情 CG，体验接近 AVG 的互动叙事。</p>

<p align="center">
  <a href="https://github.com/AozoraCynthiAStudio/Tavo-Aozora-Director-System/releases/latest">下载 TPG 安装包</a>
  ·
  <a href="#快速上手">快速上手</a>
  ·
  <a href="#生图与文本-api">API 设置</a>
</p>

## 快速上手

1. 从 Releases 下载 `.tpg`，在 **Tavo → 设置 → 插件** 导入。
2. 进入聊天，按教程选择生图链路。教程可以跳过，之后可从 **导演设置 → 教程** 重看。
3. 在聊天输入框旁点 **＋ → 导演下一幕**，设定后发送。留空时，导演会从这一轮选一个值得画的互动镜头。

想让角色在后续画面里保持一致，可以先走一遍 **设计人物外观 → 登记角色 → 剧情配图**。

## 常用操作

| 想做什么 | 从哪里开始 |
| --- | --- |
| 让下一条回复带图 | 输入框 **＋ → 导演下一幕** |
| 给已经写完的回复补图 | 打开那条回复的图片卡片，点 **＋** |
| 设计并保存角色外貌 | 输入框 **＋ → 设计人物外观**，选定候选图后点 **登记角色** |
| 调整已有画面 | 点当前图片下方的 **铅笔** |
| 给静态图做动态效果 | 配好图生图链路后，点符合条件的图片下方的 **动态** |
| 回看剧情和图片 | 卡片右上角的 **历史**，或导演设置中的 **图库** |

聊天里的悬浮图标用于展开和收起图片卡片。要查看已登记角色，点卡片右上角的档案图标。

## 生图与文本 API

| 设置入口 | 用途 |
| --- | --- |
| **导演 → 当前模式 / 静态 API** | 配置静态出图。首次安装默认选 NAI 4.5 Full，也支持 NAI 5 Full、Seedream 5.5、GPT Image 和通用 · Tavo。 |
| **导演 → 辅助文本 API** | 为补图、修改画面、动态和角色登记等额外文本请求选用独立服务，或沿用 Tavo 当前模型。 |
| **动态** | 为图生图和动态 CG 配置支持对应编辑请求的 API。动态 CG 在原图和变化帧之间循环播放。 |

随剧情同轮生成的正文由 Tavo 处理。重抽和新增候选沿用已有画面方案。画风可以在 **画风** 页选用、自建、导入或导出。

## 从源码构建

需要 Node.js 和 PowerShell。在源码目录运行：

```powershell
npm test
npm run build
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/package-local.ps1
```

安装包和源码包输出到 `dist/`。素材来源及第三方许可见安装包中的 `ASSET_PROVENANCE.json` 和 `THIRD_PARTY_NOTICES.txt`。
