# 词刃出击 · Word Blade

选对词义就出招，连续答对打出连击。边打怪边背英语和日语单词的纯静态网页小游戏。

- **零依赖、零构建**：原生 HTML + CSS + JavaScript，直接打开 `index.html` 就能玩。
- **可部署到任意静态托管**：GitHub Pages / Vercel / Netlify / Cloudflare Pages / 对象存储 / Nginx 均可。
- **MIT 开源**：代码、美术（Canvas 程序绘制）与音效（WebAudio 合成）均为原创；词库主体自建，大学四级词库引入 MIT 开源数据，见 [LICENSE](LICENSE) 与下方「词库来源」。

> 文档：[开发文档](docs/DEVELOPMENT.md) · [贡献指南](CONTRIBUTING.md) · [更新日志](CHANGELOG.md)

## 快速开始

```bash
# 方式一：直接双击 index.html（file:// 也能运行）
# 方式二：起一个本地静态服务器
python -m http.server 8080
# 打开 http://localhost:8080
```

## 部署到网络

整个目录就是站点根目录，把 `index.html`、`css/`、`js/`、`manifest.json`、`icon.svg`、`LICENSE` 一起上传即可，无需任何后端。

| 平台 | 做法 |
| --- | --- |
| **GitHub Pages（推荐，分支部署）** | 推送 `main` 分支 → Settings → Pages → Build and deployment → Source 选 `Deploy from a branch` / `main` / `/ (root)` → 保存即自动构建，访问 `https://<用户名>.github.io/<仓库名>/` |
| **Vercel** | 导入仓库，Framework Preset 选 `Other`，Build Command、Output Directory 都留空 → Deploy |
| **Netlify** | 把本目录拖到 Netlify Drop，或导入仓库后 Build command 留空、Publish directory 填 `.` |
| **Cloudflare Pages** | 连接仓库，Build command 留空，Build output directory 填 `/` |
| **任意服务器 / 对象存储** | 把本目录文件原样上传到 Web 根目录或存储桶静态网站目录，配置默认首页为 `index.html` |

说明：站点没有路由，不依赖 History API，部署在子路径（如 `example.com/word-blade/`）下也能直接运行；所有资源都使用相对路径。

### 上传到 GitHub

仓库目录内容（`index.html`、`css/`、`js/`、`manifest.json`、`icon.svg`、`LICENSE` 等）就是站点根目录。首次推送：

```bash
cd wordrush-web
git init -b main
git add .
git commit -m "feat: 词刃出击 Word Blade v1.0.0"
git remote add origin https://github.com/<用户名>/<仓库名>.git
git push -u origin main
```

推送后在仓库 Settings → Pages 把 Source 设为 **Deploy from a branch** → `main` / `/ (root)`，保存即自动部署（本仓库 `Leoq-bit/wordrush-web` 已按此方式启用）。

## 玩法

1. **选词书**：英语可选 小学 / 初中 / 高中 / 四级 / 六级 / 雅思 / 托福；日语可选 JLPT N5 到 N1。
   - 英语按年级覆盖到 **高中三年级（高考）**，之后是大学阶段的四级、六级和留学考试雅思、托福；不含考研英语、专四专八。
2. **开始学习**：先看新词卡（单词、音标或假名、释义、例句），再带着这些词上战场。角色自动向前跑，你只管认词。
3. **选词义**：点击答案或按键盘 `1` `2` `3` `4`。答得越快得分越高，连击叠加倍率（最高 +150%）。
4. **答错或超时**：怪物反击、连击中断；错词会在 Boss 战前重新考，直到答对。
5. **Boss 战**：咕噜锅怪或横纲巨怪登场，每答对一次打碎一层护盾（护盾数 = 本局词数），护盾归零即胜利。
6. **结算**：评级（C ～ SSS+）、得分、正确率、平均用时、最高连击、金币、五维雷达图（准确 / 速度 / 连击 / 专注 / 斩击）和本局错词（可点读）。

### 复习与进度

