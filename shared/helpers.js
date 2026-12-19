/* 绘图 / 导出小工具：多个插件共用（独立于 dk.js，避免循环依赖） */
const PALETTE = ["#ff5d8f", "#ff8a3d", "#ffd166", "#5ee08a", "#4fc3f7", "#a06bff", "#f472b6", "#94a3b8", "#22d3ee", "#f97316"];

function cssVar(name, fb) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fb;
}
function hexA(hex, a) {
  const h = (hex || "#7c8cff").replace("#", "");
  const n = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  const r = parseInt(n.slice(0, 2), 16) || 0, g = parseInt(n.slice(2, 4), 16) || 0, b = parseInt(n.slice(4, 6), 16) || 0;
  return "rgba(" + r + "," + g + "," + b + "," + a + ")";
}
function roundRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function clipText(c, text, maxW) {
  let t = text || "";
  if (c.measureText(t).width <= maxW) return t;
  while (t.length > 1 && c.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
function exportCanvas(canvas, filename) {
  if (!canvas) return;
  try {
    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename.replace(/[\\/:*?"<>|]/g, "_");
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/png");
  } catch (e) { toast("导出失败: " + e.message, "err"); }
}