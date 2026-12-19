/* 来自 DailyKit web/app.js（任务队列 + 视频工坊）与 web/timeline.js —— 依赖主程序已安装的 ffmpeg 后端接口 */
async function pollJobs() {
  try {
    const r = await api("/api/jobs");
    const s = JSON.stringify(r.jobs);
    if (s !== App._jobsJson) {
      const before = App._statusMap || {};
      r.jobs.forEach((j) => {
        const was = before[j.id];
        if (was && was !== j.status) {
          if (j.status === "done") toast("「" + j.title + "」处理完成", "ok");
          else if (j.status === "error") toast("「" + j.title + "」失败", "err");
        }
      });
      App._statusMap = {};
      r.jobs.forEach((j) => { App._statusMap[j.id] = j.status; });
      App._jobsJson = s;
      App.jobs = r.jobs;
      renderJobs();
      const active = r.jobs.filter((j) => j.status === "running" || j.status === "queued").length;
      const badge = $("#jobBadge");
      if (badge) {
        badge.textContent = active ? String(active) : "";
        badge.classList.toggle("on", !!active);
      }
    }
  } catch (e) { /* 静默 */ }
}

function renderJobs() {
  const boxes = $$("[data-jobs]");
  const jobs = App.jobs || [];
  const cnt = $("#jobCount");
  if (cnt) cnt.textContent = jobs.length ? jobs.length + " 条" : "";
  boxes.forEach((box) => {
    if (!jobs.length) {
      box.innerHTML = '<div class="job-empty">' +
        '<div class="je-ico">⚡</div>' +
        '<div class="je-t">还没有任务</div>' +
        '<div class="je-s">在「视频工坊」里点 <b>开始处理</b> 或 <b>导出成片</b>，任务就会出现在这里，<br>' +
        "可以看进度、取消、以及打开处理好的文件。</div>" +
        "</div>";
      return;
    }
    box.innerHTML = jobs.map((j) => {
      const st = j.status;
      const stName = { queued: "排队中", running: "进行中", done: "完成", error: "失败", cancelled: "已取消" }[st] || st;
      const out = (j.outputs || [])[0];
      return '<div class="job-item" data-job="' + j.id + '">' +
        '<div class="job-head"><span class="job-title" title="' + esc(j.title) + '">' + esc(j.title) + '</span>' +
        '<span class="job-state ' + st + '">' + stName + "</span></div>" +
        '<div class="bar"><i style="width:' + (j.progress || 0) + '%"></i></div>' +
        '<div class="job-meta"><span>' + esc(j.message || "") + "</span><span class=spacer></span>" +
        (st === "running" ? '<span>' + (j.progress || 0).toFixed(0) + "%</span>" + (j.speed ? "<span>" + esc(j.speed) + "</span>" : "") : "") + "</div>" +
        (j.error ? '<div class="job-err">' + esc(j.error) + "</div>" : "") +
        '<div class="row" style="margin-top:8px;gap:6px">' +
        (out && st === "done" ? '<button class="btn sm" data-act="reveal" data-path="' + esc(out) + '">打开所在位置</button>' : "") +
        (out && st === "done" ? '<button class="btn sm" data-act="open" data-path="' + esc(out) + '">播放</button>' : "") +
        (st === "running" || st === "queued" ? '<button class="btn sm danger" data-act="cancel">取消</button>' : "") +
        "</div></div>";
    }).join("");
    $$("[data-act]", box).forEach((b) => b.onclick = () => {
      const p = b.dataset.path;
      if (b.dataset.act === "reveal") revealPath(p);
      else if (b.dataset.act === "open") openPath(p);
      else if (b.dataset.act === "cancel") cancelJob(b.closest("[data-job]").dataset.job);
    });
  });
}
function openJobs() {
  const m = modal(
    '<div class="job-help">' +
      '<b>任务是什么？</b> 视频的音量、剪切、插入、导出都在后台跑，关掉这个窗口也会继续。' +
      '<br><b>怎么产生？</b> 在「视频工坊」设置好参数后点「开始处理」，它就会排到这里。' +
      '<br><b>能做什么？</b> 看进度、取消、处理完直接打开文件或打开所在文件夹。' +
    '</div>' +
    '<div data-jobs style="max-height:52vh;overflow:auto"></div>',
    { title: "任务队列", footer: '<button class="btn sm" id="jobOutDir">打开输出文件夹</button><div class="spacer"></div><button class="btn primary" id="jobClose">关闭</button>' }
  );
  renderJobs();
  setTimeout(renderJobs, 50);
  const c = m.root.querySelector("#jobClose");
  if (c) c.onclick = m.close;
  const o = m.root.querySelector("#jobOutDir");
  if (o) o.onclick = () => revealPath(App.env.outDir || App.paths.outDir || "");
  return m;
}
async function revealPath(p) { await api("/api/reveal", { method: "POST", body: { path: p } }); }
async function openPath(p) { await api("/api/open", { method: "POST", body: { path: p } }); }
async function cancelJob(id) { await api("/api/cancel", { method: "POST", body: { id } }); pollJobs(); }

/* ---------------- 视频视图 ---------------- */
let VID = null;

