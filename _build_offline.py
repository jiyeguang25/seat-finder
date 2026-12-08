#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""构建纯离线单文件版：一个 HTML 内含 6 种布局，无网络依赖、无 GitHub 链接。"""
import os, re

ROOT = os.path.dirname(os.path.abspath(__file__))

def read(name):
    with open(os.path.join(ROOT, name), encoding='utf-8') as f:
        return f.read()

css = read('app.css')
layouts = read('layouts.js')
app = read('app.js')

# 去 GitHub：REPO_URL 改为空、分享文本去掉链接、图片页脚改为普通说明
app = app.replace("var REPO_URL = 'https://github.com/jiyeguang25/seat-finder';",
                  "var REPO_URL = '';")
app = app.replace("txt(c,REPO_URL,W/2,H-18,14,'#b9c0bb','');",
                  "txt(c,'教室座位图 · 离线生成',W/2,H-18,14,'#b9c0bb','');")
app = app.replace("text:'我在教室的位置 · 位置链接：'+shareLink()",
                  "text:'我在教室的位置'")
# 离线版没有位置链接功能：shareLink 不再构造 GitHub Pages URL，只返回当前页地址
app = app.replace("base='https://jiyeguang25.github.io/seat-finder/'+key+'.html';",
                  "base=location.href;")
app = app.replace("\\n\\n开源地址：'+REPO_URL", "'")
# 去 GitHub 按钮绑定（HTML 里不再有该按钮，保险起见保留空实现）
app = app.replace("document.getElementById('repoBtn').onclick=function(){ window.open(REPO_URL,'_blank'); };",
                  "var repoBtnTmp=document.getElementById('repoBtn'); if(repoBtnTmp) repoBtnTmp.onclick=function(){};")
# 离线版没有「复制位置链接」按钮，去掉其事件绑定避免空元素报错
app = app.replace("document.getElementById('copyLinkBtn').onclick=function(){",
                  "var copyLinkTmp=document.getElementById('copyLinkBtn'); if(copyLinkTmp) copyLinkTmp.onclick=function(){")
# 单文件版：所有布局都在同一个 HTML 里，允许下拉直接切换 body 的 data-layout，不跳页
app = app.replace(
  "sel.addEventListener('change',function(){ if(sel.value) location.href=sel.value; });",
  """sel.addEventListener('change',function(){
    var k=String(sel.value||'').replace(/\\.html$/,''); if(!k||!window.SEAT_LAYOUTS[k]) return;
    document.body.dataset.layout=k;
    LAYOUT=window.SEAT_LAYOUTS[k];
    applyLayout(k);
    syncUI(); requestAnimationFrame(fit);
    toast('已切换：'+LAYOUT.name);
  });""")
# 注入独立布局应用函数（从 layouts.js 的布局表重置几何参数）
app = app.replace(
  "/* ---------- 绘制原术 ---------- */".replace('术','原'),
  "/* ---------- 绘制原语 ---------- */")
inject = """
function applyLayout(k){
  var L=window.SEAT_LAYOUTS[k]||window.SEAT_LAYOUTS['classroom'];
  /* 不同布局使用不同的默认排数/列数/过道偏好，并夹到该布局自身范围 */
  var defs={classroom:[10,6,true],lecture:[10,8,false],theater:[12,14,false],
            roundtable:[4,6,false],conference:[5,6,false],workshop:[3,5,false]};
  var d=defs[k]||defs.classroom, cp=caps();
  state.rows=clamp(d[0],cp.rows[0],cp.rows[1]);
  state.cols=clamp(d[1],cp.cols[0],cp.cols[1]);
  state.aisles=d[2]&&cp.aisle!==false;
  state.aisleW=58; state.doorSide='left';
  state.doors=defaultDoors(state.doorSide);
  state.seats=[]; state.people=[{id:'p1',name:'我',color:PALETTE[0]}];
  state.activeId='p1'; history=[]; if(typeof eggTaps!=='undefined') eggTaps=0;
}
"""
app = app.replace("/* ---------- 绘制原语 ---------- */", inject + "\n/* ---------- 绘制原语 ---------- */")

