'use strict';
function timingHTML(q,ss){
 if(q.method==='single')return '<p class="sub">單腳專項不計算左右換腳節奏。</p>';
 return '<h2>左右換腳時間</h2>'+ss.map((s,j)=>{
  const t=s.timing,label=j?'10 → '+r.finish+' 米':'0 → 10 米';
  if(!t)return '<div class="timing"><b>'+label+'</b>雙向各需至少 3 次有效換腳，這段樣本不足。</div>';
  const detail=t.diff<=1000/(q.samples?.fps||30)+.001?'在一格以內，無法分辨':'差約 '+Math.round(t.diff)+' 毫秒';
  return '<div class="timing"><b>'+label+'　'+detail+'</b>左 → 右 '+Math.round(t.lr)+' 毫秒（'+t.nlr+' 次）<br>右 → 左 '+Math.round(t.rl)+' 毫秒（'+t.nrl+' 次）</div>'
 }).join('')+'<small>取相鄰異側接地間隔的中位數，排除小於 0.12 秒或達 0.8 秒的間隔。30 fps 一格約 33 毫秒。時間差不是腳掌接觸時間或力量差。</small>';
}
const snap=$('seedPic'),preview=document.createElement('canvas');
let draft=null;
function resetSeed(){
 draft=null;snap.hidden=true;$('seedHint').textContent='';$('launch').open=false
}
function seedStatus(){
 const c=draft||r.capture;
 $('handoff').disabled=!r.capture||!!draft;
 $('seedHint').textContent=!c?'請先擷取清楚的畫面。':!c.point?'點上圖的選手胸口。':!c.stop?'移動影片，設定分析結尾。':'已選定 '+fmt(c.time)+'–'+fmt(c.stop)+' 秒。請保留原片，再匯出紀錄。'
}
$('seedStart').onclick=safe(()=>{
 cancelReplay();v.pause();
 if(v.seeking||v.readyState<2)throw Error('請等影格載入再擷取。');
 if(v.currentTime+.5>v.duration)throw Error('起點需離片尾至少半秒。');
 const scale=Math.min(1,840/Math.max(v.videoHeight,v.videoWidth));
 snap.width=preview.width=Math.round(v.videoWidth*scale);snap.height=preview.height=Math.round(v.videoHeight*scale);
 preview.getContext('2d').drawImage(v,0,0,snap.width,snap.height);
 snap.getContext('2d').drawImage(preview,0,0);snap.hidden=false;
 draft={time:v.currentTime};seedStatus()
});
snap.onclick=e=>{
 if(!draft)return;
 const b=snap.getBoundingClientRect(),x=(e.clientX-b.x)/b.width,y=(e.clientY-b.y)/b.height;
 draft.point=[x,y];const g=snap.getContext('2d');g.drawImage(preview,0,0);g.strokeStyle='#c4f46c';g.lineWidth=4;
 g.beginPath();g.arc(x*snap.width,y*snap.height,14,0,Math.PI*2);g.stroke();seedStatus()
};
$('seedStop').onclick=safe(()=>{
 v.pause();if(!draft?.point)throw Error('請先擷取並點選胸口。');
 if(v.currentTime<draft.time+.5)throw Error('結尾需比起點晚至少半秒。');
 r.capture={...draft,stop:v.currentTime};draft=null;dirty=true;seedStatus()
});
$('handoff').onclick=()=>$('share').click();
let demoChart=false;
function refreshPeople(){
 const select=$('person');select.replaceChildren();
 let users=[];try{users=[...new Set(list().filter(x=>!x.example).map(x=>x.rider.trim()))]}catch{}
 users.forEach(name=>select.add(new Option(name,name)));
 if(users.includes(r.rider))select.value=r.rider;
 $('course').value=String(r.finish);
 $('basis').value=r.review?.checked?'video':'field';
 demoChart=false;plotHistory()
}
function plotHistory(){
 const course=+$('course').value,leg=+$('leg').value,video=$('basis').value==='video';
 $('leg').options[1].textContent='10 → '+course+' 米';
 const canvas=$('plot'),holder=$('trendData');
 const example=[[2.60,11],[2.42,10],[2.56,11],[2.40,10]].map(([seconds,n],i)=>({date:'範例 '+(i+1),speed:36/seconds,rate:n/seconds,length:10/n,n,seconds,note:'模擬'}));
 let pts=[];try{pts=demoChart?example:trends(list(),$('person').value,course,leg,video)}catch{}
 $('trendDemo').textContent=demoChart?'回到個人資料':'看模擬圖';
 for(const id of ['person','course','leg','basis'])$(id).disabled=demoChart;
 holder.replaceChildren();canvas.hidden=!pts.length;
 const profile=!demoChart&&fastProfile(pts);
 $('profile').hidden=demoChart;
 $('profile').textContent=profile?'最快的三分之一（含並列，共 '+profile.n+' 趟）落在 '+profile.rate.map(x=>fmt(x)).join('–')+' 步／秒、每步 '+profile.length.map(x=>fmt(x)).join('–')+' 米。這是歷史範圍，兩個上限可能來自不同趟。':'累積至少兩天、六趟同條件紀錄後，這裡會顯示較快幾趟的步頻與步幅範圍。';
 if(!pts.length){$('trendText').textContent=video?'還沒有這位選手已核對的影片分段。':'請先儲存同一位選手的秒數與分段步數，或切換到已複核影片。';return}
 const best=pts.reduce((a,b)=>a.speed>b.speed?a:b);
 $('trendText').textContent=(demoChart?'模擬資料 · 前 10 米':pts.length+' 趟 · '+$('person').value)+'　最快 '+fmt(best.speed,1)+' km/h，'+fmt(best.rate)+' 步／秒，每步 '+fmt(best.length)+' 米。';
 const table=document.createElement('table');
 table.innerHTML='<thead><tr><th>日期</th><th>秒</th><th>步</th><th>步／秒</th><th>米／步</th><th>km/h</th></tr>';
 const body=table.createTBody();
 for(const x of pts.slice().reverse()){
  const tr=body.insertRow();if(x===best)tr.className='fast';
  const td=tr.insertCell();
  if(x.runId&&!demoChart){
   const b=document.createElement('button');b.textContent=x.date;b.title=x.note;b.onclick=()=>{const rec=list().find(y=>y.runId===x.runId);if(rec){load(rec);window.scrollTo(0,0)}};td.append(b)
  }else td.textContent=x.date;
  for(const val of [fmt(x.seconds,3),x.n,fmt(x.rate),fmt(x.length),fmt(x.speed,1)])tr.insertCell().textContent=val
 }
 holder.append(table);
 const W=canvas.clientWidth||600,H=260,ratio=window.devicePixelRatio||1;
 canvas.width=W*ratio;canvas.height=H*ratio;canvas.style.height=H+'px';
 const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);ctx.font='13px system-ui';
 const axis=(key,pad)=>[Math.max(0,Math.min(...pts.map(x=>x[key]))-pad),Math.max(...pts.map(x=>x[key]))+pad];
 const [xmin,xmax]=axis('rate',.2),[ymin,ymax]=axis('length',.09);
 const X=x=>56+(W-88)*(x-xmin)/(xmax-xmin),Y=y=>H-50-(H-88)*(y-ymin)/(ymax-ymin);
 ctx.fillStyle='#395a58';ctx.fillText('每步距離（米）',8,16);ctx.fillText('步頻（步／秒）',W-128,H-5);
 for(let i=0;i<=4;i++){
  const x=xmin+(xmax-xmin)*i/4,y=ymin+(ymax-ymin)*i/4;
  ctx.fillText(fmt(y),6,Y(y)+4);ctx.fillText(fmt(x,1),X(x)-10,H-28);ctx.strokeStyle='#dce6e2';
  ctx.beginPath();ctx.moveTo(50,Y(y));ctx.lineTo(W-18,Y(y));ctx.moveTo(X(x),30);ctx.lineTo(X(x),H-50);ctx.stroke()
 }
 for(const x of [...pts,best]){
  ctx.beginPath();ctx.arc(X(x.rate),Y(x.length),x===best?8:5,0,2*Math.PI);
  ctx.fillStyle=x===best?'#124e44':'#3da798';ctx.fill();ctx.strokeStyle=x===best?'#b6e965':'white';ctx.lineWidth=2;ctx.stroke()
 }
}
for(const id of ['person','course','leg','basis'])$(id).onchange=plotHistory;
$('trendDemo').onclick=()=>{demoChart=!demoChart;plotHistory()};
$('trendMode').onclick=()=>{refreshPeople();$('trends').scrollIntoView({behavior:'smooth'})};
window.addEventListener('resize',()=>{if(!$('plot').hidden)plotHistory()});
load(blank());historyUI();refreshPeople();
