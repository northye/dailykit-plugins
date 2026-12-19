# -*- coding: utf-8 -*-
"""从本机已安装的 DailyKit（日常工坊 v1.0.0）源码重新生成全部插件。

用法：
    python scripts/build_plugins.py
    python scripts/build_plugins.py --dailykit "C:\\Users\\xxx\\AppData\\Local\\DailyKit"

脚本只读取 DailyKit 的 web/ 与共享 CSS，写入 plugins/**、shared/** 与 dist/*.zip，
不会修改 DailyKit 本体，也不会改动你的个人数据（data/）。
"""
import argparse
import json
import os
import re
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLUGINS = os.path.join(ROOT, "plugins")
SHARED = os.path.join(ROOT, "shared")
DIST = os.path.join(ROOT, "dist")

DEFAULT_DAILY = os.environ.get("DAILYKIT_DIR") or os.path.join(
    os.environ.get("LOCALAPPDATA", ""), "DailyKit")

AUTHOR = "skure (初版来源) · northye 整理为插件"
HEAD = """<!DOCTYPE html>
<html lang="zh-CN" data-theme="midnight">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
{links}
</head>
<body>
<div id="view"></div>
<div class="toasts" id="toasts"></div>
<div id="modalRoot"></div>
{scripts}
</body>
</html>
"""