function renderVideo(box) {
  if (!App.video) {
    box.innerHTML =
      '<div class="video-layout"><div class="col-main">' +
      '<div class="dropzone" id="dz"><div class="dz-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 16V4m0 0L8 8m4-4l4 4"/><path d="M4 15v3.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V15"/></svg></div>' +
      '<h3>选择一个视频开始</h3><p>支持 MP4 / MKV / MOV / AVI / WebM 等常见格式</p>' +
      '<p style="font-size:.72rem">也可以直接把文件<b>拖进窗口</b>，或复制文件后按 <b>Ctrl+V</b></p>' +
      '<button class="btn primary" id="dzBtn">浏览文件</button>' +
      '<p style="margin-top:6px;font-size:.7rem">提示：本程序直接读写本地文件，不会上传任何内容</p></div>' +
      videoInfoCards() + "</div>" + jobsRail() + "</div>";
    $("#dz").onclick = async (e) => { if (e.target.id !== "dzBtn") { }; };
    $("#dzBtn").onclick = (e) => { e.stopPropagation(); chooseVideo(); };
    $("#dz").oncontextmenu = (e) => e.preventDefault();
    renderJobs();
    return;
  }
  const info = App.video;
  const v = info.video || {};
  box.innerHTML =
    '<div class="video-layout"><div class="col-main">' +
      '<div class="card">' +
        '<div class="row" style="margin-bottom:12px"><div class="file-name">🎞<span title="' + esc(info.path) + '">' + esc(info.name) + "</span></div>" +
        '<div class="spacer"></div><button class="btn sm" id="btnChange">换一个视频</button></div>' +
        '<div class="player-shell" id="playerShell"></div>' +
        '<div class="transport"><button class="btn icon" id="btnPlay" title="播放/暂停">▶</button>' +
        '<span class="time-read"><b id="tCur">0:00.0</b> / ' + fmtClock(info.duration) + "</span>" +
        '<input type="range" id="seek" min="0" max="1000" value="0">' +
        '<span class="chip" id="frameChip">帧 0</span></div>' +
        '<div class="row wrap" style="margin-top:12px;gap:8px">' +
          '<button class="btn sm" id="btnMark">✂ 把当前位置设为切点</button>' +
          '<button class="btn sm" id="btnSnap">⤓ 导出这一帧</button>' +
          '<span class="chip">切点 <b id="cutLabel">—</b></span>' +
        "</div>" +
        '<div class="meta-grid">' +
          (v.width ? '<span class="chip">' + v.width + "×" + v.height + "</span>" : "") +
          (v.fps ? '<span class="chip">' + v.fps + " fps</span>" : "") +
          (v.codec ? '<span class="chip">视频 ' + esc(v.codec) + "</span>" : "") +
          '<span class="chip">时长 ' + fmtClock(info.duration) + "</span>" +
          '<span class="chip">' + fmtSize(info.size) + "</span>" +
          (info.hasAudio ? '<span class="chip accent">音轨 ' + esc(info.audioCodec) + " · " + info.audioChannels + "ch</span>" : '<span class="chip">无音轨</span>') +
        "</div>" +
      "</div>" +
      '<div class="tool-tabs" id="toolTabs">' +
        ["volume", "split", "insert", "timeline"].map((t) => '<button class="tab' + (App.tool === t ? " on" : "") + '" data-tool="' + t + '">' +
          ({ volume: "🔊 整体音量", split: "✂ 剪成两段", insert: "🎬 插入视频", timeline: "🎞 时间轴" })[t] + "</button>").join("") +
      "</div>" +
      '<div id="toolPanel"></div>' +
    "</div>" + jobsRail() + "</div>";

  mountPlayer();
  $("#btnChange").onclick = chooseVideo;
  $$("#toolTabs .tab").forEach((t) => t.onclick = () => { App.tool = t.dataset.tool; renderVideo($("#view")); });
  renderTool();
  renderJobs();
  updateCutLabel();
}

function jobsRail() {
  return '<aside class="col-rail"><div class="card"><h4 class="card-title">任务队列<span class="sub" id="jobCount"></span></h4>' +
    '<div data-jobs></div></div>' +
    '<div class="card flat" style="margin-top:14px"><h4 class="card-title">小提示</h4>' +
    '<div class="hint">· 调整音量只重编码音轨，画质不受影响<br>· 剪成两段选「快速」不重编码，秒出结果，但切点会落在最近的关键帧<br>· 插入视频会统一分辨率和帧率，输出 MP4</div></div></aside>';
}

function videoInfoCards() {
  return '<div class="card flat" style="margin-top:16px"><h4 class="card-title">能做什么</h4>' +
    '<div class="tool-grid"><div class="hint"><b style="color:var(--text)">🔊 整体音量</b><br>把整个视频的声音统一调大/调小，或做响度标准化，也可以直接静音。</div>' +
    '<div class="hint"><b style="color:var(--text)">✂ 剪成两段</b><br>在任意位置一刀切成两个文件，可选无损秒切或逐帧精准。</div>' +
    '<div class="hint"><b style="color:var(--text)">🎬 插入视频</b><br>在指定的一帧位置插入另一个视频，自动统一尺寸和帧率。</div>' +
    '<div class="hint"><b style="color:var(--text)">⤓ 导出帧</b><br>把当前画面保存成 PNG 图片。</div></div></div>';
}

async function chooseVideo() {
  const p = await picker({ mode: "file", filter: "video", start: App.paths.lastVideoDir || App.env.home, title: "选择视频文件" });
  if (!p) return;
  await loadVideo(p);
}

async function loadVideo(path) {
  toast("正在读取视频信息…");
  try {
    const info = await api("/api/probe?path=" + enc(path));
    App.video = info;
    App.tool = "volume";
    App.forms.split.cut = 0;
    App.forms.insert.at = 0;
    App.paths.lastVideoDir = info.dir;
    api("/api/paths", { method: "POST", body: { lastVideoDir: info.dir } }).catch(() => {});
    VID = null;
    renderVideo($("#view"));
    if (!info.video) toast("这个文件没有视频轨，只能处理音频", "err");
  } catch (e) { toast("读取失败: " + e.message, "err"); }
}

