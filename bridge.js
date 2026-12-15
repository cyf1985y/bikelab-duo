'use strict';
// Static build. Media stays in this browser. No server or pairing requests.
const bridge=(()=>{
 function chooser(parent){
  const box=document.createElement('div');box.className='panel';
  box.innerHTML='<input id="compute" type="hidden" value="browser"><small>使用瀏覽器內的 MediaPipe 分析，原片不會上傳。手機建議先試一支短片。</small><label class="check"><input type="checkbox" id="repeatWeb">再跑一次比對結果（較久）</label>';
  parent.append(box);
 }
 function unavailable(){throw Error('這個功能需要電腦版。')}
 function asReview(gpu){
  return {gpu,gpuPrimary:true,events:gpu.events.map(({t,foot})=>({t,foot,auto:true})),samples:gpu.samples,
   coverage:'電腦 YOLO11m Pose + ByteTrack。'+gpu.usable+' / '+gpu.frames+' 格有腳踝訊號。'+(gpu.partial?'只涵蓋部分區間。':'')};
 }
 function combine(scan,gpu){
  if(!scan?.data?.events?.length)return {...scan,data:asReview(gpu)};
  return {...scan,data:{...scan.data,gpu,gpuPrimary:false,mpOriginal:{events:scan.data.events,samples:scan.data.samples,coverage:scan.data.coverage}}};
 }
 function compare(q){return measure.compare(q)}
 function describe(q){
  if(q.gpuWarning)return q.gpuWarning;
  const g=q.gpu;if(!g)return '瀏覽器分析';
  const comp=compare(q);
  let text=(q.gpuPrimary?'採用 GPU':'採用網頁版')+' · GPU '+fmt(g.start)+'–'+fmt(g.end)+' 秒。';
  if(comp)text+='共同時段 '+fmt(comp.lo)+'–'+fmt(comp.hi)+' 秒。'+measure.describe(comp);
  if(g.partial)text+='追蹤提前中止，未涵蓋時段請另外核對。';
  if(g.closeup)text+=' GPU 曾改用局部補追（'+fmt(g.closeup[0])+'–'+fmt(g.closeup[1])+' 秒），請確認是同一位車手。';
  return text;
 }
 function confirmReview(q,other){
  const zoom=q.gpuPrimary&&q.gpu?.closeup;
  const note=zoom&&zoom[1]>=(q.gates[0]??0)&&zoom[0]<=(q.gates[2]??Infinity)
   ?'請確認 '+fmt(zoom[0])+'–'+fmt(zoom[1])+' 秒補追的仍是同一位車手，且步數與腳別正確。看不清楚請取消。':'';
  if(!note&&!other)return true;
  return confirm([note,other].filter(Boolean).join('\n'));
 }
 function editor(q,box,show,reset){
  const diff=compare(q);box.replaceChildren();
  if(!q.gpu&&!q.gpuWarning&&!q.presentation&&!q.recheck){box.hidden=true;return}
  box.hidden=false;box.textContent=describe(q)+ ' '+measure.text(q);
  if(q.recheck?.status==='changed'){
   const jumps=document.createElement('details'),title=document.createElement('summary');
   title.textContent='查看兩次網頁分析的差異';jumps.append(title);
   const changes=[...(q.recheck.diff||[])];
   if(q.recheck.firstPose!=null)changes.unshift([q.recheck.firstPose,'姿勢開始不同']);
   for(const [t,label] of changes){
    const b=document.createElement('button');b.className='quiet';b.textContent=fmt(t,3)+' 秒 · '+label;
    b.onclick=()=>show(t-.27,t+.28);jumps.append(b);
   }
   box.append(jumps);
  }
  if(!diff)return;
  const btn=document.createElement('button');btn.className='quiet';
  btn.textContent=q.gpuPrimary?'改用網頁候選':'改用 GPU 候選';
  btn.onclick=()=>{
   if(!confirm('替換整份步伐清單？會清除這趟的手動步伐修正，保留過線位置和計時器讀數。'))return;
   const src=q.gpuPrimary?q.mpOriginal:asReview(q.gpu);
   q.events=structuredClone(src.events);q.samples=src.samples;q.coverage=src.coverage;
   q.gpuPrimary=!q.gpuPrimary;reset();editor(q,box,show,reset);
  };
  box.append(btn);
  if(diff.common){
   const b=document.createElement('button');b.className='quiet';b.textContent='慢放兩模型共同連蹬';
   b.onclick=()=>show(diff.common.start,diff.common.end);box.append(b);
  }
  if(diff.checks.length){
   const details=document.createElement('details'),summary=document.createElement('summary');
   summary.textContent='比對原始候選 · 依時間順序一對一配對，容差 0.10 秒';details.append(summary);
   for(const [t,reason] of diff.checks){
    const b=document.createElement('button');b.className='quiet';b.textContent=fmt(t,3)+' 秒 · '+reason;
    b.onclick=()=>show(t-.25,t+.26);details.append(b);
   }
   box.append(details);
  }
 }

 return {compute:unavailable,combine,describe,chooser,editor,confirmReview,countChecked:unavailable,asReview,localGPU:()=>false,initial:()=>[]};
})();
