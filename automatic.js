'use strict';
// A cadence window is a sequence of intervals, never an assumed race distance.
function cadenceWindow(review){
 const {events,samples}=review;
 if(!samples||!events.length||review.method==='single')return null;
 function covered(a,b){
  const first=Math.round((a-samples.start)*samples.fps),last=Math.round((b-samples.start)*samples.fps);
  if(first<0||last>=samples.bits.length)return false;
  const bits=samples.bits.slice(first,last+1);
  return bits[0]==='1'&&bits.at(-1)==='1'&&!bits.includes('000')&&bits.split('1').length-1>=bits.length*.75;
 }
 const ds=events.slice(1).map((e,i)=>e.t-events[i].t);
 const valid=ds.filter((d,i)=>d>=.12&&d<.8&&events[i].foot!==events[i+1].foot).sort((a,b)=>a-b);
 if(valid.length<3)return null;
 const typical=valid[Math.floor((valid.length-1)/2)];
 let best=[],run=[];
 for(let i=0;i<events.length;i++){
  const event=events[i],prev=events[i-1],dt=ds[i-1];
  if(prev&&(prev.foot===event.foot||dt<Math.max(.12,typical*.54)||dt>=Math.min(.8,typical*1.8)||!covered(prev.t,event.t)))run=[];
  run.push(event);
  if(run.length>best.length)best=run.slice();
 }
 if(best.length<4)return null;
 const from=best[0].t,to=best.at(-1).t;
 const mean=arr=>(arr.length-1)/(arr.at(-1).t-arr[0].t);
 const half=Math.floor((best.length-1)/2);
 return {from,to,count:best.length,rate:mean(best),events:best,
   early:half>=3?mean(best.slice(0,half+1)):null,late:half>=3?mean(best.slice(-half-1)):null};
}