function mountPlayer() {
  const shell = $("#playerShell");
  if (!shell) return;
  if (!VID) {
    const el = document.createElement("video");
    el.controls = false;
    el.preload = "metadata";
    el.src = "/api/media?path=" + enc(App.video.path);
    el.onerror = () => {
      shell.innerHTML = '<div class="empty" style="color:#8a93a6">浏览器无法直接预览这个编码<br>（仍可正常剪辑）</div>';
    };
    VID = { el, time: 0 };
  }
  shell.appendChild(VID.el);
  const el = VID.el;
  const seek = $("#seek");
  el.ontimeupdate = () => {
    if (el.duration) {
      seek.value = (el.currentTime / el.duration) * 1000;
      const pct = (seek.value / 10) + "%";
      seek.style.setProperty("--p", pct);
    }
    $("#tCur").textContent = fmtPrecise(el.currentTime);
    const fps = (App.video.video || {}).fps || 30;
    $("#frameChip").textContent = "帧 " + Math.round(el.currentTime * fps);
    VID.time = el.currentTime;
  };
  el.onplay = () => { $("#btnPlay").textContent = "❚❚"; };
  el.onpause = () => { $("#btnPlay").textContent = "▶"; };
  $("#btnPlay").onclick = () => { el.paused ? el.play() : el.pause(); };
  seek.oninput = () => {
    if (el.duration) el.currentTime = (seek.value / 1000) * el.duration;
    seek.style.setProperty("--p", (seek.value / 10) + "%");
  };
  const gain = $("[data-gain-range]");
  if (gain) gain.dataset.ready = "1";
}

function currentTime() {
  if (VID && VID.el && !isNaN(VID.el.currentTime)) return VID.el.currentTime;
  return 0;
}
function seekTo(t) {
  if (VID && VID.el) { VID.el.currentTime = Math.max(0, t); }
}

function updateCutLabel() {
  const lab = $("#cutLabel");
  if (!lab) return;
  const c = App.forms.split.cut;
  lab.textContent = c ? fmtPrecise(c) : "—";
}
function setCut(t) {
  App.forms.split.cut = Math.max(0, Math.min(App.video.duration - 0.05, t));
  App.forms.insert.at = App.forms.split.cut;
  updateCutLabel();
  toast("切点已设为 " + fmtPrecise(App.forms.split.cut), "ok");
  if (App.tool === "split" || App.tool === "insert") renderTool();
}

/* ---------------- 工具面板 ---------------- */
function outDirField(key) {
  const val = App.forms[key].outDir || App.env.outDir;
  return '<div class="field"><label>输出到</label><div class="path-box">' +
    '<input type="text" id="out_' + key + '" value="' + esc(val) + '" readonly>' +
    '<button class="btn sm" data-out-pick="' + key + '">选择</button>' +
    '<button class="btn sm ghost" data-out-open="' + key + '">打开</button></div></div>';
}

function bindOutDir(root, key) {
  const inp = $("#out_" + key, root);
  const pick = $('[data-out-pick="' + key + '"]', root);
  const open = $('[data-out-open="' + key + '"]', root);
  if (pick) pick.onclick = async () => {
    const p = await picker({ mode: "dir", start: App.forms[key].outDir || App.env.outDir, title: "选择输出文件夹" });
    if (p) { App.forms[key].outDir = p; inp.value = p; }
  };
  if (open) open.onclick = () => { const p = inp.value; if (p) api("/api/open", { method: "POST", body: { path: p } }); };
}

function renderTool() {
  const box = $("#toolPanel");
  if (!box) return;
  if (App.tool !== "timeline" && window.tlDetach) tlDetach();
  if (App.tool === "volume") toolVolume(box);
  else if (App.tool === "split") toolSplit(box);
  else if (App.tool === "timeline") { if (window.tlRender) tlRender(box); }
  else toolInsert(box);
}

function toolVolume(box) {
  const f = App.forms.volume;
  box.innerHTML = '<div class="tool-grid">' +
    '<div class="card flat">' +
      '<div class="row" style="margin-bottom:6px"><div class="big-value" id="gainVal">' + (f.gainDb > 0 ? "+" : "") + f.gainDb.toFixed(1) + "<small>dB</small></div>" +
      '<div class="spacer"></div><span class="chip accent">整体音量</span></div>' +
      '<input type="range" id="gainRange" min="-30" max="20" step="0.5" value="' + f.gainDb + '">' +
      '<div class="preset-row" style="margin-top:12px">' +
        [-24, -12, -6, -3, 0, 3, 6, 12].map((g) => '<button data-g="' + g + '" class="' + (f.gainDb === g ? "on" : "") + '">' + (g > 0 ? "+" : "") + g + "</button>").join("") +
      "</div>" +
      '<div class="hint" style="margin-top:12px">+6 dB 大约等于音量翻倍，−6 dB 大约减半。人声听不清时先试试 +3 ~ +6。</div>' +
    "</div>" +
    '<div class="card flat">' +
      '<div class="field"><label>处理方式</label><div class="seg block" id="volMode">' +
        '<button data-v="gain" class="' + (f.mode === "gain" ? "on" : "") + '">调整增益</button>' +
        '<button data-v="normalize" class="' + (f.mode === "normalize" ? "on" : "") + '">响度标准化</button>' +
        '<button data-v="mute" class="' + (f.mode === "mute" ? "on" : "") + '">静音</button></div></div>' +
      '<div class="field"><label>输出格式</label><select id="volFmt">' +
        '<option value="auto">自动（推荐，跟随源文件）</option><option value="mp4">MP4</option><option value="mkv">MKV</option></select></div>' +
      outDirField("volume") +
      '<button class="btn primary" id="volRun" style="width:100%;margin-top:4px">开始处理</button>' +
    "</div></div>";

  const rng = $("#gainRange");
  const paint = () => rng.style.setProperty("--p", ((rng.value - (-30)) / 50 * 100) + "%");
  paint();
  rng.oninput = () => {
    f.gainDb = parseFloat(rng.value);
    $("#gainVal").innerHTML = (f.gainDb > 0 ? "+" : "") + f.gainDb.toFixed(1) + "<small>dB</small>";
    paint();
    $$(".preset-row button").forEach((b) => b.classList.toggle("on", parseFloat(b.dataset.g) === f.gainDb));
  };
  $$(".preset-row button").forEach((b) => b.onclick = () => {
    f.gainDb = parseFloat(b.dataset.g);
    rng.value = f.gainDb; rng.oninput();
  });
  $$("#volMode button").forEach((b) => b.onclick = () => {
    f.mode = b.dataset.v;
    $$("#volMode button").forEach((x) => x.classList.toggle("on", x === b));
  });
  const fmt = $("#volFmt"); fmt.value = f.format;
  fmt.onchange = () => { f.format = fmt.value; };
  bindOutDir(box, "volume");
  $("#volRun").onclick = () => {
    if (!App.video) return;
    if (!App.video.hasAudio) return toast("这个视频没有音轨", "err");
    startJob("volume", { input: App.video.path, gainDb: f.gainDb, mode: f.mode, format: f.format, outDir: f.outDir || App.env.outDir }, "调整音量 " + (f.mode === "gain" ? (f.gainDb > 0 ? "+" : "") + f.gainDb + "dB" : f.mode === "mute" ? "静音" : "标准化"));
  };
}

