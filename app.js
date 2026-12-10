(function(){
'use strict';
/* ============================================================
   seat-finder 共用引擎
   加载顺序：layouts.js → app.js
   每个版本页 <body data-layout="classroom"> 指定布局
   ============================================================ */
var LAYOUT = window.SEAT_LAYOUTS[document.body.dataset.layout || 'classroom'];
var REPO_URL = 'https://github.com/jiyeguang25/seat-finder';

var W=750,H=1000;
var room={x:45,y:78,w:660,h:800};
var FRONT=150;
/* 画布按排数自动增高：排数越多，教室越高，保持每排座位/桌面高度恒定，不挤压其他元素 */
function updateGeom(){
  var maxR=(typeof maxRows==='function')?maxRows():state.rows;
  var h=clamp(FRONT+maxR*55+120, 800, 1900);
  // 画布底部留出图例空间 + 生成时间行，按人数估算最多占几行（每行 34px，每行约 6 人）
  var legRows=Math.ceil((state.people.length+2)/6);
  H=Math.max(1000,h+180,room.y+h+34+legRows*34+60);
  room={x:45,y:78,w:660,h:h};
}
var PALETTE=['#e5484d','#2f80ed','#27ae60','#f2994a','#9b51e0','#00b8a9','#d6249f','#455a64'];
var cv=document.getElementById('cv'), ctx=cv.getContext('2d');
var mode='seat', history=[], currentBlob=null, toastTimer=null;
function setMode(m){
  mode=m;
  document.querySelectorAll('.mode').forEach(function(x){ x.classList.toggle('on',x.dataset.m===m); });
  var banner=document.getElementById('editBanner'); if(banner) banner.classList.toggle('hidden',m!=='edit');
  var stage=document.getElementById('stage'); if(stage) stage.classList.toggle('editing',m==='edit');
  updateHint(); fit();
}

function clone(s){ return JSON.parse(JSON.stringify(s)); }
function pushHistory(){ history.push(clone(state)); if(history.length>40) history.shift(); }
function toast(msg){
  var t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(function(){ t.classList.remove('show'); },1600);
}
function clamp(v,a,b){ return Math.max(a,Math.min(b,v)); }

/* ---------- 布局：由 layouts.js 提供 seatsFor / drawExtra / allowAisle ---------- */
function deskArea(){ return { x:room.x+55, y:room.y+FRONT+18, w:room.w-110, h:room.h-FRONT-58 }; }
function layout(){
  var a=deskArea(), aw=state.aisles?state.aisleW:0;
  var usable=a.w-aw*2, bw=usable/3;
  return { a:a, aw:aw, bw:bw, aisle1:[a.x+bw,a.x+bw+aw], aisle2:[a.x+2*bw+aw,a.x+2*bw+aw*2] };
}
function blockCounts(){
  // 大学教室三块的「每排列数」：自定义 blockCols 优先（0=该块空），否则按 cols 自动均分
  if(state.blockCols && state.blockCols.length===3){
    return state.blockCols.map(function(v){ return clamp(v,0,12); });
  }
  var base=Math.floor(state.cols/3), extra=state.cols%3;
  return [base+(extra>0?1:0),base+(extra>1?1:0),base];
}
function blockRowCounts(){
  // 三块各自的排数：自定义 blockRows 优先，否则统一用 state.rows
  if(state.blockRows && state.blockRows.length===3){
    return state.blockRows.map(function(v){ return clamp(v,0,20); });
  }
  return [state.rows,state.rows,state.rows];
}
function maxRows(){ var br=blockRowCounts(); return Math.max(state.rows,br[0],br[1],br[2]); }
function deskCenters(){
  var L=layout(), counts=blockCounts(), res=[];
  for(var b=0;b<3;b++){
    var bx=L.a.x+b*(L.bw+L.aw), per=counts[b];
    for(var c=0;c<per;c++) res.push(bx+L.bw*(c+0.5)/per);
  }
  return res;
}
// 返回候选座位列表 [{x,y,r,c,label,kind}]，由布局定义
window.SEAT_blockCounts=blockCounts;
window.SEAT_blockRowCounts=blockRowCounts;
function rawSeats(){
  var a=deskArea(), xs=deskCenters(), dy=a.h/maxRows(), list=[];
  if(LAYOUT.seatsFor) list=LAYOUT.seatsFor(a,state,xs,dy,W,H);
  else for(var r=0;r<state.rows;r++) for(var c=0;c<xs.length;c++) list.push({x:xs[c],y:a.y+dy*(r+0.5),r:r,c:c});
  return list;
}
function seatKey(s){
  /* 座位稳定身份 = 几何坐标 + 类型。改行列后坐标变化，旧编辑自然失效（配合"改行列重置"），
     绝不会像扁平序号那样错位到别的座位；同坐标的桌/座用 kind 区分。 */
  return 's'+Math.round(s.x)+'_'+Math.round(s.y)+'_'+(s.kind||'seat');
}
function seats(){
  var list=rawSeats();
  list.forEach(function(s,i){ s.idx=i; }); // idx 只用于识别手动加座（'x'+i）
  // 手动编辑：删掉的座位不显示；手动加的座位补上
  var hid=state.hiddenSeats||[], ext=state.extraSeats||[];
  list=list.filter(function(s){ return hid.indexOf(seatKey(s))<0; });
  ext.forEach(function(e,i){ list.push({x:e.x,y:e.y,r:e.r,c:e.c,idx:'x'+i,kind:'seat',chair:true,manual:true}); });
  return list;
}
function allSeatCandidates(){ return rawSeats(); } // 含被删座位，编辑模式用
function nearestDesk(x,y,maxDist){
  var all=seats(), best=null, bd=Infinity;
  for(var i=0;i<all.length;i++){
    var d=(all[i].x-x)*(all[i].x-x)+(all[i].y-y)*(all[i].y-y);
    if(d<bd){ bd=d; best=all[i]; }
  }
  // 距离阈值：点过道/空白处不再误吸附到最近座位
  if(best && bd>(maxDist||60)*(maxDist||60)) return null;
  return best;
}
function nearestWallSide(x,y){
  var dl=Math.abs(x-room.x), dr=Math.abs(room.x+room.w-x), dt=Math.abs(y-room.y), db=Math.abs(room.y+room.h-y);
  var m=Math.min(dl,dr,dt,db);
  if(m===dt) return 'top'; if(m===db) return 'bottom'; if(m===dl) return 'left'; return 'right';
}
function sideName(s){ return ({left:'左侧',right:'右侧',top:'前侧',bottom:'后侧'})[s]||'左侧'; }
/* 把座位翻译成人话：用座位自带的语义字段（blk/col/zone/seatNo），
   绝不拿跨排累加的全局序号 c 当块内列号——那会让第2排起全部说错。 */
function describeSeat(s){
  if(!s) return '';
  var r=(typeof s.r==='number')?s.r+1:0, c=(typeof s.c==='number')?s.c+1:0;
  if(s.manual) return '第'+r+'排 手动加的座位';
  var col=(typeof s.col==='number')?s.col+1:1;
  var L=LAYOUT, key=document.body.dataset.layout||'classroom', desc='';
  if(key==='classroom'){
    var b=(typeof s.blk==='number')?s.blk:0;
    var counts=blockCounts(), cc=counts[b]||1;
    var parts=['左','中','右'];
    desc='第'+r+'排 '+parts[Math.min(2,b)]+'块第'+col+'个';
    if(col===1||col===cc) desc+='（靠'+(col===1?'过道':'墙')+'）';
  } else if(key==='lecture'){
    desc='第'+r+'排 第'+col+'个';
    var cols=state.cols;
    if(col<=2) desc+='（偏左）'; else if(col>=cols-1) desc+='（偏右）'; else desc+='（中间区）';
  } else if(key==='theater'){
    desc='第'+r+'排 第'+col+'个';
    if(col<=2) desc+='（偏左）'; else if(col>=state.cols-1) desc+='（偏右）'; else desc+='（中间区）';
  } else if(key==='roundtable'||key==='workshop'){
    var tbl=(typeof s.c==='number')?s.c+1:1;
    var no=(typeof s.seatNo==='number')?s.seatNo:col;
    desc='第'+tbl+'桌 第'+no+'个座位';
  } else if(key==='conference'){
    var z=s.zone||'';
    if(z==='left') desc='左侧第'+r+'个';
    else if(z==='right') desc='右侧第'+r+'个';
    else if(z==='bottom') desc='底边第'+col+'个';
    else if(z==='outer-left') desc='外圈左侧第'+col+'个';
    else if(z==='outer-bottom') desc='外圈底边第'+col+'个';
    else if(z==='outer-right') desc='外圈右侧第'+col+'个';
    else desc=s.c===0?'左侧第'+r+'个':s.c===1?'右侧第'+r+'个':'底边第'+col+'个';
  } else desc='第'+r+'排 第'+col+'个';
  return desc;
}
function seatDescription(){
  var out=[];
  state.seats.forEach(function(mark){
    var d=nearestDesk(mark.x,mark.y);
    if(d) out.push((mark.name||'我')+'：'+describeSeat(d));
  });
  if(!out.length){
    // 未标人时给出教室规模描述，仍可作为文字兜底
    out.push(LAYOUT.name+' · '+state.rows+'排'+(state.cols||'')+'列 · 门在'+sideName(state.doorSide));
  }
  return out.join('\n');
}
function defaultDoors(side){
  var pad=110, y1=room.y+FRONT+pad*0.5, y2=room.y+room.h-pad*0.5;
  if(side==='left') return [{x:room.x,y:y1},{x:room.x,y:y2}];
  if(side==='right') return [{x:room.x+room.w,y:y1},{x:room.x+room.w,y:y2}];
  if(side==='top') return [{x:room.x+pad,y:room.y},{x:room.x+room.w-pad,y:room.y}];
  return [{x:room.x+pad,y:room.y+room.h},{x:room.x+room.w-pad,y:room.y+room.h}];
}

/* ---------- 状态 ---------- */
var state={rows:10,cols:6,aisles:true,aisleW:58,doorSide:'left',doors:[],seats:[],people:[{id:'p1',name:'我',color:PALETTE[0]}],activeId:'p1',showNumbers:false,blockRows:null,blockCols:null,outerArc:false,hiddenSeats:[],extraSeats:[]};
state.doors=defaultDoors(state.doorSide);

/* ---------- 配置持久化 / 分享链接（URL hash + localStorage） ---------- */
var LS_CFG='seatfinder.cfg', LS_LAYOUT='seatfinder.layout', LAYOUT_KEYS=['classroom','lecture','theater','roundtable','conference','workshop'];
function isStandalone(){ return !document.querySelector('script[src="layouts.js"]'); }
function b64urlEnc(str){ var b=btoa(encodeURIComponent(str)); return b.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64urlDec(s){ s=s.replace(/-/g,'+').replace(/_/g,'/'); while(s.length%4)s+='='; return decodeURIComponent(atob(s)); }
function clampCfg(v,a,b,d){ v=Number(v); if(!isFinite(v)) return d; v=Math.round(v); return Math.max(a,Math.min(b,v)); }
function layoutIndex(){ var i=LAYOUT_KEYS.indexOf(document.body.dataset.layout||'classroom'); return i<0?0:i; }
function saveLocal(){
  try{ localStorage.setItem(LS_CFG, JSON.stringify({r:state.rows,c:state.cols,a:state.aisles?1:0,w:state.aisleW,d:state.doorSide,L:layoutIndex(),n:state.showNumbers?1:0,
    br:state.blockRows||null, bc:state.blockCols||null, oa:state.outerArc?1:0,
    p:state.people.map(function(p){return [p.name,p.color];}),
    s:state.seats.map(function(s){return [Math.round(s.x),Math.round(s.y),s.name];}),
    hs:state.hiddenSeats, es:state.extraSeats.map(function(e){return [Math.round(e.x),Math.round(e.y),e.r,e.c];})})); }catch(e){}
}
function caps(){ return LAYOUT.caps||{rows:[3,20],cols:[2,12],aisle:true}; }
function applyCfg(c){
  if(!c||typeof c!=='object') return;
  var cp=caps();
  state.rows=clampCfg(c.r,cp.rows[0],cp.rows[1],10);
  state.cols=clampCfg(c.c,cp.cols[0],cp.cols[1],6);
  state.aisles=c.a?true:false;
  state.aisleW=[32,58,88].indexOf(c.w)>=0?c.w:58;
  state.doorSide=['left','right','top','bottom'].indexOf(c.d)>=0?c.d:'left';
  state.doors=defaultDoors(state.doorSide);
  state.showNumbers=!!c.n;
  state.blockRows=Array.isArray(c.br)&&c.br.length===3?c.br.map(function(v){return clampCfg(v,0,20,0);}):null;
  state.blockCols=Array.isArray(c.bc)&&c.bc.length===3?c.bc.map(function(v){return clampCfg(v,0,12,0);}):null;
  state.outerArc=!!c.oa;
  state.hiddenSeats=Array.isArray(c.hs)?c.hs.slice():[];
  state.extraSeats=Array.isArray(c.es)?c.es.map(function(e){return {x:+e[0],y:+e[1],r:e[2],c:e[3]};}):[];
  if(Array.isArray(c.p)){
    var by={};
    state.people=c.p.slice(0,20).map(function(a,i){ var nm=String(a[0]||('同学'+(i+1))).slice(0,6); var col=/^#[0-9a-fA-F]{6}$/.test(a[1])?a[1]:PALETTE[i%PALETTE.length]; by[nm]=col; return {id:'p'+(i+1),name:nm,color:col}; });
    if(!state.people.length) state.people=[{id:'p1',name:'我',color:PALETTE[0]}];
    state.activeId=state.people[0].id;
    updateGeom(); // 按恢复后的排数/人数重算 H，否则高排数的 y 会被旧 H 截断
    if(Array.isArray(c.s)) state.seats=c.s.slice(0,20).map(function(a){ return {x:clampCfg(a[0],0,W,0),y:clampCfg(a[1],0,H,0),name:String(a[2]||'').slice(0,6),color:by[a[2]]||PALETTE[0]}; });
  }
}
function loadLocal(){ try{ var raw=localStorage.getItem(LS_CFG); if(raw) applyCfg(JSON.parse(raw)); }catch(e){} }
function packState(){
  var people=state.people.map(function(p){ return [p.name,p.color]; });
  var seats=state.seats.map(function(s){ return [Math.round(s.x),Math.round(s.y),s.name]; });
  return b64urlEnc(JSON.stringify({
    v:1,L:layoutIndex(),r:state.rows,c:state.cols,a:state.aisles?1:0,w:state.aisleW,d:state.doorSide,n:state.showNumbers?1:0,
    br:state.blockRows,bc:state.blockCols,oa:state.outerArc?1:0,
    p:people,s:seats,
    hs:state.hiddenSeats,es:state.extraSeats.map(function(e){return [Math.round(e.x),Math.round(e.y),e.r,e.c];})
  }));
}
function unpackState(packed){ try{ var o=JSON.parse(b64urlDec(packed)); if(!o||o.v!==1) return null; return o; }catch(e){ return null; } }
function applyPacked(o){
  applyCfg(o); // 内含 updateGeom，H 已按恢复的人/排数重算
  if(Array.isArray(o.br)&&o.br.length===3) state.blockRows=o.br.slice();
  if(Array.isArray(o.bc)&&o.bc.length===3) state.blockCols=o.bc.slice();
  if(typeof o.oa!=='undefined') state.outerArc=!!o.oa;
  state.hiddenSeats=Array.isArray(o.hs)?o.hs.slice():[];
  state.extraSeats=Array.isArray(o.es)?o.es.map(function(e){return {x:+e[0],y:+e[1],r:e[2],c:e[3]};}):[];

  var byName={};
  state.people=(o.p||[]).slice(0,20).map(function(arr,i){
    var nm=String(arr[0]||('同学'+(i+1))).slice(0,6);
    var col=/^#[0-9a-fA-F]{6}$/.test(arr[1])?arr[1]:PALETTE[i%PALETTE.length];
    byName[nm]=col; return {id:'p'+(i+1),name:nm,color:col};
  });
  if(!state.people.length) state.people=[{id:'p1',name:'我',color:PALETTE[0]}];
  state.seats=(o.s||[]).slice(0,20).map(function(arr){
    return {x:clampCfg(arr[0],0,W,0),y:clampCfg(arr[1],0,H,0),name:String(arr[2]||'').slice(0,6),color:byName[arr[2]]||PALETTE[0]};
  });
  state.activeId=state.people[0].id;
}
function readHash(){ var m=(location.hash||'').match(/[#&]s=([^&]+)/); return m?m[1]:null; }
function shareLink(){
  /* 在线版：用当前页面地址；本地 file:// 或 localhost：指向 GitHub Pages 在线版，朋友才能打开 */
  var base=location.href.split('#')[0];
  if(/^file:/i.test(base)||/^http:\/\/(localhost|127\.0\.0\.1)/i.test(base)){
    var key=document.body.dataset.layout||'classroom';
    base='https://jiyeguang25.github.io/seat-finder/'+key+'.html';
  }
  return base+'#s='+packState();
}
function applyShareFromUrl(){
  var packed=readHash(); if(!packed) return false;
  var o=unpackState(packed); if(!o) return false;
  if(typeof o.L==='number'&&o.L>=0&&o.L<LAYOUT_KEYS.length){
    var key=LAYOUT_KEYS[o.L], cur=document.body.dataset.layout||'classroom';
    if(key!==cur&&!isStandalone()&&document.getElementById('versionSel')){
      location.href=key+'.html#s='+packed; return true;
    }
  }
  applyPacked(o); return true;
}
function updateShareLink(){ var lb=document.getElementById('linkBox'); if(lb) lb.value=shareLink(); }


/* ---------- 绘制原语 ---------- */
function rr(c,x,y,w,h,r){ r=Math.max(0,Math.min(r,w/2,h/2)); c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
function txt(c,s,x,y,size,color,weight){ c.font=(weight||'')+' '+size+'px system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif'; c.fillStyle=color; c.textAlign='center'; c.textBaseline='middle'; c.fillText(s,x,y); }

function render(c){
  updateGeom();
  c.clearRect(0,0,W,H);
  c.fillStyle='#fdfaf4'; c.fillRect(0,0,W,H);
  txt(c,'教室座位图',W/2,40,32,'#26302c','bold');
  txt(c,LAYOUT.subtitle,W/2,66,15,'#8d958f','');
  // 顶部版本标签
  c.save(); rr(c,W-160,20,140,32,16); c.fillStyle='#e7efe9'; c.fill();
  txt(c,LAYOUT.name,W-90,37,16,'#3d6b5a','bold'); c.restore();

  var L=layout();
  // 容纳随排数增高后的教室
  if(room.y+room.h>H-58){ H=room.y+room.h+58; }

  rr(c,room.x,room.y,room.w,room.h,18); c.fillStyle='#fff'; c.fill();
  c.lineWidth=5; c.strokeStyle='#3c4d58'; c.stroke();
  // 黑板 / 讲台
  rr(c,room.x+34,room.y+24,room.w-68,92,10); c.fillStyle='#2f4f43'; c.fill();
  txt(c,LAYOUT.frontLabel||'讲 台  /  黑 板（前）',W/2,room.y+70,24,'#e8f0eb','bold');

  // 过道（仅普通课堂版）
  if(state.aisles && LAYOUT.allowAisle!==false){
    [L.aisle1,L.aisle2].forEach(function(ai){
      c.fillStyle='#f7f3e8'; c.fillRect(ai[0],L.a.y,ai[1]-ai[0],L.a.h);
      c.setLineDash([8,8]); c.lineWidth=1.5; c.strokeStyle='#e2d9bf';
      c.beginPath(); c.moveTo(ai[0],L.a.y); c.lineTo(ai[0],L.a.y+L.a.h); c.moveTo(ai[1],L.a.y); c.lineTo(ai[1],L.a.y+L.a.h); c.stroke(); c.setLineDash([]);
    });
    c.save(); c.translate((L.aisle1[0]+L.aisle1[1])/2,L.a.y+L.a.h/2); c.rotate(-Math.PI/2); txt(c,'过 道',0,0,19,'#c5b78e','bold'); c.restore();
    c.save(); c.translate((L.aisle2[0]+L.aisle2[1])/2,L.a.y+L.a.h/2); c.rotate(-Math.PI/2); txt(c,'过 道',0,0,19,'#c5b78e','bold'); c.restore();
  } else if(LAYOUT.allowAisle!==false && state.aisles){
    // 阶梯/会议等版本：中央纵向通道
    c.fillStyle='#f7f3e8'; c.fillRect(W/2-26,L.a.y,52,L.a.h);
  }

  // 布局专属背景（阶梯弧线、圆桌桌面、会议桌板等）
  if(LAYOUT.drawExtra) LAYOUT.drawExtra(c,state,L,room,W,H,txt,rr);

  // 座位（可点击候选）
  var all=seats();
  all.forEach(function(s){
    var dw=s.dw||58, dh=s.dh||38, x=s.x-dw/2, y=s.y-dh/2;
    if(s.hide){ return; }
    // 编辑模式：被删掉的座位显示成浅灰虚线空位，提示可点回来
    if(mode==='edit' && s.manual!==true){
      // 正常座位：右上角显示叉号提示可删
    }
    if(s.kind==='table'){
      rr(c,x,y,dw,dh,s.round||18); c.fillStyle='#e9eef0'; c.fill();
      c.lineWidth=2.5; c.strokeStyle='#cbd8de'; c.stroke();
      if(s.label) txt(c,s.label,s.x,s.y,Math.min(17,dw/4.5),'#8fa0a8','bold');
    } else if(s.kind==='seat'){
      rr(c,x,y,dw,dh,s.round?s.round:8); c.fillStyle=s.fill||'#eef3f5'; c.fill();
      c.lineWidth=2; c.strokeStyle=s.stroke||'#d3dde2'; c.stroke();
      if(s.chair){
        c.fillStyle='#dbe4e8'; rr(c,s.x-dw/2+6,s.y+dh/2-2,dw-12,8,4); c.fill();
      }
      // 座位编号（如 3-2）：排号-座号，方便口头告知朋友
      if(state.showNumbers && typeof s.r==='number' && typeof s.c==='number'){
        txt(c,(s.r+1)+'-'+(s.c+1),s.x,s.y,Math.min(13,dw/2.8),'#7f8c94','bold');
      } else if(s.label) txt(c,s.label,s.x,s.y,Math.min(15,dw/3.4),'#9aa8ae','bold');
    }
  });
  // 编辑模式：不画满屏 ×（那是噪音且与"我"的红色撞车）。
  // 只把删掉的座位画成灰色虚线空位，并在其中心画一个浅灰小 × 表示"点此恢复"。
  if(mode==='edit'){
    allSeatCandidates().forEach(function(s){
      if((state.hiddenSeats||[]).indexOf(seatKey(s))<0) return;
      var dw=s.dw||58, dh=s.dh||38;
      c.save(); c.setLineDash([4,4]); c.lineWidth=1.5; c.strokeStyle='#a8b2b6';
      rr(c,s.x-dw/2,s.y-dh/2,dw,dh,8); c.stroke(); c.setLineDash([]);
      txt(c,'×',s.x,s.y,Math.min(15,dw*0.35),'#a8b2b6','bold'); c.restore();
    });
  }

  // 门
  state.doors.forEach(function(s){
    c.beginPath(); c.arc(s.x,s.y,27,0,Math.PI*2); c.fillStyle='#e07a3f'; c.fill();
    c.lineWidth=3; c.strokeStyle='#fff'; c.stroke(); txt(c,'门',s.x,s.y+1,22,'#ffffff','bold');
  });

  // 我的位置标记
  state.seats.forEach(function(s){
    var d=nearestDesk(s.x,s.y); if(!d) return;
    c.beginPath(); c.arc(d.x,d.y,28,0,Math.PI*2);
    c.fillStyle=s.color; c.fill(); c.lineWidth=4; c.strokeStyle='#fff'; c.stroke();
    var nm=s.name.length>2?s.name.slice(0,2):s.name;
    txt(c,nm,d.x,d.y+1,nm.length===2?17:21,'#fff','bold');
  });
  // 文字座位描述放在图例下方（整行可读，不压在座位上）：图片被压缩时仍能口头说清
  var dline=seatDescription();
  if(dline){
    c.font=''; txt(c,dline.replace(/\n/g,'  ·  '),W/2,H-58,14,'#5a6a62','bold');
  }

  // 图例
  var lx=room.x+18, ly=room.y+room.h+34;
  // 图例固定放在教室下方，与门/座位不重叠
  lx=room.x+18; ly=room.y+room.h+34;
  txt(c,LAYOUT.legendLabel||'位置：',lx,ly,18,'#7a837e','bold'); lx+=(LAYOUT.legendLabel||'位置：').length*19+16;
  state.people.forEach(function(p){
    var w=26+p.name.length*19+18;
    if(lx+w>room.x+room.w){ lx=room.x+18; ly+=34; }
    c.beginPath(); c.arc(lx+10,ly,10,0,Math.PI*2); c.fillStyle=p.color; c.fill();
    txt(c,p.name,lx+26,ly,18,'#4a5450','bold'); lx+=w;
  });
  // 生成时间（朋友可分辨图片是否刚生成）
  var d=new Date(), pad=function(n){return n<10?'0'+n:''+n;};
  txt(c,'生成时间 '+(d.getMonth()+1)+'月'+d.getDate()+'日 '+pad(d.getHours())+':'+pad(d.getMinutes()),W/2,H-38,13,'#aeb8b2','');
  // 页脚仓库地址
  txt(c,REPO_URL,W/2,H-18,14,'#b9c0bb','');
}

function fit(){
  updateGeom();
  /* 按容器宽度手算高度：画布随排数变高，比例始终 = H/W */
  var avail=(cv.parentNode&&cv.parentNode.clientWidth)||cv.clientWidth||W;
  var cssW=Math.min(avail,430);
  cv.style.width=cssW+'px'; cv.style.height=Math.round(cssW*H/W)+'px'; cv.style.aspectRatio='auto';
  var r=cv.getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,3);
  var nw=Math.max(1,Math.round(r.width*dpr)), nh=Math.max(1,Math.round(r.height*dpr));
  if(cv.width!==nw||cv.height!==nh){ cv.width=nw; cv.height=nh; }
  ctx.setTransform(cv.width/W,0,0,cv.height/H,0,0); render(ctx);
}
function point(e){ var r=cv.getBoundingClientRect(); return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H}; }

cv.addEventListener('pointerdown',function(e){
  e.preventDefault(); var p=point(e);
  if(mode==='edit'){
    if(p.x<room.x||p.x>room.x+room.w||p.y<room.y+FRONT||p.y>room.y+room.h){ toast('请点在座位区域内'); return; }
    pushHistory();
    // 1) 点到被删的虚线空位 → 恢复
    var cands=allSeatCandidates(), restore=null, rd=Infinity;
    cands.forEach(function(s){
      if((state.hiddenSeats||[]).indexOf(seatKey(s))<0) return;
      var d=(s.x-p.x)*(s.x-p.x)+(s.y-p.y)*(s.y-p.y);
      if(d<rd){ rd=d; restore=s; }
    });
    if(restore && rd<42*42){
      state.hiddenSeats=state.hiddenSeats.filter(function(k){ return k!==seatKey(restore); });
      toast('已恢复这个座位'); syncUI(); commitCfg(); fit(); return;
    }
    // 2) 点到可见座位 → 删除（手动加的移除，原座位按坐标记入隐藏）
    var d=nearestDesk(p.x,p.y,42);
    if(d){
      if(typeof d.idx==='string' && d.idx.charAt(0)==='x'){
        var xi=parseInt(d.idx.slice(1),10);
        if(!isNaN(xi)) state.extraSeats.splice(xi,1);
        toast('已移除手动加的座位');
      } else if(d.kind!=='table'){
        var key=seatKey(d);
        if((state.hiddenSeats||[]).indexOf(key)<0) state.hiddenSeats.push(key);
        // 删掉的座位上若有人，取消其标记
        state.seats=state.seats.filter(function(s){
          return !((s.x-d.x)*(s.x-d.x)+(s.y-d.y)*(s.y-d.y)<42*42);
        });
        toast('已删除第'+(d.r+1)+'排座位 · 可点撤销恢复');
      } else { toast('桌子不能删，点在座位上'); }
      syncUI(); commitCfg(); fit(); return;
    }
    // 3) 点空白 → 手动加一个座位
    var a=deskArea(), dy=a.h/maxRows();
    var r=clamp(Math.floor((p.y-a.y)/dy),0,maxRows()-1), c=0, bd=Infinity;
    deskCenters().forEach(function(x,i){ var dd=Math.abs(x-p.x); if(dd<bd){ bd=dd; c=i; } });
    state.extraSeats.push({x:Math.round(p.x),y:Math.round(p.y),r:r,c:c});
    toast('已加一个座位（再点它可移除）');
    syncUI(); commitCfg(); fit(); return;
  }

  if(mode==='seat'){
    if(p.x<room.x||p.x>room.x+room.w||p.y<room.y+FRONT||p.y>room.y+room.h){ toast('请点在座位区域'); return; }
    var d=nearestDesk(p.x,p.y,60); if(!d){ toast('这里没有座位（请点在座位上）'); return; }
    var per=state.people.find(function(q){ return q.id===state.activeId; });
    // 每个人只保留一个座位：重复点击=移动该人的位置，不会多次标记
    var mine=state.seats.findIndex(function(s){ return s.name===per.name; });
    // 彩蛋：把人标记到桌面上时的隐藏提示（重复点同一位置也会触发）
    if(d.kind==='table'){
      var already=state.seats.some(function(s){ return s.name===per.name&&s.x===d.x&&s.y===d.y; });
      if(!already){
        pushHistory();
        if(mine>=0) state.seats[mine]={x:d.x,y:d.y,name:per.name,color:per.color};
        else state.seats.push({x:d.x,y:d.y,name:per.name,color:per.color});
      }
      toast('怎么能上桌呢？'); eggTaps++; updateEggHint();
    } else {
      var there=state.seats.findIndex(function(s){ return s.name!==per.name&&s.x===d.x&&s.y===d.y; });
      if(there>=0){ toast('这个位置已经是'+state.seats[there].name+'了'); return; }
      if(mine>=0&&state.seats[mine].x===d.x&&state.seats[mine].y===d.y){ toast(per.name+'已经在这个位置'); return; }
      pushHistory();
      if(mine>=0) state.seats[mine]={x:d.x,y:d.y,name:per.name,color:per.color};
      else state.seats.push({x:d.x,y:d.y,name:per.name,color:per.color});
      toast((mine>=0?'已把'+per.name+'移到':'已标记：'+per.name+'在')+describeSeat(d)); eggTaps=0; updateEggHint();
    }
  }
  syncUI(); commitCfg(); fit();
});

document.querySelectorAll('.mode').forEach(function(b){
  b.addEventListener('click',function(){ setMode(b.dataset.m); });
});
var editDone=document.getElementById('editDone'); if(editDone) editDone.onclick=function(){ setMode('seat'); toast('座位编辑完成'); };
function renderPeople(){
  var wrap=document.getElementById('peopleWrap'); wrap.innerHTML='';
  state.people.forEach(function(p){
    var el=document.createElement('div');
    el.className='chip'+(p.id===state.activeId?' on':'');
    el.innerHTML='<span class="dot" style="background:'+p.color+'"></span><span>'+p.name+'</span>'+(state.people.length>1?'<span class="x" data-del="'+p.id+'">×</span>':'');
    el.addEventListener('click',function(e){
      if(e.target.dataset.del){
        pushHistory(); state.people=state.people.filter(function(q){ return q.id!==e.target.dataset.del; });
        if(state.activeId===e.target.dataset.del) state.activeId=state.people[0].id;
        state.seats=state.seats.filter(function(s){ return state.people.some(function(q){ return q.name===s.name; }); });
        syncUI(); commitCfg(); fit(); return;
      }
      state.activeId=p.id; setMode('seat');
      syncUI(); fit();
    });
    wrap.appendChild(el);
  });
  var add=document.createElement('div'); add.className='chip add'; add.textContent='＋ 加同学';
  add.addEventListener('click',function(){
    document.getElementById('modal').classList.add('hidden');
    document.getElementById('nameBox').classList.remove('hidden');
    document.getElementById('nameInput').value=''; document.getElementById('nameInput').focus();
  });
  wrap.appendChild(add);
}
var eggTaps=0;
function updateEggHint(){
  var e=document.getElementById('eggHint'); if(!e) return;
  if(eggTaps>=3){ e.innerHTML='<br>↑ 新技能：上桌（物理）。恭喜发现彩蛋。'; }
  else if(eggTaps>0){ e.innerHTML='<br>↑ 嗯？你刚把人放到桌子上了？'; }
  else e.innerHTML='';
}
function updateHint(){
  var h=document.getElementById('hint');
  if(mode==='edit'){
    h.innerHTML='<b>正在编辑座位</b>：点座位删除、点灰色虚线恢复、点空白加座';
    return;
  }
  if(mode==='seat'){
    var p=state.people.find(function(q){return q.id===state.activeId;});
    h.innerHTML='点击<b>座位</b>标记 <b>'+p.name+'</b> 的位置';
    var cp=caps();
    if(cp.colHint) h.innerHTML+='<br><span class="hint-sub">'+cp.colHint+'</span>';
    h.innerHTML+='<span class="egg" id="eggHint"></span>';
  }
  updateEggHint();
}
function syncUI(){
  renderPeople(); updateHint();
  document.getElementById('rowsVal').textContent=state.rows;
  document.getElementById('colsVal').textContent=state.cols;
  document.getElementById('aisleVal').textContent=state.aisles?'开':'关';
  var w=state.aisleW;
  document.getElementById('aisleWVal').textContent=w<45?'窄':w<70?'中':'宽';
  document.getElementById('doorSideVal').textContent=sideName(state.doorSide);
  var nb=document.getElementById('numBtn'), nv=document.getElementById('numVal');
  if(nb) nb.classList.toggle('on',!!state.showNumbers);
  if(nv) nv.textContent=state.showNumbers?'开':'关';
  // 各布局自定义标签/提示（列数在圆桌=每桌人数、培训室=桌数等）
  var cp=caps();
  var cl=document.getElementById('colsLabel'); if(cl) cl.textContent=(cp.colLabel||'列数')+'：';
  var ch=document.getElementById('colsHint'); if(ch) ch.textContent=cp.colHint||'每排座位数量';
  // 无过道能力的布局隐藏过道按钮，避免调了没反应
  var ab=document.getElementById('aisleBtn'), awb=document.getElementById('aisleWBtn');
  if(ab){ ab.style.display=(cp.aisle===true||LAYOUT.allowAisle!==false)?'':'none'; }
  if(awb){ awb.style.display=(cp.aisle===true||LAYOUT.allowAisle!==false)?'':'none'; }
  var vt=document.getElementById('versionTag'); if(vt) vt.textContent=LAYOUT.name;
}
function commitCfg(){ saveLocal(); updateShareLink(); }
/* 改行列=重新生成教室草案：手动编辑按坐标存，行列一变坐标就失效，
   所以明确清掉并提示，避免"删掉的座位跳到别的座位"的错位 bug。 */
function resetManualEdits(){
  var had=(state.hiddenSeats&&state.hiddenSeats.length)||(state.extraSeats&&state.extraSeats.length);
  if(had){
    state.hiddenSeats=[]; state.extraSeats=[];
    // 取消落在已删/已加座位上的人标记（坐标已失效，仅保留仍在候选座位上的人）
    var valid=rawSeats().map(seatKey);
    state.seats=state.seats.filter(function(s){ return valid.indexOf(seatKey(s))>=0; });
    toast('行列已变，手动编辑的座位已重置');
  }
}
function changeGrid(which,delta){
  pushHistory(); var cp=caps();
  if(which==='rows') state.rows=clamp(state.rows+delta,cp.rows[0],cp.rows[1]);
  else state.cols=clamp(state.cols+delta,cp.cols[0],cp.cols[1]);
  resetManualEdits();
  syncUI(); commitCfg(); fit();
}
document.getElementById('rowsBtn').onclick=function(){ changeGrid('rows',1); };
document.getElementById('colsBtn').onclick=function(){ changeGrid('cols',1); };
[['rowsBtn','rows'],['colsBtn','cols']].forEach(function(pair){
  var el=document.getElementById(pair[0]), tm={};
  el.addEventListener('pointerdown',function(){ tm[pair[0]]=setTimeout(function(){ pushHistory(); var cp=caps(); if(pair[1]==='rows') state.rows=clamp(state.rows-1,cp.rows[0],cp.rows[1]); else state.cols=clamp(state.cols-1,cp.cols[0],cp.cols[1]); resetManualEdits(); syncUI(); commitCfg(); fit(); toast('已减少'); },600); });
  var cancel=function(){ clearTimeout(tm[pair[0]]); };
  el.addEventListener('pointerup',cancel); el.addEventListener('pointerleave',cancel); el.addEventListener('pointercancel',cancel);
});
/* ---------- 精确参数面板：直接输入数字/下拉，不再靠点按循环 ---------- */
function openParamDialog(){
  var box=document.getElementById('paramBox'); if(!box){ toast('当前版本不支持精确设置'); return; }
  var cp=caps();
  var r=document.getElementById('paramRows'), c=document.getElementById('paramCols');
  var w=document.getElementById('paramAisleW'), d=document.getElementById('paramDoor');
  var a=document.getElementById('paramAisles'), n=document.getElementById('paramNumbers');
  if(r){ r.min=cp.rows[0]; r.max=cp.rows[1]; r.value=state.rows; r.placeholder=cp.rows[0]+'–'+cp.rows[1]; }
  if(c){ c.min=cp.cols[0]; c.max=cp.cols[1]; c.value=state.cols; c.placeholder=cp.cols[0]+'–'+cp.cols[1]; }
  if(w){ w.value=String(state.aisleW); }
  if(d){ d.value=state.doorSide; }
  if(a){ a.checked=!!state.aisles; a.disabled=(cp.aisle===false); }
  if(n){ n.checked=!!state.showNumbers; }
  var cr=document.getElementById('paramRowsRange'); if(cr) cr.textContent=cp.rows[0]+'–'+cp.rows[1];
  var cc=document.getElementById('paramColsRange'); if(cc) cc.textContent=cp.cols[0]+'–'+cp.cols[1];
  var cl=document.getElementById('paramColsLabel'); if(cl) cl.textContent=cp.colLabel||'列数';
  var ch=document.getElementById('paramColsHint'); if(ch) ch.textContent=cp.colHint||'每排座位数量';
  // 三块自定义（仅大学教室）
  var isClassroom=(document.body.dataset.layout||'classroom')==='classroom';
  var bc=blockCounts(), br=blockRowCounts();
  var blockSec=document.getElementById('paramBlockSec'); if(blockSec) blockSec.style.display=isClassroom?'':'none';
  ['0','1','2'].forEach(function(i){
    var ri=document.getElementById('paramBlockRow'+i), ci=document.getElementById('paramBlockCol'+i);
    if(ri) ri.value=br[i];
    if(ci) ci.value=bc[i];
  });
  var arcSec=document.getElementById('paramArcSec'); if(arcSec) arcSec.style.display=(document.body.dataset.layout==='conference')?'':'none';
  var oa2=document.getElementById('paramOuterArc'); if(oa2) oa2.checked=!!state.outerArc;
  box.classList.remove('hidden');
  if(r) try{ r.focus(); r.select(); }catch(e){}
}
function closeParamDialog(){ var b=document.getElementById('paramBox'); if(b) b.classList.add('hidden'); }
function applyParamDialog(){
  var cp=caps();
  var rv=document.getElementById('paramRows'), cv=document.getElementById('paramCols');
  var rows=rv?clampCfg(rv.value,cp.rows[0],cp.rows[1],state.rows):state.rows;
  var cols=cv?clampCfg(cv.value,cp.cols[0],cp.cols[1],state.cols):state.cols;
  var w=document.getElementById('paramAisleW'), d=document.getElementById('paramDoor');
  var aw=w?clampCfg(w.value,32,88,state.aisleW):state.aisleW;
  if([32,58,88].indexOf(aw)<0) aw=58;
  var ds=d&&['left','right','top','bottom'].indexOf(d.value)>=0?d.value:state.doorSide;
  var a=document.getElementById('paramAisles'), n=document.getElementById('paramNumbers');
  var aisles=a?!!a.checked:state.aisles, nums=n?!!n.checked:state.showNumbers;
  // 三块自定义行列（仅大学教室）：0=该块空；空串=跟随全局
  var cb=blockCounts(), rb=blockRowCounts();
  var newBC=cb.slice(), newBR=rb.slice(), anyBC=false, anyBR=false;
  ['0','1','2'].forEach(function(i){
    var ci=document.getElementById('paramBlockCol'+i), ri=document.getElementById('paramBlockRow'+i);
    if(ci&&ci.value!==''){ newBC[i]=clampCfg(ci.value,0,12,cb[i]); anyBC=true; }
    if(ri&&ri.value!==''){ newBR[i]=clampCfg(ri.value,0,20,rb[i]); anyBR=true; }
  });
  var oa=document.getElementById('paramOuterArc'), newOA=oa?!!oa.checked:state.outerArc;
  var gridChanged=(rows!==state.rows||cols!==state.cols||anyBC||anyBR);
  var changed=(gridChanged||aw!==state.aisleW||ds!==state.doorSide||aisles!==state.aisles||nums!==state.showNumbers||newOA!==state.outerArc);
  if(!changed){ closeParamDialog(); return; }
  pushHistory();
  if(gridChanged) resetManualEdits();
  state.rows=rows; state.cols=cols; state.aisleW=aw; state.doorSide=ds; state.aisles=aisles; state.showNumbers=nums;
  if(anyBC) state.blockCols=newBC;
  if(anyBR) state.blockRows=newBR;
  state.outerArc=newOA;
  state.doors=defaultDoors(ds);
  closeParamDialog(); syncUI(); commitCfg(); fit();
  toast('参数已更新：'+rows+' 排 · '+cols+' 列 · 门在'+sideName(ds));
}
var pbtn=document.getElementById('paramBtn'); if(pbtn) pbtn.onclick=openParamDialog;
var pno=document.getElementById('paramNo'); if(pno) pno.onclick=closeParamDialog;
var pok=document.getElementById('paramOk'); if(pok) pok.onclick=applyParamDialog;
var pb=document.getElementById('paramBox');
if(pb) pb.addEventListener('click',function(e){ if(e.target===this) closeParamDialog(); });
[['paramRows','paramCols'],['paramAisleW'],['paramDoor']].forEach(function(ids){
  ids.forEach(function(id){ var el=document.getElementById(id); if(el) el.addEventListener('keydown',function(e){ if(e.key==='Enter') applyParamDialog(); }); });
});

document.getElementById('aisleBtn').onclick=function(){ pushHistory(); state.aisles=!state.aisles; syncUI(); commitCfg(); fit(); };
document.getElementById('aisleWBtn').onclick=function(){ pushHistory(); var ws=[32,58,88], i=ws.indexOf(state.aisleW); state.aisleW=ws[(i+1)%ws.length]; syncUI(); commitCfg(); fit(); };
document.getElementById('doorSideBtn').onclick=function(){ pushHistory(); var sides=['left','right','top','bottom'], i=sides.indexOf(state.doorSide); state.doorSide=sides[(i+1)%sides.length]; state.doors=defaultDoors(state.doorSide); syncUI(); commitCfg(); fit(); toast('门已设在'+sideName(state.doorSide)+'（两个，靠边）'); };
document.getElementById('undoBtn').onclick=function(){ if(!history.length){ toast('没有可撤销的操作'); return; } state=history.pop(); syncUI(); commitCfg(); fit(); toast('已撤销'); };
document.getElementById('clearBtn').onclick=function(){
  if(!confirm('确定清空重来？\n\n将移除所有同学标记、门位置与手动编辑的座位，恢复本布局初始状态。\n此操作可用「↶ 撤销」找回。')) return;
  pushHistory(); state.doors=defaultDoors(state.doorSide); state.seats=[]; state.people=[{id:'p1',name:'我',color:PALETTE[0]}]; state.activeId='p1'; state.aisles=true; state.aisleW=58; state.hiddenSeats=[]; state.extraSeats=[]; syncUI(); commitCfg(); fit(); toast('已清空 · 可点撤销找回');
};

document.getElementById('nameNo').onclick=function(){ document.getElementById('nameBox').classList.add('hidden'); };
document.getElementById('nameOk').onclick=function(){
  var v=document.getElementById('nameInput').value.trim(); if(!v){ toast('请输入名字'); return; }
  pushHistory(); var id='p'+Date.now();
  state.people.push({id:id,name:v,color:PALETTE[state.people.length%PALETTE.length]}); state.activeId=id; setMode('seat');
  document.getElementById('nameBox').classList.add('hidden'); syncUI(); commitCfg(); fit(); toast('已添加 '+v);
};
document.getElementById('nameInput').addEventListener('keydown',function(e){ if(e.key==='Enter') document.getElementById('nameOk').click(); });
document.getElementById('helpBtn').onclick=function(){
  alert('使用说明\n\n1. 门：默认在左侧靠边的两个；点「🚪 门在」可切到左/右/前/后侧\n2. 讲台/黑板已画在教室前方，无需再选电脑\n3. 「标记座位」→ 点座位标我/同学；「编辑教室」→ 点座位删/点灰虚线恢复/点空白加座\n4. 点「生成图片」→ 保存图片或分享到 QQ；图片下方的「文字座位描述·位置短码」可在图片发不出时复制发群里，朋友粘贴短码能还原布局\n\n排数/列数：点击增加，长按减少；改行列会重置手动编辑的座位。\n\n开源地址：'+REPO_URL);
};
document.getElementById('repoBtn').onclick=function(){ window.open(REPO_URL,'_blank'); };

/* ---------- 座位编号开关 ---------- */
document.getElementById('numBtn').onclick=function(){
  state.showNumbers=!state.showNumbers; saveLocal(); syncUI(); toast(state.showNumbers?'座位编号已开':'座位编号已关');
};

/* ---------- 生成 / 分享 ---------- */
function toBlob(){
  updateGeom();
  var S=3; // 导出放大倍数：同分辨率下容纳更多细节，座位更清晰
  var c=document.createElement('canvas'); c.width=W*S; c.height=H*S;
  var x=c.getContext('2d'); x.setTransform(S,0,0,S,0,0); render(x);
  return new Promise(function(res){
    if(c.toBlob){ c.toBlob(function(b){ res(b); },'image/png'); return; }
    /* 旧浏览器（部分国产/安卓 WebView）无 toBlob：用 toDataURL 转 Blob */
    try{
      var du=c.toDataURL('image/png'), parts=du.split(',');
      var mime=(parts[0].match(/:(.*?);/)||[])[1]||'image/png';
      var bin=atob(parts[1]), len=bin.length, u8=new Uint8Array(len);
      while(len--){ u8[len]=bin.charCodeAt(len); }
      res(new Blob([u8],{type:mime}));
    }catch(e){ res(null); }
  });
}
function download(blob){
  var url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download='教室座位图-'+LAYOUT.name+'.png'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); },1000);
}
document.getElementById('genBtn').onclick=async function(){
  // 空座位图也可以导出（只想发图给朋友占座时无需先标人）
  // 导出图片不带编辑模式的虚线空位提示：临时切回普通模式渲染
  var savedMode=mode;
  if(mode==='edit'){ setMode('seat'); }
  document.getElementById('nameBox').classList.add('hidden');
  currentBlob=await toBlob();
  if(savedMode==='edit'){ setMode('edit'); }
  else fit();
  if(!currentBlob){ toast('图片生成失败，请换用系统浏览器打开'); return; }
  document.getElementById('preview').src=URL.createObjectURL(currentBlob);
  // 文字座位描述 + 位置短码：图片加载失败/被压缩时仍可口头说清，朋友可粘贴短码还原编辑
  var dEl=document.getElementById('descBox'); if(dEl) dEl.value=seatDescription();
  var sEl=document.getElementById('codeBox'); if(sEl) sEl.value=packState();
  updateShareLink();
  clearTimeout(toastTimer);
  document.getElementById('toast').classList.remove('show');
  document.getElementById('modal').classList.remove('hidden');
};
document.getElementById('backBtn').onclick=function(){ document.getElementById('modal').classList.add('hidden'); };
document.getElementById('saveBtn').onclick=function(){ if(currentBlob) download(currentBlob); };
document.getElementById('shareBtn').onclick=async function(){
  if(!currentBlob) return;
  var file=new File([currentBlob],'教室座位图.png',{type:'image/png'});
  if(navigator.canShare && navigator.canShare({files:[file]})){
    try{ await navigator.share({files:[file],title:'教室座位',text:'我在教室的位置\n'+seatDescription()}); }
    catch(e){ if(e.name!=='AbortError'){ download(currentBlob); toast('已保存，请从相册分享'); } }
  } else { download(currentBlob); toast('已保存，请从相册分享到QQ'); }
};
function copyText(sel,label){
  var lb=document.getElementById(sel); if(!lb) return;
  var ok=false;
  try{ lb.select(); if(lb.setSelectionRange) lb.setSelectionRange(0,lb.value.length); ok=document.execCommand('copy'); }catch(e){}
  if(ok){ toast(label+'已复制'); return; }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(lb.value).then(function(){toast(label+'已复制');},function(){toast('请长按手动复制');});
  } else toast('请长按手动复制');
}
document.getElementById('copyLinkBtn').onclick=function(){ copyText('linkBox','链接'); };
var cdb=document.getElementById('copyDescBtn'); if(cdb) cdb.onclick=function(){ copyText('descBox','文字描述'); };
var ccb=document.getElementById('copyCodeBtn'); if(ccb) ccb.onclick=function(){ copyText('codeBox','位置短码'); };
var apb=document.getElementById('applyCodeBtn'); if(apb) apb.onclick=function(){
  var box=document.getElementById('codeInput');
  var code=(box&&box.value||'').trim();
  if(!code){ toast('请先粘贴位置短码'); return; }
  var o=unpackState(code);
  if(!o){ toast('短码无效或已损坏'); return; }
  applyPacked(o); syncUI(); commitCfg(); fit();
  document.getElementById('codeBoxModal').classList.add('hidden');
  toast('已还原朋友发来的座位布局');
};
var cmb=document.getElementById('codeModalBtn'); if(cmb) cmb.onclick=function(){ document.getElementById('codeBoxModal').classList.remove('hidden'); };
var cmc=document.getElementById('codeModalNo'); if(cmc) cmc.onclick=function(){ document.getElementById('codeBoxModal').classList.add('hidden'); };
document.getElementById('modal').addEventListener('click',function(e){ if(e.target===this) this.classList.add('hidden'); });

/* ---------- 存为我的教室版（把当前配置固化进一份新的 HTML） ---------- */
var OC_TOKEN='__SEATFINDER_PRESET__';
function isPreset(){ return document.documentElement.hasAttribute('data-preset'); }
function serializeDoc(){
  var html=document.documentElement.outerHTML;
  var open='<script id="seatPreset" type="application/json">';
  var packed=OC_TOKEN+JSON.stringify({v:1,cfg:{r:state.rows,c:state.cols,a:state.aisles?1:0,w:state.aisleW,d:state.doorSide,L:layoutIndex(),n:state.showNumbers?1:0,br:state.blockRows,bc:state.blockCols,oa:state.outerArc?1:0,p:state.people.map(function(p){return [p.name,p.color];}),s:state.seats.map(function(s){return [Math.round(s.x),Math.round(s.y),s.name];}),hs:state.hiddenSeats,es:state.extraSeats.map(function(e){return [Math.round(e.x),Math.round(e.y),e.r,e.c];})}});
  var full=open+packed+'</'+'script>';
  // 必须带内嵌标记才算真正的预设脚本：源码里的 open 字符串不含该标记，避免自匹配污染 app 脚本
  var re=/<script id="seatPreset" type="application\/json">__SEATFINDER_PRESET__[\s\S]*?<\/script>/i;
  if(re.test(html)){ html=html.replace(re,full); }
  else html=html.replace(/<head>/i,function(m){ return m+full; });
  if(!isPreset()) html=html.replace(/<html\b/i,function(m){ return m+' data-preset="1"'; });
  return '<!DOCTYPE html>\n'+html;
}
function loadPreset(){
  if(!isPreset()) return;
  var el=document.getElementById('seatPreset'); if(!el) return;
  var raw=el.textContent||'', i=raw.indexOf(OC_TOKEN);
  if(i<0) return;
  var o;
  try{ o=JSON.parse(raw.slice(i+OC_TOKEN.length)); }catch(e){ return; }
  var cfg=o.cfg||{};
  if(typeof cfg.L==='number'){
    var key=LAYOUT_KEYS[cfg.L];
    if(key && key!==(document.body.dataset.layout||'classroom') && window.SEAT_LAYOUTS[key] && typeof applyLayout==='function'){
      document.body.dataset.layout=key; LAYOUT=window.SEAT_LAYOUTS[key]; applyLayout(key);
    }
  }
  // applyCfg 已按当前布局的 caps 夹取排/列并处理人、座位标记与 updateGeom
  try{ applyCfg(cfg); }catch(e){}
  syncUI();
}
function exportConfig(){
  try{
    var text=serializeDoc(), blob=new Blob([text],{type:'text/html;charset=utf-8'});
    var url=URL.createObjectURL(blob), a=document.createElement('a');
    var name=(state.people[0]&&state.people[0].name)||'我';
    a.href=url; a.download='我的教室版-'+LAYOUT.name+'-'+name+'.html';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); },1500);
    toast('已保存我的教室版（下载了一个 HTML 文件）');
  }catch(e){ toast('保存失败：'+e.message); }
}
document.getElementById('presetBtn').onclick=exportConfig;
loadPreset();

