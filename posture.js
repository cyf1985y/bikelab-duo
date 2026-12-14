'use strict';
// Pixel-space features only. Never store landmarks or pictures in the report.
// Rows: ms, signed shoulder width / trunk (%), signed hip width / trunk (%),
// trunk from vertical (tenths of a degree), shoulder tilt, knee L/R,
// hip-to-ankle vertical distance / trunk (%), L/R, and leg visibility difference.
const posture=(()=>{
 const finite=Number.isFinite;
 const rad=180/Math.PI;
 const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
 const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
 function quantile(xs,p=.5){
  const sorted=xs.filter(finite).sort((a,b)=>a-b);
  if(!sorted.length)return null;
  const k=(sorted.length-1)*p,lo=Math.floor(k);
  return sorted[lo]+(sorted[Math.ceil(k)]-sorted[lo])*(k-lo);
 }
 function knee(h,k,a){
  const d=dist(h,k)*dist(k,a);
  if(!d)return null;
  const cos=((h[0]-k[0])*(a[0]-k[0])+(h[1]-k[1])*(a[1]-k[1]))/d;
  return Math.acos(Math.max(-1,Math.min(1,cos)))*rad;
 }
 function feature(time,points){
  const good=p=>p&&p.every(finite)&&p[2]>=.5;
  const ms=Math.round(time*1000);
  if(!points||!points.slice(0,4).every(good))return [ms];
  const [ls,rs,lh,rh,lk,rk,la,ra]=points;
  const top=mid(ls,rs),bottom=mid(lh,rh),size=dist(top,bottom);
  if(size<14||bottom[1]-top[1]<.28*size)return [ms];
  const sw=rs[0]-ls[0],hw=rh[0]-lh[0];
  if(Math.abs(sw)>size*2||Math.abs(hw)>size*1.6)return [ms];
  const trunk=Math.round(Math.atan2(top[0]-bottom[0],bottom[1]-top[1])*10*rad);
  const tilt=Math.abs(sw)>.25*size?Math.round(Math.atan2(rs[1]-ls[1],Math.abs(sw))*10*rad):null;
  function leg(h,k,a){
   if(!good(k)||!good(a)||Math.min(dist(h,k),dist(k,a))<.15*size||
        Math.max(dist(h,k),dist(k,a))>2.1*size)return [null,null,0];
   const angle=knee(h,k,a);
   if(!finite(angle)||angle<15)return [null,null,0];
   return [Math.round(angle*10),Math.round(100*(a[1]-h[1])/size),Math.min(k[2],a[2])];
  }
  const l=leg(lh,lk,la),r=leg(rh,rk,ra);
  const nose=points[8],ears=points.slice(9).filter(good);
  const dx=good(nose)&&ears.length?nose[0]-quantile(ears.map(x=>x[0])):0;
  const facing=Math.abs(dx)>.08*size?Math.sign(dx):0;
  return [ms,Math.round(100*sw/size),Math.round(100*hw/size),trunk,tilt,l[0],r[0],l[1],r[1],Math.round((l[2]-r[2])*100),facing];
 }
 function fromWeb(s){
  const ids=[11,12,23,24,25,26,27,28,0,7,8];
  const stride=Math.max(1,Math.round(s.fps/30)),rows=[];
  for(let i=0;i<s.rawFrames.length;i+=stride){
   const lm=s.rawFrames[i].lm;
   const pts=lm?ids.map(j=>[lm[3*j],lm[3*j+1],lm[3*j+2]]):null;
   rows.push(feature(s.t0+i/s.fps,pts));
  }
  return {v:1,model:'mp',rows};
 }
 function fromGPU(frames){
  return {v:1,model:'yolo',rows:frames.map(([t,pts])=>feature(t,pts))};
 }
 function valid(p){
  return p?.v===1&&['mp','yolo'].includes(p.model)&&Array.isArray(p.rows)&&p.rows.length<=12000&&
   p.rows.every((a,i)=>Array.isArray(a)&&[1,11].includes(a.length)&&finite(a[0])&&a[0]>=0&&a[0]<=86400000&&
     (!i||p.rows[i-1][0]<a[0])&&a.slice(1).every(x=>x===null||finite(x)&&Math.abs(x)<=2000));
 }
 function record(q){
  return q?.gpuPrimary?q.gpu?.posture:q?.posture;
 }
 // Use only one uninterrupted sequence of alternating events. No interpolation
 // across lost poses. Verified gates restrict which events can contribute.
 function sequence(q,part){
  const has=q.checked&&q.gates?.every(finite);
  if(part!=='all'&&!has)return [];
  if(q.method==='single')return [];
  const [start,split,end]=has?q.gates:[0,null,Infinity];
  const es=q.events.filter(e=>e.t>=start&&e.t<=end&&
    (part==='all'||(part==='first'?e.t<=split:e.t>split)));
  const durations=es.slice(1).map((e,i)=>e.t-es[i].t).filter(d=>d>=.12-1e-6&&d<.8);
  const median=quantile(durations);
  let best=[],run=[];
  for(const e of es){
   const last=run.at(-1);
   if(last){
    const dt=e.t-last.t;
    const samples=q.samples;
    const span=samples?.bits.slice(Math.max(0,Math.round((last.t-samples.start)*samples.fps)),Math.round((e.t-samples.start)*samples.fps)+1);
    if(last.foot===e.foot||dt<Math.max(.12,median*.54)-1e-6||dt>=Math.min(.8,median*1.8)||span?.includes('000'))run=[];
   }
   run.push(e);if(run.length>best.length)best=run.slice();
  }
  return best.length>=4?best:[];
 }
 function classify(rows){
  const side=a=>Math.abs(a[1])<45&&Math.abs(a[2])<36;
  const rear=a=>a[1]>=45&&a[2]>=12;
  if(rows.filter(side).length>=.7*rows.length)return 'side';
  if(rows.filter(rear).length>=.7*rows.length)return 'rear';
  return 'mixed';
 }
 function summary(q,part='all'){
  const p=record(q);
  if(!valid(p))return {error:'這份紀錄沒有姿勢資料。請用 0.7 重新分析原片。'};
  const es=sequence(q,part);
  if(!es.length)return {error:q.method==='single'?'單腳專項不評估交替動作。':'這段需要至少四步連續交替的蹬地。請核對步伐或換一段清楚的影片。'};
  const from=es[0].t,to=es.at(-1).t;
  const rows=p.rows.filter(a=>a[0]>=from*1000-1&&a[0]<=to*1000+1);
  const raw=rows.filter(a=>finite(a[3]));
  const base={model:p.model,from,to,n:es.length,good:raw.length,total:rows.length};
  if(rows.length<10||raw.length<10||raw.length<.65*rows.length||rows[0][0]>from*1000+100||rows.at(-1)[0]<to*1000-100)
   return {...base,error:'肩髖訊號不足，請選較近、全身清楚的畫面。'};
  const view=classify(raw);
  const side=view==='side';
  const usable=a=>finite(a[3])&&(side?Math.abs(a[1])<45&&Math.abs(a[2])<36:a[1]>=45&&a[2]>=12);
  const seen=raw.filter(usable);
  const heading=seen.reduce((n,a)=>n+a[10],0);
  const facing=side&&Math.abs(heading)>=.6*seen.length;
  const dir=facing?Math.sign(heading):1;
  const near=seen.reduce((n,a)=>n+a[9],0)>=0?0:1;
  const lr=[],rl=[];
  for(let i=1;i<es.length;i++){
   const a=es[i-1],b=es[i];
   if(a.sidePending||b.sidePending)continue;
   const chunk=rows.filter(x=>x[0]>=a.t*1000-1&&x[0]<=b.t*1000+1);
   if(chunk.length<3||chunk.filter(x=>x.length===11).length<chunk.length*.75)continue;
   (a.foot==='L'?lr:rl).push((b.t-a.t)*1000);
  }
  const timing=Math.min(lr.length,rl.length)>=3?{lr:quantile(lr),rl:quantile(rl),diff:Math.abs(quantile(lr)-quantile(rl))}:null;
  if(view==='mixed'||seen.length<10||seen.length<.6*rows.length)return {...base,view:'mixed',timing,error:'無法穩定辨別側拍或背拍，暫不顯示角度。請避開正面、斜拍及轉彎。'};
  const idx=side?5+near:4;
  const trace=rows.map(a=>[a[0]/1000,usable(a)?a[3]/10*(side?dir:1):null,
   usable(a)&&finite(a[idx])?a[idx]/10:null]);
  const values=trace.map(a=>a[1]),secondary=trace.map(a=>a[2]).filter(finite);
  const angle=quantile(values),low=quantile(values,.1),high=quantile(values,.9);
  const joint=(secondary.length>=10&&secondary.length>=.6*rows.length)?
    {mid:quantile(secondary),low:quantile(secondary,.1),high:quantile(secondary,.9)}:null;
  // Non-overlapping two-step cycles. Use ankle displacement relative to hip,
  // normalised in each frame by projected torso length, never centimetres.
  const lifts=[];
  for(let j=0;j+2<es.length;j+=2){
   const cycle=rows.filter(x=>x[0]>=es[j].t*1000-1&&x[0]<=es[j+2].t*1000+1);
   if(cycle.length<6||cycle.some((x,i)=>i&&x[0]-cycle[i-1][0]>100))continue;
   for(const foot of side?[near]:[0,1]){
    const arr=cycle.filter(usable).map(x=>x[7+foot]).filter(finite);
    if(arr.length>=6&&arr.length>=cycle.length*.75)lifts.push(quantile(arr,.9)-quantile(arr,.1));
   }
  }
  return {...base,view,facing,good:seen.length,angle,low,high,spread:high-low,joint,timing,trace,
   lift:lifts.length>=3?quantile(lifts):null,lifts:lifts.length,near:near===0?'左':'右'};
 }
 return {feature,fromWeb,fromGPU,valid,record,summary,sequence,quantile};
})();
if(typeof module!=='undefined')module.exports=posture;
