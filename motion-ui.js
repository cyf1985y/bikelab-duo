'use strict';
const pin=$('trackPic'),target=$('target');
let showCurveDemo=false,frameKey='';
function clearTrack(q){delete q.track;for(const e of q.events)delete e.xy}
function resetTrackUI(){
 showCurveDemo=false;target.replaceChildren();$('fixed').checked=false;$('locate').open=false;
 pin.hidden=true;frameKey='';
}
function renderCalibration(q){
 const plan=q&&timingPlan(q);
 $('calibrate').hidden=!plan;$('planButtons').replaceChildren();
 if(!plan)return;
 if(plan.message){$('planText').textContent=plan.message;return}
 const {anchor,shift,moves}=plan;
 const first=moves[0];
 $('planText').textContent='第 '+(anchor-1)+' 至 '+(anchor+1)+' 步的偏差中位數為 '+Math.round(shift*1000)+' 毫秒。建議將接下來 '+moves.length+' 步'+(shift>0?'往後':'往前')+'移。第一筆 '+fmt(q.events[first.i].t,3)+' → '+fmt(first.t,3)+' 秒。套用後請重新核對，可撤銷。';
 btn('planButtons','預覽第一筆',()=>{jump(first.t);v.scrollIntoView({block:'center'})});
 btn('planButtons','套用時間校正',()=>edit(applyTiming),'primary');
}
function pointFor(q,key){
 const i=+key.slice(1);
 return key[0]==='g'?{t:q.gates[i],xy:q.track?.[i]}:q.events[i];
}
function fillTargets(q){
 const old=target.value;
 target.replaceChildren();
 const add=(key,title)=>{
  const {t,xy}=pointFor(q,key);
  target.add(new Option((xy?'✓ ':'')+title+'　'+fmt(t,3)+' 秒',key));
 };
 [0,10,r.finish].forEach((m,i)=>add('g'+i,m+' 米線'));
 q.events.forEach((e,i)=>{
  if(e.t>q.gates[0]&&e.t<q.gates[2]&&!q.gates.includes(e.t))add('e'+i,'第 '+(i+1)+' 步 · '+(e.foot==='L'?'左':'右'));
 });
 if([...target.options].some(o=>o.value===old))target.value=old;
 $('pinTools').hidden=!$('fixed').checked;
}
function seekPoint(){
 pin.hidden=true;frameKey='';
 if(!$('locate').open||$('locate').hidden||!$('fixed').checked||!target.value)return;
 $('backPin').disabled=target.selectedIndex===0;$('skipPin').disabled=target.selectedIndex===target.length-1;
 const p=pointFor(r.review,target.value);
 $('dropPin').disabled=!p.xy;
 $('pinHint').textContent='正在定位…';
 jump(p.t);if(!v.seeking)paintPoint();
}
function paintPoint(){
 if(!$('locate').open||$('locate').hidden||!$('fixed').checked||!target.value||!source||v.seeking||!v.paused||v.readyState<2)return;
 const q=r.review,p=pointFor(q,target.value);
 if(Math.abs(p.t-v.currentTime)>.002)return;
 const scale=Math.min(1,1400/Math.max(v.videoWidth,v.videoHeight));
 pin.width=Math.round(v.videoWidth*scale);pin.height=Math.round(v.videoHeight*scale);
 const g=pin.getContext('2d');g.drawImage(v,0,0,pin.width,pin.height);
 function dot(xy,color){
  if(!xy)return;
  g.strokeStyle=color;g.lineWidth=3;g.beginPath();g.arc(xy[0]*pin.width,xy[1]*pin.height,Math.max(6,pin.width*.012),0,2*Math.PI);g.stroke();
 }
 for(const xy of q.track||[])dot(xy,'#ffbd4b');
 dot(p.xy,'#c4f46c');frameKey=target.value;pin.hidden=false;
 $('pinHint').textContent='橘圈是過線校正點，綠圈是目前點位。點圖後自動前進。';
 try{
  const rows=motionRows(q,r.finish),bad=rows.find(x=>x.error);
  if(bad)$('pinHint').textContent='第 '+(bad.i+1)+' 步 · '+bad.error;
 }catch(err){$('pinHint').textContent=err.message}
}
v.addEventListener('seeked',paintPoint);
v.addEventListener('loadeddata',paintPoint);
$('locate').ontoggle=seekPoint;
$('fixed').onchange=()=>{$('pinTools').hidden=!$('fixed').checked;seekPoint()};
target.onchange=seekPoint;
function changePin(d){
 target.selectedIndex=Math.max(0,Math.min(target.length-1,target.selectedIndex+d));seekPoint()
}
$('backPin').onclick=()=>changePin(-1);$('skipPin').onclick=()=>changePin(1);
function storePoint(xy){
 const key=target.value,i=+key.slice(1);
 if(edit(q=>{
  q.track??=[null,null,null];
  if(key[0]==='g')q.track[i]=xy;
  else q.events[i].xy=xy;
 },true,true))changePin(xy?1:0);
}
pin.onclick=e=>{
 if(frameKey!==target.value||pin.hidden)return;
 const b=pin.getBoundingClientRect();
 storePoint([(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height]);
};
$('dropPin').onclick=()=>storePoint(null);
$('clearPins').onclick=()=>{
 if(confirm('清除本趟的車輪與場地點位？保留過線時間及步伐。')){
  edit(clearTrack,true,true);target.selectedIndex=0;seekPoint();
 }
};
function simulated(){
 let t=0;
 const events=Array.from({length:21},(_,i)=>{
  if(i)t+=1.25/[3.8,4.1,4.4,4.5,5.1,5.7,5.6,5.4,5.3,5.2][i<=4?i-1:3+Math.ceil((i-4)/3)];
  return {t,foot:i%2?'R':'L',xy:[.05+.03*(5+i*1.25),.55]};
 });
 return {checked:true,gates:[0,events[4].t,t],track:[[.05,.55],[.35,.55],[.95,.55]],events};
}
function drawSpeed(rows,finish,turn){
 const values=rows.filter(p=>p.speed!=null);
 const W=Math.max(285,Math.min(780,$('curve').clientWidth)),H=228;
 const top=Math.ceil(Math.max(...values.map(p=>p.speed))/4)*4;
 const X=x=>40+x/finish*(W-67),Y=y=>H-33-y/top*(H-63);
 const line=(x,y,x2,y2,color)=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'"/>';
 const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle">'+s+'</text>';
 let svg='<svg role="img" aria-label="相鄰兩次接地間的平均時速，資料見下表" viewBox="0 0 '+W+' '+H+'">';
 if(turn)svg+='<rect x="'+X(turn.c.from)+'" y="29" width="'+(X(turn.d.to)-X(turn.c.from))+'" height="'+(H-62)+'" fill="#ecf7d7"/>';
 for(let j=0;j<=4;j++){
  const speed=top*j/4;
  svg+=line(40,Y(speed),W-27,Y(speed),'#dce7e4')+label(19,Y(speed)+4,speed);
 }
 svg+=line(X(10),30,X(10),Y(0),'#c88946')+label(23,16,'km/h');
 for(let m=0;m<=finish;m+=10)svg+=label(X(m),H-10,m+' m');
 let prev;
 for(const row of values){
  const x=X((row.m+row.from)/2),y=Y(row.speed);
  if(prev?.i===row.i-1)svg+=line(prev.x,prev.y,x,y,'#117668');
  svg+='<circle cx="'+x+'" cy="'+y+'" r="3.3" fill="#10685c"/>';
  prev={i:row.i,x,y};
 }
 return svg+'</svg>';
}
function curveReport(q,finish,demo){
 const box=$('curve');
 const prefix=demo?'<div class="status">模擬資料 · 30 米，僅展示判讀方式</div>':'';
 if(!q?.checked||!q.track||q.track.includes(null)||q.method==='single'){
  box.textContent='在「影片複核」確認雙腳交替的步伐，展開「固定鏡頭」標出三條線和每步的車輪位置。只有過線時間時，請看分段均速。';return;
 }
 let rows;
 try{rows=motionRows(q,finish)}catch(e){box.textContent=e.message;return}
 const {groups,turn}=acceleration(rows),valid=rows.filter(x=>x.speed!=null);
 const describe=(x,y)=>'步頻 '+fmt(x.rate)+' → '+fmt(y.rate)+' 步／秒，每步 '+fmt(x.length)+' → '+fmt(y.length)+' 米。';
 let text=groups.length<4?'後段需要至少 12 個連續有效換步間隔，才能檢查加速趨勢。':'未找到符合條件的連續轉折，無法確定在哪裡停止加速。';
 if(turn){
  const {b,c,d}=turn;
  text='<b>約 '+fmt(c.from,1)+'–'+fmt(d.to,1)+' 米，增速趨緩</b><br>三步均速從 '+fmt(b.speed,1)+' 到 '+fmt(c.speed,1)+'、'+fmt(d.speed,1)+' km/h。比較第一組和最後一組，'+describe(b,d);
 }
 box.innerHTML=prefix+'<div class="result">'+text+'</div>'+
  (valid.length?drawSpeed(rows,finish,turn):'')+
  '<small>每個點代表兩次接地之間的平均速度，橫軸取區間中點。共 '+valid.length+' 個可用間隔。缺點、同腳或間隔不在 0.12 到未滿 0.8 秒之間就留白。</small>'+
  '<details><summary>如何判斷增速趨緩？</summary><p class="sub">10 米後每三個連續換步間隔為一組。均速先增加超過 5%，接著兩組都未比該組快超過 5%，就標示這兩組的範圍。這是試用規則，無法定位精確瞬間或判斷出力。車輪移動距離含滑行，鏡頭移動、轉向或點位偏差都會影響結果。</p></details>'+
  '<div class="scroll"><table><thead><tr><th>接地步次</th><th>位置 m</th><th>米／步</th><th>步／秒</th><th>km/h</th></tr></thead><tbody></tbody></table></div>';
 const body=box.querySelector('tbody');
 for(const row of rows){
  const tr=body.insertRow(),td=tr.insertCell(),s=(row.i+1)+' · '+(row.foot==='L'?'左':'右');
  if(turn&&row.i>turn.b.i&&row.i<=turn.d.i)tr.className='hit';
  if(demo||!source)td.textContent=s;
  else{
   const b=document.createElement('button');b.textContent=s;
   b.onclick=()=>{
    mode(true);
    const j=q.gates.indexOf(row.t);
    target.value=j>=0?'g'+j:'e'+row.i;
    $('locate').open=true;seekPoint();$('locate').scrollIntoView({block:'center'});
   };td.append(b);
  }
  if(row.error){const cell=tr.insertCell();cell.colSpan=4;cell.textContent=row.error;continue}
  for(const str of [fmt(row.m),fmt(row.d),fmt(row.rate),fmt(row.speed,1)])tr.insertCell().textContent=str;
 }
}
function updateCurve(){
 $('curveDemo').textContent=showCurveDemo?'回到本趟':'看模擬曲線';
 curveReport(showCurveDemo?simulated():r.review,showCurveDemo?30:r.finish,showCurveDemo);
}
function renderMotion(){
 const q=r.review;
 renderCalibration(q);
 $('locate').hidden=!q?.checked||q.method==='single';
 if(!$('locate').hidden){fillTargets(q);if($('locate').open)paintPoint()}
 else $('locate').open=false;
 updateCurve();
}
$('curveDemo').onclick=()=>{showCurveDemo=!showCurveDemo;updateCurve()};
window.addEventListener('resize',updateCurve);

