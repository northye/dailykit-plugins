/* 模板前端：页面根是 #view，所有渲染都往它里面写。 */
DkHost.ready(() => {
  const view = $("#view");
  view.innerHTML =
    '<div class="card"><h4 class="card-title">我的插件<span class="sub">示例</span></h4>' +
    '<div class="field"><label>输入一个名字</label><input type="text" id="nm" placeholder="世界"></div>' +
    '<button class="btn primary" id="go">打个招呼</button>' +
    '<div id="out" class="hint" style="margin-top:12px"></div></div>';

  $("#go").onclick = async () => {
    try {
      const r = await api("/api/plugin/my-plugin/hello?name=" + enc($("#nm").value.trim()));
      $("#out").textContent = r.text;
      toast("完成", "ok");
    } catch (e) {
      toast("出错了：" + e.message, "err");
    }
  };
});
