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
    var idx=0, off=0;
    for(var b=0;b<3;b++){
      var step=bw/Math.max(1,counts[b]);
      for(var r=0;r<rowCounts[b];r++){
        for(var s=0;s<counts[b];s++){
          var ci=idx++;
          /* xs 是「一行」的座位中心（长度=各块列数之和），每排共用同一组 x；
             不能用 xs[ci]（ci 跨排累加会越界，导致后排座位 x=undefined 画不出来） */
          list.push({x:xs[off+s], y:a.y+stepY*(r+0.68), r:r, c:ci, blk:b, col:s,
                     kind:'seat', dw:Math.max(26,Math.min(52,step-10)),
                     dh:Math.max(16,Math.min(34,stepY*0.34)), round:6, chair:true});
        }
      }
      off += counts[b];
    }
    return list;
  }
};

/* 2. 阶梯教室（真·扇形：同心圆弧排布，整组居中且不越界）
   圆心在讲台前，半径逐排增大；半角由区域宽度反算，半径由高度定，
   这样无论行列多少，座位都水平居中、等比展开、不出边框。 */
function fanGeometry(state, area){
  var rows=Math.max(1,state.rows), cols=Math.max(1,state.cols);
  var padX=Math.max(44,area.w*0.07), padY=Math.max(24,area.h*0.04);
  var cx=area.x+area.w/2;                                  // 圆心 x：区域水平正中（整组居中）
  // 目标：前排中间座位贴近区域顶部(+4%)，后排中间贴近底部(-5%)
  var yTop=area.y+area.h*0.04, yBot=area.y+area.h*0.95;
  var R0=Math.max(30,area.h*0.24);                         // 前排半径
  var Rlast=Math.max(R0+1,yBot-yTop+R0);                   // 后排半径
  var cy=yTop-R0;                                          // 圆心 y（可在区域上方，仅作数学点）
  var maxHalf=Math.asin(Math.min(0.95,(area.w/2-padX)/Rlast)); // 宽度不越界的最大半角
  var half=Math.min(50*Math.PI/180,maxHalf);
  var dR=rows>1?(Rlast-R0)/(rows-1):0;
  var dAng=cols>1?2*half/(cols-1):0;
  var raw=[],i,j;
  for(i=0;i<rows;i++){
    var R=R0+dR*i;
    for(j=0;j<cols;j++){
      var ang=cols>1?(-half+2*half*j/(cols-1)):0;
      raw.push({i:i,j:j,R:R,x:cx+R*Math.sin(ang),y:cy+R*Math.cos(ang)});
    }
  }
  var seats=raw.map(function(p){
    var arcStep=p.R*dAng;
    return {x:p.x,y:p.y,r:p.i,c:p.j,col:p.j,kind:'seat',chair:true,
      dw:Math.max(14,Math.min(58,arcStep*0.84)),
      dh:Math.max(12,Math.min(30,dR*0.56))};
  });
  var arcs=[];
  for(i=0;i<rows;i++){
    var Ra=R0+dR*i, pts=[], steps=26, k;
    for(k=0;k<=steps;k++){
      var a2=-half+2*half*k/steps;
      pts.push({x:cx+Ra*Math.sin(a2),y:cy+Ra*Math.cos(a2)+dR*0.30});
    }
    arcs.push(pts);
  }
  return {seats:seats,arcs:arcs,rowGap:dR};
}
L.lecture={
  name:'阶梯教室', subtitle:'扇形阶梯 · 同心圆弧 · 居中不越界', frontLabel:'讲 台  /  投 影（前）',
  allowAisle:false, legendLabel:'座位：',
  caps:{rows:[3,20],cols:[2,16],colLabel:'列数',colHint:'每排座位数，沿扇形圆弧均匀分布'},
  drawExtra:function(c,state,L,room,W,H,txt,rr){
    var g=fanGeometry(state,L.a);
    g.arcs.forEach(function(pts){
      c.beginPath();
      pts.forEach(function(p,k){ if(k===0)c.moveTo(p.x,p.y); else c.lineTo(p.x,p.y); });
      c.lineWidth=Math.max(6,Math.min(16,g.rowGap*0.42)); c.strokeStyle='#ece8dc'; c.stroke();
    });
    txt(c,'前排',L.a.x+16,L.a.y+22,15,'#b3a98d','bold');
    txt(c,'后排',L.a.x+16,L.a.y+L.a.h-16,15,'#b3a98d','bold');
  },
  seatsFor:function(a,state,xs,dy,W,H){
    return fanGeometry(state,a).seats;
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
        list.push({x:x,y:y,r:r,c:c,col:c,kind:'seat',dw:Math.min(step-6,46),dh:Math.min(dy*0.42,24),round:7,chair:true});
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
        list.push({x:cx+Math.cos(ang)*rr2,y:cy+Math.sin(ang)*rr2,r:r,c:t,col:s,seatNo:s+1,kind:'seat',dw:30,dh:30,round:15,fill:'#eef3f5'});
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
      list.push({x:leftX,y:y,r:i,c:0,col:0,zone:'left',kind:'seat',dw:50,dh:40});
      list.push({x:rightX,y:y,r:i,c:1,col:1,zone:'right',kind:'seat',dw:50,dh:40});
    }
    for(var j=0;j<nBottom;j++){
      var x=leftX+(rightX-leftX)*j/Math.max(1,nBottom-1);
      list.push({x:x,y:a.y+a.h-30,r:nSide,c:j,col:j,zone:'bottom',kind:'seat',dw:50,dh:40});
    }
    // 外侧半圈：沿左右墙与后墙再排一圈（当「外侧还有半圈座位」开关打开时）
    if(state.outerArc){
      var outerPad=14, count=nSide+nBottom+nSide;
      var ox0=a.x+outerPad, ox1=a.x+a.w-outerPad, oy0=a.y+outerPad, oy1=a.y+a.h-outerPad;
      var idx=0;
      for(var s=0;s<nSide;s++){ list.push({x:ox0,y:oy0+(oy1-oy0)*s/Math.max(1,nSide-1),r:nSide+1+s,c:98,col:s,zone:'outer-left',kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
      for(var s2=0;s2<nBottom;s2++){ list.push({x:ox0+(ox1-ox0)*s2/Math.max(1,nBottom-1),y:oy1,r:nSide+1+nSide+s2,c:99,col:s2,zone:'outer-bottom',kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
      for(var s3=0;s3<nSide;s3++){ list.push({x:ox1,y:oy1-(oy1-oy0)*s3/Math.max(1,nSide-1),r:nSide+1+nSide+nBottom+s3,c:100,col:s3,zone:'outer-right',kind:'seat',dw:44,dh:34,fill:'#f3efe4'}); }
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
        list.push({x:cx+Math.cos(ang)*rr2,y:cy+Math.sin(ang)*rr2,r:r,c:t,col:s,seatNo:s+1,kind:'seat',dw:28,dh:28,round:14,fill:'#eef3f5'});
      }
    }
    return list;
  }
};

window.SEAT_LAYOUTS=L;
})();
