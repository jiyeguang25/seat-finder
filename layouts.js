/* seat-finder 布局定义：每个版本重写 seatsFor / drawExtra / 文案
   seatsFor(a, state, xs, dy, W, H) 返回 [{x,y,r,c,kind:'seat',dw,dh,label,fill,stroke,round,chair}]
*/
(function(){
'use strict';
var L={};

/* 1. 普通大学教室（按你描述的真实形态：左中右三块座位 + 两条过道）
   默认 10 排 × 6 座，三块各 2 座/排；桌面横条 + 独立椅，贴近大学教室。
   排数增加时画布自动加高（app.js 的 updateGeom），桌面/过道/门不会被挤扁。 */
L.classroom={
  name:'大学教室', subtitle:'左中右三块 · 两条过道 · 大学教室', frontLabel:'讲 台  /  黑 板（前）',
  legendLabel:'位置：',
  caps:{rows:[3,20],cols:[3,12],aisle:true,colLabel:'列数',colHint:'每排座位，自动分到左中右三块'},
  drawExtra:function(c,state,L,room,W,H,txt,rr){
    var a=L.a, rowCounts=window.SEAT_blockRowCounts?window.SEAT_blockRowCounts():[state.rows,state.rows,state.rows];
    var maxR=Math.max(state.rows,rowCounts[0],rowCounts[1],rowCounts[2],1), dy=a.h/maxR;
    // 三块长桌桌面：每块按自己的排数绘制，椅子画在桌前
    for(var b=0;b<3;b++){
      var bx=a.x+b*(L.bw+L.aw);
      for(var r=0;r<rowCounts[b];r++){
        var ty=a.y+dy*r+dy*0.16, th=Math.max(9,Math.min(21,dy*0.28));
        rr(c,bx+8,ty,L.bw-16,th,5); c.fillStyle='#d7e2e6'; c.fill();
        c.lineWidth=1.4; c.strokeStyle='#bdcbd1'; c.stroke();
      }
    }
    txt(c,'前排',a.x+16,a.y+16,14,'#b3a98d','bold');
  },
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[], aw=state.aisles?state.aisleW:0, bw=(a.w-2*aw)/3;
    var counts=window.SEAT_blockCounts?window.SEAT_blockCounts():[Math.floor(state.cols/3),Math.floor(state.cols/3)+(state.cols%3>0?1:0),Math.floor(state.cols/3)+(state.cols%3>1?1:0)];
    var rowCounts=window.SEAT_blockRowCounts?window.SEAT_blockRowCounts():[state.rows,state.rows,state.rows];
    var maxR=Math.max(state.rows,rowCounts[0],rowCounts[1],rowCounts[2],1), stepY=a.h/maxR;
    var idx=0;
    for(var b=0;b<3;b++){
      var step=bw/Math.max(1,counts[b]);
      for(var r=0;r<rowCounts[b];r++){
        for(var s=0;s<counts[b];s++){
          var ci=idx++;
          list.push({x:xs[ci], y:a.y+stepY*(r+0.68), r:r, c:ci,
                     kind:'seat', dw:Math.max(26,Math.min(52,step-10)),
                     dh:Math.max(16,Math.min(34,stepY*0.34)), round:6, chair:true});
        }
      }
    }
    return list;
  }
};

/* 2. 阶梯教室（扇形排布，逐排加宽、抬高） */
L.lecture={
  name:'阶梯教室', subtitle:'扇形阶梯 · 从讲台向后逐排抬高', frontLabel:'讲 台  /  投 影（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[3,20],cols:[2,16],colLabel:'列数',colHint:'每排座位，扇形排布'},
  drawExtra:function(c,state,L,room,W,H,txt,rr){
    var a=L.a, dy=a.h/state.rows;
    for(var r=0;r<state.rows;r++){
      var y=a.y+dy*r, shrink=1-0.16*(r/(state.rows-1||1)); // 前排窄、后排宽
      var cx=W/2, half=(a.w/2-24)*shrink;
      c.fillStyle='#f3f0e8'; c.fillRect(cx-half,y+dy-8,Math.min(half*2,20),8);
      c.fillStyle='#ece8dc'; c.fillRect(a.x,y+dy-6,a.w,4);
    }
    txt(c,'前排',a.x+30,a.y+20,16,'#b3a98d','bold');
    txt(c,'后排',a.x+30,a.y+a.h-20,16,'#b3a98d','bold');
  },
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[];
    for(var r=0;r<state.rows;r++){
      var t=r/Math.max(1,state.rows-1), shrink=1-0.16*t;
      var n=state.cols, span=(a.w-60)*shrink, step=span/n;
      for(var c=0;c<n;c++){
        var x=a.x+30+(span-step*(n-1))/2+step*c;
        var y=a.y+dy*(r+0.5)+8*r;
        list.push({x:x,y:y,r:r,c:c,kind:'seat',dw:Math.min(step-8,70),dh:Math.min(dy-16,38),chair:true});
      }
    }
    return list;
  }
};

