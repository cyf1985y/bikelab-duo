'use strict';
// Independent readout. The existing two-segment contract, trend and ranking are unchanged.
const phases=(()=>{
 const Q=typeof module!=='undefined'?require('./quality.js'):measure;
 const P=typeof module!=='undefined'?require('./precision.js'):precision;
 const finite=Number.isFinite;
 function middle(finish){return finish===30?20:finish===50?30:null}
 function ordered(g){return Array.isArray(g)&&g.length===3&&g.every((v,i)=>finite(v)&&v>=0&&(!i||v>g[i-1]))}
 function checkGate(q,finish,t){
  if(!ordered(q.gates)||!middle(finish)||!finite(t)||t<=q.gates[1]+.1||t>=q.gates[2]-.1)
   throw Error('請將中間線標在 10 米與終點之間，並與兩端各相隔超過 0.1 秒。');
  return {meters:middle(finish),at:t};
 }
 function setGate(q,finish,t){
  if(t==null)delete q.phaseGate;
  else q.phaseGate=checkGate(q,finish,t);
  delete q.phaseTiming;q.checked=false;q.resolved=[];
 }
 function stamp(r){
  const q=r.review;
  return q&&ordered(q.gates)?JSON.stringify([r.film,r.finish,...q.gates,q.phaseGate?.at??null]):null;
 }
 function timed(r){return !!r.review?.phaseTiming&&r.review.phaseTiming===stamp(r)}
 function quality(q,lo,hi){
  const gpu=q.gpuPrimary?q.gpu:null,s=q.samples||gpu?.samples;
  const left=gpu?.start??s?.start,right=gpu?.end??(s?s.start+(s.bits.length-1)/s.fps:null);
  const outside=finite(left)&&finite(right)&&(lo<left-.00001||hi>right+.00001);
  const part=(bits,t,fps)=>{
   const i=Math.ceil((lo-t)*fps-1e-6),j=Math.ceil((hi-t)*fps-1e-6);
   return i>=0&&j<=bits.length&&j>i?bits.slice(i,j):null;
  };
  const coverage=s&&part(s.bits,s.start,s.fps);
  const c=q.gpu?.captureCheck;
  const pixels=typeof c?.usableBits==='string'&&c.total===c.usableBits.length&&/^[01]+$/.test(c.usableBits)&&finite(c.start)&&finite(c.end)&&lo>=c.start-1e-5&&hi<=c.end+1e-5?part(c.usableBits,c.start,30):null;
  const ratio=b=>b?(b.split('1').length-1)/b.length:null;
  const broken=!!(coverage?.includes('000')||gpu?.gaps?.some(([a,b])=>Math.min(b,hi)-Math.max(a,lo)>=.099));
  const closeup=!!(gpu?.closeup&&gpu.closeup[1]>lo&&gpu.closeup[0]<hi);
  const visible=ratio(pixels),pose=ratio(coverage);
  const weak=visible!==null&&visible<.75||pose!==null&&pose<.75;
  return {outside,broken,closeup,weak,visible,pose,review:outside||broken||closeup||weak};
 }
 function rhythm(q){
  if(!q||q.method==='single')return [];
  const run=Q.runs(q,'all',ordered(q.gates)?[q.gates[0],q.gates[2]]:null)[0];
  if(!run||run.length<8)return [];
  const parts=run.length>=12?3:2,n=Math.min(6,Math.floor(run.length/parts));
  const starts=parts===3?[0,Math.floor((run.length-n)/2),run.length-n]:[0,run.length-n];
  return starts.map((start,j)=>{
   const es=run.slice(start,start+n),lo=es[0].t,hi=es.at(-1).t;
   const check=quality(q,lo,hi);
   const unreliable=check.outside||check.broken||es.some(x=>x.sidePending);
   return {lo,hi,n,rate:unreliable?null:Q.rate(es),check,label:j===0?'連蹬開頭':j===parts-1?'連蹬末尾':'連蹬中間'};
  });
 }
 function delta(a,b){return a>0&&finite(b)?100*(b/a-1):null}
 function compare(rows,fps){
  if(rows.length!==3||!rows.every(r=>r.speed>0))return null;
  const [a,b,c]=rows;
  const possible=rows.slice(1).some(x=>x.check?.review||x.doubt||x.uncertain);
  const safe=b.rate>0&&c.rate>0&&!possible;
  const d=fps?4/fps:0;
  return {toMiddle:delta(a.speed,b.speed),toEnd:delta(b.speed,c.speed),
   rate:safe?delta(b.rate,c.rate):null,length:safe?delta(b.length,c.length):null,
   fragile:!!d&&Math.abs(b.seconds-c.seconds)<=2*d+1e-6,possible};
 }
 function segment(name,from,to,lo,hi,n,confirmed,allow){
  const seconds=hi-lo,m=to-from;
  return {name,from,to,lo,hi,seconds,n,speed:confirmed?3.6*m/seconds:null,
    rate:confirmed&&allow&&n>0?n/seconds:null,length:confirmed&&allow&&n>0?m/n:null};
 }
 function analyze(r,video=true){
  const q=video?r.review:null,mid=middle(r.finish);
  const g=video?q?.gates:[0,...r.times];
  if(!mid||!ordered(g))return null;
  const extra=video?q.phaseGate:r.phaseClock;
  if(extra&&(!finite(extra.at)||extra.meters!==mid||extra.at<=g[1]||extra.at>=g[2]))return null;
  const times=extra?[g[0],g[1],extra.at,g[2]]:g,meters=extra?[0,10,mid,r.finish]:[0,10,r.finish];
  const names=extra?['起跑段','加速觀察段','後段維持']:['起跑段','10 米後'];
  const counts=!video&&extra?[r.counts[0],...extra.steps]:r.counts;
  const checked=!video||q.checked,clockOK=checked||timed(r),fps=video?(q.samples?.fps||q.gpu?.samples?.fps||30):null;
  const rows=names.map((title,i)=>{
   const a=times[i],b=times[i+1];
   if(!video)return segment(title,meters[i],meters[i+1],a,b,counts[i],true,true);
   const es=q.events.filter(e=>(i?e.t>a:e.t>=a)&&e.t<=b);
   const check=quality(q,a,b);
   const gate=P.bounds(q.events,a,b,i,fps,2);
   const uncertain=!!gate&&gate.min!==gate.max;
   const silence=Math.max(...es.map((e,j)=>e.t-(j?es[j-1].t:a)),b-(es.at(-1)?.t??a));
   const doubt=es.some((e,j)=>e.sidePending||j>0&&(e.foot===es[j-1].foot||e.t-es[j-1].t<.12-1e-6))||silence>=.8;
   const n=check.outside?null:es.length;
   const allow=checked&&q.method!=='single'&&!check.outside&&!check.broken;
   return {...segment(title,meters[i],meters[i+1],a,b,n,clockOK,allow),check,doubt,silence,uncertain,range:gate?[gate.min,gate.max]:null};
  });
  return {video,checked,clockOK,three:!!extra,mid,rows,comparison:compare(rows,fps),single:q?.method==='single'};
 }
 return {analyze,middle,checkGate,setGate,ordered,rhythm,quality,stamp,timed};
})();
if(typeof module!=='undefined')module.exports=phases;
