'use strict';
// The original GPU list stays immutable. Only manually located GPU events can anchor a shift.
function relocate(q,i,t){
 const e=q.events[i],src=e.gpuT??e.t;
 const ref=q.gpuPrimary&&(e.auto||e.gpuT!=null)&&q.gpu?.events.some(x=>x.t===src&&x.foot===e.foot);
 q.events[i]={t,foot:e.foot,...(ref?{gpuT:src}:{})};
}
function timingPlan(q){
 const [,split,end]=q.gates;
 if(!q.gpuPrimary||!q.gpu||q.method==='single'||q.gates.includes(null))return null;
 const original=new Map(q.gpu.events.map((e,i)=>[e.t,i]));
 const es=q.events,indices=es.map(e=>original.get(e.gpuT??e.t));
 const eligible=i=>{
  const e=es[i],x=q.gpu.events[indices[i]];
  return x&&x.foot===e.foot&&Math.min(e.t,x.t)>split&&Math.max(e.t,x.t)<=end;
 };
 const linked=i=>{
  const a=es[i-1],b=es[i],dt=(b.gpuT??b.t)-(a.gpuT??a.t);
  return indices[i]===indices[i-1]+1&&a.foot!==b.foot&&dt>=.12&&dt<.8;
 };
 let anchor=-1;
 for(let i=2;i<es.length;i++){
  if([i-2,i-1,i].every(k=>eligible(k)&&!es[k].auto&&es[k].gpuT!=null)&&linked(i)&&linked(i-1)){anchor=i;break}
 }
 if(anchor<0)return {message:'在 10 米後找連續三步 GPU 標記，逐一定位到接地格並按「移到此格」。原格正確也請按一次。'};
 // The browser scrubber rounds seconds to milliseconds; preserve zero bias
 // when a finer presentation timestamp is confirmed on the same tick.
 const ds=es.slice(anchor-2,anchor+1).map(e=>Math.abs(e.t-e.gpuT)<=.000501?0:e.t-e.gpuT).sort((a,b)=>a-b);
 if(q.gpu.gaps.some(([a,b])=>a<=Math.max(es[anchor].t,es[anchor].gpuT)&&b>=Math.min(es[anchor-2].t,es[anchor-2].gpuT)))
  return {message:'校正範圍內有腳踝訊號中斷，請逐步核對。'};
 const shift=ds[1];
 if(ds.some(x=>Math.abs(x)>.18)||ds[2]-ds[0]>.15||ds[0]*ds[2]<-1e-6)
  return {message:'三步的偏差過大或方向不一致，請逐步核對。'};
 if(Math.abs(shift)<.005)return {message:'三步的時間偏差中位數接近零，保留原標記。'};
 const moves=[];
 for(let i=anchor+1;i<es.length;i++){
  const e=es[i],prev=es[i-1];
  if(!eligible(i)||!linked(i)||!e.auto||e.gpuT!=null||e.xy)break;
  const t=+(e.t+shift).toFixed(6);
  if(t<=split||t<q.gpu.start||t>Math.min(end,q.gpu.end)||t-(moves.at(-1)?.t??prev.t)<.12-1e-6||
    q.gpu.gaps.some(([a,b])=>a<=Math.max(t,e.t)&&b>=Math.min(prev.t,e.t)))break;
  moves.push({i,t});
 }
 while(moves.length){
  const last=moves.at(-1),next=es[last.i+1];
  if(!next||next.t-last.t>=.12-1e-6)break;
  moves.pop();
 }
 return moves.length?{anchor,shift,moves}:{message:'沒有可安全平移的連續候選，請保留目前標記逐步核對。'};
}
function applyTiming(q){
 const plan=timingPlan(q);
 if(!plan?.moves)throw Error('無可套用的校正。');
 for(const {i,t} of plan.moves){
  const e=q.events[i];q.events[i]={...e,gpuT:e.t,t};
 }
 q.checked=false;q.resolved=[];
}

