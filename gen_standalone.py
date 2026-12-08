#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 6 个版本页打包成自包含单文件 HTML（内联 CSS/JS），下载一个文件即可离线使用。"""
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "standalone")
os.makedirs(OUT, exist_ok=True)

css = open(os.path.join(ROOT, "app.css"), encoding="utf-8").read()
layouts = open(os.path.join(ROOT, "layouts.js"), encoding="utf-8").read()
app = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read()

# 防止脚本内容里的字面量提前闭合 <script> 标签
def js_safe(s):
    return s.replace("</script", "<\\/script")

for key in ["classroom", "lecture", "theater", "roundtable", "conference", "workshop"]:
    src = open(os.path.join(ROOT, key + ".html"), encoding="utf-8").read()
    out = src.replace(
        '<link rel="stylesheet" href="app.css">',
        "<style>\n" + css + "\n</style>",
    )
    out = out.replace(
        '<script src="layouts.js"></script>',
        "<script>\n" + js_safe(layouts) + "\n</script>",
    )
    out = out.replace(
        '<script src="app.js"></script>',
        "<script>\n" + js_safe(app) + "\n</script>",
    )
    # 单文件版没有其它布局页：隐藏版本下拉，并把「说明」改成纯本布局说明
    out = out.replace(
        "</style>",
        "\n  /* 单文件版只含当前布局，隐藏版本切换 */\n  #versionSel{display:none}\n</style>",
        1,
    )
    # app.js 中原来的 helpBtn 弹出的是六版本说明，这里覆盖为单文件版说明
    help_override = """<script>
document.getElementById('helpBtn').onclick=function(){
  var L=window.SEAT_LAYOUTS[document.body.dataset.layout||'classroom'];
  window.alert('座位图使用说明（单文件版 · 仅含「'+L.name+'」布局）\\n\\n'
    +'1. 用「门（两侧）」模式点教室墙边可移动门；再用「🚪 门在」切换门的侧边。\\n'
    +'2. 用「🪑 我的座位」模式点座位，标记你坐的位置。\\n'
    +'3. 「＋ 加同学」输入名字，可在图上标出朋友的位置。\\n'
    +'4. 可调排数、列数、过道开关与宽窄。\\n'
    +'5. 点「生成图片」→ 保存或转发到 QQ / 微信。\\n\\n'
    +'本文件为自包含单文件版，离线可用。其它布局请到仓库下载对应 HTML。');
};
</script>
"""
    out = out.replace("</body>", help_override + "</body>")
    path = os.path.join(OUT, "standalone-" + key + ".html")
    open(path, "w", encoding="utf-8").write(out)
    print("standalone-" + key + ".html", len(out), "bytes")

# index.html 不含 JS，仅内联 CSS；卡片改成指向 Release 的单文件直链
import re
src = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
idx = src.replace('<link rel="stylesheet" href="app.css">', "<style>\n" + css + "\n</style>")
idx = re.sub(
    r'href="(\w+)\.html"',
    r'href="https://github.com/jiyeguang25/seat-finder/releases/latest/download/standalone-\1.html"',
    idx,
)
open(os.path.join(OUT, "standalone-index.html"), "w", encoding="utf-8").write(idx)
print("standalone-index.html", len(idx), "bytes")
