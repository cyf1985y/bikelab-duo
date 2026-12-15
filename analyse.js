'use strict';
// Each job owns a decoder and model. The caller may abort a clip without
// leaving the model or file references around for the next one.
async function analyseFilm({film,start,end,point,automatic=true,timers=false,signal,progress,wider=false}){
 const frame=document.createElement('iframe');
 frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.title='本機計步';
 const clock=timers?ledTimer.monitor():null;
 let timer,deadline,failed=false;
 const loadEngine=new Promise((resolve,reject)=>{
  frame.onload=resolve;frame.onerror=reject;frame.src='engine.html?v=090';$('quick').append(frame);
 });
 const stopped=new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true}));
 const timeout=new Promise((resolve,reject)=>deadline=setTimeout(()=>reject(Error('timeout')),Math.max(480000,(end-start)*45000)));
 const wait=p=>Promise.race([p,stopped,timeout]);
 try{
  await wait(loadEngine);
  const w=frame.contentWindow,d=w.document;
  timer=setInterval(()=>{
   progress(parseFloat(d.getElementById('busyBar')?.style.width)||0,d.getElementById('busyText')?.textContent||'正在讀取影片…');
  },250);
  const scan=clock?(video,t)=>{if(!failed)try{clock.sample(video,t)}catch{failed=true}}:null;
  await wait(w.reviewFilm(film,start,end,point,automatic?stripeRows:null,scan,wider));
  const state=w.__bikeLab,reads=clock&&!failed?clock.result():[];
  if(!state?.A||!state.rawFrames?.length)return {reads,failed};
  const original=analysisData(state);
  const data=automatic?rearContacts(state,recoverFast(state,original)):original;
  const run=automatic?cadenceWindow(data):null;
  let hints=automatic&&run?suggestGates(state):null;
  if(timers&&run&&!point&&state.A.view==='rear'&&state.stripes?.length){
   hints=crossingHints(stableLines(state.stripes),groundPath(state),state.t0,state.fps);
  }
  return {data,run,hints,reads,failed};
 }finally{
  clearTimeout(deadline);clearInterval(timer);frame.remove();
 }
}
