/* 来自 DailyKit web/personal.js 的鼠标连点器部分；界面整理成独立页面 */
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
