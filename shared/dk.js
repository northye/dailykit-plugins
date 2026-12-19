/* DailyKit 插件公共垫片：把主程序里的 $ / api / toast / modal / picker / App 等工具带进插件页面。
 * 插件 iframe 与主程序同源，因此这些函数直接调用 DailyKit 的本地接口，主题也会跟随主程序。 */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const enc = encodeURIComponent;

const App = {
  ui: {}, env: {}, paths: {}, chains: [], notes: "",
  jobs: [], video: null, tool: "volume", view: "",
  forms: {
    volume: { gainDb: -6, mode: "gain", format: "auto", outDir: "" },
    split: { cut: 0, mode: "fast", format: "auto", outDir: "" },
    insert: { insert: null, insertInfo: null, at: 0, outDir: "" },
  },
  _jobsJson: "",
};

async function api(path, opt = {}) {
  const o = { method: opt.method || "GET", headers: {} };
  if (opt.body !== undefined) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(opt.body); }
  const r = await fetch(path, o);
  const t = await r.text();
  let d = {};
  try { d = t ? JSON.parse(t) : {}; } catch (e) { throw new Error("服务返回异常: " + t.slice(0, 160)); }
  if (!r.ok) throw new Error(d.error || ("请求失败 " + r.status));
  return d;
}

function toast(msg, type = "") {
  const box = $("#toasts");
  if (!box) { console.log("[toast]", msg); return; }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = "0"; t.style.transform = "translateY(8px)"; t.style.transition = "all .3s"; }, 2600);
  setTimeout(() => t.remove(), 3000);
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const fmtClock = (s) => {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), sec = Math.floor(s % 60), h = Math.floor(m / 60);
  return h ? h + ":" + String(m % 60).padStart(2, "0") + ":" + String(sec).padStart(2, "0") : m + ":" + String(sec).padStart(2, "0");
};
const fmtPrecise = (s) => {
  s = Math.max(0, s || 0);
  return fmtClock(s) + "." + Math.floor((s % 1) * 10);
};
const fmtSize = (b) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = Math.floor(Math.log(b) / Math.log(1024));
  i = Math.max(0, Math.min(u.length - 1, i));
  return (b / Math.pow(1024, i)).toFixed(i > 1 ? 1 : 0) + " " + u[i];
};
function parseTime(str) {
  str = String(str || "").trim();
  if (!str) return 0;
  if (/^\d+(\.\d+)?$/.test(str)) return parseFloat(str);
  const p = str.split(":").map((x) => parseFloat(x) || 0);
  return p.reduce((a, b) => a * 60 + b, 0);
}
const baseName = (p) => String(p || "").split(/[\\/]/).pop() || String(p || "");
const pathName = (p) => baseName(p).replace(/\.(lnk|exe)$/i, "");

function modal(inner, opts = {}) {
  const back = document.createElement("div");
  back.className = "modal-back";
  back.innerHTML = '<div class="modal ' + (opts.wide ? "wide" : "") + '">' +
    '<div class="modal-head"><h3>' + esc(opts.title || "") + '</h3><button class="btn sm ghost" data-x>关闭</button></div>' +
    '<div class="modal-body">' + inner + '</div>' +
    (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "") + "</div>";
  const root = $("#modalRoot") || document.body;
  root.appendChild(back);
  const close = () => back.remove();
  back.addEventListener("click", (e) => { if (e.target === back) close(); });
  back.querySelector("[data-x]").onclick = close;
  return { root: back, close };
}

