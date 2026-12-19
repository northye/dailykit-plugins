#!/usr/bin/env node
/* 用 GitHub REST API（Git Data API）把本地目录上传/更新到仓库，走 api.github.com，不依赖 git 连接。
 * 用法：node upload_repo.mjs <本地目录> <owner/repo> [--branch main] [--dry-run]
 * 环境变量：GITHUB_TOKEN
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, basename } from "node:path";

const API = "https://api.github.com";
const args = process.argv.slice(2);
const dir = args[0];
const repo = args[1];
let branch = "main";
let dryRun = false;
const exclude = [];
for (let i = 2; i < args.length; i++) {
  if (args[i] === "--branch") branch = args[++i];
  else if (args[i] === "--dry-run") dryRun = true;
  else if (args[i] === "--exclude") exclude.push(args[++i]);
}
const token = process.env.GITHUB_TOKEN;
if (!token) { console.error("缺少 GITHUB_TOKEN"); process.exit(2); }
if (!dir || !repo) { console.error("用法: node upload_repo.mjs <本地目录> <owner/repo>"); process.exit(2); }

const headers = {
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "dsh-agent",
  "Content-Type": "application/json",
};

async function gh(method, path, body) {
  const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!res.ok) {
    const e = new Error(`${method} ${path} -> ${res.status} ${json?.message || text.slice(0, 200)}`);
    e.status = res.status;
    throw e;
  }
  return json;
}

function walk(root, cur, out) {
  for (const name of readdirSync(cur)) {
    if (name === ".git" || name === "__pycache__" || name === "node_modules") continue;
    const full = join(cur, name);
    const rel = relative(root, full).replace(/\\/g, "/");
    if (exclude.some((x) => rel === x || rel.startsWith(x + "/") || name === x)) continue;
    const st = statSync(full);
    if (st.isDirectory()) walk(root, full, out);
    else out.push({ full, rel, size: st.size });
  }
  return out;
}

const files = walk(dir, dir, []);
console.log(`本地文件 ${files.length} 个，共 ${(files.reduce((a, f) => a + f.size, 0) / 1048576).toFixed(2)} MB`);
if (dryRun) { files.slice(0, 400).forEach((f) => console.log(" ", f.rel, f.size)); process.exit(0); }

// 1) 取仓库当前 ref / 树
let parentSha = null, baseTreeSha = null;
try {
  const ref = await gh("GET", `/repos/${repo}/git/ref/heads/${branch}`);
  parentSha = ref.object.sha;
  const commit = await gh("GET", `/repos/${repo}/git/commits/${parentSha}`);
  baseTreeSha = commit.tree.sha;
} catch (e) {
  if (e.status !== 404 && e.status !== 409) throw e;
  console.log("仓库为空或分支不存在，将创建首个提交");
}

// 2) 逐个文件建 blob（已存在且内容相同的跳过）
const tree = [];
let changed = 0;
for (const f of files) {
  const content = readFileSync(f.full);
  // 大文件用 utf-8 编码走 blob
  const isBin = /\.(zip|png|jpg|jpeg|gif|ico|exe|dll|woff2?|ttf|otf|mp3|mp4)$/i.test(f.rel);
  const blob = await gh("POST", `/repos/${repo}/git/blobs`, {
    content: content.toString("base64"),
    encoding: "base64",
  });
  tree.push({ path: f.rel, mode: "100644", type: "blob", sha: blob.sha });
  changed++;
  if (changed % 50 === 0) console.log(`  blob ${changed}/${files.length}`);
}
console.log(`blob 共 ${tree.length} 个`);

// 3) 建树 / 提交 / 更新 ref
const newTree = await gh("POST", `/repos/${repo}/git/trees`, { tree, ...(baseTreeSha ? { base_tree: baseTreeSha } : {}) });
const msg = parentSha ? `update: 同步 ${files.length} 个文件` : `init: 导入 ${files.length} 个文件`;
const newCommit = await gh("POST", `/repos/${repo}/git/commits`, {
  message: msg, tree: newTree.sha, ...(parentSha ? { parents: [parentSha] } : {}),
});
if (parentSha) {
  await gh("PATCH", `/repos/${repo}/git/refs/heads/${branch}`, { sha: newCommit.sha, force: false });
} else {
  await gh("POST", `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: newCommit.sha });
}
console.log(`已推送到 ${repo}@${branch}: ${newCommit.sha.slice(0, 10)}（${msg}）`);
