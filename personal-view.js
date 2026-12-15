'use strict';
const personalView=(()=>{
 const labels={field:'計時器',gpu:'影片 · GPU',pose:'影片 · 網頁模型',manual:'影片 · 手動標記'};
 const fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
 const signed=(v,d=2)=>!Number.isFinite(v)?'—':Math.abs(v)<.5*10**(-d)?'持平':(v>0?'+':'−')+fmt(Math.abs(v),d);
 const delta=(v,d=1,unit='%')=>{const t=signed(v,d);return t==='持平'||t==='—'?t:t+unit};
 const name=x=>x.date+' · 當日紀錄 '+x.index+' · '+fmt(x.seconds,3)+' 秒';
 function el(p,t,text='',cls=''){const a=document.createElement(t);a.textContent=text;a.className=cls;p.append(a);return a}
 function select(p,label,choices,at,onChange,key){
  const l=el(p,'label',label,'pcSelect');
  const s=el(l,'select');s.dataset.pc=key;
  choices.forEach((item,i)=>s.add(new Option(item,String(i))));
  s.selectedIndex=at;s.onchange=()=>onChange(s.selectedIndex);return s;
 }
 function table(p,head,rows){
  const wrap=el(p,'div','','pcScroll'),t=el(wrap,'table','','pcTable');
  for(const [i,row] of [head,...rows].entries()){
   const tr=t.insertRow();for(const x of row)el(tr,i?'td':'th',x);
  }
 }
 function summary(box,result,leg){
  box.replaceChildren();
  const {current:b,reference:a,delta:v,history,total}=result;
  if(!a){
   el(box,'p','這一天之前沒有同條件的成績，先保留這次紀錄。若之前已練過，請檢查日期與來源篩選。','pcNote');
   return;
  }
  const banner=el(box,'div','','pcBanner');
  const speed=el(banner,'div');el(speed,'small','相對個人基準 · 均速');el(speed,'strong',delta(v.percent));
  const diff=el(banner,'div');el(diff,'small','同距離用時');el(diff,'strong',delta(v.seconds,3,' 秒'));
  el(box,'p','基準取 '+name(a)+'。共參考前 '+history.length+' 個練習日、'+total+' 趟。'+(history.length<3?'日期少，先當短期對照。':''),'pcNote');
  const rows=[['用時（秒）',fmt(a.seconds,3),fmt(b.seconds,3),delta(v.seconds,3,'')],['均速（km/h）',fmt(a.speed),fmt(b.speed),delta(v.percent)]];
  if(v.steps)rows.push(['步頻（步／秒）',fmt(a.rate),fmt(b.rate),delta(v.steps.ratePct)],['平均步幅（米／步）',fmt(a.length),fmt(b.length),delta(v.steps.lengthPct)]);
  if(leg==='all'&&v.keep!=null)rows.push(['末段維持率',fmt(a.retention,1)+'%',fmt(b.retention,1)+'%',delta(v.keep,1,' 個百分點')]);
  table(box,['指標','基準趟','本趟','變化'],rows);
  if(leg==='all'){
   const parts=el(box,'div','','pcParts');
   for(const s of v.parts){
    const p=el(parts,'div');el(p,'small',s.label);el(p,'b',delta(s.seconds,3,' 秒'),s.seconds<-.0005?'pcFast':'');
   }
   if(v.keep==null)el(box,'small',a.fragile||b.fragile?'選格偏差可能改變末段快慢，略過維持率比較。':'兩趟都要有中間線，才能比較末段維持率。');
   else el(box,'small','末段維持率是末段均速除以中段均速。100% 表示兩段一樣快。');
  }
  if(v.steps){
   const {frequency,length}=v.steps;
   const card=el(box,'div','','pcExplain');
   const movement=(d,up,down)=>Math.abs(d)<.05?'持平':d>0?up:down;
   el(card,'b','均速'+movement(v.percent,'上升','下降')+'，步頻'+movement(v.steps.ratePct,'提高','降低')+'，每步距離'+movement(v.steps.lengthPct,'拉長','縮短')+'。');
   el(card,'small','以下將均速差拆成兩項，單位為 km/h。');
   const max=Math.max(.001,Math.abs(frequency),Math.abs(length));
   for(const [title,value] of [['步頻變化',frequency],['步幅變化',length]]){
    const l=el(card,'div','','pcLine');el(l,'span',title);
    const track=el(l,'div','','pcAxis');
    const bar=el(track,'i','',value<0?'pcMinus':'pcPlus');
    const w=Math.abs(value)/max*49;
    bar.style.width=w+'%';bar.style.left=(value<0?50-w:50)+'%';
    el(l,'b',delta(value,2,''));
   }
   el(card,'small','均速差 '+delta(v.speed,2,' km/h')+'。向右為增加，向左為減少。步幅含滑行，此拆算無法判定技術或體能原因。');
  }else{
   const reasons=[...new Set([a.reason,b.reason].filter(Boolean))].join('、');
   el(box,'p',(reasons||'步伐資料不足')+'，只比較時間與可用的速度資料。','pcNote');
  }
  const info=el(box,'details','','pcDetails');el(info,'summary','查看個人基準的選法與參考趟');
  el(info,'p','在所選日期範圍內，只用本趟之前最近六個有紀錄的練習日。每天選最接近當日中位秒數的一趟，再從這些趟選最接近中位秒數的實績。當天其他趟不放入基準。');
  table(info,['日期','當日趟數','代表趟秒數'],history.map(x=>[x.date,String(x.runs.length),fmt(x.rep.seconds,3)]));
  el(info,'p','步頻的速度變化量＝步頻差 × 兩趟平均步幅 × 3.6。步幅的速度變化量＝步幅差 × 兩趟平均步頻 × 3.6。計算使用未四捨五入的原值，單位為 km/h。');
 }
 function sequenceView(parent,rows,leg){
  parent.replaceChildren();
  const summary=personal.sequence(rows,true);
  const line=el(parent,'div','','pcSequence');
  const max=Math.max(...rows.map(x=>x.speed));
  for(const x of rows){
   const col=el(line,'div','','pcRun');
   el(col,'b',fmt(x.seconds,2));const track=el(col,'div','','pcPole');
   el(track,'i').style.height=fmt(x.speed/max*100,2)+'%';
   el(col,'small','第 '+x.session.order+' 趟');
  }
  el(parent,'small','柱高代表均速，柱上數字是秒數。順序依記趟或批次順序排列。');
  if(summary.reason){el(parent,'p',summary.reason,'pcNote');return}
  const confirm=el(parent,'label','','pcCheck'),tick=el(confirm,'input');tick.type='checkbox';
  confirm.append('我已確認這一組的先後順序、距離和練習方式可比較');
  const box=el(parent,'div','','pcOutcome');
  tick.onchange=()=>{
   box.replaceChildren();
   if(!tick.checked)return;
   const {k,fields:f}=personal.sequence(rows,true);
   const first='前 '+k+' 趟',last='後 '+k+' 趟';
   el(box,'b',last+'的均速相對'+first+' '+delta(f.speed.change));
   const r=[];
   for(const [key,title,d] of [['seconds','用時（秒）',3],['speed','均速（km/h）',2],['rate','步頻（步／秒）',2],['length','米／步',2],['retention','末段維持率（%）',1]]){
    const x=f[key];if(!x||key==='retention'&&leg!=='all')continue;
    r.push([title,fmt(x.a,d),fmt(x.b,d),key==='retention'?delta(x.diff,1,' 個百分點'):delta(x.change)]);
   }
   table(box,['中位數',first,last,'變化'],r);
   el(box,'small','前後各取 '+k+' 趟，不重複使用。只顯示兩組資料都完整的項目。'+(rows.length>2*k?'中間 '+(rows.length-2*k)+' 趟只列圖表。':''));
   el(box,'p','這是同組表現變化，無法單靠秒數確認疲勞。請一併核對休息間隔、場地、起跑與量測方式。','pcNote');
  };
 }
 function sessions(parent,rows,leg){
  const groups=personal.sessions(rows);
  const box=el(parent,'section','','pcSets');el(box,'h3','同組前後變化');
  if(!groups.length){
   el(box,'p','同一天的紀錄不會自動併組。使用「同組再記一趟」或整批分析，累積同組四趟後可比較前後表現。','pcNote');return;
  }
  const options=groups.map((x,i)=>x[0].date+' · '+x.length+' 趟 · 第 '+(i+1)+' 組');
  const start=Math.max(0,groups.findIndex(g=>!personal.sequence(g,true).reason));
  const display=el(box,'div');
  if(groups.length>1){
   const label=el(box,'div');display.before(label);
   select(label,'選擇訓練組',options,start,i=>sequenceView(display,groups[i],leg),'session');
  }else el(display,'small',options[0]);
  const body=el(display,'div');
  sequenceView(body,groups[start],leg);
 }
 function render(parent,records,o,config={}){
  parent.replaceChildren();parent.hidden=false;
  const {bySource,pending,missing,single}=personal.collect(records,o);
  const methods=[...bySource.keys()];
  if(!methods.length){
   parent.hidden=!!config.batch;
   if(!config.batch){
    const empty=el(parent,'section','','pcCard');el(empty,'h2','個人基準 · 等待可比較資料');
    el(empty,'p',(pending?'有 '+pending+' 趟影片未核對。':missing?'有 '+missing+' 趟缺少計時器讀數。':'')+(single?'已排除 '+single+' 趟單腳專項。':'')+'計時器至少要有 10 米與終點秒數。影片請先確認過線和步數。','pcNote');
   }
   return;
  }
  const box=el(parent,'section','','pcCard'),head=el(box,'div','','pcHead');
  el(head,'h2',config.batch?'本組表現':'個人基準與成長');
  el(head,'span',(config.demo?'模擬 · ':'')+o.rider+' · '+o.finish+' 米','pcTag');
  const body=el(box,'div');
  function show(source){
   body.replaceChildren();const rows=bySource.get(source);
   el(body,'small',labels[source]+'　／　'+({all:'全程',first:'前 10 米',last:'10 米後'}[o.leg])+'　／　'+rows.length+' 趟');
   if(!config.batch){
    const today=personal.days(rows).at(-1).rep;
    const choices=rows.slice().reverse();
    const compare=el(body,'div');
    if(choices.length>1){
     const picker=el(body,'div');compare.before(picker);
     select(picker,'比較哪一趟？',choices.map(name),choices.indexOf(today),i=>summary(compare,personal.baseline(rows,choices[i]),o.leg),'target');
    }
    summary(compare,personal.baseline(rows,today),o.leg);
   }
   sessions(body,rows,o.leg);
  }
  if(methods.length>1){
   const label=el(box,'div');body.before(label);
   select(label,'分開比較不同影片來源',methods.map(k=>labels[k]),0,i=>show(methods[i]),'source');
  }
  show(methods[0]);
 }
 return {render};
})();
