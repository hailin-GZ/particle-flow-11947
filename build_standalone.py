#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 index.html 与同目录的 data.js、core.js 合并为单文件 standalone.html。

用法（在项目根目录）：python build_standalone.py
规则：把 <script src="data.js"></script> / <script src="core.js"></script>
替换为内联 <script>…</script>；若脚本内容中出现 </script 会直接报错，避免破坏 HTML。
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "index.html"
OUT = ROOT / "standalone.html"


def inline(html: str, name: str) -> str:
    tag = '<script src="%s"></script>' % name
    if tag not in html:
        raise SystemExit("index.html 中找不到 " + tag)
    code = (ROOT / name).read_text(encoding="utf-8")
    if re.search(r"</script", code, re.I):
        raise SystemExit(name + " 含有 </script，不能直接内联")
    return html.replace(tag, "<script>\n/* ==== 内联 " + name + " ==== */\n" + code + "\n</script>")


def main() -> int:
    html = SRC.read_text(encoding="utf-8")
    html = inline(html, "data.js")
    html = inline(html, "core.js")
    OUT.write_text(html, encoding="utf-8", newline="\n")
    print("standalone.html 已生成：%d 字节（内联 data.js + core.js）" % OUT.stat().st_size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
