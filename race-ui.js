'use strict';
function racePage(api){
 const {v,node,btn,text,error,safe,save,frame,goto,tick,csv}=api,M=labMath;
 const work=$('lWork'),context=$('lContext'),palette=['#c7fa68','#ffb783','#8ee6ff','#efadf5','#ffe180','#9ceab8','#ffc7db','#c2c7ff'];
 function rider(i){return {name:'車手 '+String.fromCharCode(65+i),links:[],stamps:{},confirmed:false,meters:null}}
 const state=api.old||{signal:null,riders:[rider(0),rider(1)],fps:30};
 let focus=0,track=null,running=false,showAll=true,base=0;
 api.data(state);
 $('lFps').value=String(state.fps||30);
 const who=()=>state.riders[focus];
 const legend=()=>who().name||'車手 '+String.fromCharCode(65+focus);
 const since=s=>Number.isFinite(s)?text(s)+' 秒':'未標';
 work.innerHTML='<div class="lIntro"><b>多人比賽 · 試用版</b><p>請先選起跑訊號，再逐人手動標記同一條線。這是錄影估計，不作官方排名。</p></div>'+
 '<section class="lPanel"><div class="lRow"><h2>起跑訊號</h2><button id="cueClear">清除</button></div><small>慢放時可開聲音，停在起跑聲或閘門動作第一格。</small><button class="lMainBtn" id="cueSet"></button>'+
 '<details hidden id="raceGPU"><summary>用電腦 GPU 追蹤多人</summary><p>設定包含起跑前約半秒的時段，最多 90 秒。整支原片將傳到配對電腦，限 320 MB。區網 HTTP 未加密，只在信任的私人網路使用。</p>'+
 '<div class="two"><label>開始秒數<input type="number" step=".001" id="rStart" value="0"></label><label>結束秒數<input type="number" step=".001" id="rEnd"></label></div>'+
 '<div class="lRow"><button id="atStart">目前格為開始</button><button id="atEnd">目前格為結束</button></div>'+
 '<label class="lCheck"><input type="checkbox" id="rFixed">確定起跑段鏡頭固定，顯示起動候選</label>'+
 '<button id="rDetect" class="lMainBtn">開始多人追蹤</button><progress id="rMeter" max="100" value="0" hidden></progress><div id="rStatus" role="status"></div></details></section>'+
 '<section class="lPanel"><h2>車手與對手</h2><div id="rTabs" class="lRow"></div>'+
 '<div class="lRow"><label>車手代號<input id="rName" maxlength="30" autocomplete="off"></label><button id="rRemove">移除車手</button></div>'+
 '<div id="rTrack"></div><div id="rMarks"></div>'+
 '<label>此車手彎道實際路程（米，選填）<input type="number" min="0" step=".01" inputmode="decimal" id="rDistance" placeholder="只知道入彎與出彎時間也可以"></label>'+
 '<small>未知路程只比通過時間。兩條線的直線距離不能代替彎道實際路程。</small>'+
 '<label class="lCheck"><input type="checkbox" id="rVerified">已核對這位車手的身分、畫面和標記</label></section>'+
 '<section class="lPanel"><h2>同場比較</h2><div id="rResults"></div><button id="rCSV" class="lMainBtn">匯出比賽 CSV</button><small>同一畫面、同一位置才可比。起動延遲包含影片聲畫同步與判格誤差。起動與彎道速度皆為估計。</small></section>';
 $('rEnd').value=text(Math.min(v.duration,90));
 function clearLinks(){
  state.riders.forEach(a=>{a.links=[]});
 }
 if(api.old)clearLinks();
 function refresh(){
  const a=who();
  $('cueSet').textContent=state.signal==null?'把目前格設為起跑訊號':'訊號 '+since(state.signal)+' · 重新標記';
  $('rName').value=a.name;$('rDistance').value=a.meters??'';
  $('rVerified').checked=a.confirmed;$('rVerified').disabled=!Object.values(a.stamps).some(Number.isFinite);
  $('rRemove').disabled=state.riders.length<=2;
  tabs();timeline();controls();results();tick();
 }
 function tabs(){
  const tabs=$('rTabs');tabs.replaceChildren();
  state.riders.forEach((a,i)=>{
   const b=btn(a.name||'車手 '+(i+1),()=>{focus=i;refresh()},focus===i?'on':'');
   b.style.borderBottom='4px solid '+palette[i];tabs.append(b);
  });
  if(state.riders.length<8)tabs.append(btn('＋ 加人',()=>{
   let j=0;while(state.riders.some(a=>a.name===rider(j).name))j++;
   focus=state.riders.length;state.riders.push(rider(j));refresh();save()
  },'','rAdd'));
 }
 function timeline(){
  const area=$('rMarks');area.replaceChildren();
  M.sequence.forEach((key,i)=>{
   const t=who().stamps[key],row=node('div',null,'markRow');
   row.append(btn('標'+M.labels[i],()=>{
    const a=who(),time=frame(),next={...a.stamps,[key]:time};
    M.validateOrder(state.signal,next);
    a.stamps=next;a.confirmed=false;refresh();save();
   },'','mark-'+key));
   const go=btn(since(t),()=>goto(t),'stamp');go.disabled=t==null;
   const del=btn('清除',()=>{delete who().stamps[key];who().confirmed=false;refresh();save()},'link');
   del.disabled=t==null;row.append(go,del);area.append(row);
  });
 }
 function controls(){
  const area=$('rTrack');area.replaceChildren();
  if(!track){
   area.append(node('small','網頁版請逐人手動標記起跑和過線。'));return;
  }
  area.append(node('small','暫停後點車手框。遮擋換號時，從重現那格點新框。重新開啟會保留時間標記，追蹤框要重跑。'));
  const chips=node('div',null,'lRow');
  for(const entry of who().links)chips.append(btn('#'+entry.id+' · '+text(entry.t,2)+' 秒',()=>goto(entry.t)));
  if(who().links.length)chips.append(btn('撤回末次選取',()=>{who().links.pop();who().confirmed=false;refresh();save()}));
  chips.append(btn(showAll?'只看已選框':'顯示所有框',()=>{showAll=!showAll;controls();tick()}));
  area.append(chips);
  if(who().links.length&&state.signal!=null&&$('rFixed').checked){
   const guess=M.onset(track,who().links,state.signal);
   if(guess!=null)area.append(btn('查看起動候選 '+text(guess-state.signal)+' 秒',()=>goto(guess),'outline','rSuggest'),
    node('small','候選取框中心持續位移，只適用固定鏡頭。請回看並按「標起動」才會採用。'));
   else area.append(node('small','未找到可靠的起動候選。需在訊號前選框、車手靜止且鏡頭固定。'));
  }
 }
 function results(){
  const box=$('rResults'),rows=M.ranking(state.riders,state.signal,api.fps());
  box.replaceChildren();
  const group=node('div',null,'lScroll'),table=node('table');
  const tr=table.createTHead().insertRow();
  for(const name of ['車手','訊號至起動 s','10 米 s','彎道 s','彎道 km/h','完賽 s','抵達差 s'])tr.append(node('th',name));
  const body=table.createTBody();
  rows.forEach((a,i)=>{
   const r=body.insertRow();if(i===focus)r.className='focus';
   const values=[a.name+(a.confirmed?'':' · 待查'),text(a.delay),text(a.split),text(a.turn),text(a.speed,1),text(a.elapsed),
    a.gap==null?'—':a.near&&a.gap>0?'≤1 格':text(a.gap)];
   for(let j=0;j<values.length;j++){
    const cell=r.insertCell();cell.textContent=values[j];cell.dataset.label=tr.cells[j].textContent;
   }
  });
  group.append(table);box.append(group);
  const valid=rows.filter(a=>a.gap!=null);
  const near=valid.filter(x=>x.near);
  const details=node('p',valid.length<2?'至少兩位車手核對終點後，才比較抵達時間。':
   near.length>1?near.map(a=>a.name).join('、')+' 的終點差在一格內，無法區分先後。':'抵達差從最早通過終點的 '+near[0].name+' 起算。','lInfo');
  box.append(details);
  const confirmed=rows.map((r,i)=>r.confirmed?i:-1).filter(i=>i>=0);
  if(confirmed.length>1){
   if(!confirmed.includes(base))base=confirmed[0];
   const label=node('label','比較基準'),select=node('select');select.id='raceBase';
   for(const i of confirmed)select.add(new Option(rows[i].name,String(i)));
   select.value=String(base);select.onchange=()=>{base=Number(select.value);results()};
   label.append(select);box.append(label);
   const delta=(t,s)=>{
    const d=t-s;
    if(Math.abs(d)<=1/api.fps()+1e-6)return '相差一格內';
    return (d<0?'快 ':'慢 ')+text(Math.abs(d))+' 秒';
   };
   for(const i of confirmed.filter(i=>i!==base)){
    const a=rows[i],b=rows[base],lines=[];
    for(const [key,title] of [['delay','起動'],['split','10 米'],['turn','彎道用時'],['finish','終點']]){
     if(Number.isFinite(a[key])&&Number.isFinite(b[key]))lines.push(title+delta(a[key],b[key]));
    }
    if(a.split!=null&&b.split!=null&&a.finish!=null&&b.finish!=null){
     const d=a.finish-b.finish-(a.split-b.split);
     if(Math.abs(d)>2/api.fps())lines.push('10 米後至終點比基準'+delta(a.finish-a.split,b.finish-b.split));
    }
    if(lines.length)box.append(node('p',a.name+' 相較 '+b.name+'　'+lines.join('，')+'。','lInfo'));
   }
  }
  const a=rows[focus];
  if(a.delay<0)box.append(node('small','起動標記在訊號前，請核對聲音與畫面。'));
  if(a.turn!=null)box.append(node('small',legend()+' 的彎道用時 '+text(a.turn)+' 秒'+(a.speed!=null?' · 平均 '+text(a.speed,1)+' km/h':'')));
  $('rCSV').disabled=!rows.some(x=>x.confirmed);
  $('rCSV').onclick=()=>csv('BikeLab-Race.csv',[
   ['車手','起跑訊號 s','起動格時間 s','起動延遲 s','10 米 s','入彎時刻 s','出彎時刻 s','彎道秒數','實際彎道米','彎道 km/h','終點時刻 s','完賽 s','抵達差 s','影格率','備註'],
   ...rows.flatMap((x,i)=>{
    const r=state.riders[i],s=r.stamps;
    return x.confirmed?[[x.name,state.signal,s.move,x.delay,x.split,s.in,s.out,x.turn,r.meters,x.speed,s.finish,x.elapsed,x.gap,api.fps(),x.near&&near.length>1?'一格內不分先後':'已核對標記']]:[];
   })]);
 }
 $('rName').oninput=e=>{
  who().name=e.target.value.trim();who().confirmed=false;$('rVerified').checked=false;tabs();results();tick();save();
 };
 $('rDistance').oninput=e=>{
  const n=e.target.valueAsNumber;who().meters=n>0&&Number.isFinite(n)?n:null;
  who().confirmed=false;$('rVerified').checked=false;results();save()
 };
 $('rVerified').onchange=safe(e=>{
  if(e.target.checked&&(!who().name||state.riders.some((r,i)=>i!==focus&&r.name===who().name))){
   e.target.checked=false;throw Error('請給每位車手不同的代號。');
  }
  who().confirmed=e.target.checked;results();save()
 });
 $('rRemove').onclick=()=>{
  if(state.riders.length<=2||!confirm('移除這位車手及其標記？'))return;
  state.riders.splice(focus,1);focus=Math.min(focus,state.riders.length-1);state.riders.forEach(r=>r.confirmed=false);refresh();save();
 };
 $('lFps').onchange=()=>{state.fps=api.fps();results();save()};
 $('rFixed').onchange=controls;
 function signal(t){
  for(const a of state.riders)M.validateOrder(t,a.stamps);
  state.signal=t;state.riders.forEach(a=>a.confirmed=false);refresh();save()
 }
 $('cueSet').onclick=safe(()=>signal(frame()));$('cueClear').onclick=()=>signal(null);
 $('atStart').onclick=safe(()=>$('rStart').value=text(frame()));$('atEnd').onclick=safe(()=>$('rEnd').value=text(frame()));
 api.listen(t=>{
  const rows=M.frameAt(track,t),target=M.bound(who().links,t);
  const regions=[];
  for(const box of rows){
   const i=state.riders.findIndex(a=>M.bound(a.links,t)===box[0]);
   if(!showAll&&i<0)continue;
   regions.push({box,color:i===-1?'#fff':palette[i],label:i<0?'#'+box[0]:state.riders[i].name.slice(0,8)+' #'+box[0],selected:i===focus});
  }
  api.boxes(regions);
  context.textContent=legend()+' · '+(!track?'手動標記':target==null?'請點車手框':rows.some(r=>r[0]===target)?'追蹤 #'+target:'這格沒有選中車手，請核對');
 });
 api.tap((x,y,t)=>{
  if(!track)return;
  const boxes=M.frameAt(track,t).filter(([n,l,a,r,b])=>x>=l&&x<=r&&y>=a&&y<=b&&(showAll||state.riders.some(s=>M.bound(s.links,t)===n)));
  if(boxes.length!==1)throw Error(boxes.length?'車手框重疊，換清楚的一格再點。':'請點選框內。');
  if(who().links.some(k=>k.t>t)&&!confirm('重新選框會取代這一格之後的連結，繼續嗎？'))return;
  who().links=M.link(state.riders,focus,t,boxes[0][0]);who().confirmed=false;refresh();save();
 });
 $('rDetect').onclick=safe(async()=>{
  if(running){api.stop();return}
  const start=$('rStart').valueAsNumber,end=$('rEnd').valueAsNumber;
  if(!(start>=0&&end<=v.duration+.001&&end-start>=.5&&end-start<=90))throw Error('請選影片內 0.5 到 90 秒的範圍。');
  if(track&&!confirm('重跑後車手框要重新選，已標時間保留。繼續嗎？'))return;
  v.pause();running=true;
  const signal=api.signal();
  $('rDetect').textContent='停止追蹤';$('rMeter').hidden=false;$('rMeter').value=0;
  try{
   const result=await bridge.compute(api.film,{start,idFilm:api.hash},end,signal,(n,t)=>{
    if(!api.isLive())return;
    $('rMeter').value=n;$('rStatus').textContent=t;
   },true);
   if(!api.isLive()||signal.aborted)return;
   result.aspect=v.videoWidth/v.videoHeight;track=result;clearLinks();showAll=true;
   state.riders.forEach(a=>a.confirmed=false);
   const best=track.frames.find(([t,bs])=>bs.length>=2)||track.frames.find(([,bs])=>bs.length);
   $('rStatus').textContent=(track.partial?'部分區間未完成。':'')+(best?'已分析 '+track.frames.length+' 格。號碼只代表連續片段，可能包含場邊人員。':'找不到清楚的車手，請手動標記。');
   goto(best?.[0]??start);refresh();save();
  }catch(e){if(api.isLive())$('rStatus').textContent=signal.aborted?'已停止。':e.message}
  finally{running=false;if(api.isLive()){$('rMeter').hidden=true;$('rDetect').textContent='開始多人追蹤'}}
 });
 refresh();
}
