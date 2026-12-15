'use strict';
const trainingHome=(()=>{
 const peopleKey='BikeLabDuo.profiles.v1',prefsKey='BikeLabDuo.choice.v1';
 const colors={red:'#da493c',pink:'#dc5689',mint:'#198871',orange:'#de732c',purple:'#8263c7',blue:'#477ec5'};
 const method={field:'計時器',manual:'手動影片',gpu:'GPU 影片',pose:'網頁影片'};
 let seed=[],people=[],active='',course=30,chosen='',onlyPending=false,api,plan=null,creating=false,records=[],pref={};
 const lite=document.documentElement.hasAttribute('data-pocket');
 function el(p,t,text='',cls=''){const n=document.createElement(t);n.textContent=text;n.className=cls;p.append(n);return n}
 function on(id,fn){$(id).onclick=fn}
 function savedProfiles(){return daybook.profiles(JSON.parse(localStorage.getItem(peopleKey)||'[]'))}
 function current(){return people.find(p=>p.name===active)}
 function warn(s){$('hubHint').textContent=s}
 function remember(){
  pref={name:active,courses:[...(pref.courses||[]).filter(v=>v[0]!==active),[active,course]]};
  try{localStorage.setItem(prefsKey,JSON.stringify(pref))}catch{warn('瀏覽器無法記住目前選擇，請確認裝置空間。')}
 }
 function helmet(parent,color){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 64 60');svg.setAttribute('aria-hidden','true');svg.style.color=colors[color];
  svg.innerHTML='<path d="M16 34l12 18 12-1 7-21" fill="none" stroke="#21443c" stroke-width="4" stroke-linejoin="round"/><path d="M6 39C2 20 12 7 29 6c16-2 26 6 29 20l-8 5-14-1-10 12H12Z" fill="currentColor"/><path d="M8 39h17l10-12 24-2 3 4-24 4-10 11H13Q8 44 8 39" fill="#173d39"/><path d="m16 22 10-9m4 9 8-9" stroke="#fff" stroke-opacity=".82" stroke-width="4" stroke-linecap="round"/><rect x="28" y="48" width="12" height="7" rx="3" fill="#1f554e"/>';
  parent.append(svg);
 }
 function choose(n,reset=true){
  active=n;const c=pref.courses?.find(v=>v[0]===n)?.[1];course=c||current().course;
  if(reset){chosen='';onlyPending=false}
  remember();paint();
 }
 function setCourse(n){
  course=n;chosen='';onlyPending=false;remember();paint();
 }
 function paint(){
  $('qName').value=active;api.distance(course);
  const box=$('profileList');box.replaceChildren();$('riders').replaceChildren();
  for(const p of people){
   $('riders').append(new Option(p.name,p.name));
   const b=el(box,'button','','riderChip');b.type='button';b.dataset.rider=p.name;
   const checked=p.name===active;b.setAttribute('aria-pressed',String(checked));
   helmet(b,p.helmet);
   const wrap=el(b,'span');el(wrap,'strong',p.name);el(wrap,'small',p.bike||'未填車款');
   if(checked)el(b,'i','✓');b.onclick=()=>choose(p.name);
  }
  if(box.children.length>2){
   const picked=box.querySelector('[aria-pressed="true"]');
   box.scrollLeft=picked.offsetLeft-box.firstElementChild.offsetLeft;
  }
  drawDay();
 }
 function refresh(){
  if(!api)return;
  let profiles=[];
  try{
   records=list();profiles=savedProfiles();if(!Array.isArray(records))throw Error();
   people=daybook.roster(profiles,records,seed);
  }catch{
   records=[];people=daybook.roster([],[],seed);
   warn('本機資料讀取失敗，請確認瀏覽器允許儲存。原有資料未改動。');
  }
  if(!current())active=people.some(x=>x.name===pref.name)?pref.name:people[0].name;
  course=pref.courses?.find(v=>v[0]===active)?.[1]||current().course;
  paint();
 }
 function saved(r){
  active=r.rider.trim();course=r.finish;chosen=r.date;onlyPending=false;remember();
 }
 function recordLine(x){
  const b=el($('qRecent'),'button','','record'),left=el(b,'span'),v=x.review;
  const validTime=v&&phases.ordered(v.gates)&&(v.checked||phases.timed(x));
  const s=x.times[1]??(validTime?v.gates[2]-v.gates[0]:null);
  const pending=!!v&&!v.checked;
  const pos=x.timerSet?.order??x.sessionOrder;
  el(left,'b',(Number.isSafeInteger(pos)?'第 '+pos+' 趟 · ':'')+(x.times[1]!=null?'計時器':v?'影片':'手動紀錄'));
  const details=[];
  if(pending)details.push(phases.timed(x)?'步伐待核對':'待核對');
  if(v?.gpu?.captureCheck)details.push(footage.label(v.gpu.captureCheck));
  if(v?.gpu?.partial)details.push('追蹤中斷');
  if(v?.method==='single')details.push('單腳專項');
  if(x.phaseClock||v?.phaseGate)details.push('三段');
  if(x.counts?.every(n=>n>0)&&x.times[1])details.push((x.counts[0]+x.counts[1])+' 步');
  el(left,'small',details.filter(Boolean).join(' · ')||(v?.checked?'已核對':'查看紀錄'));
  el(b,'strong',s?fmt(s,3)+' 秒 ›':'查看 ›');
  b.onclick=()=>lite?showRecord(x):api.open(x);
 }
 function showRecord(x){
  const box=$('dayDetail');box.replaceChildren();
  el(box,'h2',x.rider+' · '+x.finish+' 米');el(box,'p',x.date);
  if(x.times[1]!=null)phaseView.render(box,x,false);
  if(x.review){
   if(x.review.gpu?.captureCheck)footage.render(box,x.review.gpu.captureCheck,null,true);
   phaseView.render(box,x,true);
   if(!x.review.checked)el(box,'p','影片尚未核對。請在電腦版選原片確認。');
  }
  if(x.note)el(box,'p',String(x.note));$('detailDialog').showModal();
 }
 function drawDay(){
  const today=day();
  const dates=[...new Set(growth.latest(records).filter(x=>x.rider.trim()===active).map(x=>x.date).concat(today))].sort().reverse();
  if(!dates.includes(chosen))chosen=today;
  let d=daybook.summary(records,active,course,chosen);
  const sel=$('daySelect');sel.replaceChildren();
  for(const date of dates)sel.add(new Option((date===today?'今天 · ':'')+date,date));
  sel.value=chosen;$('dayIdentity').textContent=active+' · '+course+' 米';
  $('goToday').hidden=chosen===today;
  const prior=d.dates.find(x=>x<chosen);
  $('previousDay').hidden=!prior;
  $('previousDay').onclick=()=>{chosen=prior;onlyPending=false;drawDay()};
  $('dayTotal').textContent=d.rows.length+' 趟練習';
  $('pendingOnly').hidden=!d.pending.length;
  if(!d.pending.length)onlyPending=false;
  $('pendingOnly').textContent=onlyPending?'顯示全部':'待核對 '+d.pending.length+' 趟';
  const box=$('dayStats');box.replaceChildren();
  if(!d.rows.length){
   const empty=el(box,'div','','dayEmpty');
   el(empty,'b',(chosen===today?'今天':'這一天')+'還沒有 '+course+' 米紀錄');
   el(empty,'p',d.other?'同一天另有 '+d.other+' 趟 '+(course===30?50:30)+' 米，切換距離即可查看。':'存下第一趟後，這裡會自動整理用時、步頻和步幅。');
   if(d.other){const b=el(empty,'button','看 '+(course===30?50:30)+' 米','hubText');b.onclick=()=>{const date=chosen;setCourse(course===30?50:30);chosen=date;drawDay()}}
   if(d.dates.length){const b=el(empty,'button','最近練習 · '+d.dates[0]+' →','hubText');b.onclick=()=>{chosen=d.dates[0];drawDay()}}
  }
  for(const x of d.best){
   const card=el(box,'div','','bestRun');
   const heading=el(card,'div','','hubLine');el(heading,'small',method[x.source]+' · 最快一趟');el(heading,'small',x.nRuns+' 趟有成績');
   const stats=el(card,'div','','dayNumbers');
   for(const [k,v] of [['秒',fmt(x.seconds,3)],['步／秒',fmt(x.rate)],['米／步',fmt(x.length)]]){
    const col=el(stats,'div');el(col,'b',v);el(col,'small',k);
   }
   if(x.reason)el(card,'small',x.reason+'，略過步頻與步幅。');
  }
  if(d.rows.length&&!d.best.length)el(box,'p','還沒有可列入比較的完整成績。請點開紀錄核對。','dayEmpty');
  if(d.best.length)el(box,'small','同一趟的全程平均，含滑行。各計時來源分開比較。','dayInfo');
  $('dayRecords').hidden=!d.rows.length;
  $('qRecent').replaceChildren();
  for(const x of onlyPending?d.pending:d.rows)recordLine(x);
 }
 function profile(add=false){
  creating=add;const p=add?{name:'',course:30,helmet:'mint'}:current();
  $('profileName').readOnly=!add;$('profileHeading').textContent=add?'新增車手':'車手檔案';
  $('profileAdd').hidden=add;$('profileMessage').textContent='';
  for(const key of ['Name','Height','Weight','Bike','Helmet','Course'])$('profile'+key).value=p[key.toLowerCase()]??'';
  if(! $('profileDialog').open)$('profileDialog').showModal();
  if(add)$('profileName').focus();
 }
 function store(e){
  e.preventDefault();
  try{
   const num=id=>$(id).value===''?null:$(id).valueAsNumber;
   const p=daybook.clean({name:$('profileName').value,height:num('profileHeight'),weight:num('profileWeight'),bike:$('profileBike').value,helmet:$('profileHelmet').value,course:+$('profileCourse').value});
   if(creating&&people.some(x=>x.name===p.name))throw Error('已有同名車手，請換一個代號。');
   const kept=savedProfiles().filter(x=>x.name!==p.name);
   localStorage.setItem(peopleKey,JSON.stringify(daybook.profiles([...kept,p])));
   active=p.name;course=p.course;remember();chosen='';onlyPending=false;refresh();$('profileDialog').close();
   warn('已儲存 '+p.name+' 的車手檔案。');
  }catch(e){$('profileMessage').textContent=e.name==='QuotaExceededError'?'儲存空間不足。':e.message}
 }
 function backup(){
  plan=null;$('importPreview').hidden=true;$('backupMessage').textContent='';
  try{
   $('backupCount').textContent=people.length+' 位車手 · '+growth.latest(list()).length+' 趟已儲存紀錄';
  }catch{$('backupCount').textContent='本機資料讀取失敗，請保留原資料。'}
  $('backupDialog').showModal();
 }
 function download(){
  try{
   const all=daybook.snapshot(people.map(p=>({...p,course:pref.courses?.find(v=>v[0]===p.name)?.[1]||p.course})),list());
   const a=document.createElement('a');a.download='BikeLab-Training-'+day()+'.json';
   a.href=URL.createObjectURL(new Blob([JSON.stringify(all)],{type:'application/json'}));document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   $('backupMessage').textContent='已送出下載請求，請確認檔案已儲存。';
  }catch(e){$('backupMessage').textContent=e.message}
 }
 async function preview(f){
  if(!f)return;
  plan=null;$('importPreview').hidden=true;
  try{
   if(f.size>16000000)throw Error('檔案超過 16 MB，請用單一車手的匯出檔。');
   const data=JSON.parse(await f.text()),a=localStorage.getItem(storageKey),b=localStorage.getItem(peopleKey);
   const p=daybook.prepare(data,list(),savedProfiles());
   plan={p,a,b};
   $('importText').textContent='新增 '+p.created+' 份車手檔案、'+p.added+' 趟紀錄。保留 '+p.kept+' 份同名本機檔案，略過 '+p.skipped+' 趟重複紀錄。';
   $('backupConfirm').disabled=!p.created&&!p.added;$('importPreview').hidden=false;
   $('backupMessage').textContent='尚未更動資料。重複的趟次以本機版本為準。';
  }catch(e){$('backupMessage').textContent=e instanceof SyntaxError?'檔案格式不正確。':e.message}
 }
 function commit(){
  try{
   if(!plan||plan.a!==localStorage.getItem(storageKey)||plan.b!==localStorage.getItem(peopleKey))throw Error('本機資料已變更，請重新選擇檔案。');
   const p=plan.p;daybook.commit(localStorage,storageKey,peopleKey,p);
   plan=null;$('importPreview').hidden=true;
   const added=p.records[0];
   if(p.added){active=added.rider.trim();course=added.finish;chosen=added.date;onlyPending=false;remember()}
   historyUI();refreshPeople();window.dispatchEvent(new Event('bike-import'));
   $('backupCount').textContent=people.length+' 位車手 · '+growth.latest(list()).length+' 趟已儲存紀錄';
   $('backupMessage').textContent='合併完成，新增 '+p.added+' 趟紀錄。';
  }catch(e){$('backupMessage').textContent=e.name==='QuotaExceededError'?'空間不足，未合併。請先備份本機資料。':e.message}
 }
 function init(callbacks){
  api=callbacks;
  try{seed=daybook.profiles(bridge.initial())}catch{}
  try{
   const raw=JSON.parse(localStorage.getItem(prefsKey)||'{}');
   if(Array.isArray(raw.courses)&&raw.courses.every(v=>Array.isArray(v)&&typeof v[0]==='string'&&[30,50].includes(v[1])))pref=raw;
  }catch{}
  on('editRider',()=>profile());on('profileClose',()=>$('profileDialog').close());
  on('profileAdd',()=>profile(true));$('profileForm').onsubmit=store;
  $('daySelect').onchange=()=>{chosen=$('daySelect').value;onlyPending=false;drawDay()};
  on('goToday',()=>{chosen=day();onlyPending=false;drawDay()});
  on('pendingOnly',()=>{onlyPending=!onlyPending;drawDay()});
  on('backupOpen',backup);on('backupTools',backup);on('backupClose',()=>$('backupDialog').close());
  on('backupSave',download);on('backupPick',()=>$('backupFile').click());on('backupConfirm',commit);
  $('backupFile').onchange=e=>{const f=e.target.files[0];e.target.value='';preview(f)};
  on('detailClose',()=>$('detailDialog').close());
  window.addEventListener('storage',e=>{
   if(!$('qStart').hidden&&[storageKey,peopleKey].includes(e.key))refresh();
  });
 }
 return {init,refresh,setCourse,saved};
})();
