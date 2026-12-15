'use strict';
const measure=(()=>{
 // One definition for the pace card, posture, split and model comparison.
 function covers(s,l,h){
  if(!s)return true;
  const i=Math.round((l-s.start)*s.fps),j=Math.round((h-s.start)*s.fps);
  if(i<0||j>=s.bits.length||j<=i)return false;
  const part=s.bits.slice(i,j+1);
  return part[0]==='1'&&part.at(-1)==='1'&&!part.includes('000')&&
   part.split('1').length-1>=part.length*.75;
 }
 function runs(q,part='all',bounds=null){
  if(!q?.events?.length||q.method==='single')return [];
  const gated=q.checked&&q.gates?.length===3&&q.gates.every(Number.isFinite);
  if(!gated&&part!=='all')return [];
  const [a,m,z]=gated?q.gates:[0,null,Infinity];
  const lo=Math.max(a,bounds?.[0]??0),hi=Math.min(z,bounds?.[1]??Infinity);
  const es=q.events.filter(e=>e.t>=lo&&e.t<=hi&&(part==='all'||(part==='first'?e.t<=m:e.t>m)));
  const normal=es.slice(1).map((e,i)=>e.t-es[i].t).filter((d,i)=>d>=.12-1e-6&&d<.8&&es[i].foot!==es[i+1].foot).sort((a,b)=>a-b);
  if(!normal.length)return [];
  const typical=normal[Math.floor((normal.length-1)/2)];
  const out=[];let run=[];
  for(const e of es){
   const p=run.at(-1),d=e.t-p?.t;
   if(p&&(e.foot===p.foot||d<Math.max(.12,.54*typical)-1e-6||d>=Math.min(.8,typical*1.8)
     ||!covers(q.samples,p.t,e.t)))run=[];
   if(!run.length)out.push(run);
   run.push(e);
  }
  return out.filter(r=>r.length>=4).sort((a,b)=>b.length-a.length||a[0].t-b[0].t);
 }
 function rate(es){return es.length>=4?(es.length-1)/(es.at(-1).t-es[0].t):null}
 // Chronological one-to-one matching. First maximise pair count, then minimise time error.
 // A chain may only extend from strictly earlier indices in both streams.
 function match(a,b,tolerance=.100001){
  const tree=new Array(b.length+1).fill(null);
  const better=(x,y)=>!y||x&&(x.n>y.n||(x.n===y.n&&x.d<y.d))?x:y;
  function find(j){let best=null;for(;j>0;j-=j&-j)best=better(best,tree[j]);return best}
  let first=0;
  for(let i=0;i<a.length;i++){
   while(first<b.length&&b[first].t<a[i].t-tolerance)first++;
   const pending=[];
   for(let j=first;j<b.length&&b[j].t<=a[i].t+tolerance;j++){
    const prev=find(j);
    pending.push({i,j,prev,n:1+(prev?.n??0),d:Math.abs(a[i].t-b[j].t)+(prev?.d??0)});
   }
   for(const link of pending)for(let k=link.j+1;k<tree.length;k+=k&-k)tree[k]=better(tree[k],link);
  }
  const pairs=[];
  for(let link=find(b.length);link;link=link.prev)pairs.push([link.i,link.j]);
  return pairs.reverse();
 }
 function compare(q){
  const web=q.mpOriginal,gpu=q.gpu;
  if(!web?.samples||!gpu?.events||!gpu.samples)return null;
  const lo=Math.max(web.samples.start,gpu.start,q.checked?q.gates[0]:0);
  const hi=Math.min(web.samples.start+(web.samples.bits.length-1)/web.samples.fps,gpu.end,q.checked?q.gates[2]:Infinity);
  if(hi<=lo)return null;
  const inside=e=>e.t>=lo&&e.t<=hi;
  const a=web.events.filter(inside),b=gpu.events.filter(inside);
  const pair=match(a,b),u=new Set(),v=new Set(),checks=[];
  let same=0,run=[],best=[];
  function links(es,samples){
   const ok=new Set(),indices=new Map(es.map((x,i)=>[x,i]));
   for(const seq of runs({events:es,samples}))for(const e of seq.slice(1))ok.add(indices.get(e));
   return ok;
  }
  const wa=links(a,web.samples),gb=links(b,gpu.samples);
  for(const [i,j] of pair){
   u.add(i);v.add(j);
   const agree=a[i].foot===b[j].foot;
   if(agree)same++;
   if(!agree||a[i].sidePending||b[j].sidePending){
    checks.push([a[i].t,agree?'腳別不確定':'左右腳不同']);run=[];continue;
   }
   const prev=run.at(-1);
   if(prev&&(prev[0]+1!==i||prev[1]+1!==j||!wa.has(i)||!gb.has(j)))run=[];
   run.push([i,j]);if(run.length>best.length)best=run.slice();
  }
  a.forEach((e,i)=>{if(!u.has(i))checks.push([e.t,'僅網頁候選'])});
  b.forEach((e,j)=>{if(!v.has(j))checks.push([e.t,'僅 GPU 候選'])});
  let common=null;
  if(best.length>=4){
   const x=best.map(([i])=>a[i]),y=best.map(([,j])=>b[j]);
   const start=Math.max(x[0].t,y[0].t),end=Math.min(x.at(-1).t,y.at(-1).t);
   common={start,end,n:x.length,web:rate(x),gpu:rate(y)};
   // Compare only concurrent samples, not independently chosen longest runs.
   const webPose=q.posture,gpuPose=gpu.posture;
   if(typeof posture!=='undefined'&&posture.valid(webPose)&&posture.valid(gpuPose)){
    const window=p=>p.rows.filter(r=>r[0]/1000>=start&&r[0]/1000<=end).map(r=>({t:r[0]/1000,row:r}));
    const left=window(webPose),right=window(gpuPose);
    const valid=(r,view)=>r.length===11&&(view==='rear'?r[1]>=45&&r[2]>=12:Math.abs(r[1])<45&&Math.abs(r[2])<36);
    const pairs=match(left,right,.018);
    for(const view of ['rear','side']){
     const both=pairs.filter(([i,j])=>valid(left[i].row,view)&&valid(right[j].row,view));
     if(both.length<12||both.length<.7*Math.max(left.length,right.length))continue;
     const spread=values=>(posture.quantile(values,.9)-posture.quantile(values,.1))/10;
     common.pose={view,n:both.length,web:spread(both.map(([i])=>left[i].row[3])),gpu:spread(both.map(([,j])=>right[j].row[3]))};
    }
   }
  }
  return {lo,hi,web:a.length,gpu:b.length,paired:pair.length,same,common,checks:checks.sort((a,b)=>a[0]-b[0])};
 }
 function describe(d){
  if(!d)return '沒有可比較的雙模型資料。';
  const c=d.common;
  let s='同段網頁 '+d.web+' 步、GPU '+d.gpu+' 步。相差 0.10 秒內配對 '+d.paired+' 筆，腳別相同 '+d.same+' 筆。';
  if(!c)return s+' 缺少連續四步的可靠配對，暫不比較步頻與姿勢。';
  if(c.n<7)return s+' 共同連蹬只有 '+c.n+' 步，少於六個換步間隔，先回看原片，不比較兩個模型的步頻與角度。';
  const f=n=>n.toFixed(2);
  s+=' 共同連蹬 '+c.n+' 步，網頁 '+f(c.web)+'、GPU '+f(c.gpu)+' 步／秒。';
  if(c.pose)s+=' 同步畫面 '+f(c.start)+'–'+f(c.end)+' 秒，共 '+c.pose.n+' 格。軀幹角度變動分別為 '+c.pose.web.toFixed(1)+'°、'+c.pose.gpu.toFixed(1)+'°。';
  else s+=' 同步畫面不足，不比角度。';
  return s+' 兩者吻合仍需核對原片。';
 }
 // Compare raw outputs exactly, independently of the wider tolerance for
 // two different models. Retain the first set and flag changes for review.
 function repeat(a,b){
  if(!a?.events?.length||!b?.events?.length)return {status:'missing',first:a?.events?.length||0,second:b?.events?.length||0};
  const pairs=match(a.events,b.events);
  const left=new Set(),right=new Set(),diff=[];
  for(const [i,j] of pairs){
   const x=a.events[i],y=b.events[j];
   left.add(i);right.add(j);
   const timing=Math.abs(x.t-y.t)>.000001;
   if(x.foot!==y.foot||timing||!!x.sidePending!==!!y.sidePending){
    const changes=[];
    if(timing)changes.push('時間差 '+Math.round(1000*Math.abs(x.t-y.t))+' ms');
    if(x.foot!==y.foot)changes.push('左右腳不同');
    if(!!x.sidePending!==!!y.sidePending)changes.push('腳別可信度變動');
    diff.push([x.t,changes.join('、')]);
   }
  }
  a.events.forEach((e,i)=>{if(!left.has(i))diff.push([e.t,'只在第一次出現'])});
  b.events.forEach((e,i)=>{if(!right.has(i))diff.push([e.t,'只在重跑出現'])});
  const ar=a.posture?.rows||[],br=b.posture?.rows||[];
  let firstPose=null;
  for(let i=0;i<Math.max(ar.length,br.length);i++){
   if(JSON.stringify(ar[i])!==JSON.stringify(br[i])){firstPose=(ar[i]||br[i])[0]/1000;break}
  }
  const coverage=a.samples?.bits!==b.samples?.bits;
  const status=diff.length||firstPose!==null||coverage?'changed':'same';
  return {status,first:a.events.length,second:b.events.length,coverage,firstPose,diff:diff.sort((x,y)=>x[0]-y[0])};
 }
 function text(q){
  const v=q.presentation,a=q.recheck;
  const messages=[];
  if(v){
   if(!v.observed)messages.push('瀏覽器沒有提供影格時間戳，僅檢查播放位置。');
   else messages.push('已讀取 '+v.observed+' / '+v.total+' 格時間戳，重讀 '+v.retries+' 格。');
   if(v.unstable?.length)messages.push(v.unstable.length+' 格取樣仍異常，未送進模型，請核對。');
  }
  if(a){
   if(a.status==='missing'||a.status==='error')messages.push('這次無法完成網頁重跑核對，請看原片。');
   else{
    messages.push('網頁原始候選 '+a.first+' → '+a.second+' 步。');
    if(a.status==='same')messages.push('兩次步伐、姿勢取樣與追蹤狀態一致。這不代表實際接地已確認。');
    else messages.push('有差異，保留第一次結果。'+(a.firstPose!=null?'姿勢最早於 '+a.firstPose.toFixed(3)+' 秒不同。':'')+(a.coverage?'追蹤覆蓋不同。':''));
   }
  }
  return messages.join('');
 }
 return {runs,rate,covers,match,compare,describe,repeat,text};
})();
if(typeof module!=='undefined')module.exports=measure;
