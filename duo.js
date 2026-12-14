// A crossing belongs to the segment ending there. The very first line is inclusive.
const limit = (x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
function validate(r){
 if(!r||r.version!=='BikeLabDuo/1'||typeof r.rider!=='string'||!r.rider.trim()||r.rider.length>48||
 !/^\d{4}-\d\d-\d\d$/.test(r.date)||![30,50].includes(r.finish)||!Array.isArray(r.times)||!Array.isArray(r.counts)||
 r.times.length!==2||r.counts.length!==2||!(r.times.every(t=>t===null)||r.times.every(t=>limit(t,.001,600))&&r.times[1]>r.times[0]))
   throw Error('請填選手、日期及兩個累計秒數。終點秒數要較大。只用影片可將兩個秒數都留空。');
 if(!r.counts.every(n=>n===null||Number.isInteger(n)&&limit(n,0,999)))throw Error('步數請填非負整數，沒有計步請留空。');
 if(r.runId!=null&&(typeof r.runId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(r.runId)))throw Error('趟次代碼無效。');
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
 }
 return r;
}
function validateGPU(g,film,duration=86400){
 if(!g||g.version!=='BikeLabDuo/Pose1'||!film||g.film!==film)throw Error('這份 GPU 候選與原片不符，請選擇相同的影片檔案。');
 if(!limit(g.start,0,duration)||!limit(g.end,g.start,duration+.05)||!Array.isArray(g.events)||g.events.length>3000||
    !g.events.every((e,i)=>e&&limit(e.t,g.start,g.end)&&(!i||e.t>g.events[i-1].t)&&['L','R'].includes(e.foot))||
    !Array.isArray(g.gaps)||g.gaps.length>3000||!g.gaps.every(p=>Array.isArray(p)&&p.length===2&&limit(p[0],g.start,g.end)&&limit(p[1],p[0],g.end)))throw Error('GPU 標記的時間範圍或內容有誤。');
 return g;
}

// Screen suspicious intervals, never synthesize events. A suggestion is a seek point.
function inspect(q){
 const {events,gates,samples,gpu}=q;
 const a=gates[0]??0,b=gates[2]??Infinity;
 const es=events.filter(e=>e.t>=a&&e.t<=b),single=q.method==='single';
 const alerts=[];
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
  else if(dt<.12||(avg&&ratio<.54))add('double',x.t,y.t,'兩筆很近，檢查是否重複計步');
  // Allow one frame of uncertainty at each end, but still require a 25% longer interval.
  else if(!single&&same&&avg&&ratio>=1.25&&dt+2/(samples?.fps||30)>=1.5*avg&&ratio<=2.6){
   const foot=x.foot==='R'?'L':'R';
   add('missing',x.t,y.t,'連續兩次'+(x.foot==='L'?'左':'右')+'腳，可能漏了'+(foot==='R'?'右':'左')+'腳或標錯側',foot);
  }else if(!single&&same)add('side',x.t,y.t,'同一腳連續出現，核對左右或漏步');
  else if(avg&&ratio>=1.75)add('slow',x.t,y.t,'比附近換腳慢，檢查漏步或滑行');
 }
 const warnGap=(l,h,msg)=>{
  l=Math.max(a,l);h=Math.min(b,h);
  if(h-l>=.099)add('gap',l,h,msg,null,l)
 };
 if(samples){
  const {bits,start,fps}=samples;
  for(const m of bits.matchAll(/0+/g))warnGap(start+m.index/fps,start+(m.index+m[0].length)/fps,'連續缺少骨架，請看原片');
 }
 if(gpu){
  for(const [l,h] of gpu.gaps)warnGap(l,h,'GPU 缺少腳踝訊號');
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
 for(const t of gates)if(t!==null){
  const near=events.filter(e=>e.auto&&Math.abs(e.t-t)<=.05);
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
  if(a.foot===b.foot||ms<120||ms>=800)continue;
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
  // Report only the longest continuous run. A break is a prompt to inspect, not proof of glide.
  let best=[],run=[];
  for(const e of es){
   if(run.length&&e.t-run.at(-1).t>=.8)run=[];
   run.push(e);if(run.length>best.length)best=run.slice();
  }
  let coverage=null;
  if(review&&r.review.samples){
   const {start,fps,bits}=r.review.samples;
   const first=Math.ceil((g[j]-start)*fps-1e-6),last=Math.ceil((g[j+1]-start)*fps-1e-6);
   const span=bits.slice(Math.max(0,first),Math.max(0,last));
   const usable=span.split('1').length-1;
   coverage={usable,total:last-first};
  }
  const timing=review&&ok&&r.review.method!=='single'?rhythm(es):null;
  return {meters,seconds,n,coverage,timing,speed:3.6*meters/seconds,rate:ok?n/seconds:null,length:ok&&n?meters/n:null,
   active:ok&&best.length>=3?(best.length-1)/(best.at(-1).t-best[0].t):null,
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