function picker(opts = {}) {
  return new Promise((resolve) => {
    const mode = opts.mode || "file";
    const filter = opts.filter || "all";
    let cur = opts.start || (App.env && App.env.home) || "";
    let resolved = false;

    const back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = '<div class="modal wide"><div class="modal-head"><h3>' + esc(opts.title || (mode === "dir" ? "选择文件夹" : "选择文件")) +
      '</h3><button class="btn sm ghost" data-x>关闭</button></div><div class="modal-body">' +
      '<div class="drive-row" id="drives"></div>' +
      '<div class="picker-bar"><button class="btn sm" id="pkUp">↑ 上一级</button>' +
      '<div class="picker-path" id="pkPath">…</div>' +
      (opts.extraTab ? '<button class="btn sm" id="pkApps">' + esc(opts.extraTab) + '</button>' : "") +
      (mode === "dir" ? '<button class="btn sm primary" id="pkChoose">选择此文件夹</button>' : "") +
      '</div><div class="picker-list" id="pkList"><div class="empty">加载中…</div></div></div></div>';
    ($("#modalRoot") || document.body).appendChild(back);

    const done = (p) => { resolved = true; back.remove(); resolve(p || null); };
    const closeX = () => { if (!resolved) resolve(null); back.remove(); };
    back.querySelector("[data-x]").onclick = closeX;
    back.addEventListener("click", (e) => { if (e.target === back) closeX(); });

    const listEl = back.querySelector("#pkList");
    const pathEl = back.querySelector("#pkPath");
    const drivesEl = back.querySelector("#drives");

    async function showDrives() {
      try {
        const d = await api("/api/fs/drives");
        drivesEl.innerHTML = d.drives.map((x) => '<button class="btn sm ghost" data-d="' + esc(x.path) + '">💽 ' + esc(x.name) + "</button>").join("");
        $$("[data-d]", drivesEl).forEach((b) => b.onclick = () => load(b.dataset.d));
      } catch (e) { drivesEl.innerHTML = ""; }
    }

    async function load(p) {
      listEl.innerHTML = '<div class="empty">加载中…</div>';
      try {
        const d = await api("/api/fs/list?path=" + enc(p) + "&filter=" + filter);
        cur = d.path;
        pathEl.textContent = d.path;
        pathEl.title = d.path;
        let html = "";
        if (d.parent) html += '<div class="picker-row" data-go="' + esc(d.parent) + '"><span class="ic">↩</span><span class="nm">..</span></div>';
        html += d.dirs.map((x) => '<div class="picker-row" data-go="' + esc(x.path) + '"><span class="ic">📁</span><span class="nm">' + esc(x.name) + "</span></div>").join("");
        html += d.files.map((x) => '<div class="picker-row" data-file="' + esc(x.path) + '"><span class="ic">📄</span><span class="nm">' + esc(x.name) + '</span><span class="sz">' + fmtSize(x.size) + "</span></div>").join("");
        listEl.innerHTML = html || '<div class="empty">这个文件夹是空的</div>';
        $$("[data-go]", listEl).forEach((r) => r.onclick = () => load(r.dataset.go));
        $$("[data-file]", listEl).forEach((r) => r.onclick = () => done(r.dataset.file));
      } catch (e) {
        listEl.innerHTML = '<div class="empty">' + esc(e.message) + "</div>";
      }
    }

    back.querySelector("#pkUp").onclick = () => {
      const up = cur.replace(/[\\/][^\\/]*$/, "");
      if (up && up !== cur) load(up.length === 2 ? up + "\\" : up);
    };
    const choose = back.querySelector("#pkChoose");
    if (choose) choose.onclick = () => done(cur);

    const appsBtn = back.querySelector("#pkApps");
    if (appsBtn) appsBtn.onclick = async () => {
      listEl.innerHTML = '<div class="empty">读取开始菜单…</div>';
      try {
        const d = await api("/api/apps");
        listEl.innerHTML = d.apps.length
          ? d.apps.map((a) => '<div class="picker-row" data-file="' + esc(a.path) + '"><span class="ic">🚀</span><span class="nm">' + esc(a.name) + "</span></div>").join("")
          : '<div class="empty">没有找到已安装的程序</div>';
        $$("[data-file]", listEl).forEach((r) => r.onclick = () => done(r.dataset.file));
      } catch (e) { listEl.innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; }
    };

    showDrives();
    load(cur);
  });
}

async function openPath(p) { await api("/api/open", { method: "POST", body: { path: p } }); }
async function revealPath(p) { await api("/api/reveal", { method: "POST", body: { path: p } }); }
async function cancelJob(id) { await api("/api/cancel", { method: "POST", body: { id } }); }

async function startJob(type, params, title) {
  try {
    const j = await api("/api/jobs", { method: "POST", body: { type, params, title } });
    App.jobs.unshift(j);
    toast("任务已开始：" + (j.title || title || type), "ok");
    return j;
  } catch (e) { toast("创建任务失败: " + e.message, "err"); return null; }
}

const VIEWS = [];
const MOOD_EMOJI = ["😖", "😞", "🙁", "😕", "😐", "😐", "🙂", "😊", "😄", "😁", "🤩"];

const DkHost = {
  themeTimer: 0,
  syncTheme() {
    const root = document.documentElement;
    try {
      const pw = window.parent;
      if (!pw || pw === window || !pw.document) return;
      const pr = pw.document.documentElement;
      root.classList.add("dk-embedded");
      ["data-theme", "data-nav", "data-motion"].forEach((k) => { if (pr.dataset[k]) root.dataset[k] = pr.dataset[k]; });
      const cs = pw.getComputedStyle(pr);
      ["--bg", "--panel", "--panel-solid", "--panel-hi", "--border", "--text", "--dim", "--faint", "--shadow",
       "--ok", "--warn", "--danger", "--accent", "--accent2", "--radius", "--fs-scale", "--blur", "--ease", "--font", "--mono"]
        .forEach((n) => { const v = cs.getPropertyValue(n); if (v && v.trim()) root.style.setProperty(n, v.trim()); });
    } catch (e) { /* 独立打开时用默认主题 */ }
  },
  loadState() {
    if (!DkHost._p) {
      DkHost._p = api("/api/state").then((s) => {
        App.ui = s.ui || {};
        App.env = s.env || {};
        App.paths = s.paths || {};
        App.chains = s.chains || [];
        App.notes = s.notes || "";
        App.version = s.version || "";
      }).catch(() => {});
    }
    return DkHost._p;
  },
  ready(fn) {
    DkHost.syncTheme();
    if (!DkHost.themeTimer) DkHost.themeTimer = setInterval(() => DkHost.syncTheme(), 1500);
    DkHost.loadState().then(() => {
      try { fn(); } catch (e) { console.error(e); const v = $("#view"); if (v) v.innerHTML = '<div class="banner">插件加载失败：' + esc(e.message) + "</div>"; }
    });
  },
};
