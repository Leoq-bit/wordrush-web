# 开发文档 · 词刃出击（Word Blade）

面向二次开发和维护。阅读前先看一遍 [README](../README.md) 了解玩法。

## 1. 设计原则

- **零依赖、零构建**：原生 HTML + CSS + JavaScript（ES5 风格 IIFE），没有 npm、打包器、外部字体或 CDN。
- **无外部素材**：画面全部由 `world.js` 用 Canvas 2D 逐帧绘制；音效与 BGM 由 `audio.js` 用 WebAudio 实时合成；朗读走浏览器 `speechSynthesis`。
- **离线可玩**：所有资源同源加载，没有任何网络请求。
- **可任意静态托管**：全部相对路径、无路由、无 History API。

## 2. 目录与模块职责

| 文件 | 职责 | 关键入口 |
| --- | --- | --- |
| `index.html` | 页面骨架：首页 / 学习卡 / 战斗 HUD / 暂停 / 结算 / 模态框 / Toast | 各 `#id` 容器 |
| `css/style.css` | 全部样式：主题变量、组件、横竖屏与矮窗口适配 | `:root` 变量、`body.portrait`、`@media (max-height:560px)` |
| `js/data-en.js` | 英语 7 本词书（每本 36 词） | `window.WR_BOOKS` |
| `js/data-ja.js` | 日语 JLPT N5–N1（每级 30 词） | 同上，追加到同一数组 |
| `js/data-extra.js` | 词库扩充包：英语每本 +30、日语每级 +20 | `add(bookId, words)`，同书去重 |
| `js/data-more.js` | 精编扩充包：小学 +707（到 773）、大学四级手写扩充 | `add(bookId, words)`，同书去重 |
| `js/data-cet4-mit.js` | 大学四级大纲词库（MIT 开源数据导入，合并去重后到 4562） | `add(bookId, words)`，同书去重 |
| `js/audio.js` | 音效、芯片风 BGM、TTS 封装 | `window.WRAudio` |
| `js/world.js` | 2.5D 世界渲染与实体状态机 | `window.WRWorld.World` |
| `js/app.js` | 主逻辑：首页、学习卡、战斗、SRS、结算、存档 | IIFE，`init()` |

加载顺序（`index.html` 底部）：`data-en.js` → `data-ja.js` → `data-extra.js` → `data-more.js` → `data-cet4-mit.js` → `audio.js` → `world.js` → `app.js`。所有脚本都是普通 `<script>`，`file://` 直接打开也能跑。

导入第三方词库时，须确认许可兼容（本项目为 MIT），在 `LICENSE` 的 `Third-party data notices` 和 `README.md`「词库来源」保留原作者署名与许可声明，并只保留 `w/p/m/pos/ex/exZh` 齐全的条目、按词形去重（见 `js/data-cet4-mit.js` 头部与末尾逻辑）。

## 3. 启动流程（app.js）

```
init()
 ├─ WRAudio.loadVoices()
 ├─ state = loadState(); save()          // 读档 + 旧档迁移落盘
 ├─ applySettings()                      // 音效/BGM 开关
 ├─ world = new WRWorld.World(#world)    // 1280×720 画布
 ├─ layout()                             // 横竖屏画布尺寸
 ├─ bindEvents()                         // 所有点击 / 键盘 / resize
 ├─ renderHome()                         // 首页
 ├─ updateComboUI(false, true)
 ├─ requestAnimationFrame(loop)          // 主循环
 └─ 首次 pointerdown/keydown → WRAudio.ensure() + bgmStart()
```

主循环 `loop(now)`：`world.update(dt)` → 题目倒计时（`battle.timeLeft`）→ 到点自动超时判错 → `battle.qAt` 到点出题 → `battle.nextAt` 到点进下一题 → `world.render()`。暂停时跳过更新，只重绘。

## 4. 世界渲染（world.js）

- 逻辑坐标 **640×360**，内部画布 **1280×720**（`S = 2`）；`render()` 开头 `ctx.setTransform(S,0,0,S,0,0)`，之后所有绘制都用逻辑坐标。
- 关键常量：`PATH_TOP=194`、`PATH_BOT=252`、`PLAYER_X=150`、`PLAYER_Y=237`、`TARGET_X=340`、`BOSS_X=448`。
- 绘制顺序：天空 → 飞鸟 → 云（远/近）→ 三层雪山 → 薄雾 → 双层山丘 → 树（后/前）→ 草地 → 花/草丛/灌木/背景小怪 → 土路 → 路牌 → 蝴蝶 → Boss → 目标怪 → 玩家 → 特效 → 前景草带 → 光点 → 暗角 → 受击红闪/击破白闪。
- 视差系数：云 0.03/0.065、雪山 0.09/0.15/0.21、山丘 0.28/0.37、树 0.5/0.62、地面装饰 1.0、前景 1.25。

### 实体

