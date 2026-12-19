# 日常工坊 DailyKit 插件开发文档

适用版本：DailyKit **1.0.0**（本地服务 `app.py` + `core/plugins.py`）。
一个插件就是 `data/plugins/<id>/` 下的一个文件夹；打包成 `.zip` 后在「插件」页安装。

---

## 1. 最小结构

```
my-plugin/
├── plugin.json     必填：清单
├── plugin.py       可选：后端（注册接口）
├── ui.html         可选：前端页面（出现在侧边栏）
└── shared/         可选：页面引用的共享样式 / 脚本（会被挂在 /plugin/<id>/shared/...）
```

放到 `data/plugins/my-plugin/` 后重启 DailyKit，或在「插件」页点「重新加载」。
打成 zip 时把 `plugin.json` 放在压缩包根目录（或唯一顶层文件夹里）即可安装。

### plugin.json 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | ✅ | 字母 / 数字 / `_` / `-`，1–40 位，要和文件夹名一致 |
| `name` | ✅ | 显示名（最多 40 字） |
| `version` | | 默认 `0.0.0` |
| `description` | | 一句话说明（200 字内） |
| `author` | | 作者 |
| `icon` | | 侧边栏 / 列表里的表情图标，默认 🧩 |
| `main` | | 后端入口，如 `plugin.py`，需要提供 `register(api)` |
| `ui` | | 页面文件，如 `ui.html` |
| `blocks` | | 积木插件的工程 xml（一般不用手写，见 §6） |
| `nav` | | 是否出现在侧边栏，默认 `true` |

---

## 2. 前端页面（ui.html）

DailyKit 会把 `ui.html` 放进 iframe，地址形如：

```
http://127.0.0.1:<端口>/plugin/<插件id>/ui.html
```

页面里可以直接 `fetch` 同源的 DailyKit 接口：

```js
// 读取/保存任意设置
await fetch("/api/state").then(r => r.json());
```

### 2.1 可复用的垫片 `shared/dk.js`

本仓库的 `shared/` 提供了一套从 DailyKit 主页面抽出来的工具，页面按顺序引入即可：

```html
<!DOCTYPE html>
<html lang="zh-CN" data-theme="midnight">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>我的插件</title>
  <!-- DailyKit 的样式（在插件目录的 shared/ 里） -->
  <link rel="stylesheet" href="/plugin/<id>/shared/style.css">
  <link rel="stylesheet" href="/plugin/<id>/shared/panels.css">
  <link rel="stylesheet" href="/plugin/<id>/shared/plugin.css">
</head>
<body>
  <div id="view"></div>
  <div class="toasts" id="toasts"></div>
  <div id="modalRoot"></div>

  <script src="/plugin/<id>/shared/dk.js"></script>
  <script src="/plugin/<id>/shared/helpers.js"></script>   <!-- 可选：绘图 / 导出工具 -->
  <script src="/plugin/<id>/shared/libpick.js"></script>   <!-- 可选：项目库选择器 -->
  <script src="/plugin/<id>/app.js"></script>
</body>
</html>
```

`dk.js` 提供：

- `$` / `$$`：`querySelector` / `querySelectorAll`
- `api(path, {method, body})`：请求本地接口，自动 JSON / 错误处理
- `toast(msg, type)`、`modal(inner, opts)`、`picker(opts)`（文件 / 文件夹 / 开始菜单）
- `esc()`、`enc`、`fmtClock/fmtPrecise/fmtSize/parseTime/baseName/pathName`
- `App`（`ui / env / paths / chains / jobs / video ...`）、`MOOD_EMOJI`、`VIEWS`
- `startJob(type, params, title)`、`openPath`、`revealPath`、`cancelJob`
- `DkHost.ready(fn)`：等 `/api/state` 读完再执行 `fn`，同时每 1.5s 把主程序的主题色 / 字色同步到 iframe 里，并给 `<html>` 加 `dk-embedded` 类
- `DkHost.loadState()`：单独等状态加载完

`helpers.js`：`PALETTE`、`cssVar`、`hexA`、`roundRect`、`clipText`、`exportCanvas`。

