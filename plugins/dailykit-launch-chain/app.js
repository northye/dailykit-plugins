/* 来自 DailyKit web/app.js 的启动链部分 */
/* ---------------- 启动链 ---------------- */
const STEP_TYPES = { app: "程序", folder: "文件夹", url: "网址", cmd: "命令" };

function renderChains(box) {
  box.innerHTML = '<div class="row wrap" style="margin-bottom:16px">' +
    '<button class="btn primary" id="newChain">＋ 新建启动链</button>' +
    '<button class="btn" id="addFromMenu">从开始菜单添加…</button>' +
    '<div class="spacer"></div><span class="hint">按顺序启动，每一步都可以设置等待时间</span></div>' +
    '<div class="chain-grid" id="chainGrid"></div>';

  $("#newChain").onclick = () => chainEditor(null);
  $("#addFromMenu").onclick = async () => {
    const p = await picker({ mode: "file", extraTab: "开始菜单", start: App.env.home, title: "选择要加入的程序" });
    if (!p) return;
    chainEditor({ id: "", name: pathName(p), icon: "🚀", steps: [{ type: "app", target: p, args: "", delay: 0 }] });
  };

  const grid = $("#chainGrid");
  if (!App.chains.length) {
    grid.innerHTML = '<div class="card"><div class="empty" style="padding:40px"><div style="font-size:2rem">🚀</div>' +
      "<div>还没有启动链</div><div class=\"hint\">比如：「开工」= 打开 VS Code → 等 3 秒 → 打开项目文件夹 → 打开浏览器后台。<br>点上面的按钮创建第一条。</div></div></div>";
    return;
  }
  grid.innerHTML = App.chains.map((c, i) =>
    '<div class="card chain-card">' +
      '<div class="chain-top"><div class="chain-icon">' + esc(c.icon || "🚀") + "</div>" +
      '<div style="flex:1;min-width:0"><div class="chain-name">' + esc(c.name) + '</div><div class="chain-sub">' + (c.steps || []).length + " 个步骤</div></div>" +
      '<button class="btn sm icon" data-run="' + i + '" title="运行">▶</button></div>' +
      '<div class="step-list">' + (c.steps || []).slice(0, 5).map((s) =>
        '<div class="step-line"><span class="t">' + (STEP_TYPES[s.type] || "程序") + '</span><span class="p" title="' + esc(s.target) + '">' + esc(baseName(s.target)) +
        (s.delay ? " · 等 " + s.delay + "s" : "") + "</span></div>").join("") +
        ((c.steps || []).length > 5 ? '<div class="step-line"><span class="p">…还有 ' + ((c.steps || []).length - 5) + " 步</span></div>" : "") +
      "</div>" +
      '<div class="row" style="gap:6px"><button class="btn primary sm" data-run2="' + i + '">▶ 运行</button>' +
      '<button class="btn sm" data-edit="' + i + '">编辑</button><div class="spacer"></div>' +
      '<button class="btn sm danger" data-del="' + i + '">删除</button></div>' +
    "</div>").join("");

  $$("[data-run],[data-run2]", grid).forEach((b) => b.onclick = () => runChain(parseInt(b.dataset.run ?? b.dataset.run2)));
  $$("[data-edit]", grid).forEach((b) => b.onclick = () => chainEditor(App.chains[parseInt(b.dataset.edit)]));
  $$("[data-del]", grid).forEach((b) => b.onclick = async () => {
    const i = parseInt(b.dataset.del);
    if (!confirm("删除启动链「" + App.chains[i].name + "」？")) return;
    App.chains.splice(i, 1);
    await saveChains();
    renderChains($("#view"));
  });
}

const baseName = (p) => String(p || "").split(/[\\/]/).pop() || String(p || "");
const pathName = (p) => baseName(p).replace(/\.(lnk|exe)$/i, "");

async function saveChains() {
  try { await api("/api/chains", { method: "POST", body: { chains: App.chains } }); }
  catch (e) { toast("保存失败: " + e.message, "err"); }
}

async function runChain(i) {
  const c = App.chains[i];
  if (!c) return;
  await startJob("chain", { chainId: c.id }, "运行「" + c.name + "」");
  toast("正在运行「" + c.name + "」", "ok");
}