- `world.player`：`{ char: "sword" | "mage", atk: {t,dur,kind} | null, flash, hurtT }`。
- `world.target`：`{ type: "slime"|"imp", x, y, homeX, state: "enter"|"idle"|"attack"|"dead", timer, variant, mark }`。
- `world.boss`：`{ type: "pot"|"sumo", x, y, homeX, shields, maxShields, state: "enter"|"idle"|"dying"|"gone", hurt, attackT, deadT }`。
- `world.fx[]`：粒子/特效，类型 `p`、`slash`、`ring`、`star`、`coin`、`text`、`wave`、`magicCircle`、`dashDust`、`dust`，各自 `t/dur` 计时，`update()` 里回收。

### app.js 调用的公开方法

| 方法 | 作用 |
| --- | --- |
| `setMode("home" \| "battle")` | 切换跑动速度；home 时清目标与 Boss |
| `setPlayer("sword" \| "mage")` | 切换出战角色 |
| `spawnTarget({type, variant, mark})` / `clearTarget()` | 生成/清除普通怪 |
| `spawnBoss("pot" \| "sumo", shields)` / `removeBoss()` | 生成/清除 Boss |
| `playerAttack(kind, targetX)` | 玩家出招（`kind="big"` 为连击 5 的强化版） |
| `killTarget({text, color})` | 目标怪死亡、爆金币、飘分 |
| `monsterAttack()` | 怪物/Boss 反击、玩家受击、震屏 |
| `bossBreakShield()` | Boss 碎一层护盾；归零进入 `dying` |
| `update(dt)` / `render()` | 主循环驱动 |

### 新增怪物 / Boss / 角色

1. 在 `_drawTarget` 里加类型分支，写一个 `_drawXxx(ctx, x, y, tg, hurt)`；`killTarget` 的 `cy` 偏移、`spawnTarget` 的随机权重按需要调整。
2. Boss 在 `_drawBoss` 里按 `b.type` 分支，并在 `spawnBoss` 允许新类型；`app.js` 的 `startBossStage`/`updateBossHud` 里有 `pot/sumo` 的名字映射。
3. 角色：`world.setPlayer` 识别新 id，`_drawPlayer` 分支到新的绘制函数；`app.js` 的 `CHARS`、`renderChars` 的 id 列表、`defaultState().unlocked/char`、解锁弹窗与 `css` 的 `.cc-avatar.<id>` 一并补上。

## 5. 战斗流程（app.js）

`battle` 对象关键字段：`active, stage("normal"|"retry"|"boss"), queue[], qi, q, answered, timeLeft, timeTotal, qAt, nextAt, combo, maxCombo, score, stats{normalTotal,normalCorrect,bossTotal,bossCorrect,times[]}, pass{key:{n,b}}, wrongWords(Map), retryWords[], shields, shieldsMax, bossType`。

```
开始学习 → 学习卡 → 普通战斗(normal) ──全对──→ Boss 战(boss) → 结算
                          └─有错词→ 错词重考(retry，答错塞回队尾直到答对) → Boss 战 → 结算
开始复习 → 直接普通战斗 → …
```

- 题目结构：`{ word, options:[{t, ok}], ans }`，3 个干扰项从同一本词书里抽（优先同词性、释义不重复）。
- 计时：普通/重考 10s，Boss 8s；倒计时在 `loop()` 里扣减，归零调用 `onChoose(-1)`。
- 计分：`(100 + 100 × 剩余时间比例) × (1 + min(combo-1, 15) × 0.1)`；错词重考阶段不计分、不改连击。
- 阶段标记：普通战斗首答对 → `pass[key].n = true`；Boss 答对 → `pass[key].b = true` 且 `shields--`；错词重考不影响 SRS 判定。
- 超时/答错：连击清零、怪物反击、展示例句；普通阶段错词进 `retryWords`，重考阶段错题 `queue.push(q)`。
- 结算：正确率 = `(normalCorrect + bossCorrect) / (normalTotal + bossTotal)`；平均用时取 `stats.times`；评级 `computeRating(acc, avg, maxCombo, words)`；金币 = `round(score/70) + 评级奖励`。
- 五维雷达：准确（正确率）、速度（平均用时）、连击（最高连击/词数）、专注（用时标准差/均值）、斩击（得分/词数×260）。

## 6. 间隔复习（SRS）

- 进度按词条 key 存：英语 `w.toLowerCase()`，日语 `w` 本身；跨词书共享（如 `migration` 在雅思/托福只记一份）。
- `INTERVALS = [0, 1, 3, 7, 15, 30, 60]`（天）。
- 普通 + Boss 都首答对：`stage = min(stage+1, 6)`，`due = now + INTERVALS[stage] 天`；否则 `stage = max(0, stage-1)`，`due = now + 10 分钟`。
- 选词：`newWords(book)` = 未学且未掌握；`pickReview(book, n)` = 已学未掌握里先到期（按 `due` 升序），不够再用未到期词补足。
- 每日新词：`todayNewCount()` 统计 `learnedAt >= 今日 0 点` 的记录数，上限 `settings.dailyNew`。
- 词表里「标为已掌握」→ `mastered = true`，之后学习和复习都跳过。