> 不在这个仓库里的第三方插件可以不用 `shared/`，直接写自己的 HTML + JS；只要用 `/api/...` 和 `/api/plugin/<id>/...` 就行。

### 2.2 页面里怎么和主程序配合

- 读页面数据：`api("/api/state")`、`api("/api/calendar?year=2026&month=12")`、`api("/api/tiers")`、`api("/api/projects?kind=flow")` 等。
- 写数据：`api("/api/calendar/day", {method:"POST", body:{date, note, diary, mood}})`、`api("/api/tiers", {method:"POST", body:{tiers}})`、`api("/api/projects", {method:"POST", body:{kind, name, data, summary}})`。
- 调视频：`startJob("volume", {input, gainDb, mode, format, outDir}, "...")`，进度用 `api("/api/jobs")` 查。
- 打开文件 / 文件夹：`/api/open`、`/api/reveal`。
- 路径里的中文、空格要 `encodeURIComponent`。

**主题**：主程序把主题写在 `<html>` 的 `data-theme` 和 CSS 变量 `--bg / --text / --accent / --panel-solid ...` 上。`DkHost.syncTheme()` 会跨 iframe 读 `window.parent.document.documentElement` 的样式（同源），所以插件页面自然跟随主题。独立打开 `ui.html` 时默认 `data-theme="midnight"`。

**注意**：插件 iframe 与主程序同源，`window.parent` 可访问；但不要改动主页面 DOM（只读样式即可），也不要跨站调用。

---

## 3. 后端 plugin.py

```python
# -*- coding: utf-8 -*-
"""插件后端示例。"""
import os


def register(api):
    api.route("GET", "/ping", ping)            # -> /api/plugin/<id>/ping
    api.route("POST", "/save", save)           # 参数 = 查询串 + JSON body


def ping(params):
    return {"ok": True, "pong": params.get("t", "")}


def save(params):
    body = params.get("body") or {}            # POST 时：查询参数 + JSON 字段都在 params，original body 在 params["body"]
    path = os.path.join(api.data_dir(), "notes.json")
    with open(path, "w", encoding="utf-8") as f:
        f.write(str(body.get("text", "")))
    api.log("saved", path)
    return {"ok": True, "file": path}
```

- `api.route(method, path, fn)`：注册路由，实际地址是 `/api/plugin/<id><path>`。`fn(params)` 收到一个 dict（GET 查询参数 / POST 的 JSON 字段，原始 JSON 在 `body`），**返回 dict**（返回列表等会被包成 `{"ok": True, "result": ...}`；返回 `None` 变成 `{}`）。
- `api.data_dir()`：插件自己的可写目录 `data/plugins/<id>/data/`，首次调用时创建；升级 / 重装不会删它。
- `api.plugin_dir()`：插件目录。
- `api.log(...)`：打到 DailyKit 控制台（`[插件:<id>] ...`）。
- 后端只在启动 / 安装 / 启用 / 重新加载时导入；改完 `plugin.py` 要去「插件」页点「重新加载」或重启程序。

### 3.1 后端接口错误约定

- 路由不存在 → 404；插件未启用 → 403；执行抛出异常 → 500，前端收到 `{"error": "插件执行出错：<异常>"}`。
- 前端 `api()` 遇到非 2xx 会抛 `Error(json.error)`，页面里 `try/catch` 后用 `toast(e.message, "err")` 显示。

---

## 4. 安装 / 卸载 / 升级

- 安装：`POST /api/plugins/install`，请求体是 zip 原始字节，头 `Content-Type: application/zip`、`X-Filename: <urlencoded 文件名>`。限制：zip ≤ 50 MB、解压 ≤ 120 MB、≤ 2000 个文件。
- zip 结构：根目录有 `plugin.json`，或只有一个顶层文件夹且它下面有 `plugin.json`。
- 升级：同 id 会替换旧目录，旧目录里的 `data/` 会自动搬到新版本（新包自带 `data/` 时以新包为准）。
- 卸载：`POST /api/plugins/remove {id}`，只删 `data/plugins/<id>/`。
- 启用 / 停用：`POST /api/plugins/enable {id, on}`；停用后后端路由失效，页面 404。
- 重新加载：`POST /api/plugins/reload`，返回 `{loaded, errors}`。
- 插件列表：`GET /api/plugins` → `{plugins:[{id,name,version,enabled,hasMain,hasUi,nav,broken,error,dir}], dir}`。

