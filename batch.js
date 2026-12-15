'use strict';
const batchUI=(()=>{
 const root=$('batch'),draftKey='BikeLabDuo.draft.v05',files=new Map();
 let job=null,leaveHome=null,controller=null,working=false,busy=false,url='',session=0,viewCleanup=null;
 const format=(v,d=2)=>v==null?'—':fmt(v,d);
 function el(tag,text,cls){
  const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;
 }
 function action(text,fn,cls='quiet',id){
  const b=el('button',text,cls);if(id)b.id=id;
  b.onclick=async()=>{try{await fn()}catch(e){fail(e.message)}};
  return b;
 }
 function fail(s){$('bMessage').textContent=s;$('bMessage').scrollIntoView({block:'nearest'})}
 function cleanup(){
  if(viewCleanup)viewCleanup();
  viewCleanup=null;
  for(const v of root.querySelectorAll('video')){v.pause();v.removeAttribute('src');v.load()}
  if(url)URL.revokeObjectURL(url);url='';
 }
 function draw(markup){
  cleanup();root.innerHTML='<div id="bMessage" role="alert" class="status"></div>'+markup;
  window.scrollTo(0,0);
 }
 function historyGroups(){
  const groups=new Map(),seen=new Set();
  for(const r of list()){
   if(!r.sessionId||seen.has(r.runId)||r.example)continue;
   try{validate(r)}catch{continue}
   seen.add(r.runId);
   if(!groups.has(r.sessionId))groups.set(r.sessionId,[]);
   groups.get(r.sessionId).push(r);
  }
  return [...groups.values()].map(xs=>xs.sort((a,b)=>a.sessionOrder-b.sessionOrder));
 }
 function links(){
  try{
   $('continueBatch').hidden=!localStorage.getItem(draftKey);
   $('pastBatches').hidden=historyGroups().length===0;
  }catch{}
 }
 function checkpoint(){
  if(!job)return;
  try{localStorage.setItem(draftKey,JSON.stringify(job))}
  catch{notify('空間不足，暫時只能在這頁保留進度。請先匯出報告。')}
 }
 function exit(){
  if(busy)return;
  session++;controller?.abort();controller=null;working=false;cleanup();
  checkpoint();job=null;files.clear();root.hidden=true;$('advanced').hidden=false;
  root.replaceChildren();links();leaveHome();
 }
 $('qHome').addEventListener('click',e=>{
  if(!root.hidden){e.stopImmediatePropagation();exit()}
 },true);
 window.addEventListener('pagehide',()=>{if(!root.hidden&&job)checkpoint()});
 async function open(selected,course,rider,back,mode){
  session++;leaveHome=back;root.hidden=false;files.clear();$('advanced').hidden=true;job=null;
  draw('<h1>準備練習影片</h1>');
  try{
   if(mode==='history'){past();return}
   let saved=null;
   try{saved=JSON.parse(localStorage.getItem(draftKey)||'null')}catch{}
   if(mode===true&&saved){job=saved;overview();return}
   if(saved&&!confirm('已有未存的整批進度。要捨棄這份草稿並換一批嗎？取消可回到原進度。')){
    job=saved;overview();return;
   }
   job={id:newId(),rider:rider||'車手 A',date:day(),finish:course,items:[],started:false};
   await attach(selected,false);
  }catch(e){fail(e.message);root.append(action('回首頁',exit))}
 }
 async function attach(selected,restore){
  if(!selected.length)return;
  busy=true;draw('<h1>核對原片</h1><p class="note" id="attachInfo"></p>');
  let skips=0,failed=0,added=0;
  try{
   for(const file of selected){
    $('attachInfo').textContent=file.name;
    let hash;
    try{hash=await fingerprint(file)}catch{failed++;continue}
    const existing=job.items.find(x=>x.idFilm===hash);
    if(existing){
     if(files.has(hash)){skips++;continue}
     files.set(hash,file);added++;continue;
    }
    if(restore){skips++;continue}
    const clip={id:newId(),idFilm:hash,order:job.items.length+1,label:file.name,start:0,point:null,status:'waiting'};
    files.set(hash,file);job.items.push(clip);added++;
   }
  }finally{busy=false}
  checkpoint();overview();
  if(skips||failed)fail('已連結 '+added+' 支，略過重複或不屬於這批的影片 '+skips+' 支，無法讀取 '+failed+' 支。');
 }
 function picker(text,restore){
  const label=el('label',text,'btn upload'),input=el('input');
  input.type='file';input.multiple=true;input.accept='video/*';input.className='file';input.id=restore?'bRestore':'bMore';
  input.onchange=async()=>{const a=[...input.files];input.value='';try{await attach(a,restore)}catch(e){fail(e.message)}};
  label.append(input);return label;
 }
 function info(){
  return job.rider+' · '+job.finish+' 米 · '+job.date;
 }
 function completed(){return job.items.filter(c=>c.status==='done')}
 function overview(){
  const done=completed(),left=job.items.filter(c=>c.status==='waiting'),missing=job.items.filter(c=>!files.has(c.idFilm));
  draw('<div class="inline"><h1>今天的練習</h1><button class="link" id="bHome">回首頁</button></div><div id="bInfo"></div><div id="bList" class="panel"></div><div id="bActions"></div>');
  $('bHome').onclick=exit;
  const top=$('bInfo'),actions=$('bActions');
  if(!job.started){
   top.innerHTML='<div class="panel"><div class="two"><label>車手代號<input id="bRider" maxlength="48" list="riders"></label><label>全程<select id="bFinish"><option value="30">30 米</option><option value="50">50 米</option></select></label></div><label>練習日期<input type="date" id="bDate"></label></div><p class="note">每支放一趟。預設單人，從片頭最多分析 20 秒。若有多人或起跑較晚，請點「選車手」設定起點。</p>';
   for(const [id,k] of [['bRider','rider'],['bFinish','finish'],['bDate','date']]){
    $(id).value=job[k];$(id).oninput=()=>{job[k]=k==='finish'?+$(id).value:$(id).value;checkpoint()}
   }
  }else top.append(el('p',info(),'note'));
  if(left.length)bridge.chooser(top);
  if(missing.length){
   top.append(el('p','進度已保留。重選原片即可繼續分析或看畫面，已完成的影片不用重跑。','status'),picker('重新連結原片',true));
  }
  const listBox=$('bList');
  listBox.append(el('h2',job.started?'已分析 '+done.length+' ／ '+job.items.length+' 支':'已選 '+job.items.length+' 支影片'));
  for(const c of job.items){
   const row=el('div',null,'clipRow'),desc=el('div');
   const available=files.has(c.idFilm);
   desc.append(el('strong','第 '+c.order+' 趟'),el('small',c.label,'clipName'));
   const status=c.status==='done'?reviewLabel(c):c.status==='error'?c.error:(c.point?'已點選車手':'單人')+' · '+fmt(c.start,1)+' 秒起';
   desc.append(el('small',status,c.status==='error'?'bad':''));
   row.append(desc);
   const opts=el('div',null,'clipOpts');
   if(available)opts.append(action(c.status==='done'?'核對':c.status==='error'?'重試':'選車手',()=>editClip(c,c.status!=='done'),'outline'));
   if(!job.started)opts.append(action('移除',()=>{
    files.delete(c.idFilm);job.items=job.items.filter(x=>x!==c);job.items.forEach((x,i)=>x.order=i+1);
    checkpoint();overview();
   },'link'));
   if(!available)opts.append(el('small','未連結'));
   row.append(opts);listBox.append(row);
  }
  if(!job.started)listBox.append(picker('再加影片',false));
  const ready=left.filter(c=>files.has(c.idFilm));
  if(ready.length)actions.append(action((job.started?'繼續分析 ':'開始分析 ')+ready.length+' 支影片',runQueue,'action','bRun'));
  if(done.length)actions.append(action('看整批報告',()=>report(done.map(c=>c.record)),ready.length?'quiet':'action','bReport'));
  if(job.started&&left.length===0&&done.length<job.items.length)
   actions.append(el('small','無法解碼的影片可換成 H.264 MP4，另開一批分析。'));
  actions.append(action('捨棄草稿',()=>{if(confirm('刪除這一批尚未儲存的分析進度？原片和歷史紀錄會保留。')){
   localStorage.removeItem(draftKey);job=null;exit()
  }},'link'));
 }
 function reviewLabel(c){
  if(c.record.review.recheck?.status==='changed')return '網頁重跑有差異，請核對';
  if(c.record.review.checked)return '已核對分段';
  const run=cadenceWindow(c.record.review);
  return (run?fmt(run.rate)+' 步／秒':'步頻待查')+' · '+(c.record.times[1]?'計時器已核對':c.reads.length?'讀到 '+c.reads.length+' 組候選':'過線待核對');
 }
 function media(file,signal){
  return new Promise((resolve,reject)=>{
   const v=document.createElement('video'),u=URL.createObjectURL(file);v.muted=true;v.playsInline=true;
   const timeout=setTimeout(()=>finish('讀取原片逾時'),20000);
   function finish(error){
    clearTimeout(timeout);v.onloadedmetadata=v.onerror=null;
    const duration=v.duration;
    v.removeAttribute('src');v.load();URL.revokeObjectURL(u);
    error?reject(Error(error)):resolve(duration);
   }
   v.onerror=()=>finish('無法解碼，請改用 H.264 MP4');
   v.onloadedmetadata=()=>finish(v.videoWidth&&v.videoHeight&&Number.isFinite(v.duration)?null:'沒有可讀影像，請用 H.264 MP4');
   signal.addEventListener('abort',()=>finish('已暫停'),{once:true});
   v.src=u;v.preload='metadata';v.load();
  });
 }
 async function runQueue(){
  if(working)return;
  job.rider=job.rider.trim();
  if(!job.rider||!job.date)return fail('請填車手代號及練習日期。');
  const compute=$('compute').value;
  const repeatWeb=compute!=='fast'&&$('repeatWeb').checked;
  job.started=true;checkpoint();working=true;
  const sid=session;
  draw('<p class="smallTitle" id="bTitle"></p><h1 id="bNow"></h1><div class="panel"><strong id="bClip"></strong><progress id="clipProgress" max="100" value="0"></progress><p class="note" id="clipStatus" role="status"></p><hr><div id="bDone"></div></div><button class="quiet" id="bPause">暫停並保留進度</button><p class="note">分析期間請保持頁面開啟。暫停時會保留已完成的趟次。</p>');
  $('bPause').onclick=()=>controller?.abort();
  $('bTitle').textContent=info();
  for(const c of job.items){
   const film=files.get(c.idFilm);
   if(c.status!=='waiting'||!film)continue;
   controller=new AbortController();const {signal}=controller;
   $('bNow').textContent='正在分析第 '+c.order+' 趟';
   $('bClip').textContent=c.label;$('clipProgress').value=0;
   $('clipStatus').textContent='準備模型…';
   $('bDone').textContent='已完成 '+completed().length+' ／ '+job.items.length;
   try{
    const duration=await media(film,signal);
    if(signal.aborted)break;
    const end=Math.min(duration,c.start+20);
    if(end-c.start<.8)throw Error('片段太短，請重新選起點');
    const pass=(wider,replay=false)=>analyseFilm({film,start:c.start,end,point:c.point,timers:!wider,wider,signal,progress:(n,text)=>{
     if(!signal.aborted&&sid===session){$('clipProgress').value=n;$('clipStatus').textContent=(replay?'獨立重跑 · ':wider?'重新追蹤車手 · ':'')+text}
    }});
    let gpu=null,gpuWarning=null;
    if(compute!=='browser'){
     try{
      gpu=await bridge.compute(film,c,end,signal,(n,text)=>{
       if(!signal.aborted&&sid===session){$('clipProgress').value=n;$('clipStatus').textContent=text}
      });
     }catch(err){
      if(signal.aborted||compute==='fast')throw err;
      gpuWarning='這次僅網頁版。GPU 未完成，'+err.message;
     }
    }
    if(signal.aborted||sid!==session)break;
    let scan={reads:[]},usedWide=false,recheck=null;
    try{
    if(compute!=='fast'){
    scan=await pass(false);
    if(!signal.aborted&&c.point&&(!scan.run||scan.run.count<6)){
     // A second crop is a separate pass. Never splice two tracks or lose the LED evidence.
     try{
      const retry=await pass(true);
      if((retry.run?.count||0)>(scan.run?.count||0)){
       scan={...retry,reads:scan.reads,failed:scan.failed};
       usedWide=true;
       scan.data.coverage+=' 已用較大的初始範圍重試，請確認車手。';
      }
     }catch{ /* retain the original and offer manual review */ }
    }
    }
    }catch(err){
     if(!gpu||signal.aborted)throw err;
     gpuWarning='網頁分析未完成，僅使用 GPU。'+(gpu.partial?'追蹤提前中止。':'');
    }
    if(signal.aborted||sid!==session)break;
    if(repeatWeb&&scan.data){
     try{
      const repeated=await pass(usedWide,true);
      recheck=measure.repeat(scan.data,repeated.data);
     }catch{recheck={status:'error'}}
     if(signal.aborted||sid!==session)break;
    }
    if(gpu)scan=bridge.combine(scan,gpu);
    if(recheck)scan.data={...scan.data,recheck};
    if(gpuWarning)scan.data={...scan.data,gpuWarning};
    Object.assign(c,training.analyseResult(job,c,scan,end));
   }catch(err){
    if(signal.aborted||sid!==session)break;
    c.status='error';c.error=err.message==='timeout'?'分析逾時，請改短片':err.message||'無法分析';
   }
   checkpoint();
  }
  if(sid!==session)return;
  working=false;controller=null;checkpoint();overview();
 }
 function past(){
  draw('<h1>已存的整批報告</h1>');
  for(const records of historyGroups()){
   const r=records[0];
   root.append(action(r.date+' · '+r.rider+' · '+r.finish+' 米 · '+records.length+' 趟',()=>report(records),'quiet'));
  }
  root.append(action('回首頁',exit,'link'));
 }
 function report(records,basis=records.some(r=>r.times[1])?'timer':'video'){
  const {rows,best,ranked}=training.report(records,basis);
  draw('<div class="inline"><h1>整批報告</h1><button id="bBack" class="link">返回</button></div><p class="note" id="reportInfo"></p><div class="switch"><button id="byTimer">計時器</button><button id="byVideo">影片過線</button></div><div id="fastest"></div><div id="reportRows"></div><div id="reportActions"></div>');
  $('bBack').onclick=job?overview:past;
  const first=records[0];
  $('reportInfo').textContent=first.rider+' · '+first.finish+' 米 · '+first.date;
  for(const [id,key] of [['byTimer','timer'],['byVideo','video']]){
   $(id).setAttribute('aria-pressed',String(basis===key));$(id).onclick=()=>report(records,key);
  }
  const summary=$('fastest');
  const sessionBox=el('div');summary.after(sessionBox);
  personalView.render(sessionBox,records,{rider:first.rider.trim(),finish:first.finish,leg:'all',method:basis==='timer'?'field':'video'},{batch:true});
  if(best){
   summary.className='result';
   summary.append(el('small',(ranked.length>1?'最快':'有成績')+' · 第 '+best.r.sessionOrder+' 趟'),el('b',fmt(best[basis],3)+' 秒'));
   const slow=ranked.at(-1)[basis];
   for(const x of rows.filter(x=>x[basis])){
    const line=el('div',null,'barLine'),bar=el('span');
    bar.style.width=(100*x[basis]/slow)+'%';if(x[basis]===best[basis])bar.className='winner';
    line.append(el('span','第 '+x.r.sessionOrder+' 趟'),bar,el('span',fmt(x[basis],3)));summary.append(line);
   }
  }else summary.append(el('p',basis==='timer'?'還沒有核對計時器秒數，可切換「影片過線」。':'核對三條線和步數後，才會列入影片排名。','status'));
  for(const x of rows){
   const r=x.r,q=r.review,box=el('article',null,'panel');
   box.append(el('small',bridge.describe(q)+' '+measure.text(q)));
   footage.render(box,q.gpu?.captureCheck,null,true);
   const head=el('div',null,'inline');
   head.append(el('h2','第 '+r.sessionOrder+' 趟'),el('strong',q.checked?'分段已核對':'分段待核對',q.checked?'good':'bad'));box.append(head);
   if(x.timer)box.append(el('p','計時器　10 米 '+fmt(r.times[0],3)+' 秒 · 終點 '+fmt(x.timer,3)+' 秒'));
   else if(Array.isArray(r.clockCandidates)&&r.clockCandidates.length){
    const rows=r.clockCandidates.filter(a=>Number.isFinite(a?.value));
    box.append(el('small','計時器待查 · '+rows.map(a=>fmt(a.value,3)).join('、')+' 秒，未列入排名。','bad'));
   }
   if(x.cadence){
    box.append(el('small','最長連蹬估計 '+fmt(x.cadence.rate)+' 步／秒 · '+x.cadence.count+' 步'));
    box.append(el('small','影片 '+fmt(x.cadence.from)+' 至 '+fmt(x.cadence.to)+' 秒'));
   }else if(!q.checked)box.append(el('small','沒有足夠的連續步伐，請重新選車手或補步。','bad'));
   if(x.splits.length){
    const [a,b]=x.splits;
    const table=el('div',null,'bTable');
    for(const row of [['影片分段','前 10 米','後 '+(r.finish-10)+' 米'],['秒數',fmt(a.seconds,3),fmt(b.seconds,3)],['步數',a.n,b.n],['步／秒',format(a.rate),format(b.rate)],['米／步',format(a.length),format(b.length)],['時速 km/h',fmt(a.speed,1),fmt(b.speed,1)]]){
     for(const t of row)table.append(el('span',t));
    }
    if(!q.phaseGate)box.append(table);
    else{
     const original=el('details');original.append(el('summary','原兩段統計'),table);box.append(original);
    }
    if(x.timer&&Math.abs(x.video-x.timer)>.2)box.append(el('small','兩種計時差超過 0.2 秒，請核對起點和終點。','bad'));
   }else box.append(el('small','過線或步伐未確認，略過步幅及影片排名。'));
   phaseView.render(box,r,true);
   poseView.render(box,q,r.finish);
   precision.render(box,q,r.finish,null,x.cadence);
   const c=job?.items.find(i=>i.id===r.runId);
   if(c&&files.has(c.idFilm))box.append(action('核對這趟',()=>editClip(c,false,true),'quiet'),action('獨立核對數據',()=>filmLab.open('train',r,files.get(c.idFilm)),'quiet'));
   $('reportRows').append(box);
  }
  const buttons=$('reportActions');
  buttons.append(el('small','只比較所選計時方式。步頻和每步距離用影片分段計算，距離含滑行。'));
  if(job)buttons.append(action('儲存全部 '+records.length+' 趟',()=>{
   const remaining=job.items.length-records.length;
   if(remaining&&!confirm('另有 '+remaining+' 支未完成，儲存後會結束整批。只保存已完成的結果嗎？'))return;
   try{
    const all=training.saveBatch(records,list());
    localStorage.setItem(storageKey,JSON.stringify(all));
   }catch{fail('無法保存。請先下載 CSV 並檢查本機空間。');return}
   localStorage.removeItem(draftKey);job=null;files.clear();links();historyUI();refreshPeople();
   report(records,basis);notify('已存到本機，可從首頁的整批報告重開。');
  },'action','bSave'));
  if(!job)buttons.append(action('查看這位車手的成長',()=>window.showGrowth(first.rider,first.finish),'action','bGrowth'));
  buttons.append(action('下載整批 CSV',()=>{
   const a=el('a');a.download='BikeLab-'+first.date+'-'+first.finish+'m.csv';
   a.href=URL.createObjectURL(new Blob([training.csv(records)],{type:'text/csv;charset=utf-8'}));
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  },'quiet','bCsv'),action('回首頁',exit,'link'));
 }
 function editClip(c,setup,fromReport=false){
  const file=files.get(c.idFilm);if(!file)return;
  draw('<div class="inline"><h1 id="editorHeading"></h1><button class="link" id="cancelEdit">返回</button></div>'+
   '<div class="monitor"><div class="player"><video id="bVideo" playsinline preload="auto" muted></video><span id="bPin" hidden></span></div>'+
   '<input type="range" step=".001" min="0" id="bSeek" aria-label="影片時間"><div class="controls"><button id="bPrev">退一格</button><button id="bPlay">慢放</button><button id="bNext">進一格</button></div>'+
   '<div class="inline"><small id="bPos"></small><small>每格約 1/30 秒</small></div></div><div id="editorBody"></div>');
  const video=$('bVideo'),seek=$('bSeek'),body=$('editorBody');
  $('editorHeading').textContent='第 '+c.order+' 趟 · '+(setup?'設定起點':'核對結果');
  function back(){if(fromReport)report(completed().map(i=>i.record));else overview()}
  $('cancelEdit').onclick=back;
  let selected=c.point?{...c.point}:null,until=null,original=currentStart();
  function currentStart(){return c.start||0}
  function goto(t){
   if(!Number.isFinite(video.duration))return;
   if($('ledZoom'))$('ledZoom').hidden=true;
   until=null;video.pause();video.currentTime=Math.min(video.duration,Math.max(0,t));syncVideo();
  }
  function ready(){
   if(video.readyState<2||video.seeking||!video.videoWidth){fail('請等畫面載入再選擇。');return false}
   $('bMessage').textContent='';return true;
  }
  function syncVideo(){
   seek.value=video.currentTime;$('bPos').textContent=fmt(video.currentTime,3)+' 秒';
   $('bPin').hidden=!selected||Math.abs(video.currentTime-original)>.02;
   if(selected){$('bPin').style.left=selected.x*100+'%';$('bPin').style.top=selected.y*100+'%'}
   if(until!=null&&video.currentTime>=until){video.pause();until=null}
  }
  function slow(){video.playbackRate=.5;video.play().catch(()=>{if(video.isConnected)fail('這支影片目前無法播放。')})}
  function show(t,end){goto(t);if(end!=null){until=end;slow()}}
  $('bPlay').onclick=()=>video.paused?slow():video.pause();
  $('bPrev').onclick=()=>goto(video.currentTime-1/30);
  $('bNext').onclick=()=>goto(video.currentTime+1/30);
  video.onplay=()=>$('bPlay').textContent='暫停';
  video.onpause=()=>$('bPlay').textContent='慢放';
  seek.oninput=()=>goto(+seek.value);video.ontimeupdate=video.onseeked=syncVideo;
  viewCleanup=()=>{video.onerror=video.onloadedmetadata=video.onpause=video.onplay=video.ontimeupdate=video.onseeked=null};
  video.onerror=()=>fail('無法播放，請換用 Safari 或 H.264 MP4。');
  video.onloadedmetadata=()=>{
   if(!video.videoWidth){fail('沒有可讀的影像，請使用 H.264 MP4。');return}
   seek.max=video.duration;goto(setup?original:(c.record.review.gates[0]??c.guess.gates[0]??original));
  };
  url=URL.createObjectURL(file);video.src=url;
  if(setup){
   body.innerHTML='<p class="note">拖到起跑前，點車手胸口鎖定。只有一位車手時可直接使用目前畫面。</p><div id="pointNote" class="timing"></div>';
   const note=()=>$('pointNote').textContent=selected?'已點選車手，從 '+fmt(original,3)+' 秒開始。':'單人模式，從目前畫面開始。';
   note();
   video.onclick=e=>{
    video.pause();if(!ready())return;
    const rect=video.getBoundingClientRect();
    selected={x:(e.clientX-rect.x)/rect.width,y:(e.clientY-rect.y)/rect.height};
    original=video.currentTime;syncVideo();note();
   };
   body.append(action('使用這個起點',()=>{
    if(!ready())return;
    const start=selected?original:video.currentTime;
    if(video.duration-start<.8)return fail('片尾太近，請往前移動。');
    if(c.record&&!confirm('重新分析會清除這趟的舊候選與修正。要繼續嗎？'))return;
    Object.assign(c,{point:selected,start,status:'waiting',error:null});delete c.record;
    checkpoint();overview();
   },'action','bSeed'),action('改用單人模式',()=>{selected=null;note();syncVideo()},'quiet'));
   return;
  }
  const rec=structuredClone(c.record),q=rec.review,marks=[0,10,job.finish];
  let chosen=0,seen=q.gates.map(t=>t!=null);
  const complete=()=>training.gateStatus(q);
  const isProposal=q.gates.includes(null)&&!c.guess.gates.includes(null);
  if(isProposal)q.gates=c.guess.gates.slice();
  body.innerHTML='<div class="panel"><h2>過線位置</h2><p class="note" id="gateSource"></p><div class="gateGrid" id="bGates"></div>'+
   '<button class="action" id="bSet"></button><button class="link" id="clearGates">清除三個位置</button></div>'+
   '<div class="panel"><h2>計時器讀數</h2><div id="candidates" class="note"></div><div class="two"><label>10 米（秒）<input type="number" id="bTen" step=".001" inputmode="decimal"></label><label id="bTotalLabel"><span id="bEndName"></span><input type="number" id="bTotal" step=".001" inputmode="decimal"></label></div>'+
   '<label class="check"><input type="checkbox" id="bClockCheck">已核對兩個累計讀數</label></div>'+
   '<div class="panel"><h2>步伐與漏步檢查</h2><p id="countInfo"></p><div id="bAlerts"></div>'+
   '<details><summary>修正步伐</summary><div class="row" id="addFeet"></div><div id="bSteps"></div></details>'+
   '<label class="check"><input type="checkbox" id="bCheck">已核對車手、各條線的距離與過線時間、步數和滑行</label><small id="bExplain"></small></div>';
  $('gateSource').textContent=(isProposal?c.guess.source+'，請逐格確認。':'用同一輪胎對線，按下方按鈕標出三個位置。')+' 可只存步頻。';
  $('bEndName').textContent=job.finish+' 米（秒）';
  const inputs=[$('bTen'),$('bTotal')];
  inputs.forEach((x,i)=>{
   x.value=rec.times[i]??'';
   x.oninput=()=>{$('bClockCheck').checked=false};
  });
  $('bClockCheck').checked=rec.times.every(t=>t!=null);
  const suggestions=$('candidates');
  suggestions.textContent=c.reads.length?'點秒數放大看計時器，確認跑道後再填入。讀不到的請手填。':
   c.ocrFailed?'這支影片未完成讀秒，請手動輸入。':'未讀到穩定數字。可以手填，或留空。';
  const zoom=el('canvas');zoom.id='ledZoom';zoom.width=480;zoom.height=196;zoom.hidden=true;
  zoom.setAttribute('aria-label','計時器周圍的原片畫面');
  suggestions.append(zoom);
  function showClock(read){
   goto(read.t);
   const paint=()=>{
    if(!video.isConnected||Math.abs(video.currentTime-read.t)>.04||read.x==null)return;
    const w=video.videoWidth,h=video.videoHeight;
    const width=Math.min(w,Math.max(160,Math.max(w,h)*.14)),height=Math.min(h,width*zoom.height/zoom.width);
    const x=Math.max(0,Math.min(w-width,read.x*w-width/2)),y=Math.max(0,Math.min(h-height,read.y*h-height/2));
    zoom.getContext('2d').drawImage(video,x,y,width,height,0,0,zoom.width,zoom.height);zoom.hidden=false;
   };
   if(video.seeking)video.addEventListener('seeked',paint,{once:true});else paint();
  }
  for(const read of c.reads){
   const row=el('div',null,'row');
   row.append(action(fmt(read.value,3)+' 秒',()=>showClock(read),'outline'));
   inputs.forEach((x,i)=>row.append(action('填入 '+marks[i+1]+' 米',()=>{
    showClock(read);x.value=fmt(read.value,3);$('bClockCheck').checked=false;
   },'outline')));
   suggestions.append(row);
  }
  if(ledTimer.infer(c.reads,c.start,c.scanEnd)&&inputs.every(x=>!x.value)){
   inputs.forEach((x,i)=>x.value=fmt(c.reads[i].value,3));
   suggestions.append(el('small','兩組停表時間相符，已預填。勾選核對後才會採用。'));
  }
  const estimate=action('依起點和讀數定位兩條線',()=>{
   const [a,b]=inputs.map(x=>x.valueAsNumber),t=q.gates[0];
   if(!seen[0]||t==null||!$('bClockCheck').checked||!(a>0&&b>a))return fail('先標起點並核對兩個計時器讀數。');
   if(t+b>video.duration)return fail('推估終點在片尾以後，請核對起點及讀數。');
   if((seen[1]||seen[2])&&!confirm('要重新估算 10 米和終點嗎？原有位置會被替換。'))return;
   delete q.phaseGate;q.gates=[t,t+a,t+b];seen=[true,false,false];chosen=1;goto(t+a);changed();
   $('gateSource').textContent='已依起點和秒數定位，請核對兩個候選位置。';
   $('bGates').scrollIntoView({block:'center'});
  });
  $('bClockCheck').closest('label').after(estimate);
  $('bCheck').checked=q.checked;
  const changed=()=>{q.checked=false;q.resolved=[];$('bCheck').checked=false;drawEditor()};
  body.prepend(action('獨立核對數據',()=>{video.pause();filmLab.open('train',c.record,file)},'quiet','bIndependent'));
  const qualityBox=el('div');body.prepend(qualityBox);
  const phaseBox=el('div');$('bSet').parentElement.after(phaseBox);
  footage.render(qualityBox,q.gpu?.captureCheck,(l,h)=>{show(l,h);video.scrollIntoView({block:'nearest'})},true);
  const postureBox=el('div');body.append(postureBox);
  const alignBox=el('div');$('bSteps').before(alignBox);
  let beforeShift=null;
  function drawEditor(){
   phaseBox.replaceChildren();
   if(complete()&&seen.every(Boolean))phaseView.render(phaseBox,rec,true,{
    seek:(a,b)=>{show(Math.max(0,a),b);video.scrollIntoView({block:'nearest'})},
    set:clear=>{
     if(!clear&&(!ready()||!video.paused))return fail('請先暫停在已量過的中間線上。');
     try{phases.setGate(q,rec.finish,clear?null:video.currentTime);changed()}catch(e){fail(e.message)}
    }
   });
   postureBox.replaceChildren();poseView.render(postureBox,q,job.finish,t=>show(t));
   precision.render(postureBox,q,job.finish,t=>show(Math.max(0,t-.2),t+.4),cadenceWindow(q),m=>{
    if(stepRules.move(q,m)){beforeShift=null;changed()}
   },t=>{goto(t);video.scrollIntoView({block:'nearest'})});
   const gateBox=$('bGates');gateBox.replaceChildren();
   marks.forEach((m,j)=>{
    const b=action(m+' 米',()=>{chosen=j;if(q.gates[j]!=null)goto(q.gates[j]);drawEditor()},j===chosen?'on':'');
    b.append(el('small',q.gates[j]==null?'未標':(seen[j]?'✓ ':'候選 ')+fmt(q.gates[j],3)));gateBox.append(b);
   });
   $('bSet').textContent='目前畫面是 '+marks[chosen]+' 米';
   const warnings=inspect(q).filter(x=>!x.done);
   const alerts=$('bAlerts');alerts.replaceChildren();
   if(q.samples&&complete()){
    const {bits,start,fps}=q.samples;
    const fractions=q.gates.slice(0,2).map((t,i)=>{
     const a=Math.ceil((t-start)*fps-1e-6),b=Math.ceil((q.gates[i+1]-start)*fps-1e-6);
     const count=bits.slice(Math.max(0,a),Math.max(0,b)).split('1').length-1;
     return b>a?Math.round(100*count/(b-a))+'%':'無取樣';
    });
    alerts.append(el('small','追蹤訊號覆蓋 · 前段 '+fractions[0]+'，後段 '+fractions[1]+'。有訊號不代表腳別正確。'));
   }
   const count=q.events.length;
   const split=complete()?segments(rec,true):[];
   $('countInfo').textContent=count?'共 '+count+' 個候選'+(split.length?' · 前段 '+split[0].n+' 步，後段 '+split[1].n+' 步':''):'沒有步伐候選，可手動補步。';
   if(count&&q.events.some(e=>e.sidePending))$('countInfo').append(el('small','帶問號的腳別看不清楚，請慢放核對。','bad'));
   if(!warnings.length)alerts.append(el('small','沒有漏步提示，仍請核對原片。'));
   for(const x of warnings)alerts.append(action(fmt(x.at)+' 秒 · '+x.text,()=>show(x.l-.2,x.h+.25),'quiet'));
   if(complete())for(const [j,seg] of split.entries()){
    if(seg.n<2)continue;
    const text=(j?'後段':'前段')+'若漏算 1 步，補上後步頻會增加 '+fmt(1/seg.seconds)+' 步／秒，平均步幅會縮短 '+fmt(seg.meters/seg.n-seg.meters/(seg.n+1))+' 米。';
    alerts.append(el('small',text));
   }
   const ok=complete()&&seen.every(Boolean)&&split.some(s=>s.n>0);
   $('bCheck').disabled=!ok;
   $('bExplain').textContent=ok?'確認後才計算影片步頻、步幅和速度。':'請標好三個位置並核對步數。未完成也能保留候選。';
   const steps=$('bSteps');steps.replaceChildren();
   alignBox.replaceChildren();
   if(q.gpuPrimary&&complete()&&seen.every(Boolean)){
    const plan=timingPlan(q);
    if(beforeShift){
     alignBox.append(action('還原這次時間校正',()=>{
      q.events=beforeShift;beforeShift=null;changed();
     },'quiet'));
    }else if(plan?.moves){
     const ms=Math.round(plan.shift*1000);
     alignBox.append(el('small','三步的偏差中位數為 '+ms+' 毫秒，建議平移後面 '+plan.moves.length+' 步。請先核對原片。'));
     alignBox.append(action('預覽第一步',()=>goto(plan.moves[0].t),'quiet'),
       action('套用這趟後段校正',()=>{
        beforeShift=structuredClone(q.events);applyTiming(q);changed();
       },'quiet'));
    }else if(plan)alignBox.append(el('small',plan.message));
   }
   q.events.forEach((x,i)=>{
    const row=el('div',null,'row');
    row.append(action(fmt(x.t,3)+' 秒',()=>goto(x.t),'outline'),
     action((x.foot==='L'?'左':'右')+(x.sidePending?'？':''),()=>{beforeShift=null;q.events[i]={t:x.t,foot:x.foot==='L'?'R':'L'};changed()},'outline'),
     action('移到此格',()=>modify(i,x.foot),'outline'),
     action('刪除',()=>{beforeShift=null;q.events.splice(i,1);changed()},'outline'));
    steps.append(row);
   });
  }
  function modify(i,foot){
   video.pause();if(!ready())return;
   const events=q.events.slice();
   if(i<events.length)relocate({...q,events},i,video.currentTime);
   else events.push({t:video.currentTime,foot});
   events.sort((a,b)=>a.t-b.t);
   validate({...rec,review:{...q,events}});q.events=events;beforeShift=null;changed();
  }
  for(const foot of ['L','R'])$('addFeet').append(action('補'+(foot==='L'?'左':'右')+'腳',()=>modify(q.events.length,foot),'outline'));
  $('bSet').onclick=()=>{
   video.pause();if(!ready())return;
   const t=video.currentTime;
   if(q.gates.some((x,j)=>x!=null&&((j<chosen&&x>=t)||(j>chosen&&x<=t))))return fail('過線順序不對，請換一格或先清除三個位置。');
   if(q.gates[chosen]!==t)delete q.phaseGate;
   q.gates[chosen]=t;seen[chosen]=true;
   const next=seen.indexOf(false);if(next!==-1){chosen=next;if(q.gates[next]!=null)goto(q.gates[next])}
   changed();
  };
  $('clearGates').onclick=()=>{delete q.phaseGate;q.gates=[null,null,null];seen=[false,false,false];chosen=0;changed()};
  const comparePanel=el('div',null,'status');comparePanel.id='comparePanel';body.prepend(comparePanel);
  bridge.editor(q,comparePanel,show,()=>{beforeShift=null;changed()});
  drawEditor();
  body.append(action('保留結果並返回',()=>{
   const checked=$('bCheck').checked;
   if(checked&&!$('bCheck').disabled&&!bridge.confirmReview(q,(inspect(q).length||measure.compare(q)?.checks.length)?'已看過待查位置並確認步數嗎？':''))return;
   if($('bClockCheck').checked){
    const values=inputs.map(x=>x.valueAsNumber);
    if(!values.every(t=>t>0&&t<=600)||values[0]>=values[1])return fail('請填正確的兩個讀數，終點秒數需較大。');
    rec.times=values;
   }else{
    if(inputs.some(x=>x.value!=='')&&!confirm('計時器尚未核對，要略過讀數，只保留影片結果嗎？'))return;
    rec.times=[null,null];
   }
   q.gates=q.gates.map((t,i)=>seen[i]?t:null);q.checked=checked&&!$('bCheck').disabled;
   if(q.gates.includes(null))delete q.phaseGate;
   validate(rec);c.record=rec;checkpoint();back();
  },'action','bKeep'),action('重新選車手並分析這趟',()=>editClip(c,true),'quiet'));
 }

 links();
 window.addEventListener('bike-import',links);
 return {open};
})();
