'use strict';
// Read bright red or green LED digits on dark panels. No image leaves this page.
const ledTimer=(()=>{
 const alphabet=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
 const windows=[[.25,.75,0,.19],[.68,1,.15,.43],[.68,1,.57,.85],[.25,.75,.81,1],[0,.32,.57,.85],[0,.32,.15,.43],[.25,.75,.4,.6]];
 function digit(mask,w,x,y,dx,dy){
  if(dx<.27*dy)return '1';
  if(dx>.93*dy)return '';
  const scores=windows.map(([l,r,t,b])=>{
   const x0=x+Math.floor(l*dx),x1=x+Math.ceil(r*dx),y0=y+Math.floor(t*dy),y1=y+Math.ceil(b*dy);
   let n=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++)n+=mask[j*w+i];
   return n/((x1-x0)*(y1-y0))
  });
  const high=Math.max(...scores);
  if(high<.25)return '';
  const text=scores.map((s,i)=>s>=Math.max(.17,.41*high)?'abcdefg'[i]:'').join('');
  const k=alphabet.indexOf(text);
  return k<0?'':String(k);
 }
 function decode(mask,w,box){
  const {l,r,t,b}=box,dy=b-t+1,dx=r-l+1;
  if(dx<38||dy<11||dx<1.4*dy||dx>5.8*dy||box.n<.06*dx*dy||box.n>.64*dx*dy)return;
  let text='',point=-1,start=-1;
  for(let x=l;x<=r+1;x++){
   let n=0;
   if(x<=r)for(let y=t;y<=b;y++)n+=mask[y*w+x];
   if(n&&start<0)start=x;
   if(n||start<0)continue;
   let top=b,bot=t;
   for(let j=t;j<=b;j++)for(let i=start;i<x;i++)if(mask[j*w+i]){top=Math.min(top,j);bot=Math.max(bot,j)}
   if(bot-top+1<=dy*.32&&top>=t+.57*dy&&point===-1)point=text.length;
   else{
    if(bot-top+1<dy*.6)return;
    const value=digit(mask,w,start,top,x-start,bot-top+1);
    if(!value)return;
    text+=value;
   }
   start=-1;
  }
  if(text.length<3||text.length>5)return;
  // Fixed-width race clocks can omit a visible decimal LED (SS.sss).
  if(point<0&&text.length===5)point=2;
  if(![1,2].includes(point)||![2,3].includes(text.length-point))return;
  const value=Number(text.slice(0,point)+'.'+text.slice(point));
  if(value>0&&value<60)return value;
 }
 // The glow can join adjacent columns on a fixed-pitch, five-digit clock.
 function fixed(mask,w,b){
  const h=b.b-b.t+1,span=b.r-b.l+1;
  if(h<13||span<2.85*h||span>3.72*h)return;
  let text='';
  for(let i=0;i<5;i++){
   const x=b.l+Math.round(span*i/5),end=b.l+Math.round(span*(i+1)/5);
   const k=digit(mask,w,x,b.t,end-x,h);
   if(!k)return;
   text+=k;
  }
  return Number(text)/1000;
 }
 // A saturated green display often has cyan or white segment centres.
 // Within a colour-isolated panel, try several high-luminance cuts.
 function brightDigits(pixels,w,box){
  const W=box.r-box.l+1,H=box.b-box.t+1;
  if(W<42||H<11||H>150||W<1.7*H||W>5.6*H)return;
  const luma=new Uint8Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const k=4*((box.t+y)*w+box.l+x);
   luma[y*W+x]=(pixels[k]+2*pixels[k+1]+pixels[k+2])/4;
  }
  const vals=luma.slice().sort(),hi=vals[Math.floor(.99*vals.length)],lo=vals[Math.floor(.2*vals.length)];
  if(hi-lo<52||hi<135)return;
  const m=new Uint8Array(luma.length),votes=[];
  for(const f of [.58,.68,.77,.85,.91]){
   const b={l:W,r:0,t:H,b:0,n:0};
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    m[y*W+x]=+(luma[y*W+x]>=lo+f*(hi-lo));
    if(!m[y*W+x])continue;
    b.l=Math.min(b.l,x);b.t=Math.min(b.t,y);b.r=Math.max(b.r,x);b.b=Math.max(b.b,y);b.n++;
   }
   const read=decode(m,W,b)||fixed(m,W,b);
   if(read&&read<60)votes.push(read);
  }
  return votes.sort((a,b)=>votes.filter(x=>x===b).length-votes.filter(x=>x===a).length)[0];
 }
 function scan(pixels,w,h){
  const size=w*h,mask=new Uint8Array(size),d=4,W=Math.ceil(w/d),H=Math.ceil(h/d);
  const grid=new Uint8Array(W*H);
  for(let y=0;y<h;y++){
   for(let x=0;x<w;x++){
    const k=y*w+x,p=k*4,r=pixels[p],g=pixels[p+1],b=pixels[p+2];
    if(!(g>132&&g-r>28&&g>=b-6||r>150&&r-g>60&&r-b>48))continue;
    mask[k]=1;grid[(y>>2)*W+(x>>2)]=1;
   }
  }
  const found=[];
  for(let i=0;i<grid.length;i++){
   if(!grid[i])continue;
   const stack=[i];grid[i]=0;
   const box={l:w,r:0,t:h,b:0,n:0};
   while(stack.length){
    const k=stack.pop(),X=k%W,Y=Math.floor(k/W);
    for(let y=Y*d;y<Math.min(h,Y*d+d);y++)for(let x=X*d;x<Math.min(w,X*d+d);x++){
     if(!mask[y*w+x])continue;
     box.l=Math.min(x,box.l);box.r=Math.max(x,box.r);box.t=Math.min(y,box.t);box.b=Math.max(y,box.b);box.n++;
    }
    for(let b=Math.max(0,Y-1);b<=Math.min(H-1,Y+1);b++)
     for(let a=Math.max(0,X-7);a<=Math.min(W-1,X+7);a++){
      const j=b*W+a;if(grid[j]){grid[j]=0;stack.push(j)}
     }
   }
   const val=brightDigits(pixels,w,box)||decode(mask,w,box);
   if(val)found.push({value:val,x:(box.l+box.r)/2/w,y:(box.t+box.b)/2/h});
  }
  return found;
 }
 function vote(reads){
  const groups=[];
  for(const p of reads){
   let g=groups.find(g=>g.value===p.value&&p.t>g.last&&p.t-g.last<.5&&Math.hypot(p.x-g.x,p.y-g.y)<.1);
   if(!g){g={...p,firstX:p.x,firstY:p.y,n:0};groups.push(g)}
   Object.assign(g,{x:p.x,y:p.y,last:p.t,n:g.n+1});
  }
  const stable=groups.filter(g=>g.n>=3&&g.last-g.t>=.2);
  // A timer that continues counting hasn't frozen. Keep the final
  // stable value per burst, even when an earlier number lingered.
  return stable.filter(g=>!stable.some(next=>next.t>g.last&&next.t-g.last<=.5&&
   next.value>g.value&&Math.hypot(next.x-g.x,next.y-g.y)<.1)).map(g=>{
   const transition=reads.some(p=>p.t<g.t&&g.t-p.t<=.55&&p.value<g.value&&
    Math.abs((g.value-p.value)-(g.t-p.t))<.23&&Math.hypot(p.x-g.x,p.y-g.y)<.1);
   return {value:g.value,t:g.t,n:g.n,transition,x:g.firstX,y:g.firstY};
  }).sort((a,b)=>a.t-b.t).slice(0,12);
 }
 function monitor(){
  const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true}),reads=[];
  return {sample(video,t){
   if(!c.dataset.ready){
    const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
    c.width=Math.round(video.videoWidth*scale);c.height=Math.round(video.videoHeight*scale);c.dataset.ready='1';
   }
   ctx.drawImage(video,0,0,c.width,c.height);
   const found=scan(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height);
   if(found.length<=4)for(const p of found)reads.push({...p,t});
  },result:()=>vote(reads)};
 }
 // Only suggest gate times when two independent stop times imply the same start.
 function infer(reads,start,end){
  if(reads.length!==2)return null;
  const [a,b]=reads;
  if(!a.transition||!b.transition||a.value>=b.value||a.t>=b.t)return null;
  const x=a.t-a.value,y=b.t-b.value;
  if(Math.abs(x-y)>.22||Math.min(x,y)<start-.05||b.t>end)return null;
  return [Math.max(start,(x+y)/2),a.t,b.t];
 }
 return {scan,vote,monitor,infer};
})();
if(typeof module!=='undefined')module.exports=ledTimer;