/* 3. 报告厅（剧院式，多座连排、中间一条通道） */
L.theater={
  name:'报告厅 / 剧院式', subtitle:'面向舞台 · 连排座椅 · 容量优先', frontLabel:'舞 台  /  屏 幕（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[3,20],cols:[2,20],colLabel:'列数',colHint:'每侧座位数（中间隔着通道）'},
  drawExtra:function(c,state,L,room,W,H,txt,rr){
    var a=L.a;
    // 中央纵向通道
    c.fillStyle='#f7f3e8'; c.fillRect(W/2-30,a.y,60,a.h);
    c.setLineDash([8,8]); c.strokeStyle='#e2d9bf'; c.lineWidth=1.5;
    c.beginPath(); c.moveTo(W/2-30,a.y); c.lineTo(W/2-30,a.y+a.h); c.moveTo(W/2+30,a.y); c.lineTo(W/2+30,a.y+a.h); c.stroke(); c.setLineDash([]);
    c.save(); c.translate(W/2,a.y+a.h/2); c.rotate(-Math.PI/2); txt(c,'通道',0,0,18,'#c5b78e','bold'); c.restore();
  },
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[], n=state.cols, gapMid=64;
    var totalW=a.w, usable=(totalW-gapMid)/2, step=usable/n;
    for(var r=0;r<state.rows;r++){
      for(var c=0;c<n;c++){
        var side=c<n/2?0:1, i=side?c-n/2:c;
        var x=side?W/2+gapMid/2+step*(i+0.5):W/2-gapMid/2-step*(n/2-i-0.5);
        var y=a.y+dy*(r+0.72);
        list.push({x:x,y:y,r:r,c:c,kind:'seat',dw:Math.min(step-6,46),dh:Math.min(dy*0.42,24),round:7,chair:true});
      }
    }
    return list;
  }
};

/* 4. 圆桌研讨室 */
L.roundtable={
  name:'圆桌研讨室', subtitle:'圆桌围坐 · 小组讨论 · 研讨会', frontLabel:'投 影  /  白 板（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[1,6],cols:[3,8],colLabel:'每桌人数',colHint:'每桌围坐人数（3–8）'},
  drawExtra:function(c,state,L,room,W,H,txt,rr){
    // 桌面由 seatsFor 中 kind:'table' 绘制（这里画桌号）
  },
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[], tables=2, per=state.cols; // 每行2桌，每桌最多8座
    var cols=Math.min(8,Math.max(3,per)), rows=Math.min(6,Math.max(1,state.rows));
    var tw=a.w/2-30, th=(a.h/rows)-18, rad=Math.min(tw,th)*0.32;
    for(var r=0;r<rows;r++) for(var t=0;t<tables;t++){
      var cx=a.x+tw/2+15+t*(tw+30), cy=a.y+th/2+r*(th+18);
      // 桌面
      list.push({x:cx,y:cy,r:r,c:t,kind:'table',dw:rad*2,dh:rad*2,label:'第'+(r*2+t+1)+'桌'});
      var n=8;
      for(var s=0;s<n;s++){
        var ang=Math.PI*2*s/n-Math.PI/2, rr2=rad+22;
        list.push({x:cx+Math.cos(ang)*rr2,y:cy+Math.sin(ang)*rr2,r:r,c:t,kind:'seat',dw:30,dh:30,round:15,fill:'#eef3f5'});
      }
    }
    return list;
  }
};