function toolSplit(box) {
  const f = App.forms.split;
  const dur = App.video.duration;
  if (!f.cut) f.cut = Math.min(dur / 2, Math.max(0.5, dur / 2));
  box.innerHTML = '<div class="tool-grid">' +
    '<div class="card flat">' +
      '<div class="field"><label>切点位置</label>' +
        '<div class="row"><input type="text" id="cutTime" value="' + fmtPrecise(f.cut) + '" style="font-family:var(--mono)">' +
        '<button class="btn sm" id="cutNow">用当前位置</button></div>' +
        '<input type="range" id="cutRange" min="0" max="' + dur + '" step="0.05" value="' + f.cut + '">' +
        '<div class="hint">前段 <b id="cutA">0:00</b> ~ <b>' + fmtPrecise(f.cut) + "</b>，后段 <b>" + fmtPrecise(f.cut) + " ~ " + fmtClock(dur) + "</b></div>" +
      "</div>" +
      '<div class="field"><label>切割方式</label><div class="seg block" id="splitMode">' +
        '<button data-v="fast" class="' + (f.mode === "fast" ? "on" : "") + '">快速（无损）</button>' +
        '<button data-v="accurate" class="' + (f.mode === "accurate" ? "on" : "") + '">精准（重编码）</button></div>' +
        '<div class="hint">快速模式直接在关键帧处切，几乎瞬间完成；精准模式逐帧重编码，切点完全准确但耗时较长。</div></div>' +
    "</div>" +
    '<div class="card flat">' +
      '<div class="field"><label>输出格式</label><select id="splitFmt">' +
        '<option value="auto">自动（推荐）</option><option value="mp4">MP4</option><option value="mkv">MKV</option></select></div>' +
      outDirField("split") +
      '<button class="btn primary" id="splitRun" style="width:100%;margin-top:4px">切成两段</button>' +
    "</div></div>";

  const input = $("#cutTime"), rng = $("#cutRange");
  const sync = (val, fromInput) => {
    let v = Math.max(0, Math.min(dur - 0.05, val));
    f.cut = v;
    if (!fromInput) input.value = fmtPrecise(v);
    rng.value = v;
    rng.style.setProperty("--p", (v / dur * 100) + "%");
    $("#cutA").textContent = fmtPrecise(v);
    const hint = box.querySelector(".hint b:last-of-type");
    updateCutLabel();
  };
  sync(f.cut, true);
  input.onchange = () => sync(parseTime(input.value), false);
  rng.oninput = () => sync(parseFloat(rng.value), false);
  $("#cutNow").onclick = () => { sync(currentTime(), false); seekTo(f.cut); };
  $$("#splitMode button").forEach((b) => b.onclick = () => {
    f.mode = b.dataset.v;
    $$("#splitMode button").forEach((x) => x.classList.toggle("on", x === b));
  });
  const fmt = $("#splitFmt"); fmt.value = f.format;
  fmt.onchange = () => { f.format = fmt.value; };
  bindOutDir(box, "split");
  $("#splitRun").onclick = () => {
    startJob("split", { input: App.video.path, time: f.cut, mode: f.mode, format: f.format, outDir: f.outDir || App.env.outDir },
      "剪成两段 @" + fmtPrecise(f.cut));
  };
}

