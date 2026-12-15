'use strict';
function auditPage(api){
 const {v,node,btn,text,error,safe,frame,goto,tick,save,csv,rec}=api,M=labMath;
 const work=$('lWork'),ctx=$('lContext'),q=rec.review;
 const a=api.old||{gates:[null,null,null],events:[],angles:[],points:[],check:null,known:null,counted:false,measured:false,limit:null};
 api.data(a);
 const C=[0,10,rec.finish],newStamp=()=>+frame().toFixed(6);
 const deg=x=>Number.isFinite(x)?text(x,1)+'°':'—';
 work.innerHTML='<div class="lIntro"><b>獨立核對 · '+rec.finish+' 米</b><p>先用原片自行標記，完成後才展開對照。此頁另存，不會覆蓋訓練成績。若要第二人獨立標記，請使用新的瀏覽器設定檔。</p></div>'+
  '<section class="lPanel"><h2>過線與接地</h2><small>全程以同一輪胎過線。左右腳每次有效推進各記一步，滑行與煞車略過。</small><div id="auditGates"></div>'+
  '<div class="lRow" id="addReference"></div><div id="handInfo"></div><details><summary>檢查與移除人工步伐</summary><div id="handMarks"></div></details>'+
  '<label class="lCheck"><input type="checkbox" id="handDone">已獨立數完三條線之間的步伐</label>'+
  '<label class="lCheck"><input type="checkbox" id="trackDone">已在現場量過這三條線的距離</label></section>'+
  '<section class="lPanel"><h2>計時器核對</h2><small>輸入另一份獨立的電子計時讀數。請確認起跑計時的觸發方式相同。</small><div class="two"><label>10 米累計秒數<input type="number" id="refTen" step=".001"></label><label>終點累計秒數<input type="number" id="refEnd" step=".001"></label></div></section>'+
  '<section class="lPanel"><h2>影像校正</h2><div class="lRow"><button id="angleMode">姿勢角度</button><button id="spaceMode">距離校正</button></div>'+
  '<div id="geometry"></div><p id="geometryHint" class="lInfo"></p><div id="geoActions" class="lRow"></div><div id="geoHistory"></div></section>'+
  '<section class="lPanel"><button id="scoreNow" class="lMainBtn">展開核對報告</button><div id="scoreDetails"></div></section>';
 const names={trunk:'軀幹傾角',shoulder:'肩線傾角',knee:'膝關節夾角'};
 const tips={trunk:['肩膀中點','髖部中點'],shoulder:['畫面左側肩膀','畫面右側肩膀'],knee:['髖部','膝蓋','腳踝']};
 let tool='none',kind='trunk',picked=[],stamp=null,opened=false;
 const audited=()=>a.gates.every(Number.isFinite);
 function mutate(){
  save();if(opened)report();
 }
 function refresh(){
  const box=$('auditGates');box.replaceChildren();
  C.forEach((meters,i)=>{
   const row=node('div',null,'markRow'),t=a.gates[i];
   const go=btn(Number.isFinite(t)?text(t)+' 秒':'未標',()=>goto(t),'stamp');
   go.disabled=!Number.isFinite(t);
   row.append(btn('標 '+meters+' 米',()=>{
    const t=newStamp();
    if(a.gates.some((x,j)=>x!=null&&(j<i&&x>=t||j>i&&x<=t)))throw Error('時間順序不符，請先清除舊標記。');
    a.gates[i]=t;a.counted=false;refresh();mutate();
   },'','ag'+i),go,btn('清除',()=>{a.gates[i]=null;a.counted=false;refresh();mutate()},'link'));
   box.append(row);
  });
  $('handInfo').textContent='人工標記 '+a.events.length+' 步'+(audited()?' · 線內 '+M.countSegment(a.events,a.gates[0],a.gates[2]).length+' 步':'');
  $('handDone').checked=a.counted;$('handDone').disabled=!audited()||!a.events.length;
  $('trackDone').checked=a.measured;
  const list=$('handMarks');list.replaceChildren();
  a.events.forEach((e,i)=>{
   const row=node('div',null,'lRow');
   row.append(btn((i+1)+' · '+(e.foot==='L'?'左':'右')+'腳 '+text(e.t)+' 秒',()=>goto(e.t)),
    btn('移除',()=>{a.events.splice(i,1);a.counted=false;refresh();mutate()},'link'));
   list.append(row);
  });
 }
 for(const foot of ['L','R'])$('addReference').append(btn(foot==='L'?'＋ 左腳':'＋ 右腳',()=>{
  const t=newStamp();
  if(a.events.some(x=>Math.abs(x.t-t)<.04))throw Error('此處已有標記，請先核對或移除。');
  a.events.push({t,foot});a.events.sort((x,y)=>x.t-y.t);a.counted=false;refresh();mutate();
 },'','hand'+foot));
 for(const [id,key] of [['handDone','counted'],['trackDone','measured']])$(id).onchange=e=>{a[key]=e.target.checked;mutate()};
 for(const [id,key] of [['refTen','ten'],['refEnd','end']]){
  $(id).value=a[key]??'';
  $(id).oninput=e=>{const n=e.target.valueAsNumber;a[key]=n>0?n:null;mutate()};
 }
 function pixels(points){return points.map(([x,y])=>[x*v.videoWidth,y*v.videoHeight])}
 function geoHint(){
  const next=tool==='angle'?tips[kind][picked.length]:['0 米線','10 米線',rec.finish+' 米線','第四個已知距離的位置'][picked.length];
  ctx.textContent=tool==='none'?'獨立標記模式':next?'請點選'+next:'點選完成，請保留或重新標記';
  $('geometryHint').textContent=ctx.textContent;
  api.dots(picked);
 }
 function history(){
  const h=$('geoHistory');h.replaceChildren();
  if(tool==='angle'){
   a.angles.forEach((x,i)=>h.append(btn(names[x.kind]+' · '+text(x.t)+' 秒 · '+deg(x.manual),()=>{goto(x.t);picked=x.points.slice();kind=x.kind;stamp=x.t;$('angleKind').value=kind;geoHint()}),
    btn('移除',()=>{a.angles.splice(i,1);history();mutate()},'link')));
  }else if(a.check!=null)h.append(node('small','已保留第四點 '+text(a.known,2)+' 米，展開報告查看偏差。'));
 }
 function start(type){
  tool=type;picked=[];stamp=null;
  const g=$('geometry'),actions=$('geoActions');actions.replaceChildren();
  $('angleMode').classList.toggle('on',type==='angle');$('spaceMode').classList.toggle('on',type==='space');
  if(type==='angle'){
   g.innerHTML='<label>量測項目<select id="angleKind"><option value="trunk">軀幹：肩膀中點、髖部中點</option><option value="shoulder">肩線：畫面左、右肩膀</option><option value="knee">側拍：髖、膝、踝</option></select></label><small>選好一格再點關節。膝角要使用和模型相同的腿。下方只作 2D 投影對照。</small>';
   $('angleKind').value=kind;$('angleKind').onchange=e=>{kind=e.target.value;picked=[];stamp=null;geoHint()};
  }else{
   g.innerHTML='<p>固定鏡頭，同一直線。前三點用於透視換算，第四點用另一個現場量過的距離驗證。全部點位必須來自同一格。</p><label>第四點位置（米）<input type="number" id="knownM" min="0" step=".01"></label>';
   $('knownM').value=a.known??'';
  }
  actions.append(btn('重選',()=>{picked=[];stamp=null;geoHint()}),btn('保留量測',()=>{
   if(stamp==null||Math.abs(stamp-frame())>.003)throw Error('已移動影片，請在同一格重新標記。');
   if(tool==='angle'){
    if(picked.length!==tips[kind].length)throw Error('請先完成所有關節點。');
    const manual=M.angle(pixels(picked),kind);
    if(kind==='shoulder'&&picked[0][0]>=picked[1][0])throw Error('肩線請從畫面左肩點到右肩。');
    a.angles=a.angles.filter(x=>x.kind!==kind||Math.abs(x.t-stamp)>.003);
    a.angles.push({kind,t:stamp,manual,points:picked.slice()});
   }else{
    if(picked.length!==4)throw Error('請先完成四個點。');
    const known=$('knownM').valueAsNumber;
    if(!(known>0&&known<rec.finish&&Math.abs(known-10)>.01))throw Error('第四點需在場內，且不同於原本三條線。');
    const predicted=projection(picked.slice(0,3),rec.finish)(picked[3]);
    a.check=predicted;a.known=known;a.points=picked.slice();a.pointTime=stamp;
   }
   picked=[];stamp=null;geoHint();history();mutate();
  },'primary','keepGeo'));
  geoHint();history()
 }
 $('angleMode').onclick=()=>start('angle');$('spaceMode').onclick=()=>start('space');
 api.tap((x,y,t)=>{
  if(tool==='none')throw Error('請先選擇角度或距離校正。');
  if(stamp==null||Math.abs(stamp-t)>.003){picked=[];stamp=t}
  if(picked.length>=(tool==='angle'?tips[kind].length:4))throw Error('請先保留量測或重選。');
  picked.push([x,y]);geoHint();
 });
 api.listen(t=>{if(stamp!=null&&Math.abs(t-stamp)>.003){picked=[];stamp=null;geoHint()}});
 function report(){
  opened=true;
  const dest=$('scoreDetails');dest.replaceChildren();
  const output=[['項目','程式','人工參考','差異','說明']];
  const delta=(d,unit=' 秒')=>d==null?'資料不足':text(Math.abs(d))+unit;
  function line(name,measured,ref,diff,unit=' 秒',limit=null){
   const note=diff==null?'資料不足':limit==null?'僅對照':Math.abs(diff)<=limit+1e-8?'落在目標內':'超出目標';
   dest.append(node('p',name+' · '+delta(diff,unit)+'　'+note,diff!=null&&limit!=null&&Math.abs(diff)>limit?'lWarn':'lInfo'));
   output.push([name,measured,ref,diff,unit+' · '+note]);
  }
  if(audited()){
   const z=M.verify(rec,a);
   dest.append(node('h2','人工過線與原有標記'));
   [z.shift,...z.parts.map(p=>p.shift)].forEach((d,i)=>line(C[i]+' 米',q.gates[i],a.gates[i],d,' 秒',.05));
   if(a.ten!=null&&a.end!=null&&a.ten>=a.end)dest.append(node('p','第二組累計讀數應較大，已略過計時比較。','lWarn'));
   else [a.ten,a.end].forEach((value,j)=>{
    if(value!=null)line(C[j+1]+' 米影片與電子計時',a.gates[j+1]-a.gates[0],value,a.gates[j+1]-a.gates[0]-value,' 秒',.05)
    if(value!=null&&Number.isFinite(rec.times[j]))line(C[j+1]+' 米已存讀數與獨立讀數',rec.times[j],value,rec.times[j]-value,' 秒',.05);
   });
   if(rec.clockCandidates?.length){
    dest.append(node('small','原始計時器候選。請先確認跑道，畫面顯示時間與實際過線時間可能不同。'));
    for(const x of rec.clockCandidates)if(Number.isFinite(x?.t)&&Number.isFinite(x?.value))
     dest.append(btn(text(x.value)+' 秒 · 回看讀數',()=>goto(x.t)));
   }
   if(a.counted){
    if(q.events.some(e=>!e.auto))dest.append(node('p','程式清單含人工編輯，不能當作純 AI 準確度。','lWarn'));
    for(const p of z.parts){
     const s=p.score;
     dest.append(node('h2',p.meters+' 米段 · 程式 '+p.n+' 步／人工 '+p.m+' 步'),
      node('small','時間在 0.10 秒內 '+s.pairs+' 對，其中左右腳同側 '+s.ok+' 對。已配對平均絕對時差 '+delta(s.mae)));
     output.push([p.meters+' 米步數',p.n,p.m,p.n-p.m,'步'],[p.meters+' 米時間及腳別',s.ok,s.ref,s.ok-s.ref,'同側配對']);
     if(p.raw){
      dest.append(node('small','原始候選 '+p.raw.n+' 步，時間與腳別都符合 '+p.raw.ok+' 步。'));
      output.push([p.meters+' 米原始候選腳別及時間',p.raw.ok,p.raw.ref,p.raw.ok-p.raw.ref,'同側配對']);
     }
     if(p.rateError!=null)line('步頻 '+text(p.rate,2)+' 步／秒',p.rate,p.referenceRate,p.rateError*100,'%',3);
     if(a.measured&&p.lengthError!=null)line('平均步幅 '+text(p.length,2)+' 米',p.length,p.referenceLength,p.lengthError*100,'%',5);
     else dest.append(node('small','距離未確認或沒有足夠步數，不比較步幅。'));
     for(const [key,label] of [['missing','可能漏步'],['extra','額外候選'],['mistakes','腳別不同']])
      for(const e of s[key])dest.append(btn(label+' '+text(e.t),()=>goto(e.t)));
    }
    dest.append(node('small','兩組均用同一人工時間窗。這裡比較的是計步誤差對平均值的影響，沒有直接量到單步距離。'));
   }else dest.append(node('small','未完成人工計步，略過步頻與平均步幅驗證。'));
  }else dest.append(node('small','還未標齊三條線，先看角度和距離。'));
  for(const x of a.angles){
   const z=M.angleCheck(posture.record(q),x.t,x.kind,pixels(x.points));
   line(names[x.kind]+' '+text(x.t)+' 秒 · 人工 '+deg(z.manual)+'／模型 '+deg(z.ai)+(z.side?' · '+z.side+'側':''),z.ai,z.manual,z.error,'°',5)
  }
  if(a.check!=null)line('第四點 · 換算 '+text(a.check,2)+' 米／實測 '+text(a.known,2)+' 米',a.check,a.known,a.check-a.known,' 米');
  dest.append(node('small','本趟的對照只適用這支影片。參考標記需由另一人獨立完成才適合用來驗收。'),btn('匯出核對 CSV',()=>csv('BikeLab-Check.csv',output),'lMainBtn','auditCSV'));
 }
 $('scoreNow').onclick=safe(report);refresh();ctx.textContent='獨立標記模式';
}
