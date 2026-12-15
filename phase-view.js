'use strict';
const phaseView=(()=>{
 const num=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'—';
 const pct=x=>num(x*100,0)+'%';
 const sign=n=>Math.abs(n)<.05?'持平':(n>0?'增加 ':'減少 ')+num(Math.abs(n),1)+'%';
 function add(p,tag,text='',cls=''){const el=document.createElement(tag);el.className=cls;el.textContent=text;p.append(el);return el}
 function button(p,text,fn){
  const b=add(p,'button',text,'phaseBtn');b.type='button';b.onclick=fn;return b;
 }
 function quality(v){
  if(!v)return '計時器讀數';
  if(v.outside)return '超出追蹤範圍';
  const s=v.visible!=null?'可用格 '+pct(v.visible):v.pose!=null?'骨架覆蓋 '+pct(v.pose):'無影像評估';
  return s+(v.broken?' · 追蹤有缺口':v.closeup?' · 補追待查':v.weak?' · 建議複核':'');
 }
 function rhythm(parent,q,seek){
  const blocks=phases.rhythm(q);
  if(!blocks.length)return;
  const box=add(parent,'section','','phaseBox');
  add(box,'h3','連蹬節奏 · 估計');
  const grid=add(box,'div','','phaseGrid');
  for(const x of blocks){
   const col=add(grid,'div','','phaseCol');
   add(col,'b',x.label);add(col,'strong',num(x.rate)+' 步／秒');
   add(col,'small',num(x.lo)+'–'+num(x.hi)+' 秒');
   add(col,'small',quality(x.check));
   if(seek)button(col,'慢放',()=>seek(x.lo,x.hi));
  }
  const a=blocks[0],z=blocks.at(-1);
  if(blocks.every(x=>x.rate&&!x.check.review))add(box,'p','這串連蹬末尾的步頻比開頭'+sign((z.rate/a.rate-1)*100)+'。');
  add(box,'small','從最長的連續交替蹬地中各取 '+a.n+' 步，以第一步到最後一步的間隔計算。這些位置不代表特定米數，無法據此判定速度或步幅。');
 }
 function render(parent,r,video,opt={}){
  const result=phases.analyze(r,video);
  if(!result){if(video)rhythm(parent,r.review,opt.seek);return}
  const {rows,mid,three,checked,comparison:c}=result;
  const box=add(parent,'section','','phaseBox');
  const head=add(box,'div','','phaseHead');
  add(head,'h3',three?'起跑、加速與後段維持':'起跑與後段');
  add(head,'span',opt.source||(!video?'計時器':checked?'影片已核對':result.clockOK?'只核對過線':'影片待核對'),'phaseTag');
  if(!three){
   add(box,'p','還缺 '+mid+' 米過線時間。先比較前後兩段，無法判斷末段是否掉速。');
  }
  if(opt.set){
   const actions=add(box,'div','','phaseActions');
   if(three&&opt.seek)button(actions,'回看 '+mid+' 米 · '+num(rows[1].hi,3)+' 秒',()=>opt.seek(rows[1].hi-.25,rows[1].hi+.25));
   button(actions,(three?'重標':'加標')+' '+mid+' 米過線',()=>opt.set(false));
   if(three)button(actions,'移除中間線',()=>opt.set(true));
   add(box,'small','只在實際量過的線上，用同一個輪子定位。先暫停在過線那一格再按標記。');
  }
  if(!checked)add(box,'small',result.clockOK?'已確認過線，步數仍待核對。暫不算分段步頻和每步距離。':'請確認車手、各條過線位置、距離及步數。未核對前只列時間與候選步數。','phaseWarn');
  if(!checked&&opt.confirmTime)button(box,result.clockOK?'取消過線確認':'只確認距離與過線時間',()=>opt.confirmTime(!result.clockOK)).classList.add('timeOnly');
  const grid=add(box,'div','','phaseGrid');
  const max=Math.max(...rows.map(x=>x.speed||0));
  for(const x of rows){
   const col=add(grid,'div','','phaseCol');
   add(col,'b',x.name);add(col,'small',x.from+'–'+x.to+' 米');
   add(col,'strong',num(x.seconds,3)+' 秒');
   if(x.speed!=null){
    const bar=add(col,'div','','phaseBar');
    add(bar,'i').style.width=pct(x.speed/max);
    add(col,'strong',num(x.speed,1)+' km/h');
   }
   if(x.n!=null)add(col,'small',video&&!x.n?'無步伐標記':(checked?'':'候選 ')+x.n+' 步');
   if(x.rate!=null){
    add(col,'span',num(x.rate)+' 步／秒');add(col,'span',num(x.length)+' 米／步');
   }
   if(video){
    add(col,'small',quality(x.check),x.check.review?'phaseWarn':'');
    if(x.doubt&&!x.check.outside)add(col,'small',x.silence>=.8?'長空檔 · 請查滑行或漏步':'步伐或腳別待查','phaseWarn');
    if(x.uncertain&&!x.check.outside)add(col,'small','過線 ±2 格可能 '+x.range.join('–')+' 步','phaseWarn');
    if(opt.seek)button(col,'慢放這段',()=>opt.seek(x.lo,x.hi));
   }
  }
  if(c){
   const changes=add(box,'div','','phaseSummary');
   add(changes,'b','末段均速為中段的 '+num(100+c.toEnd,1)+'%');
   add(changes,'p','中段均速比起跑段'+sign(c.toMiddle)+'，末段比中段'+sign(c.toEnd)+'。');
   if(c.fragile)add(changes,'small','若各條線前後差兩格，末段快慢的判讀可能改變。','phaseWarn');
   if(c.rate!=null)add(changes,'p','末段步頻'+sign(c.rate)+'，平均每步距離'+sign(c.length)+'。');
   else if(c.possible)add(changes,'small','過線附近有步伐或影像需核對，暫不解讀步頻與步幅變化。');
   else add(changes,'small','中段與末段都要有可用的步數，才能比較步頻和每步距離。');
  }
  if(result.single)add(box,'small','單腳訓練只看用時與均速。');
  if(result.clockOK)add(box,'small','分段步頻用總步數除以區間秒數。每步距離含滑行。均速差無法證明逐步加速或單一原因。');
  if(video&&!three)rhythm(parent,r.review,opt.seek);
 }
 return {render,rhythm,quality};
})();
