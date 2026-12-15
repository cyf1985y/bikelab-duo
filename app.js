'use strict';
const $=id=>document.getElementById(id),v=$('vid'),fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
const day=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const newId=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
const blank=()=>({version:'BikeLabDuo/1',runId:newId(),date:day(),rider:'',finish:30,times:[null,null],counts:[null,null],note:''});
let r=blank(),source=null,url=null,dirty=false,toastId,historyStack=[],generation=0;
function notify(s){clearTimeout(toastId);$('toast').textContent=s;$('toast').hidden=false;toastId=setTimeout(()=>$('toast').hidden=true,4700)}
function btn(parent,text,click,cls=''){let b=document.createElement('button');b.textContent=text;b.onclick=click;b.className=cls;$(parent).append(b);return b}
function safe(fn){return async()=>{try{await fn()}catch(e){notify(e.message)}}}
function mode(desk){$('desk').hidden=!desk;$('deskMode').classList.toggle('on',desk);$('fieldMode').classList.toggle('on',!desk);$('goDesk').hidden=desk}
$('fieldMode').onclick=()=>mode(false);$('deskMode').onclick=$('goDesk').onclick=()=>{mode(true);$('desk').scrollIntoView({behavior:'smooth'})};
const box=(s,i)=>'<div class="split"><strong>'+(i?'10 → '+r.finish:'0 → 10')+' 米</strong><br><b>'+fmt(s.seconds,3)+' 秒</b><div class="track"><div style="width:'+Math.min(100,s.speed*4)+'%"></div></div>'+
 [['均速',fmt(s.speed,1)+' km/h'],['步數',s.n??'—'],['步頻 / 秒',fmt(s.rate)],['每步公尺',fmt(s.length)],...(s.gap!==null?[['連蹬 / 秒',fmt(s.active)],['最長空檔',fmt(s.gap)+' 秒']]:[]),...(s.coverage?[['有骨架',s.coverage.usable+' / '+s.coverage.total+' 格']]:[])].map(([k,val])=>'<div class="pair"><span>'+k+'</span><strong>'+val+'</strong></div>').join('')+'</div>';