/* 5. U 型 / 回型会议厅 */
L.conference={
  name:'U 型会议厅', subtitle:'U 形围坐 · 面向前方主讲人', frontLabel:'主 讲  /  投 影（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[2,8],cols:[2,8],colLabel:'每边人数',colHint:'U 形两侧/底边的座位数'},
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[], pad=40, step=Math.max(48,(a.w-2*pad)/Math.max(1,state.cols));
    // 三条边：左列、右列、底部横排（U 口朝前）
    var leftX=a.x+pad*0.6, rightX=a.x+a.w-pad*0.6;
    var nSide=Math.max(2,Math.min(state.rows,8)), nBottom=Math.max(2,Math.min(state.cols,8));
    for(var i=0;i<nSide;i++){
      var y=a.y+60+i*((a.h-100)/Math.max(1,nSide-1));
      list.push({x:leftX,y:y,r:i,c:0,kind:'seat',dw:50,dh:40});
      list.push({x:rightX,y:y,r:i,c:1,kind:'seat',dw:50,dh:40});
    }
    for(var j=0;j<nBottom;j++){
      var x=leftX+(rightX-leftX)*j/Math.max(1,nBottom-1);
      list.push({x:x,y:a.y+a.h-30,r:nSide,c:j,kind:'seat',dw:50,dh:40});
    }
    // 外侧半圈：沿左右墙与后墙再排一圈（当「外侧还有半圈座位」开关打开时）
    if(state.outerArc){
      var outerPad=14, count=nSide+nBottom+nSide;
      var ox0=a.x+outerPad, ox1=a.x+a.w-outerPad, oy0=a.y+outerPad, oy1=a.y+a.h-outerPad;
      var idx=0;
      for(var s=0;s<nSide;s++){ list.push({x:ox0,y:oy0+(oy1-oy0)*s/Math.max(1,nSide-1),r:nSide+1+s,c:98,kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
      for(var s2=0;s2<nBottom;s2++){ list.push({x:ox0+(ox1-ox0)*s2/Math.max(1,nBottom-1),y:oy1,r:nSide+1+nSide+s2,c:99,kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
      for(var s3=0;s3<nSide;s3++){ list.push({x:ox1,y:oy1-(oy1-oy0)*s3/Math.max(1,nSide-1),r:nSide+1+nSide+nBottom+s3,c:100,kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
    }
    // 中间会议桌
    list.push({x:W/2,y:a.y+a.h/2-10,kind:'table',dw:Math.min(a.w-2*pad-60,380),dh:a.h-150,label:'会议桌'});
    return list;
  }
};

/* 6. 小组圆桌培训室（多圆桌 + 中央过道） */
L.workshop={
  name:'小组圆桌培训室', subtitle:'多圆桌 · 小组讨论 · 培训互动', frontLabel:'讲 师  /  白 板（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[1,6],cols:[2,8],colLabel:'桌数',colHint:'横向圆桌数量（2–4 张）'},
  seatsFor:function(a,state,xs,dy,W,H){
    var list=[], tables=Math.min(4,Math.max(2,Math.ceil(state.cols/2)));
    var rows=Math.min(3,Math.max(1,Math.ceil(state.rows/2)));
    var tw=a.w/tables-24, th=a.h/rows-16, rad=Math.min(tw,th)*0.30;
    for(var r=0;r<rows;r++) for(var t=0;t<tables;t++){
      var cx=a.x+tw/2+12+t*(tw+24), cy=a.y+th/2+r*(th+16);
      list.push({x:cx,y:cy,r:r,c:t,kind:'table',dw:rad*2,dh:rad*2,label:'桌'+(r*tables+t+1)});
      var n=6;
      for(var s=0;s<n;s++){
        var ang=Math.PI*2*s/n-Math.PI/2, rr2=rad+20;
        list.push({x:cx+Math.cos(ang)*rr2,y:cy+Math.sin(ang)*rr2,r:r,c:t,kind:'seat',dw:28,dh:28,round:14,fill:'#eef3f5'});
      }
    }
    return list;
  }
};

window.SEAT_LAYOUTS=L;
})();
