(()=>{
const book=document.querySelector('.folio'), img=book.querySelector('img'), screen=book.querySelector('canvas'), controls=book.querySelector('.binding'), prev=book.querySelector('.prev'), next=book.querySelector('.next'), play=book.querySelector('.play'), count=book.querySelector('output'), note=book.querySelector('.hand-note')
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const W=1200,H=800,M=W/2,PI=Math.PI
function paper(w=W,h=H){let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
function drawings(){
 const src=paper();src.drawImage(img,0,0,W,H)
 const color=src.getImageData(0,0,W,H).data, gray=new Float32Array(W*H)
 for(let i=0;i<gray.length;i++)gray[i]=.3*color[4*i]+.6*color[4*i+1]+.1*color[4*i+2]
 const pages=[paper(),paper(),paper()],buffers=pages.map(c=>c.createImageData(W,H))
 // Extract construction contours at two scales. Keep paper fibres and gutter across spreads.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const i=y*W+x,j=i*4,v=gray[i],border=Math.min(x,W-1-x,y,H-1-y)
 const edge=border<6?0:Math.max(0,(gray[i-5]+gray[i+5]+gray[i-W*5]+gray[i+W*5])*.25-v)
 const ink=Math.max(0,218-v),fine=Math.min(142,edge*1.2+ink*.13)
 const spine=Math.abs(x-M), keep=border<7||spine<4
 const grain=(Math.random()-.5)*14-14*Math.exp(-spine/15)-10*Math.exp(-border/18)
 const sketch=Math.sin(x*.017+y*.012)+.45*Math.cos(y*.028-x*.009)
 for(let n=0;n<3;n++){
 const out=buffers[n].data
 const line=n===0?fine*(sketch<-.55?.17:.94):n===1?fine*.63+ink*.44:ink*.88
 const tint=keep?.9:n===2?.46:0
 for(let k=0;k<3;k++)out[j+k]=([246,231,209][k]+grain-line)*(1-tint)+color[j+k]*tint
 out[j+3]=255
 }
 }
 pages.forEach((c,n)=>c.putImageData(buffers[n],0,0))
 return [...pages.map(c=>c.canvas),src.canvas]
}
const captions=['o primeiro traço.','as ideias se encontram.','a conversa ganha cor.','conectar, não complicar.']
let pages,idx=0,visible=false,auto=!motion.matches,busy=false,timer,frame,finish
screen.width=1320;screen.height=960
const ctx=screen.getContext('2d');ctx.translate(60,80)
function clear(){ctx.clearRect(-60,-80,1320,960)}
function still(){clear();ctx.drawImage(pages[idx],0,0)}
function flip(a,b,t){
 clear()
 ctx.drawImage(a,0,0,M,H,0,0,M,H);ctx.drawImage(b,M,0,M,H,M,0,M,H)
 const wave=Math.sin(t*PI),angle=PI*t
 const edge=M+M*Math.cos(angle),shadow=wave*130
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip()
 const shade=ctx.createLinearGradient(edge-shadow-1,0,edge+shadow+1,0)
 shade.addColorStop(0,'transparent');shade.addColorStop(.5,'rgba(64,37,16,'+wave*.34+')');shade.addColorStop(1,'transparent')
 ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);ctx.restore()
 // Project narrow strips of a flexible sheet around the spine. The free corner lifts first.
 const front=t<.5,src=front?a:b
 let last=M
 for(let s=0;s<M;s+=3){
 const u=(s+3)/M, bend=.32*wave*Math.sin(PI*u), flutter=Math.sin(PI*4*t)*u*u*wave
 const x=M+M*u*Math.cos(angle+(front?-1:1)*bend)
 const rise=wave*(55*u+18*Math.sin(PI*u))+flutter*13
 const y=-rise, height=H+rise+wave*28*u
 const left=Math.min(x,last),width=Math.abs(x-last)+.85
 ctx.drawImage(src,front?M+s:M-s-3,0,3,H,left,y,width,height)
 const light=wave*(.24*Math.cos(PI*1.45*u+angle)-.045)
 ctx.fillStyle=light>0?'rgba(255,250,225,'+light+')':'rgba(64,38,18,'+(-light)+')'
 ctx.fillRect(left,y,width,height)
 last=x
 }
}
function update(){
 count.textContent=(idx+1)+' / 4';note.textContent=captions[idx]
 prev.disabled=busy||idx===0;next.disabled=busy||idx===3
 play.textContent=auto?'Pausar':idx===3?'Rever':'Reproduzir'
}
function schedule(){
 clearTimeout(timer);if(visible&&auto&&!busy&&idx<3)timer=setTimeout(()=>turn(idx+1),idx===0?2500:3400)
}
function turn(to){
 if(busy||to<0||to>3)return
 clearTimeout(timer);busy=true;update()
 const start=performance.now(),lo=Math.min(idx,to),hi=Math.max(idx,to)
 finish=()=>{cancelAnimationFrame(frame);idx=to;busy=false;if(idx===3)auto=false;still();update();schedule()}
 if(motion.matches)return finish()
 function draw(now){
 let t=Math.min(1,(now-start)/1450)
 if(t>=1)return finish()
 let phase=t*t*(3-2*t)+.018*Math.sin(t*PI*6)*Math.sin(t*PI)
 flip(pages[lo],pages[hi],to>idx?phase:1-phase)
 frame=requestAnimationFrame(draw)
 }
 frame=requestAnimationFrame(draw)
}
function manual(step){if(busy||idx+step<0||idx+step>3)return;auto=false;turn(idx+step)}
prev.onclick=()=>manual(-1);next.onclick=()=>manual(1)
play.onclick=()=>{if(idx===3&&!busy){idx=0;still();auto=true}else auto=!auto;update();schedule()}
const surface=screen.parentElement;let down
surface.onpointerdown=e=>{down=[e.clientX,e.clientY]}
surface.onpointercancel=()=>down=null
surface.onpointerup=e=>{if(!down)return;const dx=e.clientX-down[0],dy=e.clientY-down[1];down=null;if(Math.abs(dy)>Math.abs(dx)+6)return
 manual(Math.abs(dx)>20?(dx<0?1:-1):(e.offsetX<surface.clientWidth/2?-1:1))}
motion.addEventListener('change',()=>{if(motion.matches&&pages){auto=false;if(busy)finish();update();schedule()}})
let inView=false
function visibility(){visible=inView;if(!visible&&busy)finish();schedule()}
async function init(){
 await img.decode();pages=drawings();still();screen.hidden=false;img.style.opacity=0;controls.hidden=false;update()
 function measure(){const r=book.getBoundingClientRect();const inside=Math.min(innerHeight,r.bottom)-Math.max(0,r.top)>=Math.min(innerHeight,r.height)*.4;if(inside!==inView){inView=inside;visibility()}}
 addEventListener("scroll",measure,{passive:true});addEventListener("resize",measure);measure()
}
if(img.complete)init().catch(()=>{});else img.addEventListener('load',()=>init().catch(()=>{}),{once:true})
})()
