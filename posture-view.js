'use strict';
const poseView=(()=>{
 const el=(name,text,cls)=>{
  const e=document.createElement(name);
  if(text!=null)e.textContent=text;
  if(cls)e.className=cls;
  return e;
 };
 const num=(v,d=1)=>Number.isFinite(v)?(Math.round((v+1e-8)*10**d)/10**d).toFixed(d):'—';
 const unit=v=>num(v)+'°';
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b};
 function tile(parent,name,value,description){
  const item=el('div');
  item.append(el('small',name),el('b',value),el('small',description));
  parent.append(item);
 }
 function graph(host,s,metric,seek){
  const {trace}=s;
  const points=trace.map(([t,...values])=>[t,values[metric-1]]);
  const ys=points.map(x=>x[1]).filter(Number.isFinite);
  if(!ys.length)return;
  const w=340,h=152;
  const low=Math.min(...ys),high=Math.max(...ys),pad=Math.max(2,(high-low)*.12);
  const y=v=>h-30-(v-low+pad)/(high-low+2*pad)*(h-47);
  const x=t=>42+(t-s.from)/(s.to-s.from)*(w-60);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
  svg.setAttribute('role','img');svg.setAttribute('aria-label','角度隨影片時間變化，缺少偵測的區間留白');
  const add=(name,attrs,str)=>{
   const tag=document.createElementNS(svg.namespaceURI,name);
   for(const [k,v] of Object.entries(attrs))tag.setAttribute(k,v);
   if(str!=null)tag.textContent=str;svg.append(tag);return tag;
  };
  for(let i=0;i<3;i++){
   const v=low-pad+i*(high-low+2*pad)/2;
   add('line',{x1:40,x2:w-10,y1:y(v),y2:y(v),stroke:'#d5e5de'});
   add('text',{x:35,y:y(v)+4,'text-anchor':'end'},Math.round(v)+'°');
  }
  for(let i=0;i<3;i++){
   const t=s.from+i*(s.to-s.from)/2;
   add('text',{x:x(t),y:h-7,'text-anchor':i===2?'end':i===0?'start':'middle'},num(t,2)+' s');
  }
  const med=posture.quantile(ys);
  add('line',{x1:40,x2:w-10,y1:y(med),y2:y(med),stroke:'#ce7826','stroke-width':1.5,'stroke-dasharray':'4 3'});
  let d='',last=null;
  points.forEach(([t,v])=>{
   if(v===null){last=null;return}
   d+=(last!=null&&t-last<=.1?' L':' M')+x(t).toFixed(2)+' '+y(v).toFixed(2);
   last=t;
  });
  add('path',{d,fill:'none',stroke:'#087668','stroke-width':2,'stroke-linejoin':'round'});
  const cursor=add('circle',{r:4.5,fill:'#113934',stroke:'white','stroke-width':1.5});
  const info=el('small',null,'poseCursor');
  const slider=el('input');slider.type='range';slider.min=0;slider.max=points.length-1;slider.step=1;
  slider.setAttribute('aria-label','選取姿勢取樣時刻');
  function inspect(index,move){
   const [t,v]=points[index];
   cursor.setAttribute('visibility',v==null?'hidden':'visible');
   cursor.setAttribute('cx',x(t));cursor.setAttribute('cy',v==null?0:y(v));
   slider.value=index;
   info.textContent=num(t,3)+' 秒 · '+(v==null?'取樣不足':unit(v))+'　橘線代表中位數';
   if(move&&seek)seek(t);
  }
  slider.oninput=()=>inspect(+slider.value,true);
  svg.onclick=e=>{
   const rect=svg.getBoundingClientRect(),sx=(e.clientX-rect.left)*w/rect.width;
   const idx=points.reduce((a,p,i)=>Math.abs(x(p[0])-sx)<Math.abs(x(points[a][0])-sx)?i:a,0);
   inspect(idx,true);
  };
  const peak=points.reduce((a,p,i)=>p[1]!=null&&(points[a][1]==null||Math.abs(p[1]-med)>Math.abs(points[a][1]-med))?i:a,0);
  inspect(points.findIndex(row=>row[1]!=null),false);
  host.append(svg,info,slider);
  if(seek)host.append(button('查看偏離中位數最多的一格',()=>inspect(peak,true)));
 }
 function render(parent,q,finish,seek=null,mode='detail',initialPart='all'){
  if(!q)return;
  const has=posture.valid(posture.record(q));
  if(!has){
   if(q.events?.length&&mode==='detail')parent.append(el('small','尚無姿勢資料。請用 0.7 重新分析原片，手動計步無法推算角度。','poseEmpty'));
   return;
  }
  const panel=el('details',null,'posePanel');
  const headline=el('summary'),content=el('div',null,'poseBody');
  panel.append(headline,content);parent.append(panel);
  let part=initialPart,metric=1;
  function paint(){
   const s=posture.summary(q,part),side=s.view==='side';
   const viewpoint=side?'側拍':s.view==='rear'?'背拍':'角度待查';
   headline.textContent='姿勢分析 · '+viewpoint+(q.checked?' · '+(part==='all'?'全程':part==='first'?'前 10 米':'後 '+(finish-10)+' 米'):'');
   content.replaceChildren();
   if(q.checked&&q.gates.every(Number.isFinite)){
    const tabs=el('div',null,'poseTabs');
    for(const [key,name] of [['all','全程'],['first','前 10 米'],['last','後 '+(finish-10)+' 米']]){
     const b=button(name,()=>{part=key;metric=1;paint()});
     b.setAttribute('aria-pressed',String(key===part));tabs.append(b);
    }
    content.append(tabs);
   }
   if(s.n)content.append(el('small',(q.mock?'模擬資料':(s.model==='yolo'?'YOLO11m':'MediaPipe')+' · '+(q.checked?'已核對步伐':'AI 候選'))+' · 最長連蹬 '+s.n+' 步'),
    el('small',num(s.from,2)+'–'+num(s.to,2)+' 秒 · 可用 '+s.good+' ／ '+s.total+' 格'));
   if(s.pending)content.append(el('small','其中 '+s.pending+' 步的腳別待查，相關間隔不計入左右節奏。'));
   if(s.error)content.append(el('p',s.error,'poseAlert'));
   if(!s.error){
    const first=side?(s.facing?'軀幹前傾':'軀幹傾斜'):'軀幹側傾';
    const second=side?'膝關節夾角':'肩線傾斜';
    const group=el('div',null,'poseTiles');
    tile(group,first,unit(s.angle),s.facing?'相對畫面垂直線，朝前為正':'相對畫面垂直線，向右為正');
    tile(group,second,s.joint?unit(s.joint.mid):'—',s.joint?(side?'取較清楚的'+s.near+'側，伸直為 180°':'向畫面右側下斜為正'):'清楚的影格不足');
    tile(group,side?'傾角變動範圍':'側擺變動範圍',unit(s.spread),'中間 80% · '+unit(s.low)+' 至 '+unit(s.high));
    tile(group,'回腿相對抬升',s.lift==null?'—':num(s.lift,0)+'%',s.lift==null?'至少需 3 筆清楚的回腿樣本':'相對軀幹長度 · '+s.lifts+' 筆');
    content.append(group);
    if(!s.joint)metric=1;
    const chart=el('div',null,'posePlot'),tabs=el('div',null,'poseTabs');
    for(const [i,name] of [[1,first],[2,second]]){
     const b=button(name,()=>{metric=i;paint()});b.disabled=i===2&&!s.joint;
     b.setAttribute('aria-pressed',String(i===metric));tabs.append(b);
    }
    content.append(tabs,chart);graph(chart,s,metric,seek);
    content.append(el('small',side?(s.facing?'側拍不評估左右側擺。':'車頭方向不明，只顯示畫面傾斜角。'):'背拍不顯示前傾和膝角，這兩項需要正側面影片。'));
   }
   const rhythm=el('div',null,'poseRhythm');
   if(s.timing){
    const t=s.timing;
    rhythm.append(el('b',t.diff<=1000/(q.samples?.fps||30)+.001?'換腳差在一格以內，無法分辨':'左右換腳間隔差約 '+num(t.diff,0)+' 毫秒'),el('small','左 → 右 '+num(t.lr,0)+' 毫秒　右 → 左 '+num(t.rl,0)+' 毫秒'));
   }else rhythm.append(el('small','換腳節奏需要左右兩個方向各 3 次清楚的交替。'));
   content.append(rhythm,el('small','角度取畫面投影中位數。回腿以髖到踝的垂直距離變化估算，取兩步一週期的中間 80% 幅度。拍攝角度、手震和遮擋都會影響結果。'));
   content.append(el('small','只比較同視角、同模型的影片。30 fps 一格約 33 毫秒，換腳時間不能代表推力或受傷風險。'));
  }
  paint();panel.open=mode==='open';
 }
 function demo(side){
  const rows=[],events=[];
  for(let i=0;i<181;i++){
   const wave=Math.sin(i*Math.PI/7.5),sway=Math.cos(i*Math.PI/7.5);
   rows.push([Math.round(i*1000/30),side?18:80,side?9:48,
    Math.round(side?300+45*wave:65*wave),side?null:Math.round(sway*70),
    Math.round(1230+260*sway),Math.round(1230-260*sway),Math.round(98+19*wave),Math.round(98-19*wave),25,1]);
  }
  for(let i=0;i<24;i++)events.push({t:.1+i*.25,foot:i%2?'R':'L'});
  return {mock:true,posture:{v:1,model:'mp',rows},events,checked:true,gates:[0,2.5,6]};
 }
 return {render,demo};
})();