function toolInsert(box) {
  const f = App.forms.insert;
  const dur = App.video.duration;
  if (f.at == null || f.at > dur) f.at = Math.min(dur, f.at || 0);
  box.innerHTML = '<div class="tool-grid">' +
    '<div class="card flat">' +
      '<div class="field"><label>要插入的视频</label>' +
        (f.insertInfo
          ? '<div class="pick-video" id="pickIns"><span style="font-size:1.4rem">🎬</span><div style="min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(f.insertInfo.name) + '</div><div class="hint">' + fmtClock(f.insertInfo.duration) + " · " + (f.insertInfo.video ? f.insertInfo.video.width + "×" + f.insertInfo.video.height : "无视频轨") + "</div></div></div>"
          : '<div class="pick-video" id="pickIns"><span style="font-size:1.4rem">＋</span><span>点击选择要插入的视频</span></div>') +
      "</div>" +
      '<div class="field"><label>插入位置</label>' +
        '<div class="row"><input type="text" id="insTime" value="' + fmtPrecise(f.at) + '" style="font-family:var(--mono)">' +
        '<button class="btn sm" id="insNow">用当前位置</button></div>' +
        '<input type="range" id="insRange" min="0" max="' + dur + '" step="0.05" value="' + f.at + '">' +
        '<div class="hint">插入后会变成：前段 → 新片段 → 后段。输出统一为源视频的分辨率和帧率。</div>' +
      "</div>" +
    "</div>" +
    '<div class="card flat">' +
      outDirField("insert") +
      '<button class="btn primary" id="insRun" style="width:100%;margin-top:4px">开始插入</button>' +
      '<div class="hint" style="margin-top:10px">插入需要重编码整段视频，片段越长耗时越久（通常比原片时长的 1/3 更快）。</div>' +
    "</div></div>";

  $("#pickIns").onclick = async () => {
    const p = await picker({ mode: "file", filter: "video", start: App.paths.lastInsertDir || App.env.home, title: "选择要插入的视频" });
    if (!p) return;
    try {
      const info = await api("/api/probe?path=" + enc(p));
      f.insert = info.path; f.insertInfo = info;
      App.paths.lastInsertDir = info.dir;
      api("/api/paths", { method: "POST", body: { lastInsertDir: info.dir } }).catch(() => {});
      renderTool();
    } catch (e) { toast("读取失败: " + e.message, "err"); }
  };
  const input = $("#insTime"), rng = $("#insRange");
  const sync = (v, fromInput) => {
    v = Math.max(0, Math.min(dur - 0.01, v));
    f.at = v;
    rng.value = v; rng.style.setProperty("--p", (v / dur * 100) + "%");
    if (!fromInput) input.value = fmtPrecise(v);
  };
  sync(f.at, true);
  input.onchange = () => sync(parseTime(input.value), false);
  rng.oninput = () => sync(parseFloat(rng.value), false);
  $("#insNow").onclick = () => { sync(currentTime(), false); seekTo(f.at); };
  bindOutDir(box, "insert");
  $("#insRun").onclick = () => {
    if (!f.insert) return toast("请先选择要插入的视频", "err");
    startJob("insert", { input: App.video.path, insert: f.insert, time: f.at, outDir: f.outDir || App.env.outDir },
      "插入视频 @" + fmtPrecise(f.at));
  };
}


/* ---------------- 时间轴 ---------------- */
/* ================== 视频时间轴（多段拼接 + 字幕 + 配乐 + 工程） ================== */
const TL = {
  clips: [], audios: [], videos: [], style: { fontSize: 52, color: "#FFFFFF", pos: "bottom" },
  projectId: null, projectName: "", timer: null, offset: 0, sel: -1,
};

function tlTime(t) {
  t = Math.max(0, t || 0);
  const m = Math.floor(t / 60), s = t % 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
}

function tlSegs() {
  if (!App.video) return [];
  const out = [{ path: App.video.path, name: App.video.name, dur: App.video.duration || 0, main: true }];
  (TL.videos || []).forEach((v) => out.push({ path: v.path, name: v.name, dur: v.dur || 0, main: false, id: v.id }));
  return out;
}

function tlTotal() {
  return tlSegs().reduce((a, s) => a + (s.dur || 0), 0) || 0.1;
}

function tlCurrent() {
  return Math.max(0, TL.offset + currentTime());
}

function tlRender(box) {
  if (VID && VID.el && !VID.el.dataset.path) TL.offset = 0;
  box.innerHTML =
    '<div class="card flat">' +
      '<div class="tl-bar">' +
        '<button class="btn sm primary" id="tlAddText">＋ 加字幕</button>' +
        '<button class="btn sm" id="tlAddVideo">＋ 拼接视频</button>' +
        '<button class="btn sm" id="tlAddAudio">＋ 加配乐</button>' +
        '<span class="chip">播放头 <b class="tl-time" id="tlNow">0:00.0</b></span>' +
        '<span class="chip">总时长 <b id="tlDur">' + tlTime(tlTotal()) + '</b></span>' +
        '<div class="spacer"></div>' +
        '<button class="btn sm" id="tlSave">保存工程</button>' +
        '<button class="btn sm" id="tlOpen">打开工程</button>' +
        '<button class="btn sm primary" id="tlExport">导出成片</button>' +
      '</div>' +
      '<canvas class="tl-canvas" id="tlCanvas"></canvas>' +
      '<div class="row" style="margin-top:10px;gap:10px;flex-wrap:wrap">' +
        '<span class="hint">点轨道定位 · 字幕实时预览 · 拼接片段按顺序导出</span>' +
        '<div class="spacer"></div>' +
        '<span class="hint">字号</span><input type="number" id="tlFont" value="' + TL.style.fontSize + '" style="width:64px;padding:5px 6px">' +
        '<input type="color" id="tlColor" value="' + TL.style.color + '" title="字幕颜色">' +
        '<select id="tlPos" style="width:96px;padding:5px 8px">' +
          '<option value="bottom"' + (TL.style.pos === "bottom" ? " selected" : "") + '>底部</option>' +
          '<option value="middle"' + (TL.style.pos === "middle" ? " selected" : "") + '>居中</option>' +
          '<option value="top"' + (TL.style.pos === "top" ? " selected" : "") + '>顶部</option>' +
        '</select>' +
      '</div>' +
      '<div class="tl-list" id="tlList"></div>' +
    '</div>';

  $("#tlAddText").onclick = () => {
    const t = tlCurrent();
    TL.clips.push({ start: +t.toFixed(1), end: +(t + 3).toFixed(1), text: "新字幕" });
    tlDraw(); tlPaintList();
  };
  $("#tlAddVideo").onclick = tlAddVideo;
  $("#tlAddAudio").onclick = async () => {
    const p = await picker({ mode: "file", filter: "audio", start: App.paths.lastAudioDir || App.env.home, title: "选择音频文件" });
    if (!p) return;
    App.paths.lastAudioDir = p.replace(/[\\/][^\\/]*$/, "");
    api("/api/paths", { method: "POST", body: { lastAudioDir: App.paths.lastAudioDir } }).catch(() => {});
    TL.audios.push({ path: p, name: baseName(p), at: +tlCurrent().toFixed(1), volume: 1 });
    tlDraw(); tlPaintList();
  };
  $("#tlSave").onclick = tlSaveProject;
  $("#tlOpen").onclick = tlOpenProject;
  $("#tlExport").onclick = tlExport;
  $("#tlFont").oninput = (e) => { TL.style.fontSize = parseInt(e.target.value, 10) || 52; };
  $("#tlColor").oninput = (e) => { TL.style.color = e.target.value; tlAttachOverlay(); };
  $("#tlPos").onchange = (e) => { TL.style.pos = e.target.value; tlAttachOverlay(); };

  tlAttachOverlay();
  tlPaintList();
  tlDraw();
  if (TL.timer) clearInterval(TL.timer);
  TL.timer = setInterval(() => {
    const el = $("#tlNow");
    if (!el) { clearInterval(TL.timer); TL.timer = null; return; }
    el.textContent = tlTime(tlCurrent());
    tlDraw();
    tlSyncOverlay();
  }, 200);
}