/* ---------- 版本切换下拉 ---------- */
(function(){
  var sel=document.getElementById('versionSel'); if(!sel) return;
  try{
    var last=localStorage.getItem(LS_LAYOUT);
    if(!isPreset() && last && window.SEAT_LAYOUTS[last] && isStandalone()){
      document.body.dataset.layout=last; LAYOUT=window.SEAT_LAYOUTS[last]; applyLayout(last);
    }
  }catch(e){}
  Object.keys(window.SEAT_LAYOUTS).forEach(function(k){
    var o=document.createElement('option'); o.value=k+'.html'; o.textContent=window.SEAT_LAYOUTS[k].name;
    if(k===document.body.dataset.layout) o.selected=true;
    sel.appendChild(o);
  });
  sel.addEventListener('change',function(){
    if(!sel.value) return;
    try{ localStorage.setItem(LS_LAYOUT,sel.value.replace(/\.html$/,'')); }catch(e){}
    if(isStandalone()){
      var k=sel.value.replace(/\.html$/,'');
      document.body.dataset.layout=k; LAYOUT=window.SEAT_LAYOUTS[k]; applyLayout(k);
      syncUI(); requestAnimationFrame(fit); toast('已切换：'+LAYOUT.name);
    } else location.href=sel.value;
  });
})();

