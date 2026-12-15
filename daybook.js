'use strict';
// Pure training-day and backup operations. All stores belong to the current browser origin.
const daybook=(()=>{
 const G=typeof module!=='undefined'?require('./growth.js'):growth;
 const A=typeof module!=='undefined'?require('./personal.js'):personal;
 const schema='BikeLabTraining/1';
 const colors=['red','pink','mint','blue','orange','purple'];
 const fallback=[{name:'車手 A',helmet:'mint',course:30},{name:'車手 B',helmet:'blue',course:30}];
 const defaultProfile=n=>fallback.find(x=>x.name===n)||{name:n,helmet:'mint',course:30};
 function clean(p){
  const string=(s,len)=>typeof s==='string'&&s.trim().length<=len&&!/[\u0000-\u001f]/.test(s);
  const valid=(v,lo,hi)=>v==null||Number.isFinite(v)&&v>=lo&&v<=hi;
  if(!p||!string(p.name,48)||!p.name.trim()||!string(p.bike??'',48)||!colors.includes(p.helmet)||
    ![30,50].includes(p.course)||!valid(p.height,30,250)||!valid(p.weight,3,250))throw Error('請檢查車手代號、身高、體重、車款與距離。');
  return {name:p.name.trim(),helmet:p.helmet,course:p.course,bike:(p.bike||'').trim(),height:p.height??null,weight:p.weight??null};
 }
 function profiles(input){
  if(!Array.isArray(input)||input.length>5000)throw Error('車手檔案格式不符。');
  const result=input.map(clean);
  if(new Set(result.map(p=>p.name)).size!==result.length)throw Error('車手代號重複，請換一個代號。');
  return result;
 }
 function roster(saved,records,seed=[]){
  const people=new Map();
  const custom=[...saved,...G.latest(records)].some(x=>!fallback.some(p=>p.name===(x.name??x.rider)));
  for(const p of [...(custom?[]:fallback),...profiles(seed),...profiles(saved)])people.set(p.name,clean(p));
  for(const r of G.latest(records)){
   const name=r.rider.trim();
   if(!people.has(name))people.set(name,clean({...defaultProfile(name),course:r.finish}));
  }
  return people.size?[...people.values()]:fallback.map(clean);
 }
 function summary(records,rider,finish,date){
  const mine=G.latest(records).filter(x=>x.rider.trim()===rider);
  const matching=mine.filter(x=>x.finish===finish);
  const dates=[...new Set(matching.map(x=>x.date))].sort().reverse();
  const rows=matching.filter(x=>x.date===date);
  const methods=A.collect(rows,{rider,finish,method:'field',leg:'all'}).bySource;
  for(const [k,v] of A.collect(rows,{rider,finish,method:'video',leg:'all'}).bySource)methods.set(k,v);
  const best=[];
  for(const [source,group] of methods){
   const chosen=group.reduce((a,b)=>a.seconds<b.seconds?a:b);
   best.push({...chosen,source,nRuns:group.length});
  }
  const pending=rows.filter(r=>r.review&&!r.review.checked);
  return {dates,rows,best,pending,other:mine.filter(r=>r.finish!==finish&&r.date===date).length};
 }
 function snapshot(people,records){
  const entries=G.latest(records);
  if(!Array.isArray(records))throw Error('訓練紀錄格式錯誤。');
  // A damaged saved entry must not disappear behind a successful backup message.
  for(const r of records)if(!r?.example&&!G.latest([r]).length)throw Error('含無法辨識的紀錄，請保留原資料，先檢查個別紀錄。');
  return {version:schema,created:new Date().toISOString(),profiles:profiles(people),records:entries};
 }
 function prepare(data,records,saved){
  let persons=[],incoming;
  if(data?.version===schema){persons=profiles(data.profiles);incoming=data.records}
  else if(data?.version==='DuoRider/1')incoming=data.records;
  else if(data?.version==='BikeLabDuo/1')incoming=[data];
  else throw Error('請選本程式匯出的訓練備份、車手或單趟 JSON。');
  if(!Array.isArray(records))throw Error('本機紀錄無法讀取。');
  const {additions,skipped}=G.merge(records,incoming);
  const existing=profiles(saved),known=new Set(existing.map(p=>p.name));
  const fresh=persons.filter(p=>!known.has(p.name));
  return {records:[...additions,...records],profiles:profiles([...existing,...fresh]),added:additions.length,skipped,
    created:fresh.length,kept:persons.length-fresh.length};
 }
 function commit(store,recordKey,profileKey,plan){
  const before=store.getItem(profileKey);
  const ps=JSON.stringify(plan.profiles),rs=JSON.stringify(plan.records);
  if(plan.created)store.setItem(profileKey,ps);
  try{if(plan.added)store.setItem(recordKey,rs)}
  catch(e){
   if(plan.created){if(before==null)store.removeItem(profileKey);else store.setItem(profileKey,before)}
   throw e;
  }
 }
 return {clean,profiles,roster,summary,snapshot,prepare,commit,schema,colors,defaultProfile};
})();
if(typeof module!=='undefined')module.exports=daybook;
