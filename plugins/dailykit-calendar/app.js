/* 来自 DailyKit web/views2.js 的日历部分 —— 农历 / 节气 / 节日 / 日记 / 每年固定日期 */
/* ================== 日历 / 分级表 视图 ================== */

/* ------------------------------------------------ 日历 */
const CAL = { y: 0, m: 0, cells: [], notes: {}, ytitle: "", sel: "", today: "", day: {}, info: null, timer: null,
  recur: {}, recurItems: [] };
const RECUR_MONTH_CN = ["正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "腊月"];
const WEEK_HEAD = ["日", "一", "二", "三", "四", "五", "六"];

async function renderCalendar(box) {
  const t = new Date();
  if (!CAL.y) { CAL.y = t.getFullYear(); CAL.m = t.getMonth() + 1; }
  box.innerHTML =
    '<div class="cal-layout">' +
      '<div class="card">' +
        '<div class="cal-head">' +
          '<button class="btn icon" id="calPrev" title="上个月">‹</button>' +
          '<button class="btn icon" id="calNext" title="下个月">›</button>' +
          '<div><div class="cal-title" id="calTitle">—</div><div class="cal-sub" id="calSub"></div></div>' +
          '<div class="spacer"></div>' +
          '<button class="btn sm" id="calRecur">🎂 固定日期</button>' +
          '<button class="btn sm" id="calToday">回到今天</button>' +
        '</div>' +
        '<div class="cal-week">' + WEEK_HEAD.map((w, i) => '<div class="' + (i === 0 || i === 6 ? "we" : "") + '">' + w + '</div>').join("") + '</div>' +
        '<div class="cal-grid" id="calGrid"></div>' +
        '<div class="hint" style="margin-top:12px">点击任意一天写备注或日记；格子里的小字是农历 / 节气 / 节日，右下角的小点表示那天有记录。</div>' +
      '</div>' +
      '<aside class="cal-side">' +
        '<div class="card" id="calDetail"><div class="hint">加载中…</div></div>' +
        '<div class="card"><h4 class="card-title">本月有记录的日子<span class="sub" id="calNoteCount"></span></h4><div id="calMonthNotes"></div></div>' +
      '</aside>' +
    '</div>';

  $("#calPrev").onclick = () => shiftMonth(-1);
  const recurBtn = $("#calRecur");
  if (recurBtn) recurBtn.onclick = () => openRecurModal();
  $("#calNext").onclick = () => shiftMonth(1);
  $("#calToday").onclick = () => { const d = new Date(); loadMonth(d.getFullYear(), d.getMonth() + 1, true); };
  await loadMonth(CAL.y, CAL.m, !CAL.sel);
}

function shiftMonth(delta) {
  let y = CAL.y, m = CAL.m + delta;
  if (m > 12) { m = 1; y++; }
  if (m < 1) { m = 12; y--; }
  loadMonth(y, m, false);
}

async function loadMonth(y, m, selectToday) {
  try {
    const r = await api("/api/calendar?year=" + y + "&month=" + m);
    CAL.y = r.year; CAL.m = r.month; CAL.cells = r.cells || [];
    CAL.notes = r.notes || {}; CAL.ytitle = r.yearTitle || ""; CAL.today = r.today;
  } catch (e) {
    toast("读取日历失败：" + e.message, "err");
    const box = $("#calGrid");
    if (box) box.innerHTML = '<div class="empty" style="grid-column:1/-1;padding:40px 10px">日历数据没读出来<br><span class="hint">' + esc(e.message) + '</span></div>';
    return;
  }
  try {
    const rr = await api("/api/calendar/recur?year=" + CAL.y);
    CAL.recurItems = rr.items || [];
    CAL.recur = {};
    CAL.recurItems.forEach((it) => {
      (CAL.recur[it.date] = CAL.recur[it.date] || []).push(it);
    });
  } catch (e) { CAL.recurItems = []; CAL.recur = {}; }
  $("#calTitle").textContent = CAL.y + " 年 " + CAL.m + " 月";
  $("#calSub").textContent = CAL.ytitle + " · 农历" + (CAL.cells[15] ? CAL.cells[15].lunar.monthName || "" : "");
  let target = CAL.sel;
  const inMonth = CAL.cells.some((c) => c.date === target && c.inMonth);
  if (selectToday || !target || !inMonth) target = (CAL.cells.find((c) => c.date === CAL.today) || {}).date || CAL.cells[0].date;
  paintGrid();
  paintMonthNotes();
  selectDate(target);
}

function paintGrid() {
  const g = $("#calGrid");
  if (!g) return;
  g.innerHTML = CAL.cells.map((c) => {
    const cls = ["cal-cell"];
    if (!c.inMonth) cls.push("dim");
    if (c.week === 6 || c.week === 7) cls.push("weekend");
    if (c.date === CAL.today) cls.push("today");
    if (c.date === CAL.sel) cls.push("sel");
    const n = CAL.notes[c.date];
    if (n) cls.push("imp");
    if (c.festivals && c.festivals.length) cls.push("fest");
    const rec = CAL.recur[c.date];
    if (rec && rec.length) cls.push("recur");
    return '<div class="' + cls.join(" ") + '" data-date="' + c.date + '" title="' + esc(c.lunarText || "") + '">' +
      '<div class="d">' + c.day + '</div>' +
      '<div class="l">' + esc(c.label || "") + '</div>' +
      (rec && rec.length ? '<span class="rcake" title="' + esc(rec[0].title) + '">🎂</span>' : "") +
      (n ? '<span class="dot' + (n.remind ? " imp" : "") + '"></span>' : "") +
      '</div>';
  }).join("");
  $$("#calGrid .cal-cell").forEach((el) => {
    el.onclick = () => selectDate(el.dataset.date);
  });
}

function paintMonthNotes() {
  const box = $("#calMonthNotes");
  const keys = Object.keys(CAL.notes).sort();
  $("#calNoteCount").textContent = keys.length ? keys.length + " 天" : "";
  if (!keys.length) {
    box.innerHTML = '<div class="hint" style="padding:8px 4px">这个月还没有记录。</div>';
    return;
  }
  box.innerHTML = keys.map((k) => {
    const d = parseInt(k.slice(8), 10);
    const n = CAL.notes[k];
    return '<div class="note-item" data-date="' + k + '"><span class="dd">' + d + '日</span>' +
      '<span class="tt">' + esc(n.note || (n.mood != null ? "心情 " + n.mood + " 分" : "（只有日记）")) + '</span></div>';
  }).join("");
  $$("#calMonthNotes .note-item").forEach((el) => el.onclick = () => selectDate(el.dataset.date));
}

async function selectDate(date) {
  if (!date) return;
  CAL.sel = date;
  $$("#calGrid .cal-cell").forEach((el) => el.classList.toggle("sel", el.dataset.date === date));
  const cell = CAL.cells.find((c) => c.date === date);
  CAL.info = cell || null;
  try {
    const r = await api("/api/calendar/day?date=" + enc(date));
    CAL.day = r.day || {};
  } catch (e) { CAL.day = {}; }
  paintDetail();
}

function paintDetail() {
  const box = $("#calDetail");
  const c = CAL.info;
  if (!box || !c) return;
  const lunarText = c.lunar && c.lunar.ok ? c.lunar.text : "";
  const chips = [];
  if (c.jieqi) chips.push('<span class="chip accent">' + esc(c.jieqi) + '</span>');
  (c.festivals || []).forEach((f) => chips.push('<span class="chip accent">' + esc(f) + '</span>'));
  if (c.lunar && c.lunar.ok) chips.push('<span class="chip">' + esc(c.lunar.ganzhi + c.lunar.zodiac + "年") + '</span>');
  box.innerHTML =
    '<div class="day-head"><div class="day-num">' + c.day + '</div>' +
      '<div class="day-meta"><b>' + c.year + " 年 " + c.month + " 月</b> · " + esc(c.weekName) +
      '<br>农历 ' + esc(lunarText) + '</div></div>' +
    '<div class="row wrap" style="gap:6px;margin-bottom:12px">' + chips.join("") + '</div>' +
    (function () {
      const rec = CAL.recur[c.date] || [];
      const mine = CAL.recurItems.filter((x) => x.type === (c.lunar && c.lunar.ok ? "lunar" : "solar"));
      return '<div class="day-recur">' +
        (rec.length
          ? rec.map((x) => '<span class="recur-chip" style="border-color:' + x.color + '">🎂 ' + esc(x.title) +
              '<i>' + esc(x.type === "lunar" ? "农历每年" : "阳历每年") + "</i></span>").join("")
          : '<span class="hint">这天每年没有固定事件</span>') +
        '<button class="btn sm ghost" id="dayRecurBtn">＋ 每年这天</button></div>';
    })() +
    '<div class="day-mood"><span class="em" id="dayMoodEmoji">' + (CAL.day.mood != null ? MOOD_EMOJI[CAL.day.mood] : "🙂") + '</span>' +
      '<input type="range" id="dayMood" min="0" max="10" step="1" value="' + (CAL.day.mood != null ? CAL.day.mood : 5) + '">' +
      '<b id="dayMoodVal">' + (CAL.day.mood != null ? CAL.day.mood : "—") + '</b></div>' +
    '<div class="field"><label>这天是什么日子</label>' +
      '<input type="text" id="dayNote" maxlength="120" placeholder="例如：妈妈生日 / 交房租 / 体检" value="' + esc(CAL.day.note || "") + '"></div>' +
    '<div class="field"><label>日记 / 计划</label>' +
      '<textarea id="dayDiary" placeholder="今天想做的事、心情、计划…">' + esc(CAL.day.diary || "") + '</textarea></div>' +
    '<div class="row"><span class="hint" id="dayState">自动保存</span><div class="spacer"></div>' +
      '<button class="btn sm' + (CAL.day.remind ? " primary" : "") + '" id="dayRemind">' + (CAL.day.remind ? "★ 已标记重要" : "☆ 标记重要") + '</button></div>';

  const note = $("#dayNote"), diary = $("#dayDiary"), state = $("#dayState");
  const save = async (patch) => {
    CAL.day = Object.assign({}, CAL.day, patch);
    if (CAL.day.note || CAL.day.diary || CAL.day.remind || CAL.day.mood != null) {
      CAL.notes[CAL.sel] = { note: CAL.day.note || "", remind: !!CAL.day.remind, mood: CAL.day.mood };
    } else {
      delete CAL.notes[CAL.sel];
    }
    paintGrid();
    paintMonthNotes();
    state.textContent = "保存中…";
    try {
      const r = await api("/api/calendar/day", { method: "POST", body: Object.assign({ date: CAL.sel }, patch) });
      CAL.day = r.day || CAL.day;
      state.textContent = "已保存 " + new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
      if (typeof miniCalLoad === "function") miniCalLoad();

    } catch (e) { state.textContent = "保存失败"; }
  };
  const debounce = (patch) => {
    clearTimeout(CAL.timer);
    state.textContent = "输入中…";
    CAL.timer = setTimeout(() => save(patch), 650);
  };
  const dm = $("#dayMood");
  if (dm) dm.oninput = () => {
    const v = parseInt(dm.value, 10);
    $("#dayMoodVal").textContent = v;
    $("#dayMoodEmoji").textContent = MOOD_EMOJI[v];
    debounce({ mood: v });
  };
  const rb = $("#dayRecurBtn");
  if (rb) rb.onclick = () => {
    const c2 = CAL.info;
    const lunar = c2 && c2.lunar && c2.lunar.ok ? c2.lunar : null;
    openRecurModal({
      date: CAL.sel,
      title: (CAL.day.note || "").trim(),
      type: lunar ? "lunar" : "solar",
      month: lunar ? lunar.lmonth : c2.month,
      day: lunar ? lunar.lday : c2.day,
      leap: !!(lunar && lunar.leap),
    });
  };
  note.oninput = () => debounce({ note: note.value });
  diary.oninput = () => debounce({ diary: diary.value });
  $("#dayRemind").onclick = () => {
    const next = !CAL.day.remind;
    save({ remind: next });
    paintDetail();
  };
}


/* ------------------------------------------------ 每年固定日期 */
function openRecurModal(preset) {
  let editing = null;
  let type = (preset && preset.type) || "solar";
  let month = (preset && preset.month) || 1;
  let day = (preset && preset.day) || 1;
  let leap = !!(preset && preset.leap);
  let title = (preset && preset.title) || "";

  const m = modal('<div id="recurBox"></div>', {
    title: "每年固定日期",
    footer: '<div class="spacer"></div><button class="btn primary" id="recurClose">关闭</button>',
  });
  const box = m.root.querySelector("#recurBox");
  m.root.querySelector("#recurClose").onclick = m.close;

  const dayOptions = () => {
    let h = "";
    for (let i = 1; i <= 30; i++) {
      const label = type === "lunar" ? lunarDayName(i) : i + " 日";
      h += '<option value="' + i + '"' + (i === day ? " selected" : "") + ">" + label + "</option>";
    }
    return h;
  };
  const monthOptions = () => {
    let h = "";
    for (let i = 1; i <= 12; i++) {
      const label = type === "lunar" ? RECUR_MONTH_CN[i - 1] : i + " 月";
      h += '<option value="' + i + '"' + (i === month ? " selected" : "") + ">" + label + "</option>";
    }
    return h;
  };

  function paint() {
    box.innerHTML =
      '<div class="recur-form">' +
        '<div class="field"><label>是什么日子</label>' +
          '<input type="text" id="rcTitle" maxlength="20" placeholder="例如：妈妈生日" value="' + esc(title) + '"></div>' +
        '<div class="row wrap" style="gap:10px;align-items:center">' +
          '<div class="seg" id="rcType">' +
            '<button data-t="solar" class="' + (type === "solar" ? "on" : "") + '">阳历</button>' +
            '<button data-t="lunar" class="' + (type === "lunar" ? "on" : "") + '">农历</button>' +
          "</div>" +
          '<select id="rcMonth">' + monthOptions() + "</select>" +
          '<select id="rcDay">' + dayOptions() + "</select>" +
          (type === "lunar" ? '<label class="rc-leap"><input type="checkbox" id="rcLeap"' + (leap ? " checked" : "") + "> 闰月</label>" : "") +
        "</div>" +
        '<div class="row" style="margin-top:10px;gap:8px">' +
          '<button class="btn primary" id="rcSave">' + (editing ? "保存修改" : "添加") + "</button>" +
          (editing ? '<button class="btn" id="rcCancel">取消编辑</button>' : "") +
        "</div>" +
        '<div class="hint" style="margin-top:8px">勾选农历的话，每年会按农历换算成当年的公历那天（闰月会自动处理）。</div>' +
      "</div>" +
      '<div class="recur-list"><div class="hint" style="margin:10px 0 6px">今年已标记的固定日期（' + CAL.y + ' 年）</div>' +
      (CAL.recurItems.length
        ? CAL.recurItems.map((it) =>
            '<div class="recur-item" data-id="' + it.id + '">' +
              '<span class="ri-dot" style="background:' + it.color + '"></span>' +
              '<span class="ri-title">' + esc(it.title) + "</span>" +
              '<span class="ri-type">' + (it.type === "lunar" ? "农历" : "阳历") + "</span>" +
              '<span class="ri-date">' + esc(it.label) + " → " + esc(it.date.slice(5)) + "</span>" +
              '<button class="ri-del" data-del="' + it.id + '">×</button>' +
            "</div>").join("")
        : '<div class="hint">还没有。上面填一个再点「添加」就行。</div>') +
      "</div>";

    const t = box.querySelector("#rcTitle");
    t.oninput = () => { title = t.value; };
    box.querySelectorAll("#rcType button").forEach((b) => b.onclick = () => {
      type = b.dataset.t;
      if (type === "solar" && month === 12 && day > 31) day = 28;
      paint();
      box.querySelector("#rcTitle").focus();
    });
    box.querySelector("#rcMonth").onchange = (e) => { month = parseInt(e.target.value, 10); };
    box.querySelector("#rcDay").onchange = (e) => { day = parseInt(e.target.value, 10); };
    const lk = box.querySelector("#rcLeap");
    if (lk) lk.onchange = () => { leap = lk.checked; };
    box.querySelector("#rcSave").onclick = saveIt;
    const cc = box.querySelector("#rcCancel");
    if (cc) cc.onclick = () => { editing = null; paint(); };
    box.querySelectorAll("[data-del]").forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      if (!confirm("删掉这个固定日期？")) return;
      await api("/api/calendar/recur/delete", { method: "POST", body: { id: b.dataset.del } });
      await refreshRecur();
      paint();
    });
    box.querySelectorAll(".recur-item").forEach((el) => el.onclick = () => {
      const it = CAL.recurItems.find((x) => x.id === el.dataset.id);
      if (!it) return;
      editing = it.id;
      title = it.title; type = it.type; month = it.month; day = it.day; leap = !!it.leap;
      paint();
    });
  }

  async function saveIt() {
    const name = (box.querySelector("#rcTitle").value || "").trim();
    if (!name) return toast("先写个名字，比如「妈妈生日」", "err");
    if (month === 2 && day === 30) day = 28;
    try {
      await api("/api/calendar/recur", { method: "POST", body: {
        id: editing || undefined, title: name, type: type, month: month, day: day, leap: leap,
      } });
      editing = null;
      title = "";
      await refreshRecur();
      await loadMonth(CAL.y, CAL.m, false);
      toast("已保存，以后每年都会标出来", "ok");
      paint();
    } catch (e) { toast("保存失败：" + e.message, "err"); }
  }

  paint();
  setTimeout(() => { const el = box.querySelector("#rcTitle"); if (el) el.focus(); }, 60);
}

function lunarDayName(n) {
  const cn = "一二三四五六七八九十";
  if (n === 10) return "初十";
  if (n < 10) return "初" + cn[n - 1];
  if (n === 20) return "二十";
  if (n < 20) return "十" + cn[n - 11];
  if (n === 30) return "三十";
  return "廿" + cn[n - 21];
}

async function refreshRecur() {
  try {
    const rr = await api("/api/calendar/recur?year=" + CAL.y);
    CAL.recurItems = rr.items || [];
    CAL.recur = {};
    CAL.recurItems.forEach((it) => { (CAL.recur[it.date] = CAL.recur[it.date] || []).push(it); });
    paintGrid();
  } catch (e) {}
}

/* ---- 插件入口 ---- */
DkHost.ready(() => { renderCalendar($("#view")); });
