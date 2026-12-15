'use strict';
const labMath=(()=>{
 const finite=Number.isFinite;
 const sequence=['move','ten','in','out','finish'];
 const labels=['起動','10 米','入彎','出彎','終點'];
 const difference=(b,a)=>finite(a)&&finite(b)&&b>a?b-a:null;
 function validateOrder(signal,stamps){
  let last=null;
  for(const key of sequence){
   const t=stamps[key];
   if(t==null)continue;
   if(!finite(t)||t<0||finite(last)&&t<=last)throw Error('位置順序不符，請檢查或清除前後標記。');
   if(finite(signal)&&t<signal&&key!=='move')throw Error('過線時間早於起跑訊號。');
   last=t;
  }
 }
 function raceStats(signal,athlete){
  const s=athlete.stamps,turn=difference(s.out,s.in);
  const delay=finite(signal)&&finite(s.move)?s.move-signal:null;
  return {delay,turn,speed:turn&&finite(athlete.meters)&&athlete.meters>0?3.6*athlete.meters/turn:null,
   split:difference(s.ten,signal),elapsed:difference(s.finish,signal),finish:s.finish??null};
 }
 function ranking(athletes,signal,fps){
  const valid=athletes.filter(a=>a.confirmed&&finite(a.stamps.finish));
  const first=Math.min(...valid.map(a=>a.stamps.finish));
  return athletes.map(a=>{
   const stats=raceStats(signal,a),comparable=a.confirmed&&finite(stats.finish)&&valid.length>1;
   const delta=comparable?stats.finish-first:null;
   return {...stats,name:a.name,confirmed:a.confirmed,gap:delta,near:comparable&&delta<=1/fps+1e-6};
  });
 }
 function frameAt(track,t){
  if(!track||t<track.start-.04||t>track.end+.04)return [];
  let l=0,h=track.frames.length-1;
  while(l<h){const m=(l+h)>>1;if(track.frames[m][0]<t)l=m+1;else h=m}
  const a=track.frames[l-1],b=track.frames[l];
  const best=a&&Math.abs(a[0]-t)<Math.abs(b[0]-t)?a:b;
  return Math.abs(best[0]-t)<=.042?best[1]:[];
 }
 function bound(links,t){
  return links.filter(x=>x.t<=t+1e-6).at(-1)?.id??null;
 }
 function link(athletes,index,t,id){
  // One tracklet cannot belong to two riders over any overlapping time interval.
  const prior=athletes[index].links.filter(x=>x.t<t-.001);
  if(athletes.some((a,i)=>i!==index&&(bound(a.links,t)===id||a.links.some(x=>x.t>t&&x.id===id))))
   throw Error('此追蹤編號已配給其他車手，請先解除該車手的選取。');
  return [...prior,{t,id}];
 }
 function onset(track,links,signal){
  // First sustained displacement of a body box. Camera motion is not removed.
  if(!track||!finite(signal))return null;
  const id=bound(links,signal);
  if(id==null)return null;
  const rows=track.frames.filter(([t])=>t>=signal-.45&&t<=signal+1.5).map(([t,boxes])=>{
   const box=boxes.find(b=>b[0]===id);
   if(!box||bound(links,t)!==id)return {t};
   return {t,x:(box[1]+box[3])/2,y:(box[2]+box[4])/2,h:box[4]-box[2]};
  });
  const still=rows.filter(r=>r.t<=signal);
  if(still.length<4||still.some(r=>!r.h)||signal-still.at(-1).t>.1)return null;
  const mid=k=>still.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(still.length/2)];
  const x=mid('x'),y=mid('y'),h=mid('h'),ratio=track.aspect||1;
  const d=r=>Math.hypot((r.x-x)*ratio,r.y-y)/h;
  if(still.some(r=>d(r)>.045))return null;
  let flow=[],last=signal;
  for(const r of rows.filter(r=>r.t>signal)){
   if(!r.h||r.t-last>.15)return null;
   last=r.t;
   flow=d(r)>.07?[...flow,r]:[];
   if(flow.length===3&&d(r)>d(flow[0]))return flow[0].t;
  }
  return null;
 }
 function angle(points,kind){
  if(!points||points.length!==(kind==='knee'?3:2))return null;
  const [a,b,c]=points;
  const x=a[0]-b[0],y=a[1]-b[1];
  if(Math.hypot(x,y)<8)throw Error('標記距離太近，請重新點選。');
  if(kind==='knee'){
   const u=c[0]-b[0],v=c[1]-b[1];
   if(Math.hypot(u,v)<8)throw Error('膝蓋與腳踝太接近。');
   return Math.atan2(Math.abs(x*v-y*u),x*u+y*v)*180/Math.PI;
  }
  if(kind==='shoulder')return Math.atan2(-y,-x)*180/Math.PI;
  return Math.atan2(x,-y)*180/Math.PI;
 }
 function angleCheck(p,t,kind,points){
  const manual=angle(points,kind);
  if(!p||!p.rows.length||!finite(manual))return {manual,ai:null};
  const row=p.rows.reduce((b,x)=>Math.abs(t-x[0]/1000)<Math.abs(t-b[0]/1000)?x:b);
  if(row.length!==11||Math.abs(t-row[0]/1000)>.035)return {manual,ai:null};
  const side=Math.abs(row[1])<45&&Math.abs(row[2])<36,rear=row[1]>=45&&row[2]>=12;
  const k=kind==='knee'?side?(row[9]>=0?5:6):null:kind==='shoulder'?rear?4:null:side||rear?3:null;
  if(k==null||!finite(row[k]))return {manual,ai:null};
  const ai=row[k]/10;
  return {manual,ai,error:Math.abs(ai-manual),side:kind==='knee'?(k===5?'左':'右'):null,time:row[0]/1000};
 }
 function countSegment(events,lo,hi,include=true){
  return events.filter(e=>(include?e.t>=lo:e.t>lo)&&e.t<=hi);
 }
 function score(pred,ref){
  const pairs=measure.match(ref,pred);
  const ok=pairs.filter(([i,j])=>pred[j].foot===ref[i].foot).length;
  const err=pairs.map(([i,j])=>pred[j].t-ref[i].t);
  const missing=ref.filter((_,i)=>!pairs.some(p=>p[0]===i));
  const extra=pred.filter((_,i)=>!pairs.some(p=>p[1]===i));
  const mistakes=pairs.filter(([i,j])=>pred[j].foot!==ref[i].foot).map(([i])=>ref[i]);
  return {n:pred.length,ref:ref.length,pairs:pairs.length,ok,missing,extra,mistakes,
   mae:err.length?err.reduce((a,b)=>a+Math.abs(b),0)/err.length:null};
 }
 function verify(record,ref){
  const g=ref.gates;
  if(g.length!==3||!g.every(finite)||g[1]<=g[0]||g[2]<=g[1])throw Error('請依序完成起點、10 米和終點的獨立標記。');
  const events=record.review.events;
  const source=record.review.gpuPrimary?record.review.gpu?.events:record.review.mpOriginal?.events;
  const seconds=[g[1]-g[0],g[2]-g[1]];
  const parts=[0,1].map(i=>{
   const a=countSegment(events,g[i],g[i+1],!i),b=countSegment(ref.events,g[i],g[i+1],!i);
   const meters=i?record.finish-10:10;
   const n=a.length,m=b.length;
   const valid=ref.counted&&m>0;
   return {meters,seconds:seconds[i],n,m,score:score(a,b),
    raw:source&&source.length?score(countSegment(source,g[i],g[i+1],!i),b):null,
    rate:valid?n/seconds[i]:null,referenceRate:valid?m/seconds[i]:null,
    rateError:valid?Math.abs(n-m)/m:null,
    length:valid&&ref.measured&&n?meters/n:null,referenceLength:valid&&ref.measured?meters/m:null,
    lengthError:valid&&ref.measured&&n?Math.abs(m/n-1):null,
    shift:finite(record.review.gates[i+1])?record.review.gates[i+1]-g[i+1]:null,
    clock:finite(record.times[i])?g[i+1]-g[0]-record.times[i]:null};
  });
  return {parts,shift:finite(record.review.gates[0])?record.review.gates[0]-g[0]:null,
   score:score(countSegment(events,g[0],g[2]),countSegment(ref.events,g[0],g[2]))};
 }
 return {validateOrder,raceStats,ranking,frameAt,bound,link,onset,angle,angleCheck,verify,score,countSegment,sequence,labels};
})();
if(typeof module!=='undefined')module.exports=labMath;