async function tlAddVideo() {
  const p = await picker({ mode: "file", filter: "video", start: App.paths.lastVideoDir || App.env.home, title: "选择要拼接的视频" });
  if (!p) return;
  try {
    const info = await api("/api/probe?path=" + enc(p));
    TL.videos.push({ id: "v" + Date.now().toString(36), path: info.path, name: info.name, dur: info.duration });
    tlDraw(); tlPaintList();
    const d = $("#tlDur");
    if (d) d.textContent = tlTime(tlTotal());
    toast("已拼接：" + info.name + "（" + tlTime(info.duration) + "）", "ok");
  } catch (e) { toast("读取失败: " + e.message, "err"); }
}

function tlAttachOverlay() {
  const shell = document.querySelector(".player-shell");
  if (!shell) return;
  let ov = $("#subOverlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.className = "sub-overlay";
    ov.id = "subOverlay";
    shell.appendChild(ov);
  }
  if (TL.style.pos === "top") { ov.style.bottom = "auto"; ov.style.top = "7%"; }
  else if (TL.style.pos === "middle") { ov.style.bottom = "auto"; ov.style.top = "46%"; }
  else { ov.style.top = "auto"; ov.style.bottom = "7%"; }
  ov.style.color = TL.style.color;
  ov.style.fontSize = Math.max(12, TL.style.fontSize * 0.42) + "px";
}

function tlSyncOverlay() {
  const ov = $("#subOverlay");
  if (!ov) return;
  const t = tlCurrent();
  const cur = TL.clips.filter((c) => t >= c.start && t <= c.end && (c.text || "").trim());
  ov.textContent = cur.map((c) => c.text).join("\n");
}

function tlSeek(t) {
  const segs = tlSegs();
  if (!segs.length) return;
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (t < acc + s.dur || i === segs.length - 1) {
      const off = Math.max(0, Math.min(Math.max(0.01, s.dur - 0.05), t - acc));
      const samePath = VID && VID.el && VID.el.dataset.path === s.path;
      TL.offset = acc;
      if (!samePath) {
        if (!VID || !VID.el) return;
        VID.el.dataset.path = s.path;
        VID.el.src = "/api/media?path=" + enc(s.path);
        VID.el.onloadedmetadata = () => {
          VID.el.onloadedmetadata = null;
          try { VID.el.currentTime = off; } catch (e) {}
        };
      } else {
        seekTo(off);
      }
      return;
    }
    acc += s.dur;
  }
}