## 7. 存档结构（localStorage）

键：`wordblade-web-v1`

```json
{
  "coins": 120,
  "unlocked": ["sword", "mage"],
  "char": "sword",
  "lang": "en",
  "bookId": "en-primary",
  "settings": { "dailyNew": 10, "perRound": 9, "autoRead": true, "rate": 0.75, "rateV": 2, "sfx": true, "bgm": true },
  "progress": {
    "happen": { "learned": true, "learnedAt": 1798000000000, "stage": 1, "due": 1798086400000, "mastered": false, "wrong": 0, "correct": 1, "lastSeen": 1798000000000 }
  },
  "rounds": 3
}
```

- `settings.rateV` 是语速默认值迁移标记（旧档 `rate=1` 会一次性迁到 `0.75`），新增默认值迁移可沿用这种标记。
- 改存档字段时注意向后兼容：`loadState()` 用 `Object.assign` 补默认值，缺失字段不要直接抛错。

## 8. 词库格式

```js
// js/data-en.js / data-ja.js：book(id, 名称, 描述, words)
["happen", "/ˈhæpən/", "v. 发生；恰巧", "v", "Accidents often happen on this wet road at night.", "夜里这条湿路上经常发生事故。"]
// [单词, 音标或假名, 释义(带词性), 词性, 例句, 例句翻译]

// js/data-extra.js / js/data-more.js：add(词书id, words)，同书内按 w 去重
```

校验（改完词库跑一遍）：

```bash
node -e "global.window={};['data-en','data-ja','data-extra','data-more','data-cet4-mit'].forEach(f=>require('./js/'+f+'.js'));const B=window.WR_BOOKS;let t=0;const K=new Set();for(const b of B){t+=b.words.length;const s=new Set();b.words.forEach(w=>{if(!w.w||!w.p||!w.m||!w.ex||!w.exZh)console.log('MISSING',b.id,w.w);const k=b.lang==='ja'?w.w:w.w.toLowerCase();if(s.has(k))console.log('DUP',b.id,w.w);s.add(k);K.add(k)});console.log(b.id,b.words.length)}console.log('total',t,'unique',K.size)"
```

## 9. 音频与朗读（audio.js）

- `WRAudio.ensure()` 首次用户手势后创建/恢复 `AudioContext`。
- 音效：`click / correct(combo) / wrong / hit / hurt / coin / shield / bossDown / victory / levelup`，由振荡器与噪声合成。
- BGM：`bgmStart(mode)`、`bgmSwitch("home"|"battle")`、`bgmStop()`，两套 32 步音序（`_bgmTracks`），`setInterval` 驱动。
- 朗读：`speak(text, "en"|"ja", rate, cb)`，`speechSynthesis` 不可用或无对应语音时静默返回 `false`；`stopSpeak()` 取消。

## 10. 布局与适配

- `layout()`：`vw/vh < 1.08` 判为竖屏，给 `body` 加 `portrait` 类并设置 `--world-h`。
  - 横屏：画布按 cover 缩放（`max(vw/640, vh/360)`），底边对齐视口底部。
  - 竖屏：画布高度 `min(40% 视口高, 90% 视口宽)`，宽度 16:9，焦点对齐世界 x=305（略裁两侧），底部用草地渐变接续。
- 战斗面板：横屏底部悬浮、左词卡 + 右 2×2 选项；竖屏上下排列。
- 矮横屏（`max-height:560px`）有一组紧凑样式；选项与长单词由 `fitOptions()` / `fitWordText()` 自动缩字号。

## 11. 常见问题

| 现象 | 排查 |
| --- | --- |
| 打开空白 | F12 看控制台是否 404：`js/*.js` 是否齐全、是否改了脚本加载顺序 |
| 没有声音 | 浏览器要求先有一次点击/触摸；检查设置里音效/BGM 开关；`AudioContext` 被策略拦截时控制台会有 warning |
| 没有朗读 | 系统没有对应语音包；`speechSynthesis.getVoices()` 查看可用语音；Chrome 需联网首次拉取部分语音 |
| 进度丢失 | 清缓存、无痕模式、换设备都会丢；存档只在 `localStorage` 的 `wordblade-web-v1` |
| 改了 `data-*.js` 不生效 | 浏览器缓存；强制刷新（Ctrl+F5） |

## 12. 发布前检查清单

```bash
# 1) 语法检查
for f in js/*.js; do node --check "$f"; done
# 2) 本地起服务，手测：开始学习 → 答对/答错/超时 → 错词重考 → Boss → 结算 → 复习 → 词表/设置
python -m http.server 8080
# 3) 手机竖屏 / 横屏各看一遍
# 4) 断网刷新，确认仍可游玩
# 5) 控制台无报错（AudioContext 自动播放提示可忽略）
```