// Project onto the image of a single straight track, then invert its 1D perspective.
// u=0 maps to 0, u=b to 10, u=1 to finish. Use normalized image coordinates.
function projection(points,finish){
 if(!points||points.includes(null))return null;
 const [a,b,c]=points,dx=c[0]-a[0],dy=c[1]-a[1],norm=dx*dx+dy*dy;
 if(norm<.04)throw Error('起終點在畫面中太近，請改用較清楚的固定機位。');
 function u(p){
  const x=p[0]-a[0],y=p[1]-a[1];
  if(Math.abs(x*dy-y*dx)/norm>.035)throw Error('輪子偏離校正直線，請檢查點位或鏡頭移動。');
  return (x*dx+y*dy)/norm;
 }
 const mid=u(b);
 if(mid<.07||mid>.93)throw Error('10 米點過近或方向錯誤，請重標三個位置。');
 const k=10*(1-mid)/(mid*(finish-10));
 return p=>{
  const s=u(p);
  if(s<0||s>1)throw Error('點位在起終點之外。');
  return finish*k*s/(1-s+k*s);
 };
}
function motionRows(q,finish){
 const project=projection(q.track,finish);
 if(!project)return [];
 const [lo,split,hi]=q.gates;
 const rows=[];
 q.events.forEach((e,i)=>{
  if(e.t<lo||e.t>hi)return;
  const j=q.gates.indexOf(e.t),prev=rows.at(-1);
  const row={i,t:e.t,foot:e.foot,m:null};
  try{
   if(j>=0)row.m=[0,10,finish][j];
   else if(e.xy){
    row.m=project(e.xy);
    if((e.t<split&&row.m>=10)||(e.t>split&&row.m<=10))throw Error('位置與 10 米過線順序不符。');
   }
  }catch(err){row.m=null;row.error=err.message}
  rows.push(row);
  if(!prev||row.m==null||prev.m==null)return;
  const dt=row.t-prev.t,d=row.m-prev.m;
  if(d<=0){row.error='車輪位置沒有前進，請重標。';row.m=null;return}
  if(!q.checked||q.method==='single'||dt<.12-1e-6||dt>=.8||row.foot===prev.foot)return;
  Object.assign(row,{dt,d,rate:1/dt,speed:3.6*d/dt,from:prev.m});
 });
 return rows;
}
function acceleration(rows){
 // Non-overlapping groups of three complete transfers, entirely beyond 10 m.
 const groups=[];let part=[];
 for(const x of rows){
  if(x.speed==null||x.from<10){part=[];continue}
  part.push(x);
  if(part.length<3)continue;
  const seconds=part.reduce((s,p)=>s+p.dt,0),from=part[0].from,meters=x.m-from;
  groups.push({from,to:x.m,i:x.i,speed:3.6*meters/seconds,rate:3/seconds,length:meters/3});
  part=[];
 }
 for(let j=1;j+2<groups.length;j++){
  const [a,b,c,d]=groups.slice(j-1,j+3);
  if(d.i-a.i===9&&b.speed>a.speed*1.05&&c.speed<=b.speed*1.05&&d.speed<=b.speed*1.05)
   return {groups,turn:{b,c,d}};
 }
 return {groups};
}
function fastProfile(pts){
 if(pts.length<6||new Set(pts.map(p=>p.date)).size<2)return null;
 const sorted=pts.slice().sort((a,b)=>b.speed-a.speed),cut=sorted[Math.ceil(pts.length/3)-1].speed;
 const fast=sorted.filter(p=>p.speed>=cut);
 const range=k=>[Math.min(...fast.map(p=>p[k])),Math.max(...fast.map(p=>p[k]))];
 return {n:fast.length,rate:range('rate'),length:range('length'),speed:range('speed')};
}
if(typeof module!=='undefined')module.exports={relocate,timingPlan,applyTiming,projection,motionRows,acceleration,fastProfile};