def wtext(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def read_lines(web, name):
    with open(os.path.join(web, name), "r", encoding="utf-8") as f:
        return f.read().splitlines()


def write_meta(pid, name, icon, desc, css, js, extra_js=None):
    d = os.path.join(PLUGINS, pid)
    links = "\n".join('<link rel="stylesheet" href="/plugin/%s/shared/%s">' % (pid, c)
                      for c in css + ["plugin.css"])
    scripts = "\n".join('<script src="/plugin/%s/shared/%s"></script>' % (pid, s) for s in js)
    scripts += "\n" + "\n".join('<script src="/plugin/%s/%s"></script>' % (pid, a)
                                for a in (extra_js or ["app.js"]))
    wtext(os.path.join(d, "ui.html"), HEAD.format(title=name, links=links, scripts=scripts))
    man = {
        "id": pid, "name": name, "version": "1.0.0", "description": desc,
        "author": AUTHOR, "icon": icon, "ui": "ui.html", "nav": True,
    }
    wtext(os.path.join(d, "plugin.json"), json.dumps(man, ensure_ascii=False, indent=2) + "\n")


def write_app(pid, text):
    wtext(os.path.join(PLUGINS, pid, "app.js"), text)


# ---------------------------------------------------------------- 生成各插件
def build_lucky(web):
    lucky = "\n".join(read_lines(web, "lucky.js"))
    write_app("dailykit-lucky", "/* 来自 DailyKit web/lucky.js —— 随机抽奖（按权重，转盘 / 直接生成） */\n" + lucky + r"""

/* ---- 插件入口 ---- */
DkHost.ready(() => {
  const view = $("#view");
  view.innerHTML = '<div class="settings-grid"><div id="lucky"></div></div>';
  $("#lucky").innerHTML = luckyCardHTML();
  luckyBind();
});
""")
    write_meta("dailykit-lucky", "随机抽奖", "🎲",
               "转盘 / 直接生成两种模式，支持「选项|权重」加权抽奖，结果留在本机。",
               ["style.css", "panels.css"], ["dk.js"])


def build_calculator(web):
    calc = "\n".join(read_lines(web, "calc.js"))
    calc = re.sub(r'  if \(CALC\.tab === "calc"\) paintCalculator\(panel\);\n  else if \(CALC\.tab === "flow"\) window\.renderFlow\(panel\);\n  else paintGraph\(panel\);',
                  '  if (CALC.tab === "calc") paintCalculator(panel);\n  else paintGraph(panel);', calc)
    calc = re.sub(r"\n\s*'<button data-tab=\"flow\"[^\n]*\n", "\n", calc)
    mathx = "\n".join(read_lines(web, "mathx.js"))
    write_app("dailykit-calculator",
              "/* 来自 DailyKit web/calc.js + web/mathx.js —— 真分数计算器 / 解方程 / 函数图像 */\n"
              + calc + "\n\n/* ===== mathx.js 数学引擎 ===== */\n" + mathx + r"""

DkHost.ready(() => { renderCalc($("#view")); });
""")
    write_meta("dailykit-calculator", "计算器与函数图像", "🧮",
               "真分数排版、三角函数、导数、解方程、联立方程、不等式；多函数曲线同图画图并导出 PNG。",
               ["style.css", "calc.css", "panels.css"], ["dk.js", "helpers.js"])


def build_flow(web):
    flow = "\n".join(read_lines(web, "flow.js"))
    flow = flow.replace('if (typeof App === "undefined" || App.view !== "calc" || CALC.tab !== "flow") return;', "")
    flow = flow.replace('renderFlow($("#calcPanel"));', 'renderFlow($("#view"));')
    write_app("dailykit-flow", "/* 来自 DailyKit web/flow.js —— 流程 / 规则引擎（节点式） */\n" + flow + r"""

DkHost.ready(() => { renderFlow($("#view")); });
""")
    # 流程的「数值表达式」用到 MathX，单独带一份
    shutil.copyfile(os.path.join(web, "mathx.js"), os.path.join(PLUGINS, "dailykit-flow", "mathx.js"))
    write_meta("dailykit-flow", "流程规则引擎", "🧩",
               "节点式规则引擎：输入 → 判断 / 映射表 / 计算 / 随机 → 输出；支持拖拽连线、撤销重做、保存工程。",
               ["style.css", "flow.css", "panels.css", "extra.css"],
               ["dk.js", "helpers.js", "libpick.js"], ["mathx.js", "app.js"])


def build_notes(web):
    notes_txt = "\n".join(read_lines(web, "notes.js"))
    notes_txt = notes_txt.replace('renderPaint($("#view"));', "paintRepaint();")
    write_app("dailykit-notes", "/* 来自 DailyKit web/notes.js —— 富文本便签 / 插图 / 画笔 / 导出 PNG */\n" + notes_txt + r"""

function paintRepaint() { const v = $("#view"); if (v) renderNotes(v); }
DkHost.ready(() => { renderNotes($("#view")); });
""")
    write_meta("dailykit-notes", "便签", "📝",
               "富文本便签：加粗斜体下划线、颜色字号、插图、画笔圈画、导出 PNG、多张便签和分组。",
               ["style.css", "notes.css", "extra.css"], ["dk.js", "helpers.js"])


def build_paint(web):
    paint_txt = "\n".join(read_lines(web, "painter.js"))
    paint_txt = paint_txt.replace('renderPaint($("#view"));', "paintRepaint();")
    paint_txt = paint_txt.replace('if (!window.__paintFromParam) paintRestoreLast(true);', "paintRestoreLast(true);")
    write_app("dailykit-paint", "/* 来自 DailyKit web/painter.js —— 图片编辑器：画笔 / 形状 / 抠图 / 贴图 / 撤销 */\n" + paint_txt + r"""

function paintRepaint() { const v = $("#view"); if (v) renderPaint(v); }
DkHost.ready(() => { renderPaint($("#view")); });
""")
    write_meta("dailykit-paint", "图片编辑器", "🖼",
               "画笔、橡皮、方框、圆圈、箭头、直线、抠图去背景、贴图合成，导出透明 PNG，自动保存。",
               ["style.css", "paint.css", "panels.css"], ["dk.js", "helpers.js", "libpick.js"])


def build_calendar(web):
    v2 = read_lines(web, "views2.js")
    cal = "\n".join(v2[:357])  # 第 1–357 行：日历 + 每年固定日期
    write_app("dailykit-calendar",
              "/* 来自 DailyKit web/views2.js 的日历部分 —— 农历 / 节气 / 节日 / 日记 / 每年固定日期 */\n"
              + cal + r"""

/* ---- 插件入口 ---- */
DkHost.ready(() => { renderCalendar($("#view")); });
""")
    write_meta("dailykit-calendar", "农历日历", "📅",
               "农历阳历双历、节气与节日、日记计划、每日心情、每年固定日期（阳历/农历）。",
               ["style.css", "extra.css", "panels.css"], ["dk.js"])


def build_data(web):
    v2 = read_lines(web, "views2.js")
    data_js = "\n".join(read_lines(web, "data.js"))
    tiers = "\n".join(v2[358:])  # 第 359 行起：分级表
    write_app("dailykit-data",
              "/* 来自 DailyKit web/data.js + web/views2.js 分级表部分 —— 分级表 / 统计图（柱 / 折 / 组合 / 饼 / 雷达） */\n"
              + tiers + "\n\n/* ===== data.js 统计图 ===== */\n" + data_js + r"""

DkHost.ready(async () => {
  DATA_V.tab = "tiers";
  TIERS.data = await api("/api/tiers");
  await renderData($("#view"));
});
""")
    write_meta("dailykit-data", "分级表与统计图", "📊",
               "分级表（待分类暂存区、拖拽归类、横版图片导出）+ 柱状/折线/组合/饼/雷达统计图。",
               ["style.css", "extra.css", "panels.css"], ["dk.js", "libpick.js"])


AUTOCLICK_APP = r"""/* 来自 DailyKit web/personal.js 的鼠标连点器部分；界面整理成独立页面 */
const AUTO = { timer: null };

function renderAutoClicker(box) {
  box.innerHTML =
    '<div class="settings-grid">' +
      '<div class="card"><h4 class="card-title">🖱 鼠标连点器<span class="sub">在光标位置连点</span></h4>' +
        '<div class="row" style="gap:16px;align-items:flex-end;margin-bottom:14px">' +
          '<div class="field" style="margin:0;flex:1"><label>间隔（毫秒）</label><input type="number" id="acInterval" value="80" min="10" step="10"></div>' +
          '<div class="field" style="margin:0;width:120px"><label>按钮</label><select id="acButton"><option value="left">左键</option><option value="right">右键</option><option value="middle">中键</option></select></div>' +
          '<div class="field" style="margin:0;width:110px"><label>次数（0=无限）</label><input type="number" id="acCount" value="0" min="0"></div>' +
        '</div>' +
        '<div class="row"><div class="auto-big" id="acCount2">0</div><div class="spacer"></div>' +
          '<button class="btn primary" id="acStart">开始连点</button>' +
          '<button class="btn danger" id="acStop">停止</button></div>' +
        '<div class="hint" style="margin-top:12px"><span class="pulse" id="acPulse"></span><span id="acStatus">空闲中</span></div>' +
        '<div class="setting-line" style="margin-top:12px"><div class="lbl">停止快捷键<small>全局生效：连点过程中按一下就停</small></div>' +
          '<select id="acKey" style="width:96px">' +
            ["F6", "F7", "F8", "F9", "F10", "F11", "F12"].map((k) => '<option value="' + k + '">' + k + "</option>").join("") +
          '</select></div>' +
        '<div class="hint" id="acHotkeyHint" style="margin-top:8px">开始后 3 秒内把鼠标移动到目标位置；按快捷键或「停止」结束。</div>' +
      '</div>' +
    '</div>';

  const keySel = $("#acKey");
  if (keySel) keySel.onchange = async () => {
    try {
      const r = await api("/api/autoclick", { method: "POST", body: { action: "hotkey", key: keySel.value } });
      const h = $("#acHotkeyHint");
      if (h) h.textContent = r.ok ? ("已启用：" + keySel.value + " 随时停止连点（全局）") : (keySel.value + " 被其他程序占用了，换一个试试");
      toast(r.ok ? "快捷键改为 " + keySel.value : "注册失败，换个键试试", r.ok ? "ok" : "err");
    } catch (e) { toast(e.message, "err"); }
  };
  $("#acStart").onclick = async () => {
    const interval = parseInt($("#acInterval").value, 10) || 80;
    const count = parseInt($("#acCount").value, 10) || 0;
    const button = $("#acButton").value;
    toast("3 秒后开始连点，请把鼠标移到目标位置", "");
    await new Promise((r) => setTimeout(r, 3000));
    try {
      const r = await api("/api/autoclick", { method: "POST", body: { action: "start", interval, button, count } });
      if (!r.ok) return toast(r.error || "启动失败", "err");
      autoPoll();
    } catch (e) { toast("启动失败: " + e.message, "err"); }
  };
  $("#acStop").onclick = async () => {
    try { await api("/api/autoclick", { method: "POST", body: { action: "stop" } }); } catch (e) {}
    autoPoll();
  };
  autoPoll();
}

function autoPoll() {
  if (AUTO.timer) clearInterval(AUTO.timer);
  const tick = async () => {
    const el = $("#acStatus");
    if (!el) { clearInterval(AUTO.timer); AUTO.timer = null; return; }
    try {
      const s = await api("/api/autoclick");
      el.textContent = s.running ? "连点中 · 已点 " + s.done + " 次" + (s.elapsed ? " · " + s.elapsed + "s" : "") : "空闲中 · 共点过 " + (s.done || 0) + " 次";
      const p = $("#acPulse");
      if (p) p.classList.toggle("on", !!s.running);
      const n = $("#acCount2");
      if (n) n.textContent = s.done || 0;
      const hk = s.hotkey;
      const sel = $("#acKey");
      const hint = $("#acHotkeyHint");
      if (hk && sel && !sel.dataset.init) {
        sel.dataset.init = "1";
        sel.value = hk.key || "F8";
        if (hint) hint.textContent = (hk.ok ? "已启用：" + hk.key : hk.key + " 注册失败（被占用）") + " 随时停止连点（全局）";
      }
      if (!s.running && AUTO.timer) { clearInterval(AUTO.timer); AUTO.timer = null; }
    } catch (e) { clearInterval(AUTO.timer); AUTO.timer = null; }
  };
  tick();
  AUTO.timer = setInterval(tick, 600);
}

DkHost.ready(() => { renderAutoClicker($("#view")); });
"""


def build_autoclicker(web):
    write_app("dailykit-autoclicker", AUTOCLICK_APP)
    write_meta("dailykit-autoclicker", "鼠标连点器", "🖱",
               "在光标位置按自定义间隔/按键/次数连点，支持全局停止热键（F6–F12，默认 F8）。",
               ["style.css", "panels.css"], ["dk.js"])


def build_launch_chain(web):
    app = read_lines(web, "app.js")
    chain = "\n".join(app[906:1045])  # 第 907–1045 行：启动链
    write_app("dailykit-launch-chain", "/* 来自 DailyKit web/app.js 的启动链部分 */\n" + chain + r"""

DkHost.ready(() => { renderChains($("#view")); });
""")
    write_meta("dailykit-launch-chain", "启动链", "🚀",
               "按顺序启动程序 / 打开文件夹 / 网址 / 命令，每步可设等待秒数；支持从开始菜单添加。",
               ["style.css"], ["dk.js"])


def build_shortcuts(web):
    personal = read_lines(web, "personal.js")
    keys = "\n".join(personal[272:314])  # 快捷键表 + 键盘模式守卫
    keys += r"""

DkHost.ready(() => {
  const v = $("#view");
  v.innerHTML = '<div class="card"><h4 class="card-title">⌨ 快捷键</h4>' +
    '<div class="hint">按 <kbd>?</kbd> 打开这张表；点下面的按钮也可以。</div>' +
    '<button class="btn sm" style="margin-top:12px" id="shortcutsOpen">查看快捷键表</button>' +
    '<table class="kbd-table" style="margin-top:16px">' +
      SHORTCUTS.map((s) => "<tr><td><kbd>" + s[0] + "</kbd></td><td>" + s[1] + "</td></tr>").join("") +
    "</table></div>";
  $("#shortcutsOpen").onclick = openShortcuts;
});
"""
    write_app("dailykit-shortcuts", "/* 来自 DailyKit web/personal.js 的快捷键表部分 */\n" + keys)
    write_meta("dailykit-shortcuts", "快捷键表", "⌨",
               "查看 DailyKit 的快捷键清单，支持按 ? 快速打开。",
               ["style.css", "panels.css"], ["dk.js"])


def build_blocks(web):
    blk = "\n".join(read_lines(web, "blocks.js"))
    blk = blk.replace('/web/vendor/blockly/blockly.min.js', '/plugin/dailykit-blocks/vendor/blockly/blockly.min.js')
    blk = blk.replace('/web/vendor/blockly/msg/zh-hans.js', '/plugin/dailykit-blocks/vendor/blockly/msg/zh-hans.js')
    blk = blk.replace('media: "/web/vendor/blockly/media/"', 'media: "/plugin/dailykit-blocks/vendor/blockly/media/"')
    blk = blk.replace('if (App.view === "blocks") renderBlocksView($("#view"));',
                      'if (window.__dkBlocksActive) renderBlocksView($("#view"));')
    caps = "\n".join(read_lines(web, "blockcaps.js"))
    worker = "\n".join(read_lines(web, "blockworker.js"))
    write_app("dailykit-blocks",
              "/* 来自 DailyKit web/blocks.js + blockcaps.js + blockworker.js —— 积木编程（Google Blockly） */\n"
              + blk + "\n\n/* ===== blockcaps.js 能力目录驱动积木 ===== */\n" + caps +
              "\n\n/* ===== blockworker.js 沙箱外壳 ===== */\n" + worker + r"""

/* ---- 插件入口 ---- */
window.__dkBlocksActive = true;
DkHost.ready(() => { renderBlocksView($("#view")); });
""")
    src_vendor = os.path.join(web, "vendor", "blockly")
    dst_vendor = os.path.join(PLUGINS, "dailykit-blocks", "vendor", "blockly")
    if os.path.isdir(dst_vendor):
        shutil.rmtree(dst_vendor)
    shutil.copytree(src_vendor, dst_vendor)
    write_meta("dailykit-blocks", "积木编程", "🧩",
               "拖积木拼流程（判断/循环/变量/函数/数学/文本/电脑/应用），在本地沙箱运行，支持事件触发和积木插件。",
               ["style.css", "panels.css"], ["dk.js", "libpick.js"])


def build_video(web):
    app = read_lines(web, "app.js")
    jobs = "\n".join(app[473:562])     # 第 474–562 行：pollJobs / renderJobs / openJobs / revealPath / openPath / cancelJob
    video = "\n".join(app[564:906])    # 第 565–906 行：VID / renderVideo / 音量 / 剪切 / 插入
    timeline = "\n".join(read_lines(web, "timeline.js"))
    write_app("dailykit-video",
              "/* 来自 DailyKit web/app.js（任务队列 + 视频工坊）与 web/timeline.js —— 依赖主程序已安装的 ffmpeg 后端接口 */\n"
              + jobs + "\n\n/* ---------------- 视频视图 ---------------- */\n" + video +
              "\n\n/* ---------------- 时间轴 ---------------- */\n" + timeline + r"""

/* 导出当前帧（每日工坊原版页面里这个按钮没绑事件，这里补上） */
document.addEventListener("click", (e) => {
  if (e.target && e.target.id === "btnSnap" && App.video) {
    startJob("frame", { input: App.video.path, time: currentTime(), outDir: App.forms.volume.outDir || App.env.outDir }, "导出当前帧");
  }
});

DkHost.ready(() => {
  App.forms.volume.outDir = App.paths.outDir || App.env.outDir || "";
  App.forms.split.outDir = App.forms.volume.outDir;
  App.forms.insert.outDir = App.forms.volume.outDir;
  renderVideo($("#view"));
});
""")
    write_meta("dailykit-video", "视频工坊", "🎬",
               "整体音量、剪成两段、插入视频、导出当前帧；时间轴可拼视频、加字幕、配乐、导出成片（需主程序 ffmpeg）。",
               ["style.css", "panels.css"], ["dk.js", "helpers.js"])


# ---------------------------------------------------------------- 共享文件 / 打包
def build_shared(web):
    for name in ("style.css", "extra.css", "panels.css", "calc.css", "flow.css", "notes.css", "paint.css"):
        shutil.copyfile(os.path.join(web, name), os.path.join(SHARED, name))
    # libpick.js 从 notes.js 抽出（通用保存库：多选 / 删除 / 分组）
    lines = read_lines(web, "notes.js")
    start = next(i for i, l in enumerate(lines) if l.startswith("/* ================== 通用「保存库」"))
    wtext(os.path.join(SHARED, "libpick.js"),
          "/* 从 DailyKit web/notes.js 抽出的通用「保存库」选择器：多选 / 删除 / 分组。 */\n"
          + "\n".join(lines[start:]) + "\n")


def zip_plugins():
    os.makedirs(DIST, exist_ok=True)
    for old in os.listdir(DIST):
        if old.endswith(".zip"):
            os.remove(os.path.join(DIST, old))
    count = 0
    for pid in sorted(os.listdir(PLUGINS)):
        d = os.path.join(PLUGINS, pid)
        if not os.path.isdir(d) or not os.path.isfile(os.path.join(d, "plugin.json")):
            continue
        out = os.path.join(DIST, pid + ".zip")
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for base, dirs, files in os.walk(d):
                dirs[:] = [x for x in dirs if x != "__pycache__"]
                for fn in files:
                    if fn.endswith((".pyc", ".tmp")):
                        continue
                    full = os.path.join(base, fn)
                    rel = os.path.relpath(full, d).replace("\\", "/")
                    z.write(full, rel)
            # 共享文件放进插件包里的 shared/，安装后路径 /plugin/<id>/shared/... 才能取到
            for fn in sorted(os.listdir(SHARED)):
                full = os.path.join(SHARED, fn)
                if os.path.isfile(full):
                    z.write(full, "shared/" + fn)
        count += 1
        print("  zip", pid, "%.1f KB" % (os.path.getsize(out) / 1024.0))
    print("total %d plugin packages -> %s" % (count, DIST))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dailykit", default=DEFAULT_DAILY, help="DailyKit 安装目录（含 web/）")
    args = ap.parse_args()
    src = args.dailykit
    web = os.path.join(src, "web")
    if not os.path.isdir(web):
        raise SystemExit("找不到 %s，请用 --dailykit 指定已安装的 DailyKit 目录" % web)
    os.makedirs(PLUGINS, exist_ok=True)
    os.makedirs(SHARED, exist_ok=True)
    print("DailyKit:", src)
    build_shared(web)
    for fn in (build_lucky, build_calculator, build_flow, build_notes, build_paint,
               build_calendar, build_data, build_autoclicker, build_launch_chain,
               build_shortcuts, build_blocks, build_video):
        fn(web)
        print("  built", fn.__name__[6:])
    zip_plugins()


if __name__ == "__main__":
    main()