function cadenceSummary(q){
 const run=cadenceWindow(q);
 if(!run)return '';
 return '<div class="result"><small>最長連蹬 · AI 估計</small><b>'+run.rate.toFixed(2)+' 步／秒</b><br>'+
  run.from.toFixed(2)+' 至 '+run.to.toFixed(2)+' 秒，共 '+run.count+' 步</div>';
}
// Double-period rejection for rear views. Only replace an unstable estimate
// when independent lower-limb peaks show a consistent alternating rhythm.
function recoverFast(state,data){
 const {fps,t0,rawFrames,A}=state;
 if(A.view!=='rear'||!A.acLag||cadenceWindow(data)?.count>=5)return data;
 const signal=rawFrames.map(({lm})=>{
  if(!lm)return null;
  const y=j=>lm[3*j+1],v=j=>lm[3*j+2];
  const size=(y(23)+y(24)-y(11)-y(12))/2;
  if(size<10)return null;
  const diff=[27,29,31].filter(k=>Math.min(v(k),v(k+1))>=.45).map(k=>(y(k)-y(k+1))/size);
  return diff.length>=2?diff.reduce((a,b)=>a+b,0)/diff.length:null;
 });
 const smoothed=signal.map((x,i)=>x==null?null:((signal[i-1]??x)+2*x+(signal[i+1]??x))/4);
 const peaks=[];
 for(let i=1;i<smoothed.length-1;i++){
  const x=smoothed[i],prev=smoothed[i-1],next=smoothed[i+1];
  if(x===null||prev===null||next===null||Math.abs(x)<.1)continue;
  if(x>0?x<=prev||x<next:x>=prev||x>next)continue;
  const last=peaks.at(-1);
  const samePeak=last&&i-last<=fps*.30&&smoothed[last]*x>0&&
   smoothed.slice(last+1,i).every(y=>y!=null&&Math.sign(x)*y>-.08);
  if(last&&(samePeak||i-last<.12*fps)){
   if(Math.abs(x)>Math.abs(smoothed[last]))peaks[peaks.length-1]=i;
  }else peaks.push(i);
 }
 const candidate={...data,events:peaks.map(i=>({t:t0+i/fps,foot:smoothed[i]>0?'L':'R',auto:true}))};
 const window=cadenceWindow(candidate);
 if(!window||window.count<5||Math.abs(A.acLag*window.rate-4)>.65)return data;
 const intervals=window.events.slice(1).map((e,i)=>e.t-window.events[i].t);
 if(intervals.some(d=>Math.abs(d*window.rate-1)>.43))return data;
 candidate.coverage+=' 偵測到雙倍週期，改用鞋部交替高低峰估算，請核對。';
 candidate.doublePeriod=true;
 return candidate;
}
// Look for unbroken, pale horizontal bands against darker pavement. Both edges
// must be visible. A fixed background and repeated detections are required.
function stripeRows(pixels,w,h){
 const xs=Array.from({length:40},(_,i)=>Math.floor((.1+.8*(i+.5)/40)*w));
 const bright=new Float32Array(w*h),neutral=new Uint8Array(w*h);
 for(let j=0;j<h;j++)for(const x of xs){
  const k=j*w+x,r=pixels[4*k],g=pixels[4*k+1],b=pixels[4*k+2];
  bright[k]=(r+2*g+b)/4;neutral[k]=Math.max(r,g,b)-Math.min(r,g,b)<=42;
 }
 const rows=[];
 for(let y=8;y<h-8;y++){
  let n=0,left=0,right=0;
  for(let j=0;j<xs.length;j++){
   const k=y*w+xs[j],v=bright[k];
   if(v<165||!neutral[k])continue;
   if(![2,4,7].some(s=>v-Math.max(bright[k-w*s],bright[k+w*s])>38))continue;
   n++;if(j<16)left++;else if(j>=24)right++;
  }
  if(n<22||Math.min(left,right)<7)continue;
  const last=rows.at(-1);
  if(last&&y-last.hi<=2)last.hi=y;else rows.push({lo:y,hi:y});
 }
 const edges=[];
 for(let y=5;y<h-5;y+=7)for(const x of [...xs.slice(0,6),...xs.slice(-6)]){
  const k=y*w+x;edges.push(bright[k+3*w]-bright[k-3*w]);
 }
 return {ys:rows.filter(r=>r.hi-r.lo<14).map(r=>(r.lo+r.hi)/2/h),edges};
}
function stableLines(snapshots){
 if(snapshots.length<4)return [];
 const first=snapshots[0],strong=first.edges.map((x,i)=>Math.abs(x)>25?i:-1).filter(i=>i>=0);
 if(strong.length<12)return [];
 for(const frame of snapshots.slice(1)){
  if(strong.filter(i=>Math.sign(first.edges[i])*frame.edges[i]>13).length<strong.length*.74)return [];
 }
 const candidates=[];
 for(const frame of snapshots)for(const y of frame.ys){
  if(candidates.some(p=>Math.abs(y-p)<.014))continue;
  const near=snapshots.map(s=>s.ys.find(v=>Math.abs(v-y)<.009)).filter(Number.isFinite);
  if(near.length>=Math.ceil(snapshots.length*.75))candidates.push(near.sort((a,b)=>a-b)[Math.floor(near.length/2)]);
 }
 return candidates.sort((a,b)=>b-a);
}
// Ground contact proxy from shoe landmarks. Never promote these times to verified marks.
function groundPath(state){
 const ys=state.rawFrames.map(f=>{
  if(!f.lm)return null;
  const pts=[29,30,31,32].filter(j=>f.lm[j*3+2]>=.45).map(j=>f.lm[j*3+1]/state.H);
  return pts.length>=2?Math.max(...pts):null;
 });
 return ys.map((y,i)=>{
  if(y==null)return null;
  const near=ys.slice(Math.max(0,i-3),i+4).filter(Number.isFinite).sort((a,b)=>a-b);
  return near.length>=4?near[Math.floor(near.length/2)]:null;
 });
}
function crossingHints(lines,ys,start,fps){
 const valid=ys.filter(Number.isFinite);
 if(valid.length<fps*2||valid.length<ys.length*.75)return null;
 const marks=[];
 for(const y of lines){
  const hits=[];
  for(let i=1;i<ys.length;i++){
   if(ys[i]===null||ys[i-1]===null||ys[i-1]<=y||ys[i]>y||ys[i-1]-ys[i]>.055)continue;
   const before=ys.slice(Math.max(0,i-10),i),after=ys.slice(i,i+10);
   if(before.filter(v=>v!=null&&v>y+.005).length<3||after.filter(v=>v!=null&&v<y-.005).length<3)continue;
   hits.push(i);
  }
  if(hits.length>1)return null;
  if(hits.length===1)marks.push({t:start+hits[0]/fps,y});
 }
 if(marks.length!==3)return null;
 const [a,b,c]=marks;
 if(b.t-a.t<.75||c.t-b.t<1||a.y-b.y<.035||b.y-c.y<.035)return null;
 const span=ys.slice(Math.round((a.t-start)*fps),Math.round((c.t-start)*fps)+1);
 if(span.some((v,i)=>v!=null&&i>=8&&span[i-8]!=null&&v-span[i-8]>.025))return null;
 return marks;
}
function suggestGates(state){
 if(state.A?.view!=='rear'||!state.track||!state.stripes?.length)return null;
 return crossingHints(stableLines(state.stripes),groundPath(state),state.t0,state.fps);
}
if(typeof module!=='undefined')module.exports={cadenceWindow,recoverFast,stripeRows,stableLines,groundPath,crossingHints,suggestGates};
