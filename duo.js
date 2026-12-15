// A crossing belongs to the segment ending there. The very first line is inclusive.
const stepRules=typeof module!=='undefined'?require('./check-steps.js'):stepCheck;
const limit = (x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
function validate(r){
 if(!r||r.version!=='BikeLabDuo/1'||typeof r.rider!=='string'||!r.rider.trim()||r.rider.length>48||
 !/^\d{4}-\d\d-\d\d$/.test(r.date)||![30,50].includes(r.finish)||!Array.isArray(r.times)||!Array.isArray(r.counts)||
 r.times.length!==2||r.counts.length!==2||!(r.times.every(t=>t===null)||r.times.every(t=>limit(t,.001,600))&&r.times[1]>r.times[0]))
   throw Error('請填選手、日期及兩個累計秒數。終點秒數要較大。只用影片可將兩個秒數都留空。');
 if(!r.counts.every(n=>n===null||Number.isInteger(n)&&limit(n,0,999)))throw Error('步數請填非負整數，沒有計步請留空。');
 if(r.phaseClock!=null){
  const p=r.phaseClock,b=p.steps;
  if(p.meters!==(r.finish===30?20:30)||r.times[0]===null||!Number.isFinite(p.at)||p.at<=r.times[0]||p.at>=r.times[1]||
    !Array.isArray(b)||b.length!==2||!b.every(n=>n===null||Number.isInteger(n)&&limit(n,0,999))||
    r.counts[1]!== (b.includes(null)?null:b[0]+b[1]))throw Error('中間線累計秒數、距離或分段步數不符。');
 }
 if(r.runId!=null&&(typeof r.runId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(r.runId)))throw Error('趟次代碼無效。');
 if(r.timerSet!=null&&(typeof r.timerSet.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(r.timerSet.id)||
   !Number.isSafeInteger(r.timerSet.order)||r.timerSet.order<1||r.timerSet.order>10000))throw Error('計時分組或趟次無效。');
 if(r.capture!=null&&(!r.film||!limit(r.capture.time,0,86400)||!limit(r.capture.stop,r.capture.time+.49,86400)||
    !Array.isArray(r.capture.point)||r.capture.point.length!==2||!r.capture.point.every(x=>limit(x,0,1))))throw Error('拍攝區間或選手標記無效。');
 if(r.film!=null && (typeof r.film!=='string'||r.film.length>320))throw Error('影片識別資料有誤。');
 if(r.review!=null){
  const samples=r.review.samples;
  if(samples&&(!limit(samples.start,0,86400)||![15,30,60].includes(samples.fps)||typeof samples.bits!=='string'||!/^([01]{1,500000})$/.test(samples.bits)))throw Error('骨架取樣資料無效');
  const {gates,events,checked}=r.review;
  const xy=p=>Array.isArray(p)&&p.length===2&&p.every(n=>limit(n,0,1));
  const track=r.review.track;
  if(track!=null&&(!Array.isArray(track)||track.length!==3||!track.every(p=>p===null||xy(p))||gates?.includes(null)))throw Error('場地校正點無效。');
  if(r.review.resolved!=null&&(!Array.isArray(r.review.resolved)||r.review.resolved.length>20000||!r.review.resolved.every(x=>typeof x==='string'&&x.length<100)))throw Error('複核紀錄格式有誤。');
  if(r.review.method!=null&&!['single','alternating'].includes(r.review.method))throw Error('請確認練習類型。');
  if(r.review.gpu!=null)validateGPU(r.review.gpu,r.film);
  if(!r.film||!Array.isArray(gates)||gates.length!==3||!gates.every((t,i)=>t===null||limit(t,0,86400)&&gates.slice(0,i).every(x=>x===null||x<t))||
  !Array.isArray(events)||events.length>3000||!events.every((e,i)=>e&&limit(e.t,0,86400)&&['L','R'].includes(e.foot)&&(!i||events[i-1].t<e.t))||
  typeof checked!=='boolean'||(checked&&gates.includes(null)))throw Error('逐步紀錄不完整，請檢查過線時間及步伐順序。');
  if(events.some(e=>e.xy!=null&&(!track||!xy(e.xy))||e.gpuT!=null&&!limit(e.gpuT,0,86400)))throw Error('車輪位置或原始時間無效。');
  if(r.review.phaseGate!=null){
   const p=r.review.phaseGate;
   if(gates.includes(null)||p.meters!==(r.finish===30?20:30)||!Number.isFinite(p.at)||p.at<=gates[1]+.1||p.at>=gates[2]-.1)
    throw Error('請核對中間線距離及過線時間。');
  }
  if(r.review.phaseTiming!=null&&(typeof r.review.phaseTiming!=='string'||r.review.phaseTiming.length>1500))throw Error('過線確認資料無效。');
 }
 return r;
}
function validateGPU(g,film,duration=86400){
 if(!g||g.version!=='BikeLabDuo/Pose1'||!film||g.film!==film)throw Error('這份 GPU 候選與原片不符，請選擇相同的影片檔案。');
 if(g.closeup!=null&&(!Array.isArray(g.closeup)||g.closeup.length!==2||!limit(g.closeup[0],g.start,g.end)||!limit(g.closeup[1],g.closeup[0],g.end)))throw Error('局部補追時間有誤。');
 if(!limit(g.start,0,duration)||!limit(g.end,g.start,duration+.05)||!Array.isArray(g.events)||g.events.length>3000||
    !g.events.every((e,i)=>e&&limit(e.t,g.start,g.end)&&(!i||e.t>g.events[i-1].t)&&['L','R'].includes(e.foot))||
    !Array.isArray(g.gaps)||g.gaps.length>3000||!g.gaps.every(p=>Array.isArray(p)&&p.length===2&&limit(p[0],g.start,g.end)&&limit(p[1],p[0],g.end)))throw Error('GPU 標記的時間範圍或內容有誤。');
 if(g.events.some(e=>e.suggestedT!=null&&(!limit(e.suggestedT,g.start,g.end)||Math.abs(e.suggestedT-e.t)>.033335)))throw Error('落腳時間調整超出一個取樣格。');
 return g;
}

// Screen suspicious intervals, never synthesize events. A suggestion is a seek point.
function inspect(q){
 const {events,gates,samples,gpu}=q;
 const a=gates[0]??0,b=gates[2]??Infinity;
 const es=events.filter(e=>e.t>=a&&e.t<=b),single=q.method==='single';
 const alerts=[];
 const close=stepRules.duplicates(q);
 const add=(kind,l,h,text,foot=null,at=(l+h)/2)=>{
  const id=[kind,l.toFixed(5),h.toFixed(5),foot||'-'].join('/');
  alerts.push({id,l,h,at,text,foot,done:q.resolved?.includes(id)||false})
 };
 for(let i=1;i<es.length;i++){
  const x=es[i-1],y=es[i],dt=y.t-x.t;
  const intervals=[];
  for(let j=Math.max(1,i-4);j<=Math.min(i+4,es.length-1);j++){
   const d=es[j].t-es[j-1].t;
   if(j!==i&&d>=.12&&d<.8&&(single||es[j].foot!==es[j-1].foot))intervals.push(d)
  }
  intervals.sort((a,b)=>a-b);
  const mid=Math.floor(intervals.length/2);
  const avg=intervals.length>=2?(intervals[mid]+intervals[intervals.length-1-mid])/2:null;
  const same=x.foot===y.foot,ratio=avg?dt/avg:null;
  if(dt>=.8)add('pause',x.t,y.t,'長空檔，核對滑行、遮擋或漏步');
  else if(close.some(v=>v.l===x.t&&v.h===y.t))continue;
  else if(dt<.12||(avg&&ratio<.54))add('double',x.t,y.t,'兩筆很近，檢查是否重複計步');
  // Allow one frame of uncertainty at each end, but still require a 25% longer interval.
  else if(!single&&same&&avg&&ratio>=1.25&&dt+2/(samples?.fps||30)>=1.5*avg&&ratio<=2.6){
   const foot=x.foot==='R'?'L':'R';
   add('missing',x.t,y.t,'連續兩次'+(x.foot==='L'?'左':'右')+'腳，可能漏了'+(foot==='R'?'右':'左')+'腳或標錯側',foot);
  }else if(!single&&same)add('side',x.t,y.t,'同一腳連續出現，核對左右或漏步');
  else if(avg&&ratio>=1.75)add('slow',x.t,y.t,'比附近換腳慢，檢查漏步或滑行');
 }
 for(const v of close)add('double',v.l,v.h,(v.same?'同腳接連出現，':'')+'相隔 '+Math.round(v.dt*1000)+' 毫秒，請核對是否重複計步');
 for(const v of stepRules.rawChanges(q))add('cross',Math.min(v.at,v.raw),Math.max(v.at,v.raw),'微調後跨過分段線，請確認這步歸屬',null,v.at);
 for(const e of es)if(!single&&e.sidePending)add('pendingSide',e.t,e.t,'腳別證據不足，請核對這一步');
 const warnGap=(l,h,msg)=>{
  l=Math.max(a,l);h=Math.min(b,h);
  if(h-l>=.099)add('gap',l,h,msg,null,l)
 };
 if(q.recheck?.status==='changed'){
  for(const [t,label] of q.recheck.diff||[])if(t>=a&&t<=b)add('repeat',t,t,'網頁重跑 · '+label);
  const t=q.recheck.firstPose;
  if(t!=null&&t>=a&&t<=b)add('repose',t,t,'網頁重跑 · 姿勢開始不同');
 }
 if(!q.gpuPrimary&&q.presentation?.unstable){
  for(const t of q.presentation.unstable)if(t>=a&&t<=b)add('frame',t,t,'影格時間無法核對，請慢放');
 }
 if(samples){
  const {bits,start,fps}=samples;
  for(const m of bits.matchAll(/0+/g))warnGap(start+m.index/fps,start+(m.index+m[0].length)/fps,'連續缺少骨架，請看原片');
 }
 if(gpu){
  if(q.gpuPrimary&&gpu.closeup){
   const l=Math.max(a,gpu.closeup[0]),h=Math.min(b,gpu.closeup[1]);
   if(h>=l)add('zoom',l,h,'局部補追，請確認車手和步數',null,l);
  }
  if(q.gpuPrimary)for(const [l,h] of gpu.gaps)warnGap(l,h,'GPU 缺少腳踝訊號');
  // Compare by time first; the legacy model reports a different phase of motion.
  if(!q.gpuPrimary){
   let j=0;
   for(const e of gpu.events){
    if(e.t<a||e.t>b)continue;
    while(j<es.length&&es[j].t<e.t-.1)j++;
    if(j<es.length&&Math.abs(es[j].t-e.t)<=.100001){j++;continue}
    if(alerts.some(x=>x.foot&&e.t>x.l&&e.t<x.h))continue;
    add('extra',e.t,e.t,'GPU 另有候選，核對是否已計入',single?null:e.foot,e.t);
   }
  }
 }
 const range=q.gpuPrimary&&gpu?[gpu.start,gpu.end]:samples?[samples.start,samples.start+(samples.bits.length-1)/samples.fps]:null;
 if(range){
  if(gates[0]!=null)warnGap(a,range[0],'起點早於分析範圍');
  if(gates[2]!=null)warnGap(range[1],b,'終點晚於分析範圍');
 }
 if(es.length){
  if(gates[0]!=null&&es[0].t-a>=.8)add('head',a,es[0].t,'起點後長空檔，核對第一步');
  if(gates[2]!=null&&b-es.at(-1).t>=.8)add('tail',es.at(-1).t,b,'最後一次蹬地後，核對滑行或漏步');
 }
 for(const t of [...gates,q.phaseGate?.at??null])if(t!==null){
  const near=events.filter(e=>e.auto&&Math.abs(e.t-t)<=2/(samples?.fps||30)+1e-6);
  for(const e of near)add('edge',Math.min(t,e.t),Math.max(t,e.t),'接近分段線，確認這一步歸在哪一段',null,e.t)
 }
 return alerts.sort((x,y)=>Number(y.id.startsWith('missing'))-Number(x.id.startsWith('missing'))||x.at-y.at);
}
// Compare adjacent transfers only. Same-foot repeats, short duplicates and
// long pauses break the sequence. Time is between events, not stance time.
function rhythm(es){
 const lr=[],rl=[];
 for(let j=1;j<es.length;j++){
  const a=es[j-1],b=es[j],ms=(b.t-a.t)*1000;
  if(a.sidePending||b.sidePending||a.foot===b.foot||ms<120||ms>=800)continue;
  (a.foot==='L'?lr:rl).push(ms);
 }
 if(Math.min(lr.length,rl.length)<3)return null;
 function med(xs){
  xs.sort((x,y)=>x-y);const k=Math.floor(xs.length/2);
  return (xs[k]+xs[Math.floor((xs.length-1)/2)])/2
 }
 const left=med(lr),right=med(rl);
 return {lr:left,rl:right,nlr:lr.length,nrl:rl.length,diff:Math.abs(left-right)};
}
if(typeof module!=='undefined')globalThis.measure=require('./quality.js');
function segments(r,review=false){
 validate(r);
 const g=r.review?.gates;
 if(review?(!g||g.includes(null)):r.times[0]===null)return [];
 return [0,1].map(j=>{
  const meters=j?r.finish-10:10;
  const seconds=review?g[j+1]-g[j]:r.times[j]-(j?r.times[0]:0);
  const es=review?r.review.events.filter(e=>(j?e.t>g[j]:e.t>=g[j])&&e.t<=g[j+1]):[];
  const n=review?es.length:r.counts[j];
  const ok=n!==null&&(!review||r.review.checked);
  const gaps=es.slice(1).map((e,k)=>e.t-es[k].t);
  const best=review?measure.runs(r.review,j?'last':'first')[0]||[]:[];
  let coverage=null;
  if(review&&r.review.samples){
   const {start,fps,bits}=r.review.samples;
   const first=Math.ceil((g[j]-start)*fps-1e-6),last=Math.ceil((g[j+1]-start)*fps-1e-6);
   const span=bits.slice(Math.max(0,first),Math.max(0,last));
   const usable=span.split('1').length-1;
   coverage={usable,total:last-first};
  }
  const timing=review&&ok&&r.review.method!=='single'?rhythm(best):null;
  return {meters,seconds,n,coverage,timing,speed:3.6*meters/seconds,rate:ok?n/seconds:null,length:ok&&n?meters/n:null,
   active:ok?measure.rate(best):null,
   gap:review?Math.max(...gaps,es.length?es[0].t-g[j]:seconds,es.length?g[j+1]-es.at(-1).t:0):null};
 });
}
// Input: newest snapshot first. Never fall back to an older 'verified'
// revision if a subsequent correction revoked that status.
function trends(records,rider,finish,leg,video){
 const seen=new Set(),points=[];
 for(const x of records){
  try{validate(x)}catch{continue}
  if(x.example)continue;
  const ids=[x.runId&&'run:'+x.runId,x.film&&'film:'+x.film].filter(Boolean);
  if(!ids.length)ids.push('legacy:'+JSON.stringify([x.date,x.rider,x.finish,x.times,x.counts,x.note]));
  if(ids.some(id=>seen.has(id)))continue;
  ids.forEach(id=>seen.add(id));
  if(x.rider.trim()!==rider.trim()||x.finish!==finish||x.review?.method==='single')continue;
  if(video&&!x.review?.checked)continue;
  const s=segments(x,video)[leg];
  if(s?.rate>0&&s.length>0)points.push({...s,date:x.date,note:String(x.note||''),runId:x.runId});
 }
 return points.reverse().sort((a,b)=>a.date.localeCompare(b.date));
}
if(typeof module!=='undefined')module.exports={validate,segments,inspect,validateGPU,rhythm,trends};
