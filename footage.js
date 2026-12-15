'use strict';
const footage=(()=>{
 const levels={good:'可進行逐步核對',review:'建議分段核對',retry:'建議重選片段'};
 const issues={
  small:['車手太小','選車手較近的時段，拍攝時讓雙腳留在畫面裡。'],
  soft:['鞋部細節弱','查看鞋底與地面的分界。下次可選較亮的場地，穩住鏡頭。'],
  hidden:['兩腳難分辨','可能重疊、遮擋或姿勢模型失去把握。改選雙腳分開的背拍畫面。'],
  cut:['鞋部靠近畫面邊緣','鏡頭稍微拉遠，在鞋底和畫面下緣之間保留空間。'],
  lost:['追蹤中斷或補追','先確認仍是同一位車手。看不清的地方不能當成零步。']
 };
 function el(parent,tag,text='',cls=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e}
 function label(q){return q&&Object.hasOwn(levels,q.level)?levels[q.level]:''}
 const fmt=t=>t.toFixed(2),range=(l,h)=>fmt(l)+'–'+fmt(h)+' 秒';
 function valid(x){
  const n=Number.isFinite;
  return !!(x?.schema==='BikeLabCapture/1'&&label(x)&&n(x.start)&&n(x.end)&&x.end>x.start&&Number.isInteger(x.total)&&x.total>0&&x.total<=605&&
    Number.isInteger(x.usable)&&x.usable>=0&&x.usable<=x.total&&x.issues&&
    Object.keys(issues).every(k=>Array.isArray(x.issues[k])&&Number.isInteger(x.issues[k][0])&&(x.issues[k][0]===0||n(x.issues[k][1])))&&
    Array.isArray(x.bands)&&x.bands.length>0&&x.bands.length<=41&&x.bands.every(b=>Array.isArray(b)&&b.length===5&&b.every(n)&&b[3]>0)&&
    (!x.best||Array.isArray(x.best)&&x.best.length===4&&x.best.every(n)&&x.best[1]>x.best[0]));
 }
 function render(parent,x,seek=null,compact=false){
  if(!valid(x))return;
  const card=el(parent,compact?'details':'section','','filmCheck '+x.level);
  const head=el(card,compact?'summary':'div','','fcHead');
  el(head,'strong',label(x));
  el(head,'span',x.usable+' / '+x.total+' 格可用','fcBadge');
  const tip=el(card,'div','','fcInfo');
  el(tip,'span','範圍 '+range(x.start,x.end));
  el(tip,'span',Number.isFinite(x.height)?'肩至腳踝中位高度 '+x.height+' px':'無法估計車手大小');
  function go(parent,title,at,end,cls=''){
   const node=el(parent,seek?'button':'span',title,cls);
   if(seek){node.type='button';node.onclick=()=>seek(Math.max(x.start,at),Math.min(x.end,end))}
   return node;
  }
  if(x.best){
   const [a,b,good,total]=x.best;
   go(card,(seek?'▶ 回看建議段　':'建議段　')+range(a,b),a,b,'fcBest');
   el(card,'small','這段有 '+good+' / '+total+' 格可用。適合先看落腳，不能代表整趟成績。');
  }else el(card,'p','找不到至少 0.8 秒的連續清楚片段。可重選起點，或保留原區間自行核對。');
  const chart=el(card,'div','','fcBar');
  for(const [a,b,ok,n,t] of x.bands){
   const title=range(a,b)+'，'+ok+' / '+n+' 格可用';
   const block=go(chart,'',Math.max(a,t-.1),Math.max(b,t+.22),ok/n>=.8?'ok':ok/n>=.5?'warn':'poor');
   block.style.flexGrow=n;block.title=title;block.setAttribute('aria-label',title)
  }
  el(card,'small',(seek?'點色帶回看。':'')+'綠色 ≥80%　黃色 ≥50%　灰色 <50% 可用');
  const ordered=Object.keys(issues).filter(k=>x.issues[k][0]).sort((a,b)=>x.issues[b][0]-x.issues[a][0]);
  if(ordered.length){
   const list=el(card,'div','','fcIssues');
   for(const k of ordered){
    const [n,t]=x.issues[k];
    go(list,issues[k][0]+' '+n+' 格'+(seek?' · '+fmt(t)+' 秒':''),t-.16,t+.48);
   }
   el(card,'p',issues[ordered[0]][1]);
  }
  const info=el(card,'details','','fcNotes');
  el(info,'summary','可用格怎麼算？');
  el(info,'small','每秒約取樣 30 格。肩至腳踝在長邊最多 960 像素的檢查畫面中至少 100 像素，雙腳能分辨、鞋部不貼邊且局部細節足夠，才算可用。同格可能有多個問題。細節弱也可能源於低對比。這是畫面提示，不能當成計步準確率。');
  el(info,'small','建議段至少 0.8 秒，至少 75% 可用，且沒有連續三格不可用。整段至少 80% 可用、沒有連續六格不可用且沒有中斷或補追時，才顯示「可進行逐步核對」。');
  return card;
 }
 return {render,valid,label}
})();
if(typeof module!=='undefined')module.exports=footage;
