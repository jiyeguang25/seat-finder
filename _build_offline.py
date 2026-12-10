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
# 迭代1：分享时附带文字座位描述（离线版）
app = app.replace("text:'我在教室的位置\\n'+seatDescription()",
                  "text:'我在教室的位置\\n'+seatDescription()")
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
# 文字描述与短码的 copy 按钮在离线版存在，无需替换；保险起见仅处理 link 按钮
# 单文件版：app.js 里的 versionSel 处理器已自带 standalone 就地切换 + 记住布局，无需替换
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
  /* 切换布局必须清掉上一布局的专属配置，否则旧的块行列(如第三块0列)会压到新布局造成「座位不见」 */
  state.blockRows=null; state.blockCols=null; state.outerArc=false;
  state.doors=defaultDoors(state.doorSide);
  state.seats=[]; state.people=[{id:'p1',name:'我',color:PALETTE[0]}];
  state.activeId='p1'; history=[]; if(typeof eggTaps!=='undefined') eggTaps=0;
}
"""
app = app.replace("/* ---------- 绘制原语 ---------- */", inject + "\n/* ---------- 绘制原语 ---------- */")

# 修复旧配置残留导致缺座：给本地/导出配置加块级版本标记 v:2；
# 旧配置（无标记）里残留的 bc:[1,4,0]（第三块 0 列=空）在启动时被忽略，回退自动均分。
app = app.replace("JSON.stringify({r:state.rows,c:state.cols",
                  "JSON.stringify({v:2,r:state.rows,c:state.cols")
app = app.replace("cfg:{r:state.rows,c:state.cols",
                  "cfg:{v:2,r:state.rows,c:state.cols")
app = app.replace(
  "state.blockRows=Array.isArray(c.br)&&c.br.length===3?c.br.map(function(v){return clampCfg(v,0,20,0);}):null;\n  state.blockCols=Array.isArray(c.bc)&&c.bc.length===3?c.bc.map(function(v){return clampCfg(v,0,12,0);}):null;\n  state.outerArc=!!c.oa;",
  "var legacyCfg=(c.v!==2); /* 旧配置无块级版本：忽略残留三块行列，避免右侧空块 */\n  state.blockRows=(!legacyCfg&&Array.isArray(c.br)&&c.br.length===3)?c.br.map(function(v){return clampCfg(v,0,20,0);}):null;\n  state.blockCols=(!legacyCfg&&Array.isArray(c.bc)&&c.bc.length===3)?c.bc.map(function(v){return clampCfg(v,0,12,0);}):null;\n  state.outerArc=legacyCfg?false:!!c.oa;")

def js_safe(s):
    # 只转义真实的 </script 结束标签，保留 app.js 里 serializeDoc 需要的 <\/script 写法
    return re.sub(r'</script', '<\\\\/script', s, flags=re.I)

html = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#2f4f43">
<meta name="description" content="教室座位图 · 纯离线单文件版">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='9' fill='%232f4f43'/%3E%3Crect x='8' y='7' width='24' height='4' rx='2' fill='%23e8e2d5'/%3E%3Cg fill='%23cfd8d2'%3E%3Crect x='8' y='15' width='6' height='6' rx='1.5'/%3E%3Crect x='17' y='15' width='6' height='6' rx='1.5'/%3E%3Crect x='26' y='15' width='6' height='6' rx='1.5'/%3E%3Crect x='8' y='25' width='6' height='6' rx='1.5'/%3E%3Crect x='26' y='25' width='6' height='6' rx='1.5'/%3E%3C/g%3E%3Ccircle cx='20' cy='28' r='3.6' fill='%23e5484d'/%3E%3C/svg%3E">
<title>教室座位图 · 离线版</title>
<style>
__CSS__
  /* 离线版：无 GitHub 元素 —— 重排顶部：图标+标题+说明一行，下拉独占一行且加大易点 */
  header{flex-wrap:wrap;gap:6px;padding-bottom:10px}
  .hdr-top{display:flex;align-items:center;gap:9px;width:100%;min-width:0}
  .hdr-top .app-icon{width:30px;height:30px;flex:0 0 30px;display:block}
  .hdr-top .app-icon svg{width:100%;height:100%;display:block;border-radius:8px}
  .hdr-top h1{flex:1 1 auto;min-width:0}
  .hdr-top .help{flex:0 0 auto}
  header .topbar{width:100%;display:flex}
  #versionSel{flex:1 1 auto;width:100%;max-width:none;min-height:40px;font-size:15px;padding:8px 12px;border:1.5px solid #d6d2c8;border-radius:10px;background:#faf9f6;color:#26302c;appearance:none;-webkit-appearance:none;background-image:url("data:image/svg+xml;charset=utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%237a837e' stroke-width='1.6' fill='none'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center}
  .cols-hint{text-align:center;font-size:11px;color:#9a9a8c;padding:2px 12px 0;min-height:14px}
  #hint .hint-sub{color:#a3a89f;font-size:11px}
  /* 编辑态三重信号：画布描边 + 顶部横幅 + 常驻完成按钮 */
  #stage.editing #cv{box-shadow:0 0 0 3px #c98a2b,0 6px 24px rgba(0,0,0,.10)}
  #editBanner{flex:0 0 auto;margin:2px 14px 0;padding:8px 10px;border-radius:10px;background:#fff6e8;border:1.5px solid #e8cf9f;color:#8a6420;font-size:12px;line-height:1.5;text-align:center}
  #editBanner.hidden{display:none}
  #editBanner button{margin-left:6px;border:0;border-radius:8px;background:#8a6420;color:#fff;font-size:12px;font-weight:700;padding:5px 12px;cursor:pointer}
  /* 我的教室：多套样式本地管理 */
  #roomsBox{position:fixed;inset:0;background:rgba(20,26,23,.5);display:flex;align-items:center;justify-content:center;z-index:61;padding:16px}
  #roomsBox.hidden{display:none}
  #roomsBox .box{background:#fff;border-radius:16px;padding:18px;width:100%;max-width:400px;max-height:88vh;overflow:auto}
  .rooms-tip{font-size:12px;color:#7a837e;margin-bottom:12px;line-height:1.5}
  .rooms-new{display:flex;gap:8px;margin-bottom:12px}
  .rooms-new input{flex:1;min-width:0;border:1px solid #e3e0d8;border-radius:10px;padding:9px 10px;font-size:14px;outline:none}
  .rooms-new button{border:0;border-radius:10px;padding:0 14px;font-size:14px;font-weight:600;color:#fff;background:#2f4f43;cursor:pointer;white-space:nowrap}
  .rooms-list{max-height:46vh;overflow:auto;margin-bottom:12px}
  .rooms-item{display:flex;align-items:center;gap:8px;border:1px solid #e3e0d8;border-radius:11px;padding:9px 10px;margin-bottom:8px}
  .rooms-item-info{flex:1;min-width:0}
  .rooms-item-name{font-size:14px;font-weight:600;color:#26302c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .rooms-item-meta{font-size:11px;color:#8b948e;margin-top:2px}
  .rooms-use,.rooms-del{border:0;border-radius:8px;padding:8px 11px;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}
  .rooms-use{background:#2f4f43;color:#fff}
  .rooms-del{background:#f0efec;color:#8b4a4a}
  .rooms-empty{font-size:13px;color:#9aa39d;text-align:center;padding:18px 8px;line-height:1.6}
</style>
</head>
<body data-layout="classroom">
<div id="app">
  <header>
    <div class="hdr-top">
      <span class="app-icon" aria-hidden="true"><svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
        <rect width="40" height="40" rx="9" fill="#2f4f43"/>
        <rect x="8" y="7" width="24" height="4" rx="2" fill="#e8e2d5"/>
        <g fill="#cfd8d2"><rect x="8" y="15" width="6" height="6" rx="1.5"/><rect x="17" y="15" width="6" height="6" rx="1.5"/><rect x="26" y="15" width="6" height="6" rx="1.5"/><rect x="8" y="25" width="6" height="6" rx="1.5"/><rect x="26" y="25" width="6" height="6" rx="1.5"/></g>
        <circle cx="20" cy="28" r="3.6" fill="#e5484d"/>
      </svg></span>
      <h1>教室座位图<small>离线版 · 无需联网</small></h1>
      <div class="help" id="helpBtn">说明</div>
    </div>
    <div class="topbar">
      <select id="versionSel" aria-label="切换布局"></select>
    </div>
  </header>

  <div id="stage"><canvas id="cv"></canvas></div>
  <div id="hint"></div>

  <div id="editBanner" class="hidden">正在编辑座位 · 点座位删除 / 点灰色虚线恢复 / 点空白加座 <button id="editDone">完成</button></div>

  <div class="bar" id="modes">
    <div class="mode on" data-m="seat"><span class="em">🪑</span>标记座位</div>
    <div class="mode" data-m="edit"><span class="em">✏️</span>编辑教室</div>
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
    <button id="paramBtn">⚙️ 精确设置</button>
    <button id="roomsBtn">🏫 我的教室</button>
    <button id="presetBtn">💾 存为我的教室版</button>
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
    <details class="extras">
      <summary>文字座位描述 · 位置短码（图片发不出时备用）</summary>
      <div class="extras-body">
        <label>文字描述（复制发群里，口头也能说清）</label>
        <textarea id="descBox" rows="3" readonly></textarea>
        <button id="copyDescBtn">复制文字描述</button>
        <label>位置短码（朋友粘贴后可还原你这张图的座位布局）</label>
        <textarea id="codeBox" rows="2" readonly></textarea>
        <button id="copyCodeBtn">复制位置短码</button>
        <button id="codeModalBtn">粘贴朋友的位置短码…</button>
      </div>
    </details>
  </div>
</div>

<div id="codeBoxModal" class="hidden">
  <div class="box">
    <div style="font-weight:700;margin-bottom:10px;">还原朋友的位置短码</div>
    <textarea id="codeInput" rows="4" placeholder="粘贴朋友发来的位置短码"></textarea>
    <div class="row"><button class="no" id="codeModalNo">取消</button><button class="ok" id="applyCodeBtn">还原布局</button></div>
  </div>
</div>

<div id="nameBox" class="hidden">
  <div class="box">
    <div style="font-weight:700;margin-bottom:10px;">添加同学（占座）</div>
    <input id="nameInput" maxlength="6" placeholder="输入名字，如：小明">
    <div class="row"><button class="no" id="nameNo">取消</button><button class="ok" id="nameOk">确定</button></div>
  </div>
</div>

<div id="paramBox" class="hidden">
  <div class="box">
    <div style="font-weight:700;margin-bottom:10px;">精确设置</div>
    <div class="prow"><label>排数（<span id="paramRowsRange">3–20</span>）</label><input id="paramRows" type="number" inputmode="numeric"></div>
    <div class="prow"><label><span id="paramColsLabel">列数</span>（<span id="paramColsRange">3–12</span>）</label><input id="paramCols" type="number" inputmode="numeric"></div>
    <div class="prow"><label>过道宽（px）</label><input id="paramAisleW" type="number" inputmode="numeric"></div>
    <div class="prow"><label>门在</label><select id="paramDoor"><option value="left">左侧</option><option value="right">右侧</option><option value="top">前侧</option><option value="bottom">后侧</option></select></div>
    <div class="prow check"><label><input id="paramAisles" type="checkbox"> 显示过道</label></div>
    <div class="prow check"><label><input id="paramNumbers" type="checkbox"> 座位编号</label></div>
    <div id="paramBlockSec" style="border-top:1px solid #eee;margin-top:8px;padding-top:8px;">
      <div style="font-size:12px;color:#7b8794;margin-bottom:6px;">大学教室三块自定义（行=排数，列=每排列数；0=该块空）</div>
      <div class="prow"><label>左块 排 / 列</label><span><input id="paramBlockRow0" type="number" inputmode="numeric" style="width:52px;"> / <input id="paramBlockCol0" type="number" inputmode="numeric" style="width:52px;"></span></div>
      <div class="prow"><label>中块 排 / 列</label><span><input id="paramBlockRow1" type="number" inputmode="numeric" style="width:52px;"> / <input id="paramBlockCol1" type="number" inputmode="numeric" style="width:52px;"></span></div>
      <div class="prow"><label>右块 排 / 列</label><span><input id="paramBlockRow2" type="number" inputmode="numeric" style="width:52px;"> / <input id="paramBlockCol2" type="number" inputmode="numeric" style="width:52px;"></span></div>
    </div>
    <div id="paramArcSec" style="display:none;border-top:1px solid #eee;margin-top:8px;padding-top:8px;">
      <div class="prow check"><label><input id="paramOuterArc" type="checkbox"> 外侧半圈座位</label></div>
    </div>
    <div class="row"><button class="no" id="paramNo">取消</button><button class="ok" id="paramOk">确定</button></div>
  </div>
</div>

<div id="roomsBox" class="hidden">
  <div class="box">
    <div style="font-weight:700;margin-bottom:4px;">我的教室</div>
    <div class="rooms-tip">把常用教室样式存到本机，随时切换，无需导出文件</div>
    <div class="rooms-new">
      <input id="roomNameInput" maxlength="16" placeholder="给这套教室起个名（留空自动）">
      <button class="ok" id="roomSaveBtn">保存当前</button>
    </div>
    <div id="roomsList" class="rooms-list"></div>
    <div class="row"><button class="no" id="roomsNo">关闭</button></div>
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
    +'2. 门的位置用「🚪 门在」切换（左侧/右侧/前侧/后侧），点一下换一边。\\n'
    +'3. 默认「🪑 标记座位」：点座位标记你坐的位置；「＋加同学」可标出朋友位置。不标人也能直接生成空座位图。\\n'
    +'3b. 选「✏️ 编辑教室」进入编辑态（画布变橙边、出现「正在编辑」横幅）：点座位删除、点灰色虚线恢复、点空白加座；照着真实教室把缺座/柱子挡的位置改到位，按「完成」退出。改动自动保存；改行列会重置手动编辑并提示。\\n'
    +'4. 可调排数（3–20）、列数（3–12）、过道开关与宽窄；大学教室为左中右三块+两条过道，默认 10 排×6 座。画布会随排数自动变高，不挤压桌面和过道。\\n'
    +'5. 点「生成图片」→ 保存或转发到 QQ / 微信。\\n'
    +'6. 「我」只能标一个位置，重复点同一人是移动，点已被占的座位会提示。\\n'
    +'7. 点「#️⃣ 座位编号」可在座位上显示「排-座」号（如 3-2），发图后说「我在 3-2」朋友一眼就能找到。\\n'
    +'8. 标记的人与座位会自动保存在本机，刷新/误关不丢；清空重来会删除。\\n'
    +'9. 会自动记住上次使用的布局；点过道/空白处不会误标座位。\\n'
    +'10. 点「⚙️ 精确设置」可直接填数字调排数/列数、门位置、过道；大学教室还能分别设左/中/右三块各自的排数和列数（0=该块空），会议室可打开「外侧半圈座位」。\\\\n'
    +'11. 调好你常去的教室后，点「🏫 我的教室」→ 保存当前，可以把这套样式存到本机；下次点「使用」一键恢复，可存多套、随时切换、点删除移除。\\n'
    +'12. 点「💾 存为我的教室版」会把当前设置写进一个新的 HTML 文件下载下来；以后打开这个文件就是这套教室，可长期保存、发同学、换设备用。\\n\\n'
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