function tlDraw() {
  const cv = $("#tlCanvas");
  if (!cv) return;
  const W = cv.clientWidth || 900, H = 190;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.height = H + "px";
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);

  const dur = tlTotal();
  const L = 54, R = W - 16;
  const X = (t) => L + (Math.min(Math.max(0, t), dur) / dur) * (R - L);
  const text = cssVar("--text", "#e9edf7");
  const dim = cssVar("--dim", "#98a3ba");
  const faint = cssVar("--faint", "#5f6b84");
  const accent = cssVar("--accent", "#7c8cff");

  c.strokeStyle = "rgba(128,140,160,.2)";
  c.fillStyle = faint;
  c.font = "10px 'Segoe UI', sans-serif";
  c.textAlign = "center";
  let step = 1;
  while ((R - L) / (dur / step) < 46) step *= 2;
  for (let t = 0; t <= dur; t += step) {
    const x = X(t);
    c.beginPath(); c.moveTo(x, 8); c.lineTo(x, 18); c.stroke();
    c.fillText(tlTime(t), x, 30);
  }

  const tracks = [
    { y: 42, h: 26, label: "视频" },
    { y: 76, h: 46, label: "字幕" },
    { y: 130, h: 40, label: "配乐" },
  ];
  tracks.forEach((tr) => {
    c.fillStyle = "rgba(128,140,160,.08)";
    c.fillRect(L, tr.y, R - L, tr.h);
    c.fillStyle = faint;
    c.font = "11px 'Microsoft YaHei UI', sans-serif";
    c.textAlign = "right";
    c.fillText(tr.label, L - 8, tr.y + tr.h / 2 + 4);
  });

  // 视频分段
  let acc = 0;
  tlSegs().forEach((s, i) => {
    const x1 = X(acc), x2 = X(acc + s.dur);
    c.fillStyle = i % 2 ? hexA(accent, 0.22) : hexA(accent, 0.36);
    c.fillRect(x1, 42, Math.max(1, x2 - x1), 26);
    if (i > 0) {
      c.strokeStyle = "rgba(255,255,255,.55)";
      c.beginPath(); c.moveTo(x1, 42); c.lineTo(x1, 68); c.stroke();
    }
    c.save();
    c.beginPath(); c.rect(x1, 42, Math.max(1, x2 - x1), 26); c.clip();
    c.fillStyle = "#0b0e14";
    c.font = "11px 'Microsoft YaHei UI', sans-serif";
    c.textAlign = "left";
    c.fillText((i + 1) + ". " + (s.name || ""), x1 + 6, 59);
    c.restore();
    acc += s.dur;
  });

  // 字幕
  TL.clips.forEach((cl, i) => {
    const x1 = X(cl.start), x2 = Math.max(x1 + 6, X(cl.end));
    c.fillStyle = i === TL.sel ? hexA("#5ee08a", 0.85) : hexA("#5ee08a", 0.45);
    c.fillRect(x1, 80, x2 - x1, 38);
    c.strokeStyle = i === TL.sel ? "#fff" : "rgba(255,255,255,.3)";
    c.lineWidth = i === TL.sel ? 2 : 1;
    c.strokeRect(x1 + 0.5, 80.5, x2 - x1 - 1, 37);
    c.save();
    c.beginPath(); c.rect(x1, 80, x2 - x1, 38); c.clip();
    c.fillStyle = "#0b0e14";
    c.font = "11px 'Microsoft YaHei UI', sans-serif";
    c.textAlign = "left";
    c.fillText(cl.text || "", x1 + 5, 102);
    c.restore();
  });

  // 配乐
  TL.audios.forEach((a) => {
    const x1 = X(a.at), x2 = Math.max(x1 + 10, X(a.at + Math.min(8, dur - a.at)));
    c.fillStyle = hexA("#a06bff", 0.45);
    c.fillRect(x1, 134, x2 - x1, 32);
    c.save(); c.beginPath(); c.rect(x1, 134, x2 - x1, 32); c.clip();
    c.fillStyle = "#0b0e14";
    c.font = "11px 'Microsoft YaHei UI', sans-serif";
    c.textAlign = "left";
    c.fillText("♪ " + (a.name || ""), x1 + 5, 154);
    c.restore();
  });

  const px = X(tlCurrent());
  c.strokeStyle = "#ff6b81";
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(px, 8); c.lineTo(px, H - 10); c.stroke();
  c.fillStyle = "#ff6b81";
  c.beginPath(); c.moveTo(px - 5, 8); c.lineTo(px + 5, 8); c.lineTo(px, 16); c.closePath(); c.fill();

  cv.onclick = (e) => {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    if (x < L) return;
    const t = ((x - L) / (R - L)) * dur;
    tlSeek(t);
    TL.sel = -1;
    TL.clips.forEach((cl, i) => { if (t >= cl.start && t <= cl.end) TL.sel = i; });
    tlDraw(); tlPaintList();
  };
}

function tlPaintList() {
  const box = $("#tlList");
  if (!box) return;
  const rows = [];
  if (TL.videos.length) {
    rows.push('<div class="hint" style="margin:4px 0 2px">拼接片段（按顺序接在主视频后面）</div>');
    TL.videos.forEach((v, i) => {
      rows.push('<div class="tl-item" data-kind="video" data-i="' + i + '">' +
        '<span class="hint">#' + (i + 2) + " · " + tlTime(v.dur) + '</span>' +
        '<span class="tt" title="' + esc(v.path) + '">' + esc(v.name) + '</span>' +
        '<button class="btn sm ghost" data-vup="' + i + '">↑</button>' +
        '<button class="del" data-rmvideo="' + i + '">×</button></div>');
    });
  }
  if (TL.clips.length) {
    rows.push('<div class="hint" style="margin:8px 0 2px">字幕</div>');
    TL.clips.forEach((cl, i) => {
      rows.push('<div class="tl-item" data-kind="text" data-i="' + i + '">' +
        '<span><input type="number" step="0.1" value="' + cl.start + '" data-f="start" style="width:52px;padding:3px 4px"> ~ ' +
        '<input type="number" step="0.1" value="' + cl.end + '" data-f="end" style="width:52px;padding:3px 4px"></span>' +
        '<input type="text" data-f="text" value="' + esc(cl.text) + '" style="padding:4px 8px">' +
        '<button class="btn sm ghost" data-goto="' + i + '">定位</button>' +
        '<button class="del" data-rm="' + i + '">×</button></div>');
    });
  }
  if (TL.audios.length) {
    rows.push('<div class="hint" style="margin:8px 0 2px">配乐</div>');
    TL.audios.forEach((a, i) => {
      rows.push('<div class="tl-item" data-kind="audio" data-i="' + i + '">' +
        '<span><input type="number" step="0.1" value="' + a.at + '" data-f="at" style="width:54px;padding:3px 4px"> s</span>' +
        '<span class="tt" title="' + esc(a.path) + '">♪ ' + esc(a.name) + '</span>' +
        '<input type="number" step="0.1" max="4" min="0" value="' + a.volume + '" data-f="volume" style="width:54px;padding:3px 4px">' +
        '<button class="del" data-rmaudio="' + i + '">×</button></div>');
    });
  }
  if (!rows.length) {
    box.innerHTML = '<div class="hint" style="padding:10px 4px">时间轴还是空的。可以先「＋ 拼接视频」把几段素材接起来，再「＋ 加字幕」和「＋ 加配乐」。</div>';
    return;
  }
  box.innerHTML = rows.join("");
  $$("[data-f]", box).forEach((inp) => inp.onchange = () => {
    const row = inp.closest(".tl-item");
    const i = parseInt(row.dataset.i, 10);
    const f = inp.dataset.f;
    const v = parseFloat(inp.value);
    if (row.dataset.kind === "text") {
      TL.clips[i][f] = f === "text" ? inp.value : (isNaN(v) ? 0 : v);
      if (TL.clips[i].end <= TL.clips[i].start) TL.clips[i].end = TL.clips[i].start + 1;
    } else {
      TL.audios[i][f] = isNaN(v) ? 0 : v;
    }
    tlDraw();
  });
  $$("[data-rm]", box).forEach((b) => b.onclick = () => { TL.clips.splice(parseInt(b.dataset.rm, 10), 1); tlPaintList(); tlDraw(); });
  $$("[data-rmaudio]", box).forEach((b) => b.onclick = () => { TL.audios.splice(parseInt(b.dataset.rmaudio, 10), 1); tlPaintList(); tlDraw(); });
  $$("[data-rmvideo]", box).forEach((b) => b.onclick = () => {
    TL.videos.splice(parseInt(b.dataset.rmvideo, 10), 1);
    const d = $("#tlDur");
    if (d) d.textContent = tlTime(tlTotal());
    tlPaintList(); tlDraw();
  });
  $$("[data-vup]", box).forEach((b) => b.onclick = () => {
    const i = parseInt(b.dataset.vup, 10);
    if (i > 0) { const t = TL.videos[i]; TL.videos[i] = TL.videos[i - 1]; TL.videos[i - 1] = t; }
    tlPaintList(); tlDraw();
  });
  $$("[data-goto]", box).forEach((b) => b.onclick = () => {
    const i = parseInt(b.dataset.goto, 10);
    tlSeek(TL.clips[i].start + 0.05);
  });
}

