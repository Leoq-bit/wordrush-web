# 贡献指南

欢迎提 Issue 和 PR：补词、修 bug、改画面/交互、加语言都可以。

## 基本原则

- **零依赖、零构建、无外部素材**：不引入 npm 包、打包器、CDN、外部字体、图片、音频文件。画面用 Canvas 绘制，音效/BGM 用 WebAudio 合成。
- **保持离线可玩**：不要新增网络请求。
- **代码风格**：沿用现有 ES5 风格 IIFE（`var` + `function`），不引入 ES Module / 构建步骤；四空格或两空格跟随所在文件。
- **原创与第三方许可**：代码、美术与音效须为原创，不要提交来自其他项目的代码、素材或角色设定；词库如引入外部数据，须为 MIT 等兼容许可证，并在 `LICENSE` 的 `Third-party data notices` 与 `README.md` 的「词库来源」中保留原作者署名、来源链接与许可声明，且确认字段齐全、与现有词条合并去重。新增内容默认以 MIT 许可证随项目发布。
- 改动 `world.js` 时保持 `app.js` 依赖的公开方法签名不变（见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 第 4 节）。

## 提交词库

词条格式（每条 6 个字段）：

```js
["happen", "/ˈhæpən/", "v. 发生；恰巧", "v",
 "Accidents often happen on this wet road at night.",
 "夜里这条湿路上经常发生事故。"]
// [单词, 音标或假名, 释义(带词性), 词性, 例句, 例句翻译]
```

- 英语追加到 `js/data-en.js` 对应词书，或新建 `js/data-extra-*.js` / 扩充 `js/data-more.js`，用 `add(词书id, words)` 追加（记得在 `index.html` 里引入）。批量导入开源词库可参考 `js/data-cet4-mit.js`，按词形去重并只保留字段齐全的条目。
- 要求：音标/假名准确；释义以词性开头（如 `n.`、`v.`、`adj.`、`n./v.`）；例句自然且包含该词；翻译通顺；同一本词书内释义不重复。
- 单次 PR 建议 30 条起、按词书/主题分批，方便核对。
- 改完跑一遍校验脚本（见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 第 8 节），确保没有 `MISSING` 和同书重复释义。

## 提 PR 前自检

1. `for f in js/*.js; do node --check "$f"; done` 通过。
2. 本地 `python -m http.server 8080` 手测：开始学习 → 答对 / 答错 / 超时 → 错词重考 → Boss → 结算 → 复习 → 词表 → 设置。
3. 手机竖屏与横屏各看一遍；浏览器控制台无报错（`AudioContext was not allowed to start` 的自动播放提示可忽略）。
4. 说明改了什么、为什么、怎么验证的；涉及界面改动的请附截图。

## 报告问题

提 Issue 请写明：浏览器与版本、设备（桌面 / 手机横竖屏）、复现步骤、预期结果、实际结果；能在控制台看到报错就贴出来。
