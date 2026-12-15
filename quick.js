'use strict';
(()=>{
const video=$('qVideo'),msg=$('qMsg'),name=$('qName');
let page='home',course=30,record=null,film=null,point=null,step=0,until=null,task=null,changed=false;
let automatic=false,run=null,hints=null,scanStart=0,scanEnd=0,cache=null;
let footIndex=0;
let checkFirst=false,inspection=null,trimmed=false,ticket=null;
let phaseGPU=false;
function screen(next){
 page=next;msg.textContent='';
 $('backupOpen').hidden=next!=='home';
 $('activeBanner').hidden=['batch','home','timer'].includes(next)||!record;
 $('activeBanner').textContent=record?record.rider+'　·　'+record.finish+' 米　·　'+record.date:'';
 $('qMid').hidden=true;
 video.className=next==='pick'?'pick':next==='instant'?'summary':'';
 for(const [id,visible] of Object.entries({qStart:next==='home',qField:next==='timer',
   qFilm:['pick','mark','busy','review','instant','inspect'].includes(next),qProgress:next==='busy',qScrub:next==='mark'||next==='pick',qCapture:next==='inspect',
   manualGates:next==='pick',instant:next==='instant',qSteps:next==='mark',qOutput:next==='review'||next==='saved',
   qFinish:next==='timer'||next==='review'||next==='instant',qReview:next==='review',
   qReturn:['timer','saved','review','instant','inspect'].includes(next),
   advanced:next!=='busy'}))$(id).hidden=!visible;
 $('qReturn').textContent=next==='saved'?'再記一趟':'回首頁';
 window.scrollTo(0,0);
}
function distance(m){
 course=m;
 for(const n of [30,50])$('q'+n).setAttribute('aria-pressed',String(n===m));
}
$('q30').onclick=()=>trainingHome.setCourse(30);
$('q50').onclick=()=>trainingHome.setCourse(50);
function recent(){trainingHome.refresh()}
function stopAnalysis(){
 if(!task)return;
 task.abort();task=null;
}
function release(){
 phaseGPU=false;
 checkFirst=false;inspection=null;ticket=null;$('qCapture').replaceChildren();
 cache=null;hints=null;run=null;automatic=false;
 stopAnalysis();until=null;point=null;film=null;video.pause();
 if(video.src)URL.revokeObjectURL(video.src);
 video.removeAttribute('src');video.load();$('dot').hidden=true;
}
function home(){
 if(changed&&!confirm('這趟還沒儲存，確定要離開嗎？'))return;
 release();record=null;changed=false;screen('home');recent();
}
$('qHome').onclick=$('qReturn').onclick=home;
function openAdvanced(x=null){
 if(x&&film&&record===x&&!x.film){msg.textContent='影片尚在載入，請稍等。';return}
 if(x&&!load(validate(x)))return;
 if(!x&&page==='timer'&&changed){
  if(!readTimes()||!load(record))return;
  dirty=true;
 }
 if(x&&film&&record===x){
  source=film;url=URL.createObjectURL(film);v.src=url;dirty=changed;
 }
 release();changed=false;record=null;
 document.body.classList.remove('simple');
 historyUI();refreshPeople();window.scrollTo(0,0);
 if(x?.review){mode(true);$('desk').scrollIntoView()}
}
$('advanced').onclick=() =>openAdvanced(record?.review||page==='saved'?record:null);
$('qEdit').onclick=()=>openAdvanced(record);
$('qAll').onclick=()=>{openAdvanced();const d=$('history').closest('details');d.open=true;d.scrollIntoView()};
$('simpleMode').onclick=()=>{
 v.pause();cancelReplay();document.body.classList.add('simple');home();
};
function fresh(){
 record={...blank(),finish:course,rider:name.value.trim()||'車手 A'};
 $('qSave').textContent='儲存這一趟';
}
function openClock(three,previous=null){
 fresh();screen('timer');$('qFieldTag').textContent=record.rider+' · '+course+' 米 · 現場計時';
 if(previous&&previous.finish===course&&previous.timerSet){
  record.date=previous.date;
  record.timerSet={id:previous.timerSet.id,order:previous.timerSet.order+1};
  name.value=previous.rider;
  $('qFieldTag').textContent=course+' 米 · '+previous.rider+' · 同組第 '+record.timerSet.order+' 趟';
 }else record.timerSet={id:newId(),order:1};
 $('practiceDate').value=record.date;
 for(const id of ['shortTime','middleTime','endTime','shortCount','longCount','midCount','tailCount'])$(id).value='';
 $('qMore').open=false;$('endTimeLabel').textContent=course+' 米';
 $('phaseSample').open=false;$('phaseOn').checked=three;
 $('phaseExample').replaceChildren();
 const mid=phases.middle(course);
 $('phaseLabel').textContent='有 '+mid+' 米讀數，使用三段比較';
 $('middleLabel').textContent=mid+' 米';
 $('midRange').textContent='10–'+mid+' 米';$('tailRange').textContent=mid+'–'+course+' 米';
 phaseView.render($('phaseExample'),{finish:course,times:[2.6,course===30?6.7:10.8],counts:[11,course===30?16:32],
  phaseClock:{meters:mid,at:course===30?4.6:6.6,steps:course===30?[8,8]:[16,16]}},false,{source:'模擬資料 · 不儲存'});
 clockPreview();
 if(!three)$('shortTime').focus();
}
$('phaseMode').onclick=()=>openClock(true);
$('qTimer').onclick=()=>openClock(false);
$('phaseVideo').onclick=()=>{
 if(changed&&!confirm('改用影片會清除這次尚未儲存的讀數。繼續嗎？'))return;
 $('phaseFile').click();
};
function clockRecord(){
 const value=id=>$(id).value===''?null:$(id).valueAsNumber;
 const a=value('shortTime'),b=value('endTime');
 if(!(a>0&&b>a&&b<=600))throw Error('請填同一趟累計秒數，終點讀數要大於 10 米。');
 const x={...record,times:[a,b],counts:[value('shortCount'),value('longCount')]};
 if(!$('practiceDate').value)throw Error('請填練習日期。');
 x.date=$('practiceDate').value;
 delete x.phaseClock;
 if($('phaseOn').checked){
  const at=value('middleTime'),steps=[value('midCount'),value('tailCount')];
  if(!(at>a&&at<b))throw Error(phases.middle(course)+' 米的累計秒數要介於 10 米與終點之間。沒有讀數請取消三段比較。');
  x.phaseClock={meters:phases.middle(course),at,steps};
  x.counts[1]=steps.includes(null)?null:steps[0]+steps[1];
 }
 return validate(x);
}
function readTimes(){try{record=clockRecord();return true}catch(e){msg.textContent=e.message;return false}}
function clockPreview(){
 const three=$('phaseOn').checked;
 for(const k of ['middleTimeLabel','midCountLabel','tailCountLabel'])$(k).hidden=!three;
 $('longLabel').hidden=three;
 for(const k of ['countInputs','clockInputs'])$(k).style.gridTemplateColumns='repeat('+(three?3:2)+',minmax(0,1fr))';
 const target=$('phasePreview');target.replaceChildren();
 $('qSplit').textContent=three?'填各條線的累計秒數。中間沒有實測線，請取消三段比較。':'填同一趟的兩個累計秒數，後段自動相減。';
 if(!$('shortTime').value||!$('endTime').value)return;
 try{
  const x=clockRecord();
  $('qSplit').textContent='10 米後用了 '+fmt(x.times[1]-x.times[0],3)+' 秒。';
  phaseView.render(target,x,false);
 }catch(e){$('qSplit').textContent=e.message}
}
$('qField').oninput=()=>{changed=true;msg.textContent='';clockPreview()};
$('pickVideo').onclick=()=>$('qFile').click();
$('openBatch').onclick=()=>$('multiFile').click();
$('multiFile').onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';
 if(files.length)await startBatch(files);
};
async function startBatch(files,existing){
 screen('batch');
 await batchUI.open(files,course,name.value.trim(),home,existing);
}
$('continueBatch').onclick=()=>startBatch([],true);
$('pastBatches').onclick=()=>startBatch([],'history');

$('phaseFile').onchange=$('qFile').onchange=async e=>{
 if(e.target.files.length>1){const files=Array.from(e.target.files);e.target.value='';await startBatch(files);return}
 const file=e.target.files[0];e.target.value='';if(!file)return;
 release();changed=false;fresh();film=file;record.review=empty();step=0;
 checkFirst=false;
 if(e.target.id==='phaseFile'){
  phaseGPU=bridge.localGPU()&&film.size<=320*1024*1024;
  startMarks();
 }else pick();
 $('qMark').disabled=true;
 video.src=URL.createObjectURL(file);video.load();
 const current=record;
 try{
  const id=await fingerprint(file);
  if(record!==current)return;
  record.film=id;clock();
 }catch{if(record===current){home();msg.textContent='讀不到影片，請先把原片存到裝置後再選一次。'}}
};
video.onerror=()=>{
 if(!film)return;
 changed=false;home();msg.textContent='這個瀏覽器無法播放原片。請試用 Safari，或選 H.264 的 MP4。';
};
video.onloadedmetadata=()=>{
 if(!video.videoWidth||!video.videoHeight){
  if(!film)return;
  changed=false;home();msg.textContent='只讀到片長，沒有影像。請用 Safari 或選擇 H.264 格式的 MP4。';return;
 }
 $('qSeek').max=video.duration;clock()
};
function clock(){
 if(!film)return;
 const t=video.currentTime;
 $('qSeek').value=t;$('qAt').textContent=fmt(t,3)+' 秒';
 $('qMark').disabled=!record.film||video.seeking||video.readyState<2||!Number.isFinite(video.duration);
 $('dot').hidden=!point||step!==0||page!=='mark';
 if(until!=null&&t>=until){until=null;video.pause()}
}
video.ontimeupdate=video.onseeked=video.onloadeddata=clock;
video.onplay=()=>{$('qPlay').textContent='暫停'};
video.onpause=()=>{$('qPlay').textContent='慢放'};
function seek(t){
 video.pause();until=null;if(!Number.isFinite(video.duration))return;
 video.currentTime=Math.min(video.duration,Math.max(0,t));clock();
}
$('qSeek').oninput=e=>seek(+e.target.value);
$('qPrev').onclick=()=>seek(video.currentTime-1/30);
$('qNext').onclick=()=>seek(video.currentTime+1/30);
async function play(){
 video.playbackRate=.5;
 try{await video.play()}catch{msg.textContent='請稍等影片載入，再按一次慢放。'}
}
$('qPlay').onclick=()=>video.paused?play():video.pause();
video.onclick=e=>{
 const playing=!video.paused;
 video.pause();until=null;
 if(playing||step||!['mark','pick'].includes(page))return;
 if($('qMark').disabled){msg.textContent='正在載入畫面，請稍後再點。';return}
 const b=video.getBoundingClientRect();
 point={x:(e.clientX-b.x)/b.width,y:(e.clientY-b.y)/b.height,t:video.currentTime};
 $('dot').style.left=point.x*100+'%';$('dot').style.top=point.y*100+'%';
 if(page==='pick'){startQuick();return}
 $('qHelp').textContent='已點選車手。請在這一格標起點，或移動後重新點選。';clock();
};
function pick(){
 inspection=null;trimmed=false;ticket=null;$('qCapture').replaceChildren();
 automatic=true;step=0;point=null;run=null;hints=null;cache=null;
 record.review=empty();video.pause();until=null;screen('pick');clock();
 $('qPrompt').textContent='點一下孩子的胸口';
 $('qHelp').textContent='拖到起跑前，點車手就開始分析接下來最多 '+(course===30?12:16)+' 秒。';
 $('qMark').textContent='畫面只有一人，直接分析';
 $('qBack').textContent='回首頁';
 if(checkFirst){
  $('qHelp').textContent='拖到起點，點車手胸口就檢查接下來最多 '+(course===30?12:16)+' 秒。原片僅交給這台電腦（上限 320 MB），檢查後再決定是否計步。';
  $('qMark').textContent='只有一位車手，直接檢查';
 }
}
function inspectClip(){
 screen('busy');$('qPrompt').textContent='正在檢查拍攝品質';
 $('qHelp').textContent='先檢查車手大小、鞋部細節和遮擋，還沒開始計步。';
 $('qBar').value=0;$('qBusy').textContent='準備原片…';
 const job=new AbortController();task=job;
 bridge.compute(film,{idFilm:record.film,point,start:scanStart},scanEnd,job.signal,(n,t)=>{
  if(task===job){$('qBar').value=n;$('qBusy').textContent=t}
 },'check').then(({summary:x,ticket:key})=>{
  if(task!==job)return;
  inspection=x;ticket=key;screen('inspect');
  $('qPrompt').textContent='拍攝品質檢查';$('qHelp').textContent='先回看建議區間或問題畫面。沒有儲存成績。';
  const panel=$('qCapture');panel.replaceChildren();
  footage.render(panel,x,(l,h)=>{seek(l);until=h;play();video.scrollIntoView({block:'nearest'})});
  function begin(best){
   video.pause();until=null;
   trimmed=best;
   scanStart=best?x.best[0]:x.start;scanEnd=best?x.best[1]:x.end;
   record.review=empty();cache=null;run=null;hints=null;automatic=true;
   seek(scanStart);changed=true;runAnalysis();
  }
  const canTrim=x.best&&x.best[1]-x.best[0]>=.79999&&(x.best[0]-scanStart>.05||scanEnd-x.best[1]>.05);
  if(canTrim)btn('qCapture','只分析建議段的連蹬',()=>begin(true),'action').id='qBestRun';
  btn('qCapture','照原區間計步',()=>begin(false),canTrim?'quiet':'action').id='qWholeRun';
  btn('qCapture','重選起點與車手',()=>{seek(x.start);pick()},'quiet').id='qRecheck';
  const retention=document.createElement('small');
  retention.textContent='重用這次追蹤，不必再次傳片。本機只在記憶體暫留最近一份姿勢和訊號，最多 10 分鐘。';
  panel.append(retention);
  task=null;
 }).catch(e=>{
  if(task!==job)return;
  task=null;pick();msg.textContent=e.message;
  btn('qMsg','略過預檢，回到單片快看',()=>{checkFirst=false;pick()},'quiet');
 });
}
function startQuick(){
 video.pause();
 if(video.duration-video.currentTime<.8){msg.textContent='這裡已接近片尾，請往前找起跑畫面。';return}
 scanStart=video.currentTime;scanEnd=Math.min(video.duration,scanStart+(course===30?12:16));
 if(checkFirst){inspectClip();return}
 changed=true;runAnalysis();
}
function startMarks(){
 video.pause();until=null;automatic=false;step=0;
 if(cache)seek(scanStart);
 point=null;record.review={...empty(),...cache};
 screen('mark');updateGate();
}
$('manualGates').onclick=$('addGates').onclick=startMarks;
$('retryRun').onclick=()=>{seek(scanStart);pick()};
$('replayRun').onclick=()=>{
 if(!run)return;
 if(!video.paused){video.pause();until=null;return}
 video.className='summary';seek(Math.max(scanStart,run.from-.16));until=Math.min(scanEnd,run.to+.16);
 play();video.scrollIntoView({block:'nearest'});
};
$('acceptLines').onclick=()=>{
 if(!hints||!cache)return;
 record.review.gates=hints.map(p=>p.t);automatic=false;changed=true;reviewResult();
};
function updateGate(){
 const labels=['起點','10 米',course+' 米'];
 $('qSteps').replaceChildren();
 labels.forEach((text,i)=>{
  const el=document.createElement('span');el.textContent=(i<step?'✓ ':'')+text;
  if(i<=step)el.className='on';$('qSteps').append(el);
 });
 $('qPrompt').textContent=['停在前輪通過起點的畫面','停在前輪通過 10 米線的畫面','停在前輪通過終點的畫面'][step];
 $('qHelp').textContent=step?'拖曳時間軸或按慢放，用同一個輪子對線。':'拖曳時間軸找起點。若有多人，請在這一格點一下孩子的胸口。';
 $('qMark').textContent=['這裡是起點','這裡是 10 米','這裡是終點，開始計步'][step];
 $('qMid').hidden=step!==2;
 if(step===2){
  const m=record.review.phaseGate,mid=phases.middle(course);
  $('qMid').textContent=m?'已標 '+mid+' 米 '+fmt(m.at,3)+' 秒 · 按此移除':'選填 · 目前是 '+mid+' 米過線';
  $('qPrompt').textContent=m?'接著標終點':'有 '+mid+' 米線可先標，再標終點';
  $('qHelp').textContent='只標實際量過的線，沿用同一輪胎。沒有中間線就直接標終點。';
  if(phaseGPU)$('qHelp').textContent+=' 按下終點後，原片將交給這台電腦的 GPU 計步。';
 }
 $('qBack').textContent=step?'重標'+labels[step-1]:'回首頁';
 msg.textContent='';clock();
}
$('qMid').onclick=()=>{
 if(page!=='mark'||step!==2||$('qMark').disabled)return;
 video.pause();const q=record.review,t=video.currentTime;
 if(q.phaseGate)delete q.phaseGate;
 else{
  if(t<=q.gates[1]+.1||t>=video.duration-.1){msg.textContent='請移到 10 米之後的中間線，並預留終點畫面。';return}
  q.phaseGate={meters:phases.middle(course),at:t};
 }
 q.checked=false;changed=true;updateGate();
};
$('qBack').onclick=()=>{
 if(!step)return home();
 delete record.review.phaseGate;
 step--;seek(record.review.gates[step]);record.review.gates[step]=null;
 if(!step)point=null;updateGate();
};
$('qMark').onclick=()=>{
 if(page==='pick'){startQuick();return}
 video.pause();const t=video.currentTime,gates=record.review.gates;
 if(step===2&&record.review.phaseGate&&t<=record.review.phaseGate.at+.1){msg.textContent='終點必須晚於中間線。';return}
 if(step&&t<=gates[step-1]+.1){msg.textContent='請先往後移動影片，找到下一條線。';return}
 if(!step&&point&&Math.abs(point.t-t)>.04){point=null;clock();msg.textContent='畫面已移動，請再點一次孩子的胸口。單人影片可以直接標起點。';return}
 if(step!==2&&video.duration-t<.2){msg.textContent='後面沒有足夠畫面，請往前找過線位置。';return}
 changed=true;gates[step]=t;
 if(step<2){step++;updateGate();return}
 if(cache&&!point&&gates[0]>=scanStart&&gates[2]<=scanEnd){
  reviewResult();return;
 }
 record.review={...empty(),gates,...(record.review.phaseGate?{phaseGate:record.review.phaseGate}:{})};
 runAnalysis();
};
function showMarkAgain(){
 stopAnalysis();
 if(automatic){pick();return}
 screen('mark');step=2;seek(record.review.gates[2]);record.review.gates[2]=null;updateGate();
}
$('qCancel').onclick=showMarkAgain;
async function runAnalysis(){
 screen('busy');$('qPrompt').textContent='正在數步';$('qHelp').textContent='請保持頁面開啟，第一次會載入姿勢模型。';
 $('qBar').value=0;$('qBusy').textContent='準備影片…';
 const job=new AbortController();task=job;
 let warning='';
 try{
  const g=record.review.gates;
  const start=automatic?scanStart:point?g[0]:Math.max(0,g[0]-.28);
  const end=automatic?scanEnd:Math.min(video.duration,g[2]+.28);
  if(automatic&&ticket)$('qHelp').textContent='正在用同一次電腦追蹤計步。';
  const progress=(pct,label)=>{
   if(task===job){$('qBar').value=pct;$('qBusy').textContent=label}
  };
  let result;
  if(automatic&&ticket)result=await bridge.countChecked(ticket,trimmed,record.film,scanEnd,job.signal);
  else if(phaseGPU&&!automatic&&end-start<=20){
   $('qHelp').textContent='正在這台電腦上檢查影像與計步。';
   const gpu=await bridge.compute(film,{idFilm:record.film,start,point},end,job.signal,progress);
   result={data:bridge.asReview(gpu)};
  }else result=await analyseFilm({film,start,end,point,automatic,signal:job.signal,progress});
  if(task!==job)return;
  if(result.data){
   validate({...record,review:{...record.review,...result.data}});
   Object.assign(record.review,result.data);
   if(automatic){cache=result.data;run=result.run;hints=trimmed?null:result.hints}
  }else warning='沒有辨識到連續步伐，先看過線秒數。可重新選擇清楚的短片，或手動補步。';
 }catch(e){
  if(automatic&&ticket&&task===job){
   task=null;changed=false;screen('inspect');$('qPrompt').textContent='拍攝品質檢查';$('qHelp').textContent=e.message;return;
  }
  warning=(phaseGPU?e.message+' ':'')+'這次無法完成計步，已保留過線秒數。可以重新試一次或手動補步。';
 }
 if(task!==job)return;
 task=null;
 if(automatic){instantResult(warning);return}
 reviewResult(warning);
}
function reviewResult(warning=''){
 video.pause();until=null;screen('review');
 $('qPrompt').textContent='核對這一趟';$('qHelp').textContent='按下方的「慢放」看各段，點影片可暫停。';
 $('qVerified').checked=false;showResults(warning);
}
function instantResult(warning){
 screen('instant');
 if(!run)hints=null;
 $('qPrompt').textContent=run?'連續蹬地的步頻':'這段還看不清楚';
 $('qHelp').textContent='分析 '+fmt(scanStart,1)+' 至 '+fmt(scanEnd,1)+' 秒。'+(trimmed?'只分析建議段的連蹬，請確認車手。未推算全程成績。':point?'已從點選位置追蹤。':'單人模式。');
 $('qFinish').hidden=!run;
 $('qSave').textContent='儲存步頻估計';
 $('replayRun').hidden=!run;
 $('footReview').open=false;$('footReview').hidden=!cache?.rear||!run;
 $('trackLoss').hidden=true;
 $('autoLines').hidden=!hints;
 const box=$('cadenceCard');box.replaceChildren();
 $('qPosture').replaceChildren();
 if(inspection){
  footage.render($('qPosture'),inspection,t=>{seek(t);video.scrollIntoView({block:'nearest'})},true);
  btn('qPosture','回預檢切換分析區間',()=>{
   video.pause();until=null;changed=false;screen('inspect');
   $('qPrompt').textContent='拍攝品質檢查';$('qHelp').textContent='可切換區間重新計步，已儲存的紀錄不會被改寫。';
  },'quiet').id='qRanges';
 }
 poseView.render($('qPosture'),record.review,record.finish,t=>{seek(t);video.scrollIntoView({block:'nearest'})},'open');
 if(run)phaseView.rhythm($('qPosture'),record.review,(a,b)=>{seek(a);until=b;play();video.scrollIntoView({block:'nearest'})});
 if(!run){
  box.textContent=warning.includes('無法完成')?'分析中斷了。請換一段較短的影片或重選車手。':'需要至少四步清楚的交替蹬地。請選腳部清楚的片段，或手動標線。';
  changed=false;return;
 }
 seek(run.from);
 footIndex=record.review.events.findIndex(e=>e.t===run.from);
 if(cache.rear){
  const pending=record.review.events.findIndex(e=>e.sidePending);
  if(pending>=0)footIndex=pending;
  $('footReview').querySelector('summary').textContent=pending<0?'核對左右腳':'核對左右腳 · '+cache.contactStats.pending+' 步待確認';
 }
 const {start,fps,bits}=cache.samples;
 const lost=[...bits.matchAll(/0+/g)].find(m=>m[0].length>=fps*.3);
 if(lost){
  const a=start+lost.index/fps,b=start+(lost.index+lost[0].length)/fps;
  $('trackLoss').hidden=false;
  $('trackLoss').textContent=fmt(a)+' 至 '+fmt(b)+' 秒未追到車手。這段無法判定步數。';
 }
 const card=document.createElement('div');card.className='result';
 card.innerHTML='<small>最長連蹬 · AI 估計</small><b>'+fmt(run.rate)+' 步／秒</b><p>'+fmt(run.from,2)+' 至 '+fmt(run.to,2)+' 秒，共 '+run.count+' 步</p>';
 box.append(card);
 precision.render(box,record.review,record.finish,null,run);
 if(run.early!=null){
  const tiles=document.createElement('div');tiles.className='tiles';
  for(const [label,value] of [['連蹬前半',run.early],['連蹬後半',run.late]]){
   const tile=document.createElement('div');tile.className='tile';
   tile.innerHTML='<small>'+label+'</small><b>'+fmt(value)+' 步／秒</b>';tiles.append(tile);
  }
  box.append(tiles);
 }
 const help=document.createElement('small');
 help.textContent=(cache.rear?'背拍腳別由回腿方向估計。':cache.doublePeriod?'鞋部交替節奏估計。':'')+'請慢放核對選手與步數。'+(hints?'過線位置仍待核對。':'未確認三條線，暫不估算步幅和速度。');
 box.append(help);
 if(record.review.presentation)help.append(document.createTextNode(' '+measure.text(record.review)));
 if(!hints)return;
 const seen=new Set();$('gatePreviews').replaceChildren();$('acceptLines').disabled=true;
 hints.forEach(({t},i)=>{
  const b=btn('gatePreviews',[0,10,course][i]+' 米 · '+fmt(t)+' 秒',()=>{
   video.className='focused';seek(t);
   video.scrollIntoView({block:'nearest'});
   const viewed=()=>{
    if(page!=='instant'||Math.abs(video.currentTime-t)>.01)return;
    seen.add(i);b.classList.add('on');$('acceptLines').disabled=seen.size!==3;
   };
   if(video.seeking)video.addEventListener('seeked',viewed,{once:true});else viewed();
  });
 });
}
function focusFoot(delta=0){
 if(page!=='instant'||!cache?.rear||!record.review.events.length)return;
 const es=record.review.events;
 footIndex=Math.max(0,Math.min(es.length-1,footIndex+delta));
 const e=es[footIndex];
 seek(e.t);
 $('sideNote').textContent='第 '+(footIndex+1)+' ／ '+es.length+' 步 · '+fmt(e.t,3)+' 秒 · 估計'+(e.foot==='L'?'左':'右')+'腳'+(e.sidePending?'，畫面證據不足，請確認。':'。');
 $('earlierStep').disabled=footIndex===0;
 $('laterStep').disabled=footIndex===es.length-1;
 $('swapFeet').textContent=record.review.swapped?'還原整趟腳別':'整趟左右互換';
}
$('footReview').ontoggle=()=>{if($('footReview').open)focusFoot()};
$('earlierStep').onclick=()=>focusFoot(-1);
$('laterStep').onclick=()=>focusFoot(1);
$('watchStep').onclick=()=>{
 const t=record.review.events[footIndex].t;
 seek(Math.max(scanStart,t-.18));until=Math.min(scanEnd,t+.18);
 video.playbackRate=.25;video.play().catch(()=>msg.textContent='請等影片載入後再試。');
 video.scrollIntoView({block:'nearest'});
};
$('swapFeet').onclick=()=>{
 swapAutoFeet(record.review);cache.events=record.review.events;cache.swapped=record.review.swapped;
 $('qPosture').replaceChildren();
 poseView.render($('qPosture'),record.review,record.finish,t=>{seek(t);video.scrollIntoView({block:'nearest'})},'open');
 changed=true;$('qFinish').hidden=false;$('qPrompt').textContent='連續蹬地的步頻';
 $('qReturn').textContent='回首頁';focusFoot();
};
function playPart(j){
 const gates=record.review.gates;
 seek(gates[j]);until=gates[j+1];play();video.scrollIntoView({block:'nearest'});
}
function showResults(warning=''){
 const q=record.review,review=page==='review';
 const results=segments(record,!!q),time=q?q.gates[2]-q.gates[0]:record.times[1];
 const holder=$('qStats');holder.replaceChildren();
 $('qSummary').textContent=review?'':record.rider+' · 已存到本機';
 const line=document.createElement('div');line.className='result';
 line.innerHTML='<small>'+record.finish+' 米 · '+(q?'影片計時':'計時器')+'</small><b>'+fmt(time,3)+' 秒</b>'+(q&&!q.checked&&!phases.timed(record)?'　待核對':'　'+fmt(3.6*record.finish/time,1)+' km/h');
 holder.append(line);
 const tiles=document.createElement('div');tiles.className='tiles';
 if(!q&&!record.phaseClock)holder.append(tiles);
 results.forEach((s,i)=>{
  const el=document.createElement('div');el.className='tile';
  el.innerHTML='<strong>'+(i?'後 '+(record.finish-10):'前 10')+' 米</strong><b>'+fmt(s.seconds,3)+' 秒</b>'+fmt(s.speed,1)+' km/h';
  if(s.n!=null)el.innerHTML+='<small>'+(q&&!q.checked?'AI 候選 ':'')+s.n+' 步</small>';
  if(s.length!=null)el.innerHTML+='<strong>'+fmt(s.rate)+' 步／秒<br>'+fmt(s.length)+' 米／步</strong>';
  if(review){const b=document.createElement('button');b.textContent='慢放'+(i?'後段':'前段');b.onclick=()=>playPart(i);el.append(b)}
  tiles.append(el);
 });
 if(!q&&!record.phaseClock&&results.some(s=>s.length!=null)){
  const info=document.createElement('small');info.textContent='每步距離是分段平均，含滑行。';holder.append(info);
 }
 $('qEdit').hidden=!q;
 if(q||record.phaseClock)phaseView.render(holder,record,!!q,{
  seek:review?(a,b)=>{seek(a);until=b;play();video.scrollIntoView({block:'nearest'})}:null,
  confirmTime:review?yes=>{
   if(yes&&!confirm('已核對同一位車手、各條實測距離和同一輪子的過線時間嗎？這次只比較均速。'))return;
   if(yes)q.phaseTiming=phases.stamp(record);else delete q.phaseTiming;
   changed=true;showResults(warning)
  }:null
 });
 if(q)poseView.render(holder,q,record.finish,review?t=>{seek(t);video.scrollIntoView({block:'nearest'})}:null);
 if(q)precision.render(holder,q,record.finish,review?t=>seek(t):null,cadenceWindow(q));
 if(!review){
  if(record.timerSet&&!q){
   $('qReturn').textContent='結束這組，回首頁';
   const prev=record;
   btn('qStats','同組再記一趟 · 第 '+(prev.timerSet.order+1)+' 趟',()=>openClock(!!prev.phaseClock,prev),'action').id='qContinueSet';
  }
  btn('qStats','查看個人成長',()=>window.showGrowth(record.rider,record.finish),'action').id='qGrowth';
 }
 if(!review)return;
 const count=inspect(q).length,ok=results.every(x=>x.n>0);
 $('qVerified').closest('label').hidden=!ok;
 $('qWarnings').textContent=warning||(!ok?'至少一段未抓到步伐。可以先存秒數，或按下方修正。':
  count?'有 '+count+' 處需要留意，可能是滑行、漏步或過線附近的步伐。請先慢放確認。':'請先核對步數，確認後顯示步頻和每步距離。');
 $('qWarnings').hidden=q.checked;
 if((q.doublePeriod||q.rear)&&!q.checked)$('qWarnings').textContent='以鞋部交替估計，候選時刻可能與接地不同。請慢放核對過線附近的步數與左右腳。'+$('qWarnings').textContent;
 $('qSave').textContent=q.checked?'儲存這一趟':'先存秒數，稍後核對';
}
$('qVerified').onchange=()=>{
 const warnings=inspect(record.review).filter(x=>!x.done);
 if($('qVerified').checked&&!bridge.confirmReview(record.review,warnings.length?'有 '+warnings.length+' 個需回看的時刻。已核對過線、漏步和腳別嗎？':'')){
  $('qVerified').checked=false;return;
 }
 delete record.review.phaseTiming;record.review.checked=$('qVerified').checked;showResults();
};
$('qSave').onclick=()=>{
 if(page==='timer'&&!readTimes())return;
 record.rider=name.value.trim();
 if(!record.rider){msg.textContent='請填一個代號，方便以後找紀錄。';name.focus();return}
 if(page==='timer'&&record.timerSet?.order>1){
  const set=record.timerSet;
  let previous;
  try{previous=list().find(x=>x.timerSet?.id===set.id&&x.timerSet.order===set.order-1)}
  catch{msg.textContent='無法讀取上一趟，請先匯出並檢查瀏覽器紀錄。';return}
  if(!previous||previous.rider.trim()!==record.rider||previous.date!==record.date||previous.finish!==record.finish){
   if(!confirm('車手、日期或距離與前一趟不同。要另開新組嗎？'))return;
   record.timerSet={id:newId(),order:1};
  }
 }
 try{persist(record)}catch(e){msg.textContent=e.name==='QuotaExceededError'?'空間不足，請先備份訓練資料。':e.message;return}
 trainingHome.saved(record);
 video.pause();changed=false;
 if(page==='instant'){
  $('qFinish').hidden=true;$('qPrompt').textContent='已存到本機';$('qReturn').textContent='再記一趟';return;
 }
 screen('saved');showResults();
};
function demoPose(side){
 $('sideSample').setAttribute('aria-pressed',String(side));
 $('rearSample').setAttribute('aria-pressed',String(!side));
 $('exampleBody').replaceChildren();
 poseView.render($('exampleBody'),poseView.demo(side),30,null,'open');
}
$('poseExample').ontoggle=()=>{if($('poseExample').open&&!$('exampleBody').children.length)demoPose(true)};
$('sideSample').onclick=()=>demoPose(true);
$('rearSample').onclick=()=>demoPose(false);
name.onfocus=()=>name.select();
trainingHome.init({distance,open:openAdvanced});
recent();screen('home');
 window.addEventListener('bike-import',recent);
})();
