# -*- coding: utf-8 -*-
"""模板后端：接口地址统一是 /api/plugin/<插件id>/..."""
import os


def register(api):
    api.route("GET", "/hello", hello)
    api.route("POST", "/save", save)


def hello(params):
    name = str(params.get("name") or "世界").strip()[:40] or "世界"
    return {"ok": True, "text": "你好，%s！" % name}


def save(params):
    body = params.get("body") or {}
    path = os.path.join(api.data_dir(), "store.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(str(body.get("text") or ""))
    api.log("saved to", path)
    return {"ok": True}
