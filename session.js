'use strict';
const training=(()=>{
 function suggest(hints,reads,start,end){
  const lines=hints?.map(p=>p.t);
  const timer=ledTimer.infer(reads,start,end);
  if(lines&&timer&&lines.some((t,i)=>Math.abs(t-timer[i])>.25))
   return {gates:lines,source:'白線和計時器有落差，請檢查三個位置',conflict:true};
  if(lines)return {gates:lines,source:timer?'白線與計時器接近':'白線候選，依鞋底估計'};
  if(timer)return {gates:timer,source:'兩組計時器停止讀數推估'};
  return {gates:[null,null,null],source:'沒有可靠的過線提示，請手動對線'};
 }
 function analyseResult(job,clip,scan,limit){
  const reads=scan.reads||[],guess=suggest(scan.hints,reads,clip.start,limit);
  const record={...blank(),rider:job.rider,finish:job.finish,date:job.date,runId:clip.id,film:clip.idFilm,
   sessionId:job.id,sessionOrder:clip.order,clockCandidates:reads,review:{...empty(),...scan.data}};
  validate(record);
  return {record,reads,guess,scanEnd:limit,ocrFailed:!!scan.failed,status:'done',error:null};
 }
 function gateStatus(q){
  if(!q?.gates||q.gates.includes(null))return false;
  return q.gates.every((t,i)=>Number.isFinite(t)&&t>=0&&(!i||t>q.gates[i-1]));
 }
 function summary(record){
  validate(record);
  const q=record.review,timer=record.times[1],g=gateStatus(q);
  const verified=g&&q.checked;
  const video=verified?q.gates[2]-q.gates[0]:null;
  const splits=verified?segments(record,true):[];
  return {timer,video,splits,cadence:q?.samples?cadenceWindow(q):null};
 }
 function report(records,basis){
  const rows=records.map(r=>({r,...summary(r)}));
  const ranked=rows.filter(x=>x[basis]>0).sort((a,b)=>a[basis]-b[basis]);
  return {rows,best:ranked[0],ranked};
 }
 function saveBatch(items,previous){
  if(!items.length)throw Error('還沒有可保存的結果。');
  items.forEach(validate);
  const byId=new Map(previous.map(r=>[r.runId,true]));
  const fresh=items.filter(r=>!byId.has(r.runId));
  return [...fresh,...previous];
 }
 function csv(records){
  const quote=x=>{
   let s=String(x??'');
   if(typeof x==='string'&&/^\s*[=+@-]/.test(s))s="'"+s;
   return '"'+s.replaceAll('"','""')+'"';
  };
  const rows=[['日期','車手','距離 m','趟次','10 米計時 s','終點計時 s','影片確認','影片全程 s','最長連蹬 步/秒','分段','分段秒數','步數','步/秒','米/步','km/h','姿勢取樣來源','拍攝方向','連蹬起秒','連蹬迄秒','軀幹角度(度)','軀幹變動(度)','膝角(度)','肩線(度)','回腿抬升(%)','換腳間隔差(ms)','姿勢備註']];
  const val=n=>n==null?'':+n.toFixed(3);
  for(const r of records){
   const s=summary(r);
   const line=[r.date,r.rider,r.finish,r.sessionOrder,...r.times,s.video?'已核對':'未核對',val(s.video),val(s.cadence?.rate)];
   function poseFields(part){
    const p=posture.summary(r.review,part);
    const small=p.timing&&p.timing.diff<=1000/(r.review?.samples?.fps||30)+.001;
    const note=p.error||(p.view==='side'&&!p.facing?'畫面傾斜，方向不明':'2D 估計');
    return [p.model??'',p.view==='rear'?'背拍':p.view==='side'?'側拍':'',val(p.from),val(p.to),val(p.angle),val(p.spread),p.view==='side'?val(p.joint?.mid):'',p.view==='rear'?val(p.joint?.mid):'',val(p.lift),small?'':val(p.timing?.diff),note+(small?'，換腳時間差在一格以內':'')];
   }
   if(!s.splits.length)rows.push([...line,'','','','','','',...poseFields('all')]);
   else s.splits.forEach((x,i)=>rows.push([...line,i?'後段':'前10米',val(x.seconds),x.n,val(x.rate),val(x.length),val(x.speed),...poseFields(i?"last":"first")]));
  }
  return '\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n');
 }
 return {suggest,analyseResult,gateStatus,summary,report,saveBatch,csv};
})();
