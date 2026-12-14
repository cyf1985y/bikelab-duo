'use strict';
// At maximal shoe separation the lower shoe can still be finishing the
// previous push. Use the returning shoe and its descent in rear footage.
// Never add steps, infer across a tracking break or edit manual events.
function rearContacts(state,data){
 const {rawFrames,A,t0,fps}=state;
 if(A.view!=='rear'||!state.track||!data.events.length||data.events.some(e=>!e.auto))return data;
 const signal=rawFrames.map(({lm})=>{
  if(!lm)return null;
  const x=j=>lm[j*3],y=j=>lm[j*3+1],v=j=>lm[j*3+2];
  const size=(y(23)+y(24)-y(11)-y(12))/2;
  if(size<10||Math.min(v(11),v(12),v(23),v(24))<.4)return null;
  // Restrict this estimator to an unmirrored rear pose. A single
  // side switch in the skeleton should not flip a whole stroke.
  if(x(12)-x(11)<.15*size||x(24)-x(23)<.08*size)return null;
  const dy=[27,29,31].filter(j=>Math.min(v(j),v(j+1))>=.35)
   .map(j=>(y(j)-y(j+1))/size).sort((a,b)=>a-b);
  if(dy.length<2)return null;
  return (dy[0]+dy.at(-1))/2;
 });
 const peaks=data.events.map(e=>Math.round((e.t-t0)*fps));
 const evidence=peaks.map((i,k)=>{
  const near=[i-1,i,i+1].filter(j=>j>=0&&signal[j]!=null&&Math.abs(signal[j])>=.1);
  if(near.length<2||near.some(j=>signal[j]*signal[near[0]]<=0))return null;
  const side=signal[near[0]]>0?'R':'L';
  // Require a decrease in separation before assigning a returning foot.
  const base=Math.max(...near.map(j=>Math.abs(signal[j])));
  const stop=Math.min(signal.length-1,i+Math.round(.17*fps),(peaks[k+1]??Infinity)-1);
  for(let j=i+1;j<=stop;j++){
   if(!rawFrames[j].lm)break;
   if(signal[j]==null)continue;
   if(signal[j]*Math.sign(signal[near[0]])<=base*.32)
    return {side,delta:Math.round((j-i)/2)};
  }
  return null;
 });
 const events=data.events.map(e=>({...e,sidePending:true}));
 let flips=0,shifted=0,begin=0;
 while(begin<events.length){
  let end=begin+1;
  while(end<events.length&&events[end].t-events[end-1].t<.8&&
    !rawFrames.slice(peaks[end-1],peaks[end]+1).some(f=>!f.lm))end++;
  const votes=evidence.slice(begin,end).map((obs,k)=>obs&&obs.side===events[begin+k].foot?1:obs?-1:0).filter(Boolean);
  const same=votes.filter(x=>x>0).length;
  if(votes.length>=3&&Math.max(same,votes.length-same)>=.8*votes.length){
   const invert=same<votes.length/2;
   for(let i=begin;i<end;i++){
    const e=events[i],obs=evidence[i];
    if(invert){e.foot=e.foot==='L'?'R':'L';flips++}
    if(!obs||obs.side!==e.foot)continue;
    e.sidePending=false;
    const t=e.t+obs.delta/fps;
    if((data.events[i+1]?.t??Infinity)-t>=.12-1e-6){
     e.peak=e.t;e.t=t;shifted++;
    }
   }
  }
  begin=end;
 }
 return {...data,events,rear:true,coverage:data.coverage+' 背拍依回腿方向推估腳別，請慢放確認。',
  contactStats:{flips,shifted,pending:events.filter(e=>e.sidePending).length}};
}
function swapAutoFeet(q){
 if(!q?.events?.length||q.events.some(e=>!e.auto))throw Error('有手動步伐，請到進階模式逐步修正。');
 q.events=q.events.map(e=>({...e,foot:e.foot==='L'?'R':'L'}));
 q.swapped=!q.swapped;q.checked=false;q.resolved=[];
}
if(typeof module!=='undefined')module.exports={rearContacts,swapAutoFeet};
