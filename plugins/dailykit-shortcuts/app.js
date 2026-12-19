/* 来自 DailyKit web/personal.js 的快捷键表部分 */
const SHORTCUTS = [
  ["Ctrl + 1 … 7", "切换到对应页面"],
  ["?", "打开 / 关闭这张快捷键表"],
  ["空格", "视频播放 / 暂停（视频工坊）"],
  ["M", "把当前播放位置设为切点"],
  ["Ctrl + S", "保存当前字幕工程 / 便签"],
  ["Esc", "关闭弹窗 / 收起面板"],
  ["F5", "刷新界面"],
];

function openShortcuts() {
  const rows = SHORTCUTS.map((s) => "<tr><td><kbd>" + s[0] + "</kbd></td><td>" + s[1] + "</td></tr>").join("");
  modal('<table class="kbd-table">' + rows + "</table>" +
    '<div class="hint" style="margin-top:14px">「全键盘模式」打开后，界面元素可以用 Tab 聚焦、回车触发，配色高亮更明显。</div>',
    { title: "快捷键" });
}

function applyKeyboard() {
  document.documentElement.classList.toggle("kbd-mode", !!App.ui.keyboard);
}

function initGlobalShortcuts() {
  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (e.key === "?" && !typing) { e.preventDefault(); openShortcuts(); return; }
    if (e.ctrlKey && e.key >= "1" && e.key <= "7" && !typing) {
      const idx = parseInt(e.key, 10) - 1;
      const vis = VIEWS.filter((v) => !v.hidden);
      if (vis[idx]) { e.preventDefault(); go(vis[idx].id); }
    }
    if (App.view === "paint" && !typing && e.ctrlKey) {
      const k = (e.key || "").toLowerCase();
      if (k === "z") { e.preventDefault(); e.shiftKey ? paintRedo() : paintUndo(); }
      if (k === "y") { e.preventDefault(); paintRedo(); }
    }
  });
  document.addEventListener("mousedown", (e) => {
    if (e.button === 0) fxSpawn(e.clientX, e.clientY);
  });
}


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
