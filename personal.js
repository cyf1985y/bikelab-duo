'use strict';
// All comparisons are read-only and use a single measurement source at a time.
const personal=(()=>{
 const G=typeof module!=='undefined'?require('./growth.js'):growth;
 const P=typeof module!=='undefined'?require('./phases.js'):phases;
 const sensitivity=typeof module!=='undefined'?require('./precision.js'):precision;
 const valid=x=>Number.isFinite(x)&&x>0;
 const change=(a,b)=>valid(a)&&valid(b)?100*(b/a-1):null;
 function groupKey(r){
  const timer=r.timerSet&&typeof r.timerSet==='object'?r.timerSet:null;
  const id=timer?timer.id:r.sessionId,order=timer?timer.order:r.sessionOrder;
  if(typeof id!=='string'||!id.trim()||id.length>128||!Number.isSafeInteger(order)||order<=0)return null;
  return {key:JSON.stringify([timer?'timer':'batch',r.rider.trim(),r.finish,r.date,id]),order};
 }
 function make(row,o){
  const r=row.r,video=row.source!=='field',p=P.analyze(r,video);
  if(!p?.checked||!valid(row.seconds)||!valid(row.speed))return null;
  const indexes=o.leg==='first'?[0]:o.leg==='last'?p.rows.slice(1).map((_,i)=>i+1):p.rows.map((_,i)=>i);
  const segments=indexes.map(i=>p.rows[i]);
  // Interior crossings can reassign a step without changing the selected interval total.
  let boundaryRisk=false;
  if(video){
   const q=r.review;
   const range=sensitivity.bounds(q.events,segments[0].lo,segments.at(-1).hi,o.leg==='last'?1:0,q.samples?.fps||q.gpu?.samples?.fps||30,2);
   boundaryRisk=!range||range.min!==range.max;
  }
  const bad=video&&(boundaryRisk||segments.some(x=>x.check?.review||x.doubt||x.n==null));
  const ok=!bad&&valid(row.rate)&&valid(row.length)&&segments.every(x=>valid(x.n));
  const keep=p.three&&p.comparison&&!p.comparison.fragile?100+p.comparison.toEnd:null;
  return {date:row.date,index:row.index,source:row.source,leg:o.leg,session:groupKey(r),rider:r.rider.trim(),finish:r.finish,
   seconds:row.seconds,speed:row.speed,rate:ok?row.rate:null,length:ok?row.length:null,n:ok?row.n:null,
   whole:row.whole,first:row.first,last:row.last,retention:valid(keep)?keep:null,
   three:p.three,fragile:!!p.comparison?.fragile,uncertain:!!bad,
   reason:bad?'影像或步伐需核對':ok?'':'缺少完整分段步數',
   splits:p.rows.map(x=>({lo:x.from,hi:x.to,seconds:x.seconds,speed:x.speed}))};
 }
 function collect(input,o){
  const {rows,pending,missing,single}=G.analysis(input,{...o,unit:'day',metric:'seconds'});
  const bySource=new Map(),sizes=new Map();
  for(const record of G.latest(input)){
   const id=groupKey(record)?.key;
   if(id)sizes.set(id,(sizes.get(id)||0)+1);
  }
  for(const row of rows){
   const p=make(row,o);if(!p)continue;
   if(p.session)p.session.expected=sizes.get(p.session.key);
   if(!bySource.has(p.source))bySource.set(p.source,[]);
   bySource.get(p.source).push(p);
  }
  return {bySource,pending,missing,single};
 }
 function representative(rows){
  if(!rows.length)return null;
  const med=G.median(rows.map(x=>x.seconds));
  return rows.reduce((a,b)=>Math.abs(b.seconds-med)<Math.abs(a.seconds-med)-1e-9?b:a);
 }
 function days(rows){
  const map=new Map();
  for(const p of rows){if(!map.has(p.date))map.set(p.date,[]);map.get(p.date).push(p)}
  return Array.from(map,([date,runs])=>({date,runs,rep:representative(runs)})).sort((a,b)=>a.date.localeCompare(b.date));
 }
 function same(a,b){
  return a.rider===b.rider&&a.finish===b.finish&&a.source===b.source&&a.leg===b.leg;
 }
 function compare(a,b){
  if(!a||!b||!same(a,b))return null;
  const speed=b.speed-a.speed;
  const delta={speed,seconds:b.seconds-a.seconds,percent:change(a.speed,b.speed),
   keep:valid(a.retention)&&valid(b.retention)?b.retention-a.retention:null,
   steps:null,parts:[]};
  // Symmetric product decomposition. The two terms sum to delta speed, even if both factors change.
  if([a.rate,b.rate,a.length,b.length].every(valid)){
   const frequency=3.6*(b.rate-a.rate)*(a.length+b.length)/2;
   const length=3.6*(b.length-a.length)*(a.rate+b.rate)/2;
   delta.steps={frequency,length,ratePct:change(a.rate,b.rate),lengthPct:change(a.length,b.length)};
  }
  if(a.three&&b.three){
   delta.parts=a.splits.map((x,j)=>({label:x.lo+'–'+x.hi+' 米',seconds:b.splits[j].seconds-x.seconds}));
  }else{
   delta.parts=[{label:'0–10 米',seconds:b.first-a.first},{label:'10–'+a.finish+' 米',seconds:b.last-a.last}];
  }
  return delta;
 }
 function baseline(rows,current){
  const history=days(rows.filter(r=>same(r,current)&&r.date<current.date)).slice(-6);
  const reference=representative(history.map(x=>x.rep));
  return {history,reference,current,delta:compare(reference,current),total:history.reduce((s,x)=>s+x.runs.length,0)};
 }
 function sessions(rows){
  const map=new Map();
  for(const x of rows){
   if(!x.session)continue;
   const id=x.source+'|'+x.session.key;
   if(!map.has(id))map.set(id,[]);
   map.get(id).push(x);
  }
  return [...map.values()].filter(r=>r.length>=2).map(r=>r.sort((a,b)=>a.session.order-b.session.order))
    .sort((a,b)=>b[0].date.localeCompare(a[0].date));
 }
 function sequence(rows,confirmed=false){
  if(!Array.isArray(rows)||!rows.length||!rows[0].session||rows.some(r=>!same(r,rows[0])||r.session?.key!==rows[0].session.key||r.date!==rows[0].date))return {reason:'請選同一組、同一來源的趟次。'};
  const ordered=rows.slice().sort((a,b)=>a.session.order-b.session.order);
  if(ordered.some(x=>x.session.expected!=null&&x.session.expected!==ordered.length))return {reason:'這組有趟次缺少同來源的可用成績，先核對整批資料。'};
  if(ordered.some((x,i)=>x.session.order!==i+1))return {reason:'趟次重複或中間缺趟，先核對整批順序與計時。'};
  if(ordered.length<4)return {reason:'至少需要同組四趟，才能比較前後各兩趟。'};
  if(!confirmed)return {reason:'請先確認趟次順序、場地與練習方式可比較。'};
  const k=Math.min(3,Math.floor(ordered.length/2));
  const early=ordered.slice(0,k),late=ordered.slice(-k);
  const mid=(group,key)=>group.every(r=>valid(r[key]))?G.median(group.map(r=>r[key])):null;
  const fields={};
  for(const key of ['seconds','speed','rate','length','retention']){
   const a=mid(early,key),b=mid(late,key);
   fields[key]=valid(a)&&valid(b)?{a,b,change:change(a,b),diff:b-a}:null;
  }
  return {k,ordered,fields};
 }
 return {collect,days,baseline,compare,representative,sequence,sessions};
})();
if(typeof module!=='undefined')module.exports=personal;
