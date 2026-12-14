'use strict';
// Input order is newest snapshot first. Work on local civil dates in UTC
// so week boundaries stay fixed even when the device changes time zone.
const growth=(()=>{
 const lib=typeof module!=='undefined'?require('./duo.js'):{validate,segments};
 const realDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 function keys(x){
  const ids=[];
  if(x.runId)ids.push('run:'+x.runId);
  if(x.film)ids.push('film:'+JSON.stringify([x.rider.trim(),x.film]));
  if(!ids.length)ids.push('legacy:'+JSON.stringify([x.rider.trim(),x.date,x.finish,x.times,x.counts,x.note]));
  return ids;
 }
 function latest(input){
  const seen=new Set(),result=[];
  for(const x of input){
   if(!x||x.example)continue;
   try{lib.validate(x)}catch{continue}
   if(!realDate(x.date))continue;
   const ids=keys(x),dup=ids.some(k=>seen.has(k));
   ids.forEach(k=>seen.add(k));
   if(!dup)result.push(x);
  }
  return result;
 }
 function source(x){
  if(!x.review?.checked)return null;
  if(x.review.gpuPrimary)return 'gpu';
  if(x.review.samples)return 'pose';
  return 'manual';
 }
 function period(date,unit){
  if(unit==='month')return date.slice(0,7);
  if(unit==='week'){
   const d=new Date(date);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
   return d.toISOString().slice(0,10);
  }
  return date;
 }
 function median(xs){
  if(!xs.length)return null;
  const sorted=xs.slice().sort((a,b)=>a-b);
  return (sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2;
 }
 function collect(input,options){
  const {rider,finish,leg,method,from,to}=options;
  const rows=[];
  let pending=0,single=0,missing=0;
  for(const x of latest(input)){
   if(x.rider.trim()!==rider||x.finish!==finish||(from&&x.date<from)||(to&&x.date>to))continue;
   if(x.review?.method==='single'){single++;continue}
   const video=method!=='field';
   if(video&&x.review&&!x.review.checked){pending++;continue}
   if(video&&(!source(x)||(method!=='video'&&method!==source(x))))continue;
   if(!video&&x.times[0]==null){missing++;continue}
   const ss=lib.segments(x,video);
   if(ss.length!==2)continue;
   const meters=leg==='all'?finish:leg==='first'?10:finish-10;
   const whole=video?x.review.gates[2]-x.review.gates[0]:x.times[1];
   const seconds=leg==='all'?whole:ss[leg==='first'?0:1].seconds;
   const n=leg==='all'?ss.some(s=>s.n==null)?null:ss[0].n+ss[1].n:ss[leg==='first'?0:1].n;
   const paired=n>0;
   rows.push({r:x,date:x.date,meters,n,seconds,whole,first:ss[0].seconds,last:ss[1].seconds,
     rate:paired?n/seconds:null,length:paired?meters/n:null,speed:meters*3.6/seconds,
     source:video?source(x):'field'});
  }
  rows.reverse().sort((a,b)=>a.date.localeCompare(b.date));
  const sequence=new Map();
  for(const p of rows){p.index=(sequence.get(p.date)||0)+1;sequence.set(p.date,p.index)}
  return {rows,pending,single,missing};
 }
 function series(rows,unit,metric){
  const groups=new Map();
  for(const p of rows){
   if(!Number.isFinite(p[metric]))continue;
   const key=period(p.date,unit);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(p);
  }
  return [...groups].map(([date,group])=>{
   const values=group.map(p=>p[metric]);
   return {date,n:values.length,value:median(values),fast:Math.min(...group.map(p=>p.seconds)),
    first:median(group.map(p=>p.first)),last:median(group.map(p=>p.last))};
  });
 }
 function analysis(input,options){
  const filtered=collect(input,options),{rows}=filtered;
  const rank=rows.slice().sort((a,b)=>a.seconds-b.seconds||b.date.localeCompare(a.date));
  const paired=rank.filter(x=>x.rate!=null),best=rank[0],pair=paired[0];
  const middle=median(paired.map(p=>p.seconds));
  // Compare to an actual observed run near the median. Never manufacture a pair from extrema.
  const typical=paired.slice(1).sort((a,b)=>Math.abs(a.seconds-middle)-Math.abs(b.seconds-middle))[0];
  const days=new Set(paired.map(x=>x.date)).size;
  const enough=paired.length>=6&&days>=2;
  const threshold=enough?paired[Math.ceil(paired.length/3)-1].seconds:null;
  const fast=enough?paired.filter(p=>p.seconds<=threshold):[];
  const delta=typical?{seconds:pair.seconds-typical.seconds,rate:pair.rate-typical.rate,length:pair.length-typical.length}:null;
  const trend=series(rows,options.unit,options.metric);
  return {...filtered,rank,best,pair,paired,days,typical,delta,fast,trend,enough};
 }
 function merge(records,incoming){
  if(!Array.isArray(incoming)||incoming.length>5000)throw Error('紀錄格式或數量有誤。');
  for(const x of incoming){
   lib.validate(x);
   if(!realDate(x.date)||x.example)throw Error('檔案含無效日期或模擬資料。');
  }
  const seen=new Set(latest(records).flatMap(keys));
  const additions=latest(incoming).filter(x=>!keys(x).some(k=>seen.has(k)));
  return {additions,skipped:incoming.length-additions.length};
 }
 return {analysis,series,latest,period,median,merge,source};
})();
if(typeof module!=='undefined')module.exports=growth;
