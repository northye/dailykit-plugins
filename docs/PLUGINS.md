# 插件说明（每个插件做了什么 / 从哪来）

初版来源：**skure**（日常工坊 DailyKit 的全部小功能）。
本仓库把这些功能拆成独立页面，统一用 DailyKit 官方插件格式（`plugin.json` + `ui.html` + 可选 `plugin.py`）包装。

| 插件 ID | 名称 | 依赖的主程序后端接口 | 源码来源（DailyKit v1.0.0） |
| --- | --- | --- | --- |
| `dailykit-lucky` | 🎲 随机抽奖 | 无（全部在页面里算，结果存 localStorage） | `web/lucky.js` |
| `dailykit-calculator` | 🧮 计算器与函数图像 | 无（纯前端数学引擎） | `web/calc.js` + `web/mathx.js` |
| `dailykit-flow` | 🧩 流程规则引擎 | `/api/projects`（保存 / 打开工程） | `web/flow.js` + `mathx.js` |
| `dailykit-notes` | 📝 便签 | `/api/projects`（保存 / 打开 / 分组）、`/api/media` | `web/notes.js` |
| `dailykit-paint` | 🖼 图片编辑器 | `/api/projects`、`/api/media`、`/api/paths` | `web/painter.js` |
| `dailykit-calendar` | 📅 农历日历 | `/api/calendar`、`/api/calendar/day`、`/api/calendar/recur` | `web/views2.js` 日历部分 |
| `dailykit-data` | 📊 分级表与统计图 | `/api/tiers`、`/api/tiers/import`、`/api/upload`、`/api/projects`、`/api/media` | `web/data.js` + `web/views2.js` 分级表部分 |
| `dailykit-autoclicker` | 🖱 鼠标连点器 | `/api/autoclick`（主程序后端 `core/autoclick.py`） | `web/personal.js` 连点器部分 |
| `dailykit-launch-chain` | 🚀 启动链 | `/api/chains`、`/api/jobs`、`/api/probe`、`/api/fs/list` | `web/app.js` 启动链部分 |
| `dailykit-shortcuts` | ⌨ 快捷键表 | 无 | `web/personal.js` 快捷键部分 |
| `dailykit-blocks` | 🧩 积木编程 | `/api/blocks/catalog`、`/api/blocks/sys`、`/api/blocks/watch`、`/api/projects`、`/api/plugins` | `web/blocks.js` + `web/blockcaps.js` + `web/blockworker.js` + `web/vendor/blockly/` |
| `dailykit-video` | 🎬 视频工坊 | `/api/probe`、`/api/jobs`、`/api/cancel`、`/api/media`、`/api/projects`、`/api/paths`、`/api/fs/list`；后端需要 ffmpeg | `web/app.js` 任务/视频部分 + `web/timeline.js` |

## 共享资源（`shared/`，打包时进每个 zip 的 `shared/`）

| 文件 | 作用 | 来源 |
| --- | --- | --- |
| `dk.js` | `$ / api / toast / modal / picker / App / DkHost` 垫片与主题同步 | 从 `web/app.js` 等抽出的精简版 |
| `helpers.js` | 绘图工具 `PALETTE / cssVar / hexA / roundRect / clipText / exportCanvas` | 从 `web/data.js` 抽出 |
| `libpick.js` | 「保存库」选择器（多选 / 删除 / 分组） | 从 `web/notes.js` 抽出 |
| `style.css` 等 7 个 | DailyKit 的原始样式 | `web/*.css` 原样复制 |
| `plugin.css` | 插件 iframe 的滚动 / 内边距 / 透明背景 | 本仓库新增 |

## 与主程序原版的差异

- **入口**：原版功能都挂在主窗口的固定视图里；插件各自一个页面（侧边栏一项），只包含该功能。
- **计算器插件**：只保留「计算器 + 函数图像」两个页签；流程单独成插件。
- **数据插件**：保留「分级表 / 统计图」两个页签；分级表导出图片、图表草稿等原功能都在。
- **视频插件**：补上了原版 `renderVideo()` 里没有绑定事件的「导出当前帧」按钮（`btnSnap`）。
- **流程插件**：原版快捷键监听需要 `App.view === "calc" && CALC.tab === "flow"`，拆出来后在插件页里始终生效；`renderFlow($("#view"))` 重新渲染到插件根节点。
- **积木插件**：Blockly 的脚本路径从 `/web/vendor/...` 改为 `/plugin/dailykit-blocks/vendor/...`，自带一份 800 KB 的 Blockly 13.5.0（Apache-2.0）。
- **共用数据**：插件不另存数据库，写的是 DailyKit 的 `data/`（日历、分级表、工程、config），与主程序互通；卸载插件不删主数据。
- **主题**：`DkHost.syncTheme()` 每 1.5s 从主窗口读一次 `data-theme` 与 CSS 变量，插件页面随主程序换肤。

## 验证过什么

- 12 个 zip 在 DailyKit 1.0.0 的 `plugins.install_zip` 里都能安装、`load_all` 全部成功、`/plugin/<id>/ui.html` 与共享资源返回 200。
- 无头 Edge 打开 12 个插件页面截图检查：全部渲染出界面（抽奖转盘、计算器键盘、流程画布、日历、分级表、积木工具箱、快捷键表等）。
- 没有在真实主窗口的 iframe 里点过完整交互；交互类路径（拖拽、保存、ffmpeg 导出）需要在本机日常工坊里实际点一遍确认。