if(!applyShareFromUrl() && !isPreset()){
  // 记住上次用的布局：有该布局的配置才恢复，否则用当前页默认
  try{
    var last=localStorage.getItem(LS_LAYOUT);
    if(last && last!==(document.body.dataset.layout||'classroom') && window.SEAT_LAYOUTS[last] && document.getElementById('versionSel')){
      var key=last+'.html';
      if(document.querySelector('script[src="layouts.js"]')) location.replace(key);
    }
  }catch(e){}
  loadLocal();
}
syncUI(); requestAnimationFrame(fit);
window.addEventListener('resize',fit);
if(window.ResizeObserver) new ResizeObserver(fit).observe(cv);

/* ---------- 我的教室：多套样式本地保存 / 切换 / 删除 ---------- */
var LS_ROOMS='seatfinder.rooms';
function currentCfgSnapshot(){
  return {r:state.rows,c:state.cols,a:state.aisles?1:0,w:state.aisleW,d:state.doorSide,
    L:layoutIndex(),n:state.showNumbers?1:0,
    br:state.blockRows||null,bc:state.blockCols||null,oa:state.outerArc?1:0,
    p:state.people.map(function(p){return [p.name,p.color];}),
    s:state.seats.map(function(s){return [Math.round(s.x),Math.round(s.y),s.name];}),
    hs:state.hiddenSeats,es:state.extraSeats.map(function(e){return [Math.round(e.x),Math.round(e.y),e.r,e.c];})};
}
function loadRooms(){ try{ var raw=localStorage.getItem(LS_ROOMS); var a=raw?JSON.parse(raw):[]; return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function saveRooms(list){ try{ localStorage.setItem(LS_ROOMS,JSON.stringify(list)); return true; }catch(e){ toast('保存失败：'+e.message); return false; } }
function switchLayoutTo(key){
  if(key===(document.body.dataset.layout||'classroom')) return;
  if(!window.SEAT_LAYOUTS[key]||typeof applyLayout!=='function') return;
  document.body.dataset.layout=key; LAYOUT=window.SEAT_LAYOUTS[key]; applyLayout(key);
  try{ localStorage.setItem(LS_LAYOUT,key); }catch(e){}
  var sel=document.getElementById('versionSel'); if(sel) sel.value=key+'.html';
}
function applyRoomCfg(cfg){
  if(!cfg||typeof cfg!=='object') return;
  if(typeof cfg.L==='number') switchLayoutTo(LAYOUT_KEYS[cfg.L]||'classroom');
  applyCfg(cfg);
  syncUI(); requestAnimationFrame(fit);
}
function openRoomsDialog(){
  var box=document.getElementById('roomsBox'); if(!box){ toast('当前版本不支持'); return; }
  renderRoomsList(); box.classList.remove('hidden');
}
function closeRoomsDialog(){ var b=document.getElementById('roomsBox'); if(b) b.classList.add('hidden'); }
function renderRoomsList(){
  var list=loadRooms(), wrap=document.getElementById('roomsList'); if(!wrap) return;
  wrap.innerHTML='';
  if(!list.length){ var p=document.createElement('div'); p.className='rooms-empty'; p.textContent='还没有保存的教室，点上面的按钮存一个吧'; wrap.appendChild(p); return; }
  list.forEach(function(item,idx){
    var row=document.createElement('div'); row.className='rooms-item';
    var info=document.createElement('div'); info.className='rooms-item-info';
    var nm=document.createElement('div'); nm.className='rooms-item-name'; nm.textContent=item.name;
    var meta=document.createElement('div'); meta.className='rooms-item-meta';
    var lk=LAYOUT_KEYS[(item.cfg&&item.cfg.L)||0]||'classroom';
    var ln=window.SEAT_LAYOUTS[lk]?window.SEAT_LAYOUTS[lk].name:lk;
    var d=new Date(item.t||Date.now());
    meta.textContent=ln+' · '+(item.cfg&&item.cfg.r||'?')+'排'+(item.cfg&&item.cfg.c||'?')+'列 · '+d.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    info.appendChild(nm); info.appendChild(meta);
    var use=document.createElement('button'); use.className='rooms-use'; use.textContent='使用';
    use.onclick=function(){ applyRoomCfg(item.cfg); saveLocal(); closeRoomsDialog(); toast('已载入：'+item.name); };
    var del=document.createElement('button'); del.className='rooms-del'; del.textContent='删除';
    del.onclick=function(){
      if(typeof confirm==='function'&&!confirm('删除「'+item.name+'」？')) return;
      var cur=loadRooms(); cur.splice(idx,1); saveRooms(cur); renderRoomsList(); toast('已删除');
    };
    row.appendChild(info); row.appendChild(use); row.appendChild(del); wrap.appendChild(row);
  });
}
window.saveRoom=function(){
  var inp=document.getElementById('roomNameInput'); if(!inp) return;
  var name=(inp.value||'').trim(); if(!name){
    var lk=document.body.dataset.layout||'classroom';
    name=(window.SEAT_LAYOUTS[lk]?window.SEAT_LAYOUTS[lk].name:'教室')+' '+(state.rows+'×'+state.cols);
  }
  var list=loadRooms();
  var same=list.findIndex(function(x){return x.name===name;});
  var rec={name:name,t:Date.now(),cfg:currentCfgSnapshot()};
  if(same>=0) list[same]=rec; else list.push(rec);
  if(saveRooms(list)){ inp.value=''; renderRoomsList(); toast('已保存到本机：'+name); }
};
window.openRooms=openRoomsDialog;
var roomsBtnEl=document.getElementById('roomsBtn'); if(roomsBtnEl) roomsBtnEl.onclick=openRoomsDialog;
var roomSaveBtnEl=document.getElementById('roomSaveBtn'); if(roomSaveBtnEl) roomSaveBtnEl.onclick=window.saveRoom;
var roomsNoEl=document.getElementById('roomsNo'); if(roomsNoEl) roomsNoEl.onclick=closeRoomsDialog;
var roomsBoxEl=document.getElementById('roomsBox');
if(roomsBoxEl) roomsBoxEl.addEventListener('click',function(e){ if(e.target===this) closeRoomsDialog(); });
})();
