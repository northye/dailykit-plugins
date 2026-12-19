# 日常工坊 DailyKit · 插件集合

把 **日常工坊 DailyKit**（初版来源：**skure**）里各个小功能拆成可单独导入的插件（`.zip`），
再配一份写新插件的开发文档。插件装进 DailyKit 的「插件」页即可在侧边栏出现自己的页面。

> ⚠️ 日常工坊的插件是本地 Python / 前端网页代码，权限和主程序相同，只装可信来源。

## 包含的插件（12 个）

| 插件 ID | 名称 | 一句话 | 安装包 |
| --- | --- | --- | --- |
| `dailykit-lucky` | 🎲 随机抽奖 | 转盘 / 直接生成，按「选项\|权重」抽奖 | [dailykit-lucky.zip](dist/dailykit-lucky.zip) |
| `dailykit-calculator` | 🧮 计算器与函数图像 | 真分数排版、导数、解方程、不等式、多函数曲线 | [dailykit-calculator.zip](dist/dailykit-calculator.zip) |
| `dailykit-flow` | 🧩 流程规则引擎 | 节点式规则：输入 → 判断 / 映射表 / 计算 / 随机 → 输出 | [dailykit-flow.zip](dist/dailykit-flow.zip) |
| `dailykit-notes` | 📝 便签 | 富文本、插图、画笔圈画、导出 PNG、多张分组 | [dailykit-notes.zip](dist/dailykit-notes.zip) |
| `dailykit-paint` | 🖼 图片编辑器 | 画笔 / 形状 / 抠图 / 贴图，导出透明 PNG | [dailykit-paint.zip](dist/dailykit-paint.zip) |
| `dailykit-calendar` | 📅 农历日历 | 阴阳历、节气节日、日记心情、每年固定日期 | [dailykit-calendar.zip](dist/dailykit-calendar.zip) |
| `dailykit-data` | 📊 分级表与统计图 | 分级表拖拽归类 + 柱 / 折 / 组合 / 饼 / 雷达图 | [dailykit-data.zip](dist/dailykit-data.zip) |
| `dailykit-autoclicker` | 🖱 鼠标连点器 | 自定义间隔/按键/次数，全局停止热键 F6–F12 | [dailykit-autoclicker.zip](dist/dailykit-autoclicker.zip) |
| `dailykit-launch-chain` | 🚀 启动链 | 按顺序启动程序 / 打开文件夹 / 网址 / 命令 | [dailykit-launch-chain.zip](dist/dailykit-launch-chain.zip) |
| `dailykit-shortcuts` | ⌨ 快捷键表 | 查看快捷键清单 | [dailykit-shortcuts.zip](dist/dailykit-shortcuts.zip) |
| `dailykit-blocks` | 🧩 积木编程 | Blockly 拖积木拼程序，本地沙箱运行 | [dailykit-blocks.zip](dist/dailykit-blocks.zip) |
| `dailykit-video` | 🎬 视频工坊 | 音量 / 剪切 / 插入 / 导出当前帧 / 时间轴成片 | [dailykit-video.zip](dist/dailykit-video.zip) |

安装：DailyKit 侧边栏「插件」页 → 「安装插件（.zip）」→ 选 `dist/` 里的包。
或者直接到 GitHub Releases / 博客下载。

## 怎么装进 DailyKit

1. 打开日常工坊 → 左侧「插件」页
2. 点「安装插件（.zip）」，选 `dist/<插件id>.zip`
3. 启用后侧边栏就会出现它自己的页面（`nav: true`）

所有插件共用 DailyKit 的主数据（日历、分级表、工程、设置），不会另起数据库；卸载只删插件目录。

## 仓库结构

```
dailykit-plugins/
├── plugins/                  插件源码（每个子文件夹 = 一个插件）
│   └── dailykit-<name>/
│       ├── plugin.json       清单（必填）
│       ├── ui.html           页面（可选）
│       ├── app.js            功能代码
│       ├── mathx.js 等       插件私有依赖
│       ├── vendor/           私有第三方资源（积木插件的 Blockly）
│       ├── shared/           ← 打包时由脚本自动拷入
├── shared/                   共享的 DailyKit 样式与垫片（dk.js / libpick.js / helpers.js）
├── scripts/build_plugins.py  从本机 DailyKit 源码重新生成插件 + 打包 dist/*.zip
├── docs/PLUGIN_DEV.md        插件开发文档（写新插件看这里）
├── docs/PLUGINS.md           每个插件的说明与来源
├── template/plugin/          最小插件模板
└── dist/                     打包好的可导入 zip
```

## 从源码重新生成

需要本机已安装 DailyKit（默认 `%LOCALAPPDATA%\DailyKit`）：

```powershell
python scripts/build_plugins.py
# 或指定目录
python scripts/build_plugins.py --dailykit "D:\Apps\DailyKit"
```

脚本只拷贝 `web/` 里的前端代码与样式到插件目录，再打 zip；不改 DailyKit 本体。

## 初版来源与许可

- 初版来源：**skure** —— 日常工坊 DailyKit 原始小功能（视频工坊、日历、计算器、流程、分级表、统计图、便签、图片编辑、连点器、抽奖、启动链、积木等）。
- 本仓库里的插件是把这些功能拆出来、整理成 DailyKit 插件格式的再分发版本，功能逻辑沿用原实现。
- 第三方：Google Blockly 13.5.0（Apache-2.0），许可证见 `plugins/dailykit-blocks/vendor/blockly/LICENSE`。
- 完整软件（含 Python 运行时、ffmpeg、安装器）见配套仓库：[northye/dailykit](https://github.com/northye/dailykit)（同样注明初版来源：skure）。

## 插件下载（博客）

个人博客「文件下载」页：<https://northye.github.io/portfolio/filedownload.html>
（Blog 上的下载链接指向本仓库的 GitHub Releases，每 12 个 zip 打成一个发布包。）

## 已知限制

- 插件页面在 iframe 里运行，通过 `window.parent` 读取 DailyKit 的主题色；独立打开 `ui.html` 时用默认主题。
- 打开工程 / 保存库等弹窗依赖主程序同源接口（`/api/projects` 等），所以插件必须在 DailyKit 里打开，不能脱离主程序单独跑。
- 主程序 `plugins.py` 的 `static_path` 允许同源访问插件目录里的任意文件；插件的 `shared/` 是打包时自动加进去的。
- 视频工坊插件依赖主程序已装好的 ffmpeg（`bin/ffmpeg.exe`）；主程序没装 ffmpeg 时它只能看界面不能导出。
- 积木插件的积木引擎是 800 KB 的 Blockly，首次打开会稍慢。