function chainEditor(chain) {
  const editing = !!(chain && chain.id);
  const c = chain ? JSON.parse(JSON.stringify(chain)) : { id: "", name: "", icon: "🚀", steps: [{ type: "app", target: "", args: "", delay: 0 }] };
  if (!c.steps || !c.steps.length) c.steps = [{ type: "app", target: "", args: "", delay: 0 }];

  const m = modal('<div class="field"><label>名称</label><div class="row">' +
    '<input type="text" id="chIcon" value="' + esc(c.icon || "🚀") + '" style="width:64px;text-align:center;font-size:1.1rem">' +
    '<input type="text" id="chName" value="' + esc(c.name) + '" placeholder="例如：开工、回家、写作模式"></div></div>' +
    '<div class="field"><label>步骤</label><div id="steps"></div>' +
    '<button class="btn sm" id="addStep" style="margin-top:8px">＋ 添加一步</button></div>', {
    title: editing ? "编辑启动链" : "新建启动链",
    footer: '<button class="btn" data-cancel>取消</button><button class="btn primary" id="chSave">保存</button>',
  });

  function drawSteps() {
    const wrap = $("#steps", m.root);
    wrap.innerHTML = c.steps.map((s, i) =>
      '<div class="card flat" style="padding:12px;margin-bottom:9px" data-i="' + i + '">' +
        '<div class="row" style="gap:8px;margin-bottom:8px">' +
          '<select data-f="type" style="width:96px">' + Object.keys(STEP_TYPES).map((k) => '<option value="' + k + '"' + (s.type === k ? " selected" : "") + ">" + STEP_TYPES[k] + "</option>").join("") + "</select>" +
          '<input type="text" data-f="target" value="' + esc(s.target) + '" placeholder="' + (s.type === "url" ? "https://…" : s.type === "cmd" ? "命令行" : "选择文件/文件夹") + '" style="flex:1;min-width:0;font-size:.76rem">' +
          (s.type === "app" || s.type === "folder" ? '<button class="btn sm" data-pick="' + i + '">选择</button>' : "") +
          '<button class="btn sm icon danger" data-rm="' + i + '">×</button>' +
        "</div>" +
        '<div class="row" style="gap:8px">' +
          '<span class="hint" style="flex:none">等待</span>' +
          '<input type="number" data-f="delay" value="' + (s.delay || 0) + '" min="0" step="0.5" style="width:82px">' +
          '<span class="hint">秒后执行这一步</span><div class="spacer"></div>' +
          '<button class="btn sm ghost" data-up="' + i + '">↑</button><button class="btn sm ghost" data-down="' + i + '">↓</button>' +
        "</div>" +
      "</div>").join("");
    $$("[data-f]", wrap).forEach((inp) => {
      inp.onchange = () => {
        const i = parseInt(inp.closest("[data-i]").dataset.i);
        const k = inp.dataset.f;
        c.steps[i][k] = k === "delay" ? parseFloat(inp.value) || 0 : inp.value;
        if (k === "type") drawSteps();
      };
    });
    $$("[data-rm]", wrap).forEach((b) => b.onclick = () => { c.steps.splice(parseInt(b.dataset.rm), 1); drawSteps(); });
    $$("[data-up]", wrap).forEach((b) => b.onclick = () => {
      const i = parseInt(b.dataset.up); if (i > 0) { const t = c.steps[i]; c.steps[i] = c.steps[i - 1]; c.steps[i - 1] = t; drawSteps(); }
    });
    $$("[data-down]", wrap).forEach((b) => b.onclick = () => {
      const i = parseInt(b.dataset.down); if (i < c.steps.length - 1) { const t = c.steps[i]; c.steps[i] = c.steps[i + 1]; c.steps[i + 1] = t; drawSteps(); }
    });
    $$("[data-pick]", wrap).forEach((b) => b.onclick = async () => {
      const i = parseInt(b.dataset.pick);
      const isDir = c.steps[i].type === "folder";
      const p = await picker({ mode: isDir ? "dir" : "file", start: App.env.home, title: isDir ? "选择文件夹" : "选择程序" });
      if (p) { c.steps[i].target = p; drawSteps(); }
    });
  }
  drawSteps();

  $("#addStep", m.root).onclick = () => { c.steps.push({ type: "app", target: "", args: "", delay: 1 }); drawSteps(); };
  $("[data-cancel]", m.root).onclick = m.close;
  $("#chSave", m.root).onclick = async () => {
    c.name = $("#chName", m.root).value.trim() || "未命名";
    c.icon = $("#chIcon", m.root).value.trim() || "🚀";
    c.steps = c.steps.filter((s) => (s.target || "").trim());
    if (!c.steps.length) return toast("至少要有一个有效步骤", "err");
    if (editing) {
      const idx = App.chains.findIndex((x) => x.id === c.id);
      if (idx >= 0) App.chains[idx] = c;
    } else {
      c.id = "c" + Date.now().toString(36);
      App.chains.push(c);
    }
    await saveChains();
    m.close();
    renderChains($("#view"));
    toast("已保存", "ok");
  };
}

DkHost.ready(() => { renderChains($("#view")); });