- 首页「复习」直接开打：优先考到期的词，不够时用学过但还没掌握的词补足。
- 间隔复习：一个词在普通战斗和 Boss 战都答对，才进入下一间隔（1 → 3 → 7 → 15 → 30 → 60 天）；任一环节答错，复习间隔回退，10 分钟后重新到期。
- 同一个词在多本词书里共用一份进度（例如 `migration` 同时出现在雅思和托福，只记一份）。
- 「词表」里可以把熟悉的词标为「已掌握」，之后学习和复习都会跳过它。
- 「设置」可调：每日新词数量（5/10/15/20）、每局词数（6/9/12）、例句自动朗读、语音语速（慢 0.6 / 适中 0.75 / 原速 1.0 / 快 1.25，默认 0.75，比原速低 25%）、音效、背景音乐。
- 角色：剑士**凌风**默认出战，冲刺挥剑；攒够 300 金币可解锁魔法师**绯月**，挥笔施法。

### 操作

- 点击 / 触屏：选答案、点卡片。
- 键盘：`1` `2` `3` `4` 选答案；`Enter` 在答完题后立即进入下一题；`Esc` 暂停 / 继续。
- 手机支持竖屏与横屏，竖屏时战场在上、答题面板在下。

## 目录结构

```
wordrush-web/            仓库目录名可任意改
├── index.html          页面结构（首页 / 学习卡 / 战斗 HUD / 暂停 / 结算 / 模态框）
├── css/style.css       全部样式，含横竖屏与矮窗口适配
├── js/
│   ├── data-en.js      英语 7 本词书（36 词/本）
│   ├── data-ja.js      日语 JLPT N5–N1（30 词/级）
│   ├── data-extra.js   词库扩充包：英语每本 +30 词（到 66），日语每级 +20 词（到 50）
│   ├── data-more.js    精编扩充包：小学 +707（到 773）、大学四级 +1311
│   ├── data-cet4-mit.js 大学四级大纲词库（MIT 开源数据导入，合并去重后到 4562）
│   ├── audio.js        WebAudio 合成音效、芯片风 BGM、TTS 朗读封装
│   ├── world.js        1280×720 内部分辨率的程序化世界（背景、角色、怪物、Boss、特效）
│   └── app.js          主逻辑：首页、学习卡、战斗流程、SRS、结算、存档
├── docs/DEVELOPMENT.md 开发文档：架构、模块职责、SRS、存档结构、扩展指南
├── manifest.json       PWA 清单（可添加到主屏幕）
├── icon.svg            站点图标
├── LICENSE             MIT 许可证
├── CHANGELOG.md        更新日志
├── CONTRIBUTING.md     贡献指南
├── .gitignore / .gitattributes
└── README.md
```

## 词库数据

数据格式（`js/data-en.js`）：

```js
["happen", "/ˈhæpən/", "v. 发生；恰巧", "v",
 "Accidents often happen on this wet road at night.",
 "夜里这条湿路上经常发生事故。"]
// [单词, 音标, 释义, 词性, 例句, 例句翻译]
```

日语（`js/data-ja.js`）：

```js
["勉強", "べんきょう", "n./v. 学习；用功", "n",
 "毎日二時間日本語を勉強しています。", "我每天学习两个小时日语。"]
// [单词, 假名读音, 释义, 词性, 例句, 例句翻译]
```

新增词书时在文件末尾追加 `book(id, 名称, 描述, words)` 即可，首页会自动多出一张词书卡片；干扰项从同一本词书内自动抽取（优先同词性）。也可以像 `data-extra.js` / `data-more.js` 那样用 `add(词书id, words)` 往已有词书追加（同书内自动去重）。

当前内置 5915 个词条（5189 个唯一词）：

| 词书 | 词条数 |
|---|---|
| 小学 `en-primary` | 773 |
| 初中 `en-junior` | 66 |
| 高中 `en-senior` | 66 |
| 大学四级 `en-cet4` | 4562 |
| 大学六级 `en-cet6` | 66 |
| 雅思 `en-ielts` | 66 |
| 托福 `en-toefl` | 66 |
| JLPT N5–N1 | 各 50 |

