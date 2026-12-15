'use strict';
// No changes to marker ownership. The alternative is a linear timing sensitivity estimate.
const stepCheck=(()=>{
 const finite=Number.isFinite;
 const span=.1;
 function weighted(events,l,h){
  if(!finite(l)||!finite(h)||h-l<2*span)return null;
  const ramp=t=>Math.max(0,Math.min(1,.5+.5*t/span));
  return events.reduce((s,e)=>s+ramp(e.t-l)-ramp(e.t-h),0);
 }
 function split(q,j,meters){
  const l=q.gates?.[j],h=q.gates?.[j+1];
  if(![0,1].includes(j)||!finite(l)||!finite(h)||h-l<.5||q.method==='single'||!finite(meters)||meters<=0)return null;
  const raw=q.gpuPrimary?q.gpu:null,s=raw?.samples||q.samples;
  const lo=raw?.start??s?.start,hi=raw?.end??(s?s.start+(s.bits.length-1)/s.fps:null);
  if(!finite(lo)||!finite(hi)||l-span<lo-1e-5||h+span>hi+1e-5)return null;
  if(raw?.gaps?.some(([a,b])=>b-a>=.099&&a<h+span&&b>l-span))return null;
  if(s){
   const first=Math.max(0,Math.round((l-span-s.start)*s.fps));
   const last=Math.round((h+span-s.start)*s.fps);
   if(s.bits.slice(first,last+1).includes('000'))return null;
  }
  const es=q.events.filter(e=>e.t>=l-span&&e.t<=h+span);
  const inside=es.filter(e=>(j?e.t>l:e.t>=l)&&e.t<=h);
  if(inside.length<4||es.some(e=>e.sidePending))return null;
  const n=weighted(es,l,h);
  if(!(n>0))return null;
  return {n,rate:n/(h-l),length:meters/n,count:inside.length};
 }
 function duplicates(q){
  const es=q.events||[],out=[];
  if(q.method==='single')return out;
  for(let i=1;i<es.length;i++){
   const a=es[i-1],b=es[i],dt=b.t-a.t;
   if(dt>=.5||b.t<(q.gates?.[0]??0)||a.t>(q.gates?.[2]??Infinity))continue;
   const normal=[];
   for(let j=Math.max(1,i-5);j<=Math.min(es.length-1,i+5);j++){
    const delta=es[j].t-es[j-1].t;
    if(j!==i&&es[j].foot!==es[j-1].foot&&delta>=.125&&delta<.6)normal.push(delta);
   }
   normal.sort((x,y)=>x-y);
   const n=normal.length,typical=n>=3?(normal[Math.floor(n/2)]+normal[Math.floor((n-1)/2)])/2:null;
   const same=a.foot===b.foot&&!a.sidePending&&!b.sidePending;
   if(dt<.12||typical&&dt<typical*(same ? .85 : .58)){
    out.push({i,l:a.t,h:b.t,dt,same});
   }
  }
  return out;
 }
 function proposals(q){
  if(!q.gpuPrimary||!q.gpu?.events||q.method==='single')return [];
  const byTime=new Map(q.gpu.events.filter(e=>finite(e.suggestedT)&&Math.abs(e.t-e.suggestedT)<=.033335).map(e=>[e.t,e]));
  const moves=[];
  q.events.forEach((e,i)=>{
   const src=byTime.get(e.gpuT??e.t);
   if(!src||src.foot!==e.foot||!e.auto||e.xy||e.sidePending)return;
   const applied=e.t===src.suggestedT&&e.gpuT===src.t;
   if(!applied&&(e.t!==src.t||e.gpuT!=null))return;
   const to=applied?src.t:src.suggestedT;
   if(to-(q.events[i-1]?.t??-Infinity)<.125||(q.events[i+1]?.t??Infinity)-to<.125)return;
   const crosses=!!q.gates?.some((g,j)=>finite(g)&&(j?(e.t<=g)!==(to<=g):(e.t>=g)!==(to>=g)));
   moves.push({i,applied,at:e.t,raw:src.t,to,crosses});
  });
  return moves;
 }
 function move(q,change){
  const v=proposals(q).find(x=>x.i===change.i&&x.at===change.at&&x.to===change.to);
  if(!v)return false;
  const next={...q.events[v.i],t:v.to};
  if(v.applied)delete next.gpuT;else next.gpuT=v.raw;
  q.events=q.events.slice();q.events[v.i]=next;q.checked=false;q.resolved=[];
  return true;
 }
 function rawChanges(q){return proposals(q).filter(x=>x.applied&&x.crosses)}
 return {weighted,split,duplicates,proposals,move,rawChanges,span};
})();
if(typeof module!=='undefined')module.exports=stepCheck;