const cards=ss=>'<div class="results">'+ss.map(box).join('')+'</div>';
function render(){
 renderMotion();
 $('endlabel').textContent=r.finish+' 米';$('leg2').textContent='10 → '+r.finish+' 米';
 $('label').textContent=r.example?'模擬範例':'現場分段';
 $('filename').textContent=source?source.name:r.film?'請選取先前複核的同一支原片':'尚未載入影片';
 $('ai').disabled=!source||!v.videoWidth;
 $('detail').replaceChildren();
 try{
  const ss=segments(r),delta=ss.length?ss[1].speed-ss[0].speed:0;
  $('headline').textContent=r.rider+'　·　'+r.finish+' 米';
  $('result').innerHTML=ss.length?'<div class="result"><small>全程</small><b>'+fmt(r.times[1],3)+' 秒</b>　'+fmt(3.6*r.finish/r.times[1],1)+' km/h<br>後段均速比前段'+(delta>=0?'高 ':'低 ')+fmt(Math.abs(delta),1)+' km/h</div>'+cards(ss)+'<p class="sub">每步距離含滑行。分段均速不能證明整段都在加速。</p>':'沒有電子計時也可以進入影片複核，標出三條過線位置。';
  if(r.review){
   const q=r.review,z=segments(r,true);
   $('detail').innerHTML='<hr><h2>影片分段</h2>'+(q.coverage?'<p id="coverage"></p>':'')+
    (!z.length?cadenceSummary(q)+'<p>要看分段步幅，請選同一支原片，依序標出 0 米、10 米及終點。</p>':(!q.checked?'<p class="status">待複核。先顯示候選步數，確認後才計算步頻及步幅。</p>':'')+cards(z)+
    '<p class="sub">影片用過線時間，與上方計時器資料分開。10 米線上的步只歸前段。連蹬取最長連續步列，至少四步連續交替，排除異常間隔與追蹤中斷。長空檔可能是滑行、遮擋或漏步。</p>'+
    (z.some(x=>x.coverage&&x.coverage.usable<x.coverage.total)?'<p class="status">有未分析或缺少骨架的區段，請逐步補查。有骨架也可能抓錯人。</p>':'')+
    (z.some(x=>x.gap>=.8)?'<p class="status">有至少 0.8 秒沒有標記，請核對該段。</p>':''));
   if(q.coverage)$('coverage').textContent=q.coverage;
   if(z.length){
    const prior=$('detail').querySelector('.results');
    if(prior){
     if(!q.checked)prior.remove();
     else{
      const original=document.createElement('details');
      original.innerHTML='<summary>原兩段統計 · 連蹬、空檔與骨架覆蓋</summary>';
      prior.replaceWith(original);original.append(prior);
     }
    }
   }
   phaseView.render($('detail'),r,true,{
    seek:source?(a,b)=>{replay({l:a,h:b});v.scrollIntoView({block:'nearest'})}:null,
    set:source?clear=>{
     if(!clear&&(v.seeking||v.readyState<2||!v.paused))return notify('請先暫停在已量過的中間線上。');
     edit(z=>phases.setGate(z,r.finish,clear?null:v.currentTime))
    }:null
   });
   precision.render($('detail'),q,r.finish,source?t=>{jump(t);v.scrollIntoView({block:'nearest'})}:null,cadenceWindow(q),m=>edit(z=>stepRules.move(z,m)));
   poseView.render($('detail'),q,r.finish,source?t=>{jump(t);v.scrollIntoView({block:'nearest'})}:null);
   if(q.checked&&z.length)$('detail').insertAdjacentHTML('beforeend',timingHTML(q,z));
  }
  if(r.phaseClock)phaseView.render($('result'),r,false);
 }catch(e){$('headline').textContent='等待計時';$('result').textContent=e.message}
}
function sync(){
 const val=id=>$(id).value===''?null:$(id).valueAsNumber;
 if(r.phaseClock&&(val('ten')!==r.times[0]||val('total')!==r.times[1]||val('n2')!==r.counts[1]||+$('finish').value!==r.finish)){
  delete r.phaseClock;notify('累計讀數、後段步數或距離變更，已清除中間線拆分。原先保存的紀錄不變。');
 }
 r={...r,rider:$('rider').value.trim(),date:$('date').value,finish:+$('finish').value,note:$('note').value,times:[val('ten'),val('total')],counts:[val('n1'),val('n2')]};
 dirty=true;render();
}
for(const id of ['rider','date','note','ten','total','n1','n2'])$(id).oninput=sync;
$('finish').onchange=()=>{
 if((r.times[1]!=null||r.counts[1]!=null||r.review)&&!confirm('更換距離會清除終點秒數、後段步數和終點標記。繼續？')){$('finish').value=r.finish;return}
 $('total').value=$('n2').value='';historyStack=[];
 if(r.review){delete r.review.phaseTiming;delete r.review.phaseGate;r.review.gates[2]=null;r.review.checked=false;r.review.resolved=[];clearTrack(r.review)}
 sync();drawEvents()
};
function load(x){
 if(dirty&&!confirm('目前的紀錄還沒保存。要換一趟嗎？'))return;
 generation++;cancelReplay();currentIssue=null;resetSeed();resetTrackUI();v.pause();v.removeAttribute('src');v.load();if(url)URL.revokeObjectURL(url);url=null;source=null;
 $('engine').removeAttribute('src');$('tools').hidden=$('warning').hidden=$('copyClip').hidden=true;
 $('keepClip').removeAttribute('href');$('recordBtn').hidden=!!x.film;
 r=JSON.parse(JSON.stringify(x));r.runId??=newId();historyStack=[];dirty=false;
 for(let [key,val] of Object.entries({rider:r.rider,date:r.date,note:r.note,ten:r.times[0],total:r.times[1],n1:r.counts[0],n2:r.counts[1],finish:r.finish}))$(key).value=val??'';
 render();drawEvents();if(r.review)mode(true);return true
}
$('newRun').onclick=()=>load({...blank(),rider:r.example?'':r.rider,finish:r.finish});
$('demo').onclick=()=>load({...blank(),example:true,rider:'範例車手',times:[2.8,7.0],counts:[12,18],note:'模擬紀錄，非實測'});
const storageKey='BikeLabDuo.history.v1';
function list(){return JSON.parse(localStorage.getItem(storageKey)||'[]')}
function historyUI(){
 $('history').replaceChildren();
 try{let records=list();$('num').textContent='('+records.length+')';for(const x of records)btn('history',x.date+' '+x.rider+' · '+x.finish+' m'+(x.times[1]?' / '+x.times[1]+' s':'')+(x.review?'　含影片標記':''),()=>load(validate(x)))}catch{$('num').textContent='無法讀取，請使用檔案匯出'}
}
function persist(record){
 validate(record);
 let all=list();all.unshift(record);
 localStorage.setItem(storageKey,JSON.stringify(all));historyUI();refreshPeople()
}
$('save').onclick=safe(()=>{persist(r);dirty=false;notify('已保存一份新紀錄')});
$('share').onclick=safe(()=>{validate(r);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));a.download='BikeLab-'+r.date+'-'+r.finish+'m-'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);notify('已送出下載請求，請保留 JSON 和原影片')});
$('load').onchange=safe(async()=>{const input=$('load'),file=input.files[0];input.value='';if(!file)return;if(file.size>2e6)throw Error('請選 BikeLab Duo 的 JSON 紀錄');let x;try{x=JSON.parse(await file.text())}catch{throw Error('無法讀取紀錄')};load(validate(x))});
async function fingerprint(file){
 const length=65536,arr=[];
 for(const a of [0,Math.max(0,Math.floor(file.size/2)-length/2),Math.max(0,file.size-length)]){
  const buf=new Uint8Array(await file.slice(a,a+length).arrayBuffer());let h=2166136261;for(let b of buf)h=Math.imul(h^b,16777619);arr.push(h>>>0)
 }
 return [file.size,...arr].join('-')
}
const empty=()=>({events:[],gates:[null,null,null],checked:false});
function chooseVideo(input){return safe(async()=>{
 const file=input.files[0];if(!file)return;
 validate(r);input.value='';
 const token=++generation,hash=await fingerprint(file);if(token!==generation)return;
 if(r.film&&r.film!==hash)throw Error('這支影片與已綁定原片不同。請選回原檔，或另開一趟。');
 resetSeed();if(url)URL.revokeObjectURL(url);source=file;url=URL.createObjectURL(file);v.src=url;$('warning').hidden=$('tools').hidden=true;$('ai').disabled=true;
 $('keepClip').href=url;$('keepClip').download=file.name||'BikeLab.mov';$('copyClip').hidden=input.id!=='camera';
 if(input.id==='camera')$('launch').open=true;
})}
for(const key of ['film','camera']){
 $(key).onchange=chooseVideo($(key));
 $(key).onclick=e=>{try{validate(r)}catch(err){e.preventDefault();notify(err.message)}}
}
v.onloadedmetadata=()=>{
 if(!source)return;
 if(!v.videoWidth||!v.videoHeight){v.onerror();return}
 const file=source;fingerprint(file).then(hash=>{
  if(file!==source)return;
  if(r.review&&[...r.review.gates,...r.review.events.map(e=>e.t)].some(x=>x>v.duration+.05)){notify('標記超出原片時間，請檢查紀錄');return}
  if(!r.review){r.review=empty();r.film=hash;dirty=true}
  $('tools').hidden=false;$('recordBtn').hidden=true;$('seek').max=v.duration;render();drawEvents();time();seedStatus()
 })
};
v.onerror=()=>{if(!source)return;source=null;$('warning').hidden=false;$('warning').textContent='此瀏覽器無法解碼。請改用支援原片的瀏覽器，或先轉成 H.264 再建立新紀錄。';render()};
function time(){$('seek').value=v.currentTime;$('pos').textContent=fmt(v.currentTime,3)+' / '+fmt(v.duration,3)+' 秒'}
v.ontimeupdate=time;v.onseeked=time;
function jump(t){cancelReplay();v.pause();v.currentTime=Math.max(0,Math.min(v.duration,t));time()}
$('prev').onclick=()=>jump(v.currentTime-1/+$('fps').value);$('next').onclick=()=>jump(v.currentTime+1/+$('fps').value);$('seek').oninput=e=>jump(+e.target.value);
function edit(fn,keep=false,positionOnly=false){
 if(!r.review)return;
 cancelReplay();v.pause();const q=structuredClone(r.review);if(!positionOnly)q.checked=false;
 try{
  fn(q);
  if(q.gates.some((x,i)=>x!==r.review.gates[i])){delete q.phaseGate;delete q.phaseTiming}
  q.events.sort((a,b)=>a.t-b.t);validate({...r,review:q});
  if(!keep)q.resolved=inspect(q).filter(x=>x.done).map(x=>x.id);
 }catch(e){notify(e.message);return false}
 historyStack.push(r.review);if(historyStack.length>60)historyStack.shift();r.review=q;dirty=true;drawEvents();render();return true
}
function drawEvents(){
 for(const id of ['steps','gates','seekGates'])$(id).replaceChildren();let q=r.review;if(!q)return;
 drawChecks(q);
 $('undo').disabled=!historyStack.length;$('verified').checked=q.checked;$('verified').disabled=q.gates.includes(null);
 q.gates.forEach((x,j)=>{btn('gates','標 '+[0,10,r.finish][j]+' 米',()=>edit(z=>{if(z.track&&z.gates[j]!==v.currentTime)z.track[j]=null;z.gates[j]=v.currentTime;z.resolved=[]}));if(x!==null)btn('seekGates',[0,10,r.finish][j]+' m · '+fmt(x,3),()=>jump(x))});
 q.events.forEach((e,i)=>{
  let row=document.createElement('div');row.className='row';row.id='evt'+i;$('steps').append(row);
  btn(row.id,(i+1)+' · '+fmt(e.t,3)+' s'+(e.auto?(e.gpuT!=null?' 校正':' AI'):e.gpuT!=null?' 已定位':''),()=>jump(e.t),e.auto?'auto':'');
  btn(row.id,(e.foot==='L'?'左':'右')+(e.sidePending?'？':''),()=>edit(z=>z.events[i]={foot:e.foot==='L'?'R':'L',t:e.t,xy:e.xy}));
  btn(row.id,'移到此格',()=>edit(z=>relocate(z,i,v.currentTime)));
  btn(row.id,'刪除',()=>edit(z=>z.events.splice(i,1)))
 })
}
for(const [id,foot] of [['left','L'],['right','R']])$(id).onclick=()=>edit(z=>z.events.push({t:v.currentTime,foot}));
$('undo').onclick=()=>{if(historyStack.length){cancelReplay();r.review=historyStack.pop();dirty=true;drawEvents();render();if($('locate').open)seekPoint()}};
$('verified').onchange=()=>{
 const n=inspect(r.review).filter(x=>!x.done).length;
 if($('verified').checked&&!bridge.confirmReview(r.review,n?'已逐一核對 '+n+' 個提示與現有步數嗎？':'')){$('verified').checked=false;return}
 r.review.checked=$('verified').checked;dirty=true;render()
};
let currentIssue=null,replaying=null;
function cancelReplay(){
 if(!replaying)return;
 cancelAnimationFrame(replaying.raf);v.pause();v.playbackRate=replaying.speed;replaying=null
}
async function replay(item){
 jump(item.l-.23);
 const run={speed:v.playbackRate};replaying=run;v.playbackRate=.25;
 try{await v.play()}catch{if(replaying===run)cancelReplay();return}
 function tick(){
  if(replaying!==run)return;
  if(v.paused||v.ended||v.currentTime>=item.h+.23){cancelReplay();jump(item.at);return}
  run.raf=requestAnimationFrame(tick)
 }
 tick()
}
function drawChecks(q){
 const alerts=inspect(q),open=alerts.filter(x=>!x.done);
 const name=foot=>foot==='L'?'左':'右';
 $('pending').textContent=open.length?'待核對 '+open.length+' 處':q.events.length?'沒有待查提示，仍請核對原片':'等待步伐標記';
 $('method').value=q.method||'alternating';
 $('verifyHint').textContent=q.gates.includes(null)?'標出三個過線點後可確認。':'請保留看不清楚的區間為未核對。';
 $('issues').replaceChildren();$('issueActions').replaceChildren();$('issueText').textContent='';
 $('gpuNote').textContent=q.gpu?'GPU 找到 '+q.gpu.events.length+' 筆，分析 '+fmt(q.gpu.start)+'–'+fmt(q.gpu.end)+' 秒。'+(q.gpuPrimary?'已帶入，可逐筆修正。':'尚未取代目前清單。'):'';
 $('useGPU').hidden=!q.gpu?.events.length||!!q.gpuPrimary;
 const pen=$('stampLine').getContext('2d'),scale=900/(v.duration||1);
 pen.clearRect(0,0,900,36);pen.fillStyle='#fdc895';
 for(const x of open)pen.fillRect(x.l*scale,1,Math.max(6,(x.h-x.l)*scale),34);
 pen.fillStyle='#117668';for(const e of q.events)pen.fillRect(e.t*scale,e.foot==='L'?1:17,3,17);
 pen.fillStyle='#182e43';for(const g of q.gates)if(g!=null)pen.fillRect(g*scale,0,4,36);
 const selected=open.find(x=>x.id===currentIssue);
 for(const x of open){
  const text=fmt(x.at,3)+' 秒　'+x.text;
  btn('issues',text,()=>{currentIssue=x.id;jump(x.at);drawChecks(q)},selected===x?'selected':'')
 }
 if(alerts.some(x=>x.done))btn('issues','重新檢查已略過的 '+(alerts.length-open.length)+' 處',()=>edit(z=>z.resolved=[]));
 if(!selected){currentIssue=null;return}
 const x=selected;
 $('issueText').textContent=fmt(x.l,3)+'–'+fmt(x.h,3)+' 秒　'+x.text+'。'+(x.foot?'先用前後格找到觸地位置，再補記。':'');
 btn('issueActions','¼ 倍回看',()=>replay(x));
 if(x.id.startsWith('double/')){
  for(const t of [x.l,x.h]){
   const e=q.events.find(a=>a.t===t);
   if(!e)continue;
   const text=fmt(t,3)+' 秒'+name(e.foot)+'腳';
   btn('issueActions','定位 '+text,()=>jump(t));
   btn('issueActions','刪除 '+text,()=>{
    if(confirm('已確認 '+text+' 是重複標記嗎？刪除後可撤銷。'))edit(z=>{z.events=z.events.filter(a=>a.t!==t);z.resolved=[]});
   });
  }
 }
 if(x.id.startsWith('cross/')){
  const src=stepRules.rawChanges(q).find(e=>e.at===x.at);
  if(src)btn('issueActions','回看原始 '+fmt(src.raw,3)+' 秒',()=>jump(src.raw));
 }
 if(x.foot)btn('issueActions','在目前格補'+name(x.foot)+'腳',()=>{
  const t=v.currentTime;
  if(x.l!==x.h?(t<=x.l||t>=x.h):Math.abs(t-x.at)>.1)return notify('請先定位在這個待查區間內。');
  edit(z=>z.events.push({t,foot:x.foot}))
 },'primary');
 btn('issueActions','核對後不改',()=>edit(z=>{z.resolved=[...new Set([...(z.resolved||[]),x.id])]},true))
}
$('method').onchange=e=>edit(z=>{z.method=e.target.value;z.resolved=[]});
$('gpuFile').onchange=safe(async()=>{
 const input=$('gpuFile'),file=input.files[0],token=generation;input.value='';
 if(!file||!source)return;
 if(file.size>2e6)throw Error('請選擇 GPU 候選 JSON');
 const x=JSON.parse(await file.text());if(token!==generation)return;
 validateGPU(x,r.film,v.duration);
 edit(z=>{z.gpu=x;z.gpuPrimary=false;z.resolved=[]});
});
$('useGPU').onclick=()=>{
 if(!r.review.gpu)return;
 if(r.review.events.length&&!confirm('用 GPU 候選取代現有步伐？過線點會保留，可撤銷復原。'))return;
 edit(z=>{
  z.events=z.gpu.events.map(({t,foot})=>({t,foot,auto:true}));
  z.gpuPrimary=true;delete z.samples;z.resolved=[];
  z.coverage='GPU 候選採腳踝相對高度與光流推估，請核對人物與觸地。'
 });
 jump(r.review.events[0].t)
};
const engine=$('engine'),dialog=$('model');
$('ai').onclick=safe(()=>{
 if(location.protocol==='file:')throw Error('AI 需從本機網站載入。請用資料夾中的「啟動電腦版.cmd」開啟，再匯入紀錄。');
 v.pause();dialog.showModal();$('take').disabled=true;
 $('tip').textContent='框選選手，設定完整的分析時段，按「開始分析」。請核對追蹤對象。';
 engine.onload=()=>{
  const w=engine.contentWindow,d=w.document,dt=new DataTransfer();dt.items.add(source);
  const field=d.getElementById('file');field.files=dt.files;
  field.dispatchEvent(new w.Event('change',{bubbles:true}));field.disabled=true;d.getElementById('demoBtn').disabled=true;
  d.getElementById('fps').value='30';$('take').disabled=false
 };
 engine.src='engine.html?v=090';
});
dialog.onclose=()=>{engine.onload=null;engine.removeAttribute('src')};
$('close').onclick=()=>dialog.close();
$('take').onclick=()=>{
 const w=engine.contentWindow,S=w.__bikeLab,tip=$('tip');
 if(!S?.A||S.mode!=='video'||!S.rawFrames?.length||!w.document.getElementById('busy').hidden){tip.textContent='還沒有完整結果。請先完成分析，若追蹤失敗請重新框選。';return}
 const {events,coverage,samples,posture:motion,presentation}=analysisData(S);
 if(!events.length){tip.textContent='沒有找到步伐，請改為人工標記或換一個取樣區間。';return}
 if(r.review.events.length&&!confirm('以這批候選步伐取代目前的步伐？可按撤銷復原。'))return;
 edit(z=>{z.events=events;z.gpuPrimary=false;z.resolved=[];z.coverage=coverage;z.samples=samples;z.posture=motion;z.presentation=presentation});
 dialog.close();jump(events[0].t)
};
function analysisData(S){
 const good=S.rawFrames.filter(f=>f.lm).length;
 const events=S.A.steps.map(s=>({t:S.t0+s.i/S.fps,foot:s.foot,auto:!s.manual}));
 const coverage='分析 '+fmt(S.t0)+'–'+fmt(S.t0+(S.frames.length-1)/S.fps)+' 秒，'+S.fps+' fps，原始骨架 '+good+'/'+S.rawFrames.length+' 格。'+(S.track?'已啟用選手追蹤。':'未鎖定，請確認沒有抓到他人。')+'請補查未涵蓋時段和接地位置。';
 const presentation=S.presentation?{observed:S.presentation.observed,total:S.presentation.total,retries:S.presentation.retries,unstable:Array.from(S.presentation.unstable)}:null;
 return {events,coverage,presentation,posture:posture.fromWeb(S),samples:{start:S.t0,fps:S.fps,bits:S.rawFrames.map(f=>f.lm?'1':'0').join('')}};
}