---

## 5. 界面约定（写页面时照着抄最省事）

样式在 `shared/style.css`、`panels.css`，常用类：

- 布局：`.settings-grid`（自适应卡片网格）、`.card`、`.card.flat`、`.row`、`.row.wrap`、`.spacer`、`.field`
- 标题：`.card-title`（`<span class="sub">` 是右侧小字）
- 按钮：`.btn`、`.btn.primary`、`.btn.sm`、`.btn.ghost`、`.btn.danger`、`.btn.icon`
- 输入：`input[type=text/number]`、`select`、`textarea`、`input[type=range]`、`input[type=color]`、`.switch`（`.on` 为开）
- 其他：`.seg`（分段切换，按钮加 `.on`）、`.chip`、`.hint`、`.banner`（红色提示）、`.empty`
- 表格：`.kbd-table`
- 弹窗：`.modal-back > .modal > .modal-head/.modal-body/.modal-foot`
- 通知：`.toasts > .toast.ok / .toast.err`
- 主题变量：`--bg --panel --panel-solid --panel-hi --border --text --dim --faint --accent --accent2 --ok --warn --danger --radius --mono --ease`

页面根用 `<div id="view"></div>`，主内容渲染在它里面；每次重绘 `renderXxx(box)` 接受一个容器参数，别写死 `#view`。

---

## 6. 积木插件（可选）

不想写 JS 的话，DailyKit 的「积木」页可以点「🧩 插件」生成一个只有积木的插件：
它会写入 `plugin.json`（带 `"blocks": "blocks.xml"`）、`ui.html`、`ui.json`、`main.json`、`blocks.xml`。
这种插件的清单由积木页维护，手写时一般只需要普通插件格式。

---

## 7. 打包与分发

本仓库用 `scripts/build_plugins.py`：

1. 读取本机 `%LOCALAPPDATA%\DailyKit\web\` 下的 JS / CSS；
2. 生成各 `plugins/<id>/app.js`、`plugin.json`、`ui.html`；
3. 把 `shared/` 里的样式 / 垫片一起压进 `dist/<id>.zip`（zip 内 `shared/...` 对应运行时的 `/plugin/<id>/shared/...`）；
4. `dist/` 里的每个 zip 直接拖进 DailyKit 的「插件」页安装。

自己写的新插件可以手动压 zip：根目录放 `plugin.json` + `ui.html`（+ 需要的话 `plugin.py`），并把自己用到的 `shared/*.css|js` 放进 `shared/`。

---

## 8. 调试清单

- 页面白屏 / 空白：按 F12 看 Console；多半是脚本路径写错（`/plugin/<id>/...` 要匹配真实文件名）。
- 弹窗 / 文件选择器不出现：页面里有没有 `<div id="modalRoot"></div>` 和 `<div class="toasts" id="toasts"></div>`。
- 主题对不上：`dhtml data-theme` 是否被设置；独立打开时用默认深色。
- `/api/plugin/<id>/...` 404：`plugin.py` 的 `register(api)` 里有没有 `api.route(...)`，路径前后斜杠；改完是否「重新加载」。
- 403 插件未启用：列表里开关是否打开；`plugins.py` 的 `load()` 报错信息在列表的 `error` 字段和插件页红字里。
- 页面里 `App.env` 是空的：`DkHost.ready()` 之前不要用 `App`。
- 生成器改了以后：`python scripts/build_plugins.py`，它覆盖 `plugins/*/app.js`、`plugin.json`、`ui.html` 和 `dist/*.zip`；手改 `app.js` 的话要同步改生成器，否则下次重新生成会被覆盖。

---

## 9. 来源说明

- 日常工坊 DailyKit 初版来源：**skure**。
- 本仓库的插件来自 DailyKit 自带功能（前端逻辑沿用原实现，仅做独立页面包装与资源路径调整）。
- 第三方组件：Blockly 13.5.0（Apache-2.0），见 `plugins/dailykit-blocks/vendor/blockly/LICENSE`。
