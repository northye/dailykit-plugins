/* 从 DailyKit web/notes.js 抽出的通用「保存库」选择器：多选 / 删除 / 分组。 */
/* ================== 通用「保存库」：多选 / 删除 / 分组 ================== */
async function libPick(opts) {
  const kind = opts.kind || null;
  const title = opts.title || "打开";
  let group = "";
  let sel = [];
  let items = [];

  const m = modal('<div id="libBox"></div>', {
    title: title,
    wide: true,
    footer: '<div class="spacer"></div><button class="btn" id="libClose">关闭</button>',
  });
  const root = m.root;
  const box = root.querySelector("#libBox");
  root.querySelector("#libClose").onclick = m.close;

  async function load() {
    try {
      const r = await api("/api/projects" + (kind ? "?kind=" + kind : ""));
      items = r.projects || [];
    } catch (e) { items = []; }
  }

  function paint() {
    const groups = Array.from(new Set(items.map((p) => p.group).filter(Boolean)));
    const shown = items.filter((p) => !group || p.group === group);
    box.innerHTML =
      '<div class="lib-bar">' +
        '<div class="note-groups">' +
          '<button class="ng' + (!group ? " on" : "") + '" data-g="">全部 ' + items.length + '</button>' +
          groups.map((g) => '<button class="ng' + (group === g ? " on" : "") + '" data-g="' + esc(g) + '">' + esc(g) + '</button>').join("") +
        '</div>' +
        '<div class="spacer"></div>' +
        '<button class="btn sm" id="libAll">全选</button>' +
        '<button class="btn sm" id="libGroup">归到组…</button>' +
        '<button class="btn sm danger" id="libDel">删除选中</button>' +
      '</div>' +
      '<div class="lib-count hint">' + (sel.length ? "已选 " + sel.length + " 个" : "勾选后可以批量删除或分组") + '</div>' +
      '<div class="lib-list">' +
        (shown.length ? shown.map((p) =>
          '<div class="lib-item' + (sel.indexOf(p.id) >= 0 ? " on" : "") + '" data-id="' + p.id + '">' +
            '<input type="checkbox" class="lib-ck"' + (sel.indexOf(p.id) >= 0 ? " checked" : "") + ' data-cid="' + p.id + '">' +
            '<div class="lib-body"><div class="lib-name">' + esc(p.name || "未命名") +
              (p.group ? ' <span class="ni-g">' + esc(p.group) + "</span>" : "") + '</div>' +
              '<div class="lib-sub">' + esc(p.summary || "") + " · " +
              new Date((p.updatedAt || 0) * 1000).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) +
            '</div></div></div>').join("")
          : '<div class="hint" style="padding:16px">' + (opts.emptyHint || "还没有保存过") + "</div>") +
      '</div>';

    box.querySelectorAll(".ng").forEach((b) => b.onclick = () => { group = b.dataset.g; paint(); });
    box.querySelectorAll(".lib-item").forEach((el) => el.onclick = async (e) => {
      if (e.target.classList.contains("lib-ck")) return;
      const doc = await api("/api/project?id=" + el.dataset.id);
      m.close();
      opts.onPick(doc, el.dataset.id);
    });
    box.querySelectorAll(".lib-ck").forEach((ck) => ck.onchange = () => {
      const id = ck.dataset.cid;
      const i = sel.indexOf(id);
      if (ck.checked && i < 0) sel.push(id);
      if (!ck.checked && i >= 0) sel.splice(i, 1);
      paint();
    });
    const all = box.querySelector("#libAll");
    if (all) all.onclick = () => {
      sel = sel.length === shown.length ? [] : shown.map((p) => p.id);
      paint();
    };
    const del = box.querySelector("#libDel");
    if (del) del.onclick = async () => {
      if (!sel.length) return toast("先勾选要删的", "err");
      if (!confirm("删除选中的 " + sel.length + " 个？删了找不回来")) return;
      await api("/api/projects/delete", { method: "POST", body: { ids: sel } });
      sel = [];
      await load();
      paint();
      toast("已删除", "ok");
      if (opts.onChange) opts.onChange();
    };
    const grp = box.querySelector("#libGroup");
    if (grp) grp.onclick = async () => {
      if (!sel.length) return toast("先勾选要归组的", "err");
      const name = prompt("组名（留空 = 取消分组）", "");
      if (name === null) return;
      await api("/api/projects/group", { method: "POST", body: { ids: sel, group: name.trim() } });
      sel = [];
      await load();
      paint();
      toast(name.trim() ? "已归到「" + name.trim() + "」" : "已取消分组", "ok");
      if (opts.onChange) opts.onChange();
    };
  }

  await load();
  paint();
}
