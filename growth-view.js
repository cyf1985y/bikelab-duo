'use strict';
(()=>{
 const view=$('growth'),methods={field:'計時器',video:'已核對影片',pose:'影片 · 網頁模型',gpu:'影片 · GPU',manual:'影片 · 手動標記'};
 const metrics={seconds:['秒數','秒',3],speed:['均速','km/h',1],rate:['步頻','步／秒',2],length:['平均步幅','米／步',2]};
 const units={day:'日',week:'週',month:'月'};
 let demo=false,records=[],unit='week',data=null,selected=0,other=null,scroll=0,trigger=null;
 const val=id=>$(id).value;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const button=(label,fn)=>{const b=el('button',label,'g-more');b.onclick=fn;return b};
 const label=p=>p.date+' · 第 '+p.index+' 趟';
 const format=(n,d=2)=>Number.isFinite(n)?(Math.round(n*10**d)/10**d).toFixed(d):'—';
 const sign=(x,d)=>Math.abs(x)<.5*10**(-d)?'持平':(x>0?'+':'')+format(x,d);
 const opts=()=>({rider:val('gRider'),finish:+val('gCourse'),method:val('gMethod'),leg:val('gLeg'),from:val('gFrom'),to:val('gTo'),metric:val('gMetric'),unit});
 function sample(){
  const rows=[];
  for(const rider of ['範例 A','範例 B'])for(const finish of [30,50]){
   for(let i=0;i<24;i++){
    const day=new Date(Date.UTC(2026,7,3+Math.floor(i/4)*8));
    const date=day.toISOString().slice(0,10);
    const m=rider==='範例 A'?1:.91;
    const first=(2.94-.012*i+[.05,-.07,.08,.16][i%4])*m;
    const second=(finish-10)/20*m*(4.47-i*.019+[0,-.06,.12,.24][i%4]);
    const times=[first,first+second].map(x=>+x.toFixed(3)),counts=[12-(i%4===1?0:1),Math.round((finish-10)/(1.1+.012*i))+i%2];
    const events=[];
    for(let j=0;j<2;j++)for(let k=0;k<counts[j];k++)events.push({t:1+(j?first:0)+(k+.5)*(j?second:first)/counts[j],foot:events.length%2?'R':'L'});
    const f=.48+[.008,.012,-.005,-.012][i%4],n=Math.floor(counts[1]/2);
    rows.unshift({version:'BikeLabDuo/1',rider,finish,date,times,counts,runId:'demo'+rows.length,film:'demo'+rows.length,
      sessionId:'demo_'+finish+'_'+date+'_'+rider,sessionOrder:i%4+1,
      phaseClock:{meters:phases.middle(finish),at:+(first+second*f).toFixed(3),steps:[n,counts[1]-n]},
      review:{gates:[1,1+first,1+first+second],events,checked:true}});
   }
  }
  return rows;
 }
 function refresh(preferred,course){
  let raw=[];
  try{raw=demo?sample():list()}catch{notify('無法讀取本機紀錄')}
  records=growth.latest(raw);
  const names=[...new Set(records.map(x=>x.rider.trim()))];
  if(demo)names.sort();
  $('gRider').replaceChildren();
  for(const n of names)$('gRider').add(new Option(n,n));
  if(names.includes(preferred))$('gRider').value=preferred;
  const mine=records.filter(x=>x.rider.trim()===val('gRider'));
  $('gCourse').value=String(mine.some(x=>x.finish===course)?course:mine[0]?.finish||course||30);
  $('gLeg').value='all';$('gMetric').value='seconds';$('gFrom').value=$('gTo').value='';
  $('gSample').hidden=!demo;$('gTransfer').hidden=demo;$('gBackup').disabled=!names.length;
  $('gDemo').textContent=demo?'回到實績':'看範例';
  $('gRider').disabled=!names.length;
  selectSource();render();
 }
 function selectSource(){
  const mine=records.filter(x=>x.rider.trim()===val('gRider')&&x.finish===+val('gCourse')&&x.review?.method!=='single');
  const hasClock=mine.some(x=>x.times[1]!=null);
  const hasSteps=mine.some(x=>x.times[1]!=null&&x.counts.every(n=>n>0));
  $('gMethod').value=(!hasClock||!hasSteps)&&mine.some(x=>x.review?.checked)?'video':'field';
 }
 function open(preferred,course){
  if(!view.hidden)return;
  scroll=window.scrollY;trigger=document.activeElement;
  document.body.classList.add('growth-open');view.hidden=false;demo=false;
  $('gImportMsg').textContent='';$('gDates').open=false;$('gTransfer').open=false;
  window.scrollTo(0,0);refresh(preferred,course);$('gClose').focus({preventScroll:true});
 }
 function close(){
  view.hidden=true;document.body.classList.remove('growth-open');
  trigger?.focus?.({preventScroll:true});window.scrollTo(0,scroll);
  if(!$('plot').hidden)plotHistory();
 }
 $('growthBtn').onclick=()=>open($('qName').value.trim(),$('q50').getAttribute('aria-pressed')==='true'?50:30);
 $('growthAdvanced').onclick=()=>open(val('person'),+val('course'));
 $('gClose').onclick=close;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!view.hidden)close()});
 $('gDemo').onclick=()=>{demo=!demo;refresh('',30)};
 $('gPrint').onclick=()=>window.print();
 $('gReset').onclick=()=>{$('gFrom').value=$('gTo').value='';render()};
 $('gRider').onchange=()=>{
  const mine=records.filter(x=>x.rider.trim()===val('gRider'));
  if(!mine.some(x=>x.finish===+val('gCourse')))$('gCourse').value=String(mine[0].finish);
  selectSource();render()
 };
 $('gCourse').onchange=()=>{selectSource();render()};
 for(const id of ['gFrom','gTo','gMethod','gLeg'])$(id).onchange=render;
 $('gMetric').onchange=()=>{data.trend=growth.series(data.rows,unit,val('gMetric'));selected=data.trend.length-1;plot()};
 for(const b of $('gUnits').children)b.onclick=()=>{unit=b.dataset.unit;$('gMetric').onchange()};
 $('gPrevious').onclick=()=>{selected--;plot()};
 $('gNext').onclick=()=>{selected++;plot()};
 function render(){
  const o=opts(),bad=o.from&&o.to&&o.from>o.to;
  $('gLeg').options[2].textContent='後 '+(o.finish-10)+' 米';
  $('gDateText').textContent=o.from||o.to?(o.from||'最早')+' ～ '+(o.to||'最新'):'全部練習日期';
  data=growth.analysis(records,o);selected=data.trend.length-1;
  $('gPersonal').hidden=true;
  if(!bad&&records.length)personalView.render($('gPersonal'),records,o,{demo});
  const {rows,best,pair,paired,missing,pending,single}=data;
  $('gDashboard').hidden=!rows.length;$('gEmpty').hidden=!!rows.length;
  $('gPrint').disabled=!rows.length;
  const title=[o.rider,o.finish+' 米',$('gLeg').selectedOptions[0].text,methods[o.method]].join(' · ');
  $('gReportTitle').replaceChildren();
  if(rows.length)$('gReportTitle').append(el('b',title),el('small',rows[0].date+' ～ '+rows.at(-1).date));
  for(const e of view.querySelectorAll('.g-print-label'))e.textContent=(demo?'模擬資料　':'')+title;
  view.classList.toggle('g-many',rows.length>=9);
  if(!rows.length){
   const box=$('gEmpty');box.replaceChildren();
   box.append(el('h2',bad?'開始日期請早於或等於結束日期':records.length?'目前條件沒有可比較的成績':'先留下一趟練習'));
   if(bad)return;
   box.append(el('p',records.length?'可切換距離、日期或計時來源。未核對影片與單腳專項不列入。':'用首頁「只記秒數」輸入 10 米和終點。若也有步數，就能比較步頻與步幅。'));
   if(!records.length)box.append(button('先看模擬報告',()=>$('gDemo').click()));
   const rows=records.filter(x=>x.rider.trim()===o.rider&&x.finish===o.finish&&(!o.from||x.date>=o.from)&&(!o.to||x.date<=o.to));
   for(const [key,text] of [['field','看計時器'],['video','看已核對影片']]){
    if(key!==o.method&&rows.some(x=>key==='field'?x.times[1]!=null:x.review?.checked))box.append(button(text,()=>{$('gMethod').value=key;render()}));
   }
   if(rows.some(x=>x.review&&!x.review.checked)){
    box.append(el('small','有待核對影片，請在原紀錄標好三條線並核對步伐，再儲存。'));
    const preview=rows.filter(x=>x.review?.samples&&!x.review.checked&&x.review.method!=='single').map(x=>({date:x.date,run:cadenceWindow(x.review)})).filter(x=>x.run);
    if(preview.length){
     box.append(el('p','可先查看連蹬估計，未列入排名或步幅分析。'));
     for(const p of preview.slice(0,5))box.append(el('small',p.date+' · '+format(p.run.rate)+' 步／秒 · '+p.run.count+' 步'));
    }
   }
   return;
  }
  const middle=growth.median(rows.map(p=>p.seconds));
  const hero=$('gHero'),meta=$('gMeta'),left=el('div');hero.replaceChildren();meta.replaceChildren();
  left.append(el('span','區間最快 · '+label(best)),el('strong',format(best.seconds,3)+' 秒'));
  hero.append(left,el('span',format(best.speed,1)+' km/h'));
  for(const [k,v] of [['時間中位數',format(middle,3)+' 秒'],['練習量',new Set(rows.map(x=>x.date)).size+' 天 · '+rows.length+' 趟']]){
   const item=el('div');item.append(el('span',k),el('b',v));meta.append(item);
  }
  $('gFoot').textContent='共 '+rows.length+' 趟，其中 '+paired.length+' 趟有完整步數。'+
   (pending?'另有 '+pending+' 趟影片待核對。':'')+(missing?'另有 '+missing+' 趟未填計時器。':'')+(single?'排除 '+single+' 趟單腳專項。':'')+
   '同趟採最新版本。當日序號按保存順序編列。';
  $('gOther').replaceChildren();
  $('gVersus').hidden=paired.length<2;
  for(let i=1;i<paired.length;i++){
   const p=paired[i];$('gOther').add(new Option(label(p)+' · '+format(p.seconds,3)+' 秒',i));
  }
  other=data.typical;
  if(other){$('gOther').value=String(paired.indexOf(other));versus()}
  const pose=$('gPose');
  pose.replaceChildren();
  const canShow=o.method!=='field'&&posture.valid(posture.record(best.r.review));
  pose.hidden=!canShow;
  if(canShow){
   pose.append(el('small',title,'g-print-label'),el('h2','最快一趟的姿勢'),el('small',label(best)));
   poseView.render(pose,best.r.review,best.r.finish,null,'open',o.leg);
  }
  table();plot();pairView();
 }
 function table(){
  const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
  for(const txt of ['日期／趟','秒','步','步／秒','米／步','km/h','來源'])head.append(el('th',txt));
  for(const p of data.rows.slice().reverse()){
   const tr=body.insertRow();if(p===data.best)tr.className='g-best';
   for(const x of [p.date.slice(2)+' #'+p.index,format(p.seconds,3),p.n??'—',format(p.rate),format(p.length),format(p.speed,1),methods[p.source]])tr.insertCell().textContent=x;
  }
  $('gTable').replaceChildren(table)
 }
 const svgTag=(name,attrs={},txt=null)=>{
  const item=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,v] of Object.entries(attrs))item.setAttribute(key,v);
  if(txt!=null)item.textContent=txt;return item;
 };
 function diagram(host,desc,height){
  const w=Math.max(260,host.clientWidth||340),h=height;
  const svg=svgTag('svg',{viewBox:'0 0 '+w+' '+h,role:'group','aria-label':desc});
  host.replaceChildren(svg);
  const text=(x,y,s,anchor='middle')=>svg.append(svgTag('text',{x,y,'text-anchor':anchor},s));
  const line=(x,y,x2,y2,color='#dae6e0')=>svg.append(svgTag('line',{x1:x,y1:y,x2,y2,stroke:color}));
  return {svg,w,h,text,line};
 }
 function point(svg,x,y,color,desc,fn,rad=5){
  const c=svgTag('circle',{cx:x,cy:y,r:rad,fill:color});
  c.append(svgTag('title',{},desc));
  if(fn){
   c.setAttribute('tabindex','0');c.setAttribute('role','button');c.setAttribute('aria-label',desc);
   c.onclick=fn;c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn()}};
  }
  svg.append(c);
 }
 function plot(){
  const metric=val('gMetric'),[what,suffix,places]=metrics[metric],showFast=metric==='seconds';
  const trend=data.trend,host=$('gChart');
  for(const b of $('gUnits').children)b.setAttribute('aria-pressed',String(unit===b.dataset.unit));
  $('gLegend').innerHTML='<span><i></i>'+what+'中位數</span>'+(showFast?'<span><i class="best"></i>最快秒數</span>':'');
  $('gPeriodLine').hidden=$('gComparison').hidden=!trend.length;
  $('gBreakdown').hidden=true;
  $('gMethodNote').textContent=(unit==='week'?'每週從週一算起。':'')+'只顯示有資料的日期，等距排列。'+(metric==='seconds'?'秒數越低越快。':'')+(metric==='rate'||metric==='length'?'只含有完整步數的趟次。':'');
  if(!trend.length){host.textContent='這個項目沒有完整資料。';return}
  const p=trend[selected],prev=trend[selected-1];
  $('gSelected').textContent=p.date+' · '+p.n+' 趟';
  $('gPrevious').disabled=!prev;$('gNext').disabled=selected===trend.length-1;
  let line=what+'中位數 '+format(p.value,places)+' '+suffix;
  if(showFast)line+='，最快 '+format(p.fast,3)+' 秒';
  if(prev){
   const diff=p.value-prev.value;
   line+='。比 '+prev.date+(unit==='week'?' 那週':unit==='month'?' 當月':' 當天')+
    (Math.abs(diff)<.5*10**(-places)?'持平':(showFast?(diff<0?'快 ':'慢 '):(diff>0?'增加 ':'減少 '))+format(Math.abs(diff),places)+' '+suffix);
  }else if(trend.length===1)line+='。再累積一個時期就能比較變化';
  $('gComparison').textContent=line+'。';
  if(prev&&showFast&&val('gLeg')==='all'){
   const split=$('gBreakdown');
   split.hidden=false;split.replaceChildren(el('b','哪一段有進步？'));
   const cols=el('div',null,'g-values');
   for(const [key,name] of [['first','前 10 米'],['last','後 '+(+val('gCourse')-10)+' 米']]){
    const delta=p[key]-prev[key],item=el('div');
    item.append(el('small',name+' · 中位數'),el('b',Math.abs(delta)<.0005?'持平':(delta<0?'快 ':'慢 ')+format(Math.abs(delta),3)+' 秒'),
     el('small',format(prev[key],3)+' → '+format(p[key],3)+' 秒'));cols.append(item);
   }
   split.append(cols,el('small','兩段各自取中位數，變化相加可能與全程不同。'));
  }
  const {svg,w,h,text,line:axis}=diagram(host,'按時期查看'+what,214);
  const n=w<445?7:12,end=Math.min(trend.length,Math.max(n,selected+1)),start=Math.max(0,end-n);
  const display=trend.slice(start,end);
  const vs=display.flatMap(t=>showFast?[t.fast,t.value]:[t.value]);
  const pad=Math.max((Math.max(...vs)-Math.min(...vs))*.12,metric==='speed'?.2:.025);
  const hi=Math.max(...vs)+pad,lo=Math.max(0,Math.min(...vs)-pad);
  const X=i=>display.length===1?w/2:55+(w-81)*i/(display.length-1);
  const Y=v=>17+(hi-v)/(hi-lo)*(h-55);
  for(let j=0;j<4;j++){
   const v=lo+(hi-lo)*j/3;axis(47,Y(v),w-12,Y(v));text(40,Y(v)+4,format(v,2),'end');
  }
  axis(X(selected-start),8,X(selected-start),h-29,'#56776e');
  for(const key of (showFast?['fast','value']:['value'])){
   const c=key==='value'?'#0e7964':'#bd6126';
   svg.append(svgTag('polyline',{points:display.map((x,i)=>X(i)+','+Y(x[key])).join(' '),fill:'none',stroke:c,'stroke-width':2}));
   display.forEach((x,i)=>point(svg,X(i),Y(x[key]),c,x.date+' '+format(x[key],places)+suffix,key==='value'?()=>{selected=start+i;plot()}:null,key==='fast'?4:(start+i===selected?7:5)));
  }
  const stride=Math.ceil(display.length/(w<390?4:7));
  display.forEach((t,i)=>{if(i===display.length-1||(i%stride===0&&i<=display.length-1-stride))text(X(i),h-9,unit==='month'?t.date.slice(2):t.date.slice(5))});
 }
 function pairView(){
  const {pair,paired,best,fast,days}=data;
  const box=$('gPair'),host=$('gPlot'),note=$('gPattern');
  box.replaceChildren();host.replaceChildren();note.replaceChildren();
  if(!pair){note.textContent='缺少步數，還無法配對。可在「只記秒數」填入前後段步數，或改看已核對影片。';return}
  box.append(el('p',label(pair)+' · '+format(pair.seconds,3)+' 秒 · '+pair.n+' 步'));
  if(pair!==best)box.append(el('small','區間最快那趟的步數不完整，這裡改列有完整步數的最快紀錄。'));
  const grid=el('div',null,'g-values');
  for(const [s,num] of [['步／秒',pair.rate],['米／步',pair.length]]){
   const d=el('div');d.append(el('strong',format(num)),el('small',s));grid.append(d);
  }
  box.append(grid);
  if(fast.length){
   const range=k=>[Math.min(...fast.map(p=>p[k])),Math.max(...fast.map(p=>p[k]))].map(v=>format(v)).join('–');
   note.textContent='最快約三分之一（含並列，共 '+fast.length+' 趟）落在 '+range('rate')+' 步／秒、每步 '+range('length')+' 米。兩個上限可能來自不同趟。';
  }else{
   note.textContent='已有 '+days+' 天、'+paired.length+' 趟完整步數。累積至少兩天、六趟才顯示較快幾趟的範圍。';
  }
  if(paired.length<2)return;
  const {svg,w,h,text,line}=diagram(host,'步頻與步幅，選點比較單趟資料',224);
  const scale=(key,pad,a,b)=>{
   const xs=paired.map(x=>x[key]),lo=Math.max(0,Math.min(...xs)-pad),hi=Math.max(...xs)+pad;
   return {f:x=>a+(x-lo)/(hi-lo)*(b-a),v:k=>lo+k*(hi-lo)};
  };
  const X=scale('rate',.12,53,w-26),Y=scale('length',.05,h-44,28);
  for(let i=0;i<4;i++){
   const x=X.v(i/3),y=Y.v(i/3);line(45,Y.f(y),w-13,Y.f(y));text(39,Y.f(y)+4,format(y),'end');text(X.f(x),h-23,format(x));
  }
  text(5,14,'米／步','start');text(w-4,h-2,'步／秒','end');
  for(const p of paired.slice().reverse()){
   const c=p===pair?'#0b6256':p===other?'#bd6126':'#82b9b0';
   point(svg,X.f(p.rate),Y.f(p.length),c,label(p)+' '+format(p.seconds,3)+' 秒',p===pair?null:()=>{
    $('gOther').value=String(paired.indexOf(p));$('gOther').onchange();
   },p===pair?8:p===other?7:5);
  }
  host.append(el('small','深綠是最快配對，橘色是對照趟。可點其他圓點或用下方選單比較。'));
 }
 $('gOther').onchange=()=>{other=data.paired[+val('gOther')];versus();pairView()};
 function versus(){
  const a=data.pair,b=other,holder=$('gContrast');
  const t=el('table'),head=t.createTHead().insertRow(),body=t.createTBody();
  for(const s of ['項目','最快','對照','相差'])head.append(el('th',s));
  for(const [label,key,d] of [['秒數','seconds',3],['步數','n',0],['步／秒','rate',2],['米／步','length',2],['km/h','speed',1]]){
   const row=body.insertRow();for(const x of [label,format(a[key],d),format(b[key],d),sign(a[key]-b[key],d)])row.insertCell().textContent=x;
  }
  const description=(key,unit)=>Math.abs(a[key]-b[key])<.005?'持平':(a[key]>b[key]?'多 ':'少 ')+format(Math.abs(a[key]-b[key]))+unit;
  holder.replaceChildren(el('p',(b===data.typical?'對照趟取接近時間中位數的另一趟。':'自選對照趟。')+label(b)+'，最快趟每秒'+description('rate',' 步')+'，平均每步'+description('length',' 米')+'。'),t);
 }
 function download(file,type,content){
  const a=el('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=file;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 $('gExportCsv').onclick=()=>{
  const o=opts(),escape=x=>{
   let s=String(x??'');if(/^\s*[=+@-]/.test(s))s="'"+s;
   return '"'+s.replaceAll('"','""')+'"';
  };
  const rows=[['車手','日期','當日序號','來源','全程公尺','區間','秒數','步數','步/秒','米/步','km/h']];
  for(const p of data.rows)rows.push([o.rider,p.date,p.index,methods[p.source],o.finish,$('gLeg').selectedOptions[0].text,format(p.seconds,3),p.n,p.rate==null?'':format(p.rate),p.length==null?'':format(p.length),format(p.speed,2)]);
  download('BikeLab-growth'+(demo?'-demo':'')+'.csv','text/csv;charset=utf-8','\uFEFF'+rows.map(row=>row.map(escape).join(',')).join('\r\n'));
 };
 $('gBackup').onclick=()=>{
  if(demo)return;
  const own=records.filter(x=>x.rider.trim()===val('gRider'));
  download('BikeLab-rider-'+day()+'.json','application/json',JSON.stringify({version:'DuoRider/1',records:own}));
 };
 $('gRestore').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||demo)return;
  const message=$('gImportMsg');
  try{
   if(f.size>12000000)throw Error('檔案太大。');
   const obj=JSON.parse(await f.text());
   const incoming=obj.version==='DuoRider/1'?obj.records:[obj];
   const old=list(),{additions,skipped}=growth.merge(old,incoming);
   if(additions.length){
    const names=[...new Set(additions.map(x=>x.rider.trim()))];
    if(!confirm('將匯入 '+names.join('、')+' 共 '+additions.length+' 趟到這個瀏覽器。略過 '+skipped+' 趟重複紀錄。繼續？'))return;
    localStorage.setItem(storageKey,JSON.stringify([...additions,...old]));
    historyUI();refreshPeople();window.dispatchEvent(new Event('bike-import'));refresh(names[0],additions[0].finish);
   }
   message.textContent='已新增 '+additions.length+' 趟，略過 '+skipped+' 趟重複紀錄。';
  }catch(e){message.textContent=e.name==='QuotaExceededError'?'空間不足，未匯入。':'無法匯入。請選用 BikeLab JSON 紀錄。'}
 };
 window.addEventListener('resize',()=>{if(!view.hidden&&data?.rows.length){plot();pairView()}});
 window.showGrowth=open;
})();