def js_safe(s):
    return s.replace('</script', '<\\/script')

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#2f4f43">
<meta name="description" content="教室座位图 · 纯离线单文件版">
<title>教室座位图 · 离线版</title>
<style>
__CSS__
  /* 离线版：无 GitHub 元素 */
  #versionSel{max-width:140px}
  .cols-hint{text-align:center;font-size:11px;color:#9a9a8c;padding:2px 12px 0;min-height:14px}
  #hint .hint-sub{color:#a3a89f;font-size:11px}
</style>
</head>
<body data-layout="classroom">
<div id="app">
  <header>
    <h1>教室座位图<small>离线版 · 无需联网</small></h1>
    <div class="topbar">
      <select id="versionSel" aria-label="切换布局"></select>
      <div class="help" id="helpBtn">说明</div>
    </div>
  </header>

  <div id="stage"><canvas id="cv"></canvas></div>
  <div id="hint"></div>

  <div class="bar" id="modes">
    <div class="mode" data-m="door"><span class="em">🚪</span>门（两侧）</div>
    <div class="mode on" data-m="seat"><span class="em">🪑</span>我的座位</div>
  </div>

  <div id="peopleWrap"></div>

  <div class="mini">
    <button id="undoBtn">↶ 撤销</button>
    <button id="clearBtn">✕ 清空重来</button>
    <button id="rowsBtn">🔢 排数：<span id="rowsVal">10</span></button>
    <button id="colsBtn">🔢 <span id="colsLabel">列数：</span><span id="colsVal">6</span></button>
    <button id="aisleBtn">🛤️ 过道：<span id="aisleVal">开</span></button>
    <button id="aisleWBtn">↔ 过道宽：<span id="aisleWVal">中</span></button>
    <button id="doorSideBtn">🚪 门在：<span id="doorSideVal">左侧</span></button>
    <button id="numBtn">#️⃣ 座位编号：<span id="numVal">关</span></button>
  </div>

  <div id="colsHint" class="cols-hint">每排座位数量</div>
  <button class="gen" id="genBtn">生成图片 →</button>
</div>

<div id="modal" class="hidden">
  <div class="sheet">
    <div class="t">座位图已生成</div>
    <img id="preview" alt="教室座位图">
    <div class="note">长按图片可保存或转发到 QQ / 微信。若无法直接分享，请先保存图片，再从相册发送。</div>
    <div class="acts">
      <button id="saveBtn">保存图片</button>
      <button class="primary" id="shareBtn">分享到 QQ 等</button>
      <button id="backBtn">继续编辑</button>
    </div>
  </div>
</div>

<div id="nameBox" class="hidden">
  <div class="box">
    <div style="font-weight:700;margin-bottom:10px;">添加同学（占座）</div>
    <input id="nameInput" maxlength="6" placeholder="输入名字，如：小明">
    <div class="row"><button class="no" id="nameNo">取消</button><button class="ok" id="nameOk">确定</button></div>
  </div>
</div>

<div class="toast" id="toast"></div>

<script>
__LAYOUTS__
</script>
<script>
__APP__
</script>
<script>
/* 离线版帮助说明：覆盖 app.js 的六版本说明 */
document.getElementById('helpBtn').onclick=function(){
  var L=window.SEAT_LAYOUTS[document.body.dataset.layout||'classroom'];
  window.alert('座位图使用说明（离线版）\\n\\n'
    +'当前布局：'+L.name+'\\n\\n'
    +'1. 顶部下拉可切换 6 种教室/会议布局。\\n'
    +'2. 选「🚪 门（两侧）」点墙边可移动门；用「🚪 门在」切换门的侧边。\\n'
    +'3. 选「🪑 我的座位」点座位，标记你坐的位置；「＋加同学」可标出朋友位置。\\n'
    +'4. 可调排数（3–20）、列数（3–12）、过道开关与宽窄；大学教室为左中右三块+两条过道，默认 10 排×6 座。画布会随排数自动变高，不挤压桌面和过道。\\n'
    +'5. 点「生成图片」→ 保存或转发到 QQ / 微信。\\n'
    +'6. 「我」只能标一个位置，重复点同一人是移动，点已被占的座位会提示。\\n'
    +'7. 点「#️⃣ 座位编号」可在座位上显示「排-座」号（如 3-2），发图后说「我在 3-2」朋友一眼就能找到。\\n'
    +'8. 标记的人与座位会自动保存在本机，刷新/误关不丢；清空重来会删除。\\n\\n'
    +'本文件完全离线：所有数据只在你手机里，不联网、不上传。');
};
</script>
</body>
</html>
"""
html = (html.replace('__CSS__', css)
            .replace('__LAYOUTS__', js_safe(layouts))
            .replace('__APP__', js_safe(app)))

out = os.path.join(ROOT, '座位图-离线版.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('built', out, len(html), 'bytes')