async function tlSaveProject() {
  if (!App.video) return;
  const name = prompt("工程名称", TL.projectName || (App.video.name + " 的工程"));
  if (name === null) return;
  try {
    const r = await api("/api/projects", { method: "POST", body: {
      id: TL.projectId, name: name || "视频工程", kind: "video",
      data: { video: App.video.path, name: App.video.name, clips: TL.clips, audios: TL.audios,
              videos: TL.videos, style: TL.style },
      summary: TL.clips.length + " 条字幕 · " + TL.audios.length + " 段配乐 · " + TL.videos.length + " 段拼接",
    } });
    TL.projectId = r.id; TL.projectName = r.name;
    toast("工程已保存：" + r.name, "ok");
  } catch (e) { toast("保存失败: " + e.message, "err"); }
}

async function tlOpenProject() {
  if (typeof libPick === "function") {
    libPick({ kind: "video", title: "打开工程", emptyHint: "还没有保存过工程", onPick: async (doc) => {
      const d = doc.data || {};
      if (d.video && (!App.video || d.video !== App.video.path)) {
        await loadVideo(d.video);
        App.tool = "timeline";
        renderVideo($("#view"));
      }
      TL.clips = d.clips || [];
      TL.audios = d.audios || [];
      TL.videos = d.videos || [];
      TL.style = d.style || TL.style;
      TL.projectId = doc.id;
      TL.projectName = doc.name;
      TL.offset = 0;
      if (typeof tlDraw === "function") tlDraw();
      toast("已打开工程：" + doc.name, "ok");
    } });
    return;
  }
  try {
    const list = (await api("/api/projects?kind=video")).projects;
    if (!list.length) return toast("还没有保存过工程", "err");
    const m = modal('<div class="data-rows" id="projPick2"></div>', { title: "打开工程" });
    const box = $("#projPick2", m.root);
    box.innerHTML = list.map((p) =>
      '<div class="note-item" data-id="' + p.id + '"><span class="dd">🎬</span><span class="tt">' + esc(p.name) +
      "<br><span class='hint'>" + esc(p.summary || "") + " · " + new Date((p.updatedAt || 0) * 1000).toLocaleString("zh-CN") +
      '</span></span><button class="del" data-del="' + p.id + '">×</button></div>').join("");
    $$(".note-item", box).forEach((it) => it.onclick = async (e) => {
      if (e.target.dataset.del) return;
      const doc = await api("/api/project?id=" + it.dataset.id);
      const d = doc.data || {};
      if (d.video && (!App.video || d.video !== App.video.path)) {
        await loadVideo(d.video);
        App.tool = "timeline";
        renderVideo($("#view"));
      }
      TL.clips = d.clips || [];
      TL.audios = d.audios || [];
      TL.videos = d.videos || [];
      TL.style = d.style || TL.style;
      TL.projectId = doc.id;
      TL.projectName = doc.name;
      TL.offset = 0;
      m.close();
      renderTool();
      toast("已打开：" + doc.name, "ok");
    });
    $$("[data-del]", box).forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm("删除这个工程？")) return;
      await api("/api/projects/delete", { method: "POST", body: { id: b.dataset.del } });
      b.closest(".note-item").remove();
    });
  } catch (e) { toast("读取失败: " + e.message, "err"); }
}

function tlExport() {
  if (!App.video) return;
  if (!TL.clips.length && !TL.videos.length && !TL.audios.length) return toast("时间轴还是空的", "err");
  const outDir = App.forms.volume.outDir || App.env.outDir;
  startJob("timeline", {
    input: App.video.path,
    videos: TL.videos.map((v) => ({ path: v.path })),
    clips: TL.clips, audios: TL.audios, outDir: outDir,
    fontSize: TL.style.fontSize, color: TL.style.color, pos: TL.style.pos,
  }, "导出成片");
}

function tlDetach() {
  if (TL.timer) { clearInterval(TL.timer); TL.timer = null; }
  const ov = $("#subOverlay");
  if (ov) ov.remove();
  if (VID && VID.el) {
    delete VID.el.dataset.path;
    if (App.video) VID.el.src = "/api/media?path=" + enc(App.video.path);
  }
  TL.offset = 0;
}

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
