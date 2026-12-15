'use strict';
// Keep measured integer counts. This probes changing timestamps, not adding fractional steps.
const precision=(()=>{
 const rules=typeof module!=='undefined'?require('./check-steps.js'):stepCheck;
 const finite=Number.isFinite;
 function bounds(events,start,end,leg,fps=30,shift=2,low=0,high=Infinity){
  if(!finite(start)||!finite(end)||!(end>start)||!finite(fps)||fps<=0)return null;
  const count=(l,h)=>events.filter(e=>(leg?e.t>l:e.t>=l)&&e.t<=h).length;
  const n=count(start,end),vals=[];
  for(let i=-shift;i<=shift;i++)for(let j=-shift;j<=shift;j++){
   const l=start+i/fps,h=end+j/fps;
   if(l<low||h>high||l>=h)continue;
   vals.push(count(l,h));
  }
  if(!vals.length)return null;
  const uncertain=events.filter(e=>Math.min(Math.abs(start-e.t),Math.abs(end-e.t))<=shift/fps+1e-6);
  return {n,min:Math.min(...vals),max:Math.max(...vals),uncertain};
 }
 function windows(q){
  if(!q.gates||q.gates.length!==3||!q.gates.every(finite))return [];
  const g=q.gates,s=q.samples;
  const low=q.gpuPrimary&&q.gpu?q.gpu.start:s?.start??0;
  const high=q.gpuPrimary&&q.gpu?q.gpu.end:s?s.start+(s.bits.length-1)/s.fps:Infinity;
  return [0,1].map(j=>{
   if(g[j]<low-.00001||g[j+1]>high+.00001)return null;
   return bounds(q.events,g[j],g[j+1],j,s?.fps||30,2,low,high);
  })
 }
 function estimate(run,fps){
  if(!run||!finite(fps)||fps<=0)return null;
  const d=run.to-run.from,k=run.count-1,delta=2/fps;
  if(d<=delta||k<3)return null;
  return [k/(d+delta),k/(d-delta)];
 }
 function notice(q,finish){
  const notes=[],g=windows(q);
  const gpu=q.gpuPrimary?q.gpu:null;
  if(gpu?.partial)notes.push('只追到 '+gpu.end.toFixed(2)+' 秒。未追蹤的時段不能當作沒有蹬地。');
  if(gpu?.closeup)notes.push('局部補追 '+gpu.closeup[0].toFixed(2)+'–'+gpu.closeup[1].toFixed(2)+' 秒，請慢放確認是同一位車手。');
  g.forEach((v,i)=>{
   const label=i?'後 '+(finish-10)+' 米':'前 10 米';
   if(!v)notes.push(label+'超出追蹤範圍，請補看原片。');
   else if(v.min!==v.max)notes.push(label+'的兩端各移動最多 2 格，步數可能從 '+v.min+' 到 '+v.max+' 步。');
  });
  return notes;
 }
 function render(parent,q,finish,seek,run,onMove=null,locate=seek){
  const notes=notice(q,finish),range=estimate(run,q.samples?.fps||30);
  const pairs=rules.duplicates(q),crossings=rules.rawChanges(q);
  if(pairs.length)notes.unshift('有 '+pairs.length+' 組落腳間隔偏短，請先回看。確認重複後再刪除。');
  if(crossings.length)notes.unshift('有 '+crossings.length+' 步微調後跨過分段線，請核對歸屬。');
  const moves=onMove&&locate?rules.proposals(q):[];
  if(moves.length){
   const card=document.createElement('details');card.className='status';card.dataset.timing='1';
   const title=document.createElement('summary');title.textContent='核對落腳時間 · '+moves.length+' 個位置';card.append(title);
   const hint=document.createElement('small');hint.textContent='依連續五步估計，最多差 33 毫秒。先點秒數比對畫面，確定後才採用。畫面相同或看不清時保留原值。';card.append(hint);
   for(const m of moves.slice().sort((a,b)=>Number(b.crosses)-Number(a.crosses))){
    const line=document.createElement('div');line.className='row';
    const label=document.createElement('small');label.textContent='第 '+(m.i+1)+' 步'+(q.events[m.i].foot==='L'?'左腳':'右腳')+(m.crosses?' · 會跨分段線':'');card.append(label);
    for(const [name,t] of [['目前',m.at],[m.applied?'原始':'建議',m.to]]){
     const b=document.createElement('button');b.type='button';b.className='quiet';
     b.textContent=name+' '+t.toFixed(3)+' 秒';b.onclick=()=>locate(t);line.append(b);
    }
    const use=document.createElement('button');use.type='button';use.textContent=m.applied?'還原此步':'採用此步';
    use.onclick=()=>{
     if(m.crosses&&!confirm('這會改變過線步數。已看過原片並確認嗎？'))return;
     onMove(m);
     const next=parent.querySelector('details[data-timing]');
     if(next)next.open=true;
    };
    line.append(use);card.append(line);
   }
   parent.append(card);
  }
  if(q.checked){
   const estimates=[rules.split(q,0,10),rules.split(q,1,finish-10)];
   if(estimates.some(Boolean)){
    const card=document.createElement('details');card.className='status';
    const title=document.createElement('summary');title.textContent='過線時間前後差 0.10 秒，估計會怎麼變？';card.append(title);
    estimates.forEach((x,i)=>{
     const p=document.createElement('p');
     p.textContent=(i?'後 '+(finish-10)+' 米':'前 10 米')+(x?'　'+x.rate.toFixed(2)+' 步／秒　'+x.length.toFixed(2)+' 公尺／步':'　片段太短、標記不足或追蹤不完整，略過試算。');
     card.append(p);
    });
    const hint=document.createElement('small');hint.textContent='將線前後 0.10 秒內的步按時間比例分配。試算含滑行，不改變整步數、趨勢或排名。';card.append(hint);parent.append(card);
   }
  }
  const marks=windows(q),controls=[];
  if(range&&run.count<7)notes.push('僅 '+run.count+' 步，首末各差一個取樣格，步頻試算約 '+range[0].toFixed(2)+'–'+range[1].toFixed(2)+' 步／秒。短段不宜排名。');
  if(!notes.length)return;
  const box=document.createElement('div');box.className='status';
  for(const t of notes){const p=document.createElement('p');p.textContent=t;box.append(p)}
  if(seek){
   function add(label,time){
    const b=document.createElement('button');b.type='button';b.className='quiet';b.textContent=label;b.onclick=()=>seek(time);box.append(b);
   }
   if(q.gpuPrimary&&q.gpu?.closeup)add('回看補追起點',Math.max(0,q.gpu.closeup[0]-.16));
   for(const v of pairs)add('核對 '+v.l.toFixed(3)+' 和 '+v.h.toFixed(3)+' 秒',v.l);
   for(const v of crossings)add('回看調整前 '+v.raw.toFixed(3)+' 秒',v.raw);
   for(const x of marks)if(x&&x.min!==x.max)for(const e of x.uncertain)if(!controls.includes(e.t)){
    controls.push(e.t);add('核對過線附近的 '+e.t.toFixed(3)+' 秒',e.t);
   }
  }
  parent.append(box);
 }
 return {bounds,windows,estimate,notice,render};
})();
if(typeof module!=='undefined')module.exports=precision;