**覆盖范围说明（实话实说）**：小学（773）为自建精编核心词，大学四级（4562）以 MIT 开源大纲词库为主、与自建词条合并去重，已覆盖 CET-4 大纲规模；其余 8 本仍是示例规模，不是完整考纲词表。真实考纲体量大致是：小学 600+、中考 1600+、高考 3500+、CET-4 约 4500、CET-6 约 5500、雅思/托福 3500–8000、JLPT N5–N1 各级 800–10000。要补齐到其他词书，按上面的数组格式批量追加即可（每条只需 6 个字段），页面逻辑不需要改动。跨词书共享进度按词条 key 计算，同一个词在多本书里只存一份学习记录。

## 技术说明

- **画面**：`world.js` 按 640×360 逻辑坐标设计，在 1280×720 画布上按 2 倍精细绘制（天空渐变、太阳光晕、三层雪山、薄雾、双层山丘、带阴影的树、土路与草沿、路牌、花丛、蝴蝶、飞鸟、光点，以及凌风 / 绯月、方块怪、飞行怪、咕噜锅怪 / 横纲巨怪、护盾泡、月牙斩击与粒子特效），不使用任何图片素材。
- **音效与 BGM**：`audio.js` 用振荡器和噪声实时合成，无音频文件；首次点击后启动（绕过浏览器自动播放限制）。
- **朗读**：使用浏览器内置 `speechSynthesis`（英语 `en-US` / 日语 `ja-JP`），语速可调；设备没有对应语音时会静默跳过，不影响流程。
- **存档**：`localStorage` 键 `wordblade-web-v1`，保存金币、角色、设置、每词学习记录与对局数。首页「重置进度」可清空。
- **无网络请求**：所有资源同源加载，断网可玩（TTS 是否可用取决于系统语音包）。

## 已知限制

- 画面是程序绘制的 2.5D 卡通像素风，不是 3D 模型；角色与怪物为原创设计。
- 词库：小学 773 词为自建精编，大学四级 4562 词引入 MIT 开源大纲数据（见「词库来源」），其余 8 本为示例规模（每本 50–66 词），全库 5915 条；除四级外不是完整考纲词库，按上面的格式可以自行扩充或批量导入。
- 进度只存在当前浏览器，换设备 / 清缓存不同步。
- 语音发音取决于浏览器与系统安装的语音包，不同设备音色不同。

## 词库来源

- 自建部分：英语各词书基础词、扩充词与小学精编词，以及全部日语词库，均为本项目原创整理。
- 大学四级 `js/data-cet4-mit.js`：词形、音标、释义与例句来自 [che59064-spec/cet4-workbench](https://github.com/che59064-spec/cet4-workbench)（MIT License），少量音标参考 [Li66-LANG/xiaogui-cet4](https://github.com/Li66-LANG/xiaogui-cet4)（MIT License）；已与本项目原有词条合并去重，仅保留音标、释义、例句、翻译齐全的条目。依据 MIT 许可保留原作者署名与许可声明。

## 灵感来源

玩法灵感来自 [yuankui/wordrush](https://github.com/yuankui/wordrush)（单词斩怪大作战 · Word Rush）的「选词义打怪 + 连击 + Boss 护盾 + 间隔复习」设计。

本项目是独立的原创实现：代码、美术（Canvas 程序绘制）、音效（WebAudio 合成）、词库，以及游戏名称、角色与怪物设定均为原创，未使用原项目的任何代码、素材、词库或角色名称，与原作者无关。

## 许可证

[MIT](LICENSE) © 2026 Word Blade contributors

## 文档

- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)：架构与模块职责、世界渲染、战斗状态机、SRS 规则、存档结构、二次开发（加词书 / 角色 / 怪物 / Boss）、常见问题、发布前检查清单
- [CONTRIBUTING.md](CONTRIBUTING.md)：贡献指南与词库提交规范
- [CHANGELOG.md](CHANGELOG.md)：版本记录
