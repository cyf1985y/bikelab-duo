'use strict';
const filmLab=(()=>{
 const root=$('analysisLab'),M=labMath;
 let file=null,videoURL='',current=null,mode='',id='',abort=null,session=0,scroll=0,trigger=null;
 const historyKey='BikeLab.Lab.v08';
 let marks=[],regions=[],onTap=null,onTime=null,request=null;
 function node(tag,label,cls){
  const e=document.createElement(tag);if(label!=null)e.textContent=label;if(cls)e.className=cls;return e;
 }
 function error(text){
  const box=$('labMessage');
  if(box)box.textContent=text;else if(text)notify(text);
 }
 function safe(fn){return async e=>{error('');try{await fn(e)}catch(x){error(x.message||'請確認影片及輸入')}}}
 function btn(text,fn,cls='',key=''){
  const b=node('button',text,cls);b.type='button';if(key)b.id=key;b.onclick=safe(fn);return b;
 }
 function text(n,d=3){return Number.isFinite(n)?n.toFixed(d):'—'}
 function csv(name,rows){
  const field=x=>{
   let t=String(x??'');if(typeof x==='string'&&/^\s*[=+@-]/.test(t))t="'"+t;
   return '"'+t.replaceAll('"','""')+'"';
  };
  const a=node('a');a.download=name+'.csv';
  const data='\uFEFF'+rows.map(row=>row.map(field).join(',')).join('\r\n');
  a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 function save(){
  if(!current||!id)return;
  try{
   const all=JSON.parse(localStorage.getItem(historyKey)||'{}');
   all[id]=current;
   localStorage.setItem(historyKey,JSON.stringify(all));
   $('labSave').textContent='此裝置已存標記';
  }catch{$('labSave').textContent='未能儲存，請先匯出'}
 }
 function close(){
  session++;abort?.abort();abort=null;cancelAnimationFrame(request);
  if($('lv')){
   const v=$('lv');v.onloadedmetadata=v.onerror=v.onpause=v.ontimeupdate=v.onseeked=v.onloadeddata=v.onplay=null;
   v.pause();v.removeAttribute('src');v.load();
  }
  if(videoURL)URL.revokeObjectURL(videoURL);
  file=null;videoURL='';current=null;id='';onTime=onTap=null;marks=[];regions=[];
  root.hidden=true;root.replaceChildren();document.body.classList.remove('labOpen');
  trigger?.focus?.({preventScroll:true});window.scrollTo(0,scroll);
 }
 function frame(){
  const v=$('lv');
  if(!v||v.seeking||v.readyState<2)throw Error('影格尚未載入，請稍候再標記。');
  v.pause();return +v.currentTime.toFixed(6)
 }
 function goto(t){
  const v=$('lv');if(!v||!Number.isFinite(v.duration)||!Number.isFinite(t))return;
  v.pause();v.currentTime=Math.max(0,Math.min(v.duration-.001,t));tick()
 }
 function tick(){
  const v=$('lv');if(!v)return;
  $('ls').value=v.currentTime;$('lNow').textContent=text(v.currentTime)+' / '+text(v.duration)+' 秒';
  onTime?.(v.currentTime);draw();
 }
 function draw(){
  const canvas=$('layer'),v=$('lv');if(!v?.videoWidth||!canvas)return;
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  const scale=w/Math.max(v.clientWidth,150);
  for(const row of regions){
   const [n,l,t,r,b]=row.box;
   const x=l*w,y=t*h,width=(r-l)*w,height=(b-t)*h;
   ctx.lineWidth=(row.selected?3:1.6)*scale;
   ctx.strokeStyle=row.color;ctx.strokeRect(x,y,width,height);
   const label=row.label||'#'+n;ctx.font='bold '+(12*scale)+'px system-ui';
   const len=ctx.measureText(label).width+7*scale,py=Math.max(0,y-18*scale),px=Math.max(0,Math.min(x,w-len));
   ctx.fillStyle=row.color;ctx.fillRect(px,py,len,18*scale);
   ctx.fillStyle='#0b302d';ctx.fillText(label,px+3*scale,py+13*scale);
  }
  ctx.lineWidth=2*scale;ctx.strokeStyle='#c3ff58';ctx.fillStyle='#143a32';ctx.beginPath();
  marks.forEach(([x,y],i)=>{if(!i)ctx.moveTo(x*w,y*h);else ctx.lineTo(x*w,y*h)});ctx.stroke();
  for(const [x,y] of marks){ctx.beginPath();ctx.arc(x*w,y*h,4*scale,0,Math.PI*2);ctx.fill();ctx.stroke()}
 }
 function tap(fn){onTap=fn}
 function dots(points){marks=points;draw()}
 function boxes(rows){regions=rows}
 function release(){abort?.abort();abort=new AbortController();return abort.signal}
 async function load(f,rec,token){
  const hash=await fingerprint(f);
  if(token!==session)return;
  if(rec&&rec.film!==hash)throw Error('請選回這筆訓練紀錄的同一支原片。');
  file=f;id=mode+'-'+hash+(rec?'-'+JSON.stringify([rec.finish,rec.rider.trim()]):'');
  videoURL=URL.createObjectURL(f);
  const v=$('lv');
  v.onloadedmetadata=()=>{
   if(token!==session)return;
   if(!v.videoWidth||!Number.isFinite(v.duration)){error('只讀到聲音或片長，請使用能播放的 H.264 MP4。');return}
   $('layer').width=v.videoWidth;$('layer').height=v.videoHeight;
   $('ls').max=v.duration;
   let old=null;try{old=JSON.parse(localStorage.getItem(historyKey)||'{}')[id]}catch{}
   $('lFile').hidden=true;$('lMain').hidden=false;
   const api={v,hash,film:f,rec,old,token,isLive:()=>session===token,node,btn,text,error,safe,frame,goto,tick,
    save,csv,tap,dots,boxes,signal:release,listen:fn=>{onTime=fn},data:x=>{current=x},stop:()=>abort?.abort(),
    fps:()=>+$('lFps').value};
   if(mode==='race')racePage(api);else auditPage(api);
   if(old)$('labSave').textContent='已恢復標記';
   tick();
  };
  v.onerror=()=>{if(token===session)error('無法播放。請轉成 H.264 MP4，或使用相容瀏覽器。')};
  v.src=videoURL;
 }
 function open(which,rec=null,f=null){
  if(!root.hidden)return;
  mode=which;const token=++session;trigger=document.activeElement;scroll=window.scrollY;
  document.body.classList.add('labOpen');root.hidden=false;window.scrollTo(0,0);
  root.innerHTML='<div class="lTop"><div><button id="labClose">返回</button><h1></h1><span id="labSave">本機試用</span></div></div>'+
   '<div class="lWrap"><div id="lFile" class="lPanel"><h2></h2><p></p><label class="btn">選擇影片<input type="file" id="lPick" accept="video/*" class="file"></label></div>'+
   '<div id="labMessage" role="alert"></div><div id="lMain" hidden><div id="lMonitor"><div class="lFrame"><video id="lv" muted playsinline preload="auto"></video><canvas id="layer"></canvas></div>'+
   '<input id="ls" type="range" step=".001" min="0" value="0" aria-label="定位影片"><div class="lRow"><span id="lNow"></span><select id="lFps" aria-label="影格率"><option value="30">30 fps</option><option value="60">60 fps</option><option value="24">24 fps</option><option value="25">25 fps</option></select></div>'+
   '<div class="lRow"><button id="lPrev">退一格</button><button id="lPlay">慢放</button><button id="lNext">進一格</button><button id="lSound">開聲音</button></div><div id="lContext"></div></div>'+
   '<div id="lWork"></div></div></div>';
  const race=which==='race';
  root.querySelector('h1').textContent=race?'比賽分析':'訓練驗證';
  root.querySelector('h2').textContent=race?'同一支影片，比較多位車手':'先做獨立標記，再看 AI';
  root.querySelector('#lFile p').textContent=race?'試驗功能。先標起跑訊號，再逐人手動標記。影片只在裝置上讀取。':'請選回原片。這次的人工標記另存，不會覆蓋原紀錄。';
  $('labClose').onclick=close;
  $('lNow').title='按設定的取樣率移動時間。可變影格率影片請以畫面為準。';
  const v=$('lv');
  $('lPick').onchange=safe(async e=>{const file=e.target.files[0];e.target.value='';if(file)await load(file,rec,token)});
  $('lPrev').onclick=()=>goto(v.currentTime-1/+$('lFps').value);
  $('lNext').onclick=()=>goto(v.currentTime+1/+$('lFps').value);
  $('ls').oninput=e=>goto(+e.target.value);
  $('lFps').onchange=()=>tick();
  $('lPlay').onclick=safe(async()=>{if(!v.paused)return v.pause();v.playbackRate=.5;await v.play()});
  $('lSound').onclick=()=>{v.muted=!v.muted;$('lSound').textContent=v.muted?'開聲音':'靜音'};
  $('layer').onclick=safe(e=>{
   const b=e.currentTarget.getBoundingClientRect();
   if(!v.paused){v.pause();return}
   if(onTap)onTap((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,frame());
  });
  v.onseeked=v.onloadeddata=v.ontimeupdate=tick;
  v.onplay=()=>{
   $('lPlay').textContent='暫停';
   function loop(){if(v.paused||session!==token)return;tick();request=requestAnimationFrame(loop)}
   cancelAnimationFrame(request);loop()
  };
  v.onpause=()=>{if(session===token)$('lPlay').textContent='慢放';cancelAnimationFrame(request)};
  if(f)load(f,rec,token).catch(e=>{if(session===token)error(e.message)});
 }
 window.addEventListener('resize',()=>{if(!root.hidden)draw()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!root.hidden)close()});
 $('raceMode').onclick=()=>open('race');
 $('labTrain').onclick=safe(()=>{if(!r?.film||!r.review)throw Error('請先選有影片的歷史紀錄。');cancelReplay();v.pause();open('train',r,source)});
 return {open};
})();
