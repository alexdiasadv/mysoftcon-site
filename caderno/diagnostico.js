(()=>{
 const f=document.getElementById('diagnostic'),c=document.createElement('canvas'),g=c.getContext('2d')
 if(!g||!window.ResizeObserver)return
 c.setAttribute('aria-hidden','true');f.prepend(c)
 const fields=[...f.querySelectorAll('input,select,textarea')]
 function render(){
 let seed=32841
 const rand=()=>((seed=seed*16807%2147483647)/2147483647-.5)
 const w=f.clientWidth,h=f.clientHeight,r=Math.min(2,window.devicePixelRatio||1)
 c.width=(w+30)*r;c.height=(h+30)*r;c.style.width=w+30+'px';c.style.height=h+30+'px'
 g.scale(r,r);g.translate(15,15);g.lineCap='round'
 function stroke(x,y,X,Y,outer){
 let len=Math.hypot(X-x,Y-y)
 g.save();g.translate(x,y);g.rotate(Math.atan2(Y-y,X-x))
 for(let i=0;i<(outer?7:4);i++){
 const drift=outer?2.55:1.45,shift=i===0?0:rand()*drift*3,tail=outer?13:7
 const start=-tail*(rand()+.5),end=len+tail*(rand()+.5)
 g.strokeStyle=i===0?(outer?'#343141':'#58525d'):'#36303e55'
 g.lineWidth=i===0?(outer?1.35:.95):.36+(rand()+.5)*.25
 g.beginPath();g.moveTo(start,shift)
 const bow=rand()*drift*2
 for(let p=start+3;p<end;p+=3){
 const v=p/len
 g.lineTo(p,shift+bow*Math.sin(Math.PI*v)+drift*(.3*Math.sin(v*13+i)+rand()*.3))
 }
 g.stroke()
 }
 g.restore()
 }
 function box(x,y,a,b,outer){
 const k=outer?2.4:1.2
 const pts=[[x,y],[x+a,y+k*rand()],[x+a+k*rand(),y+b],[x+k*rand(),y+b+k*rand()]]
 g.beginPath();pts.forEach(p=>g.lineTo(...p));g.closePath()
 if(outer){g.shadowOffsetX=4*r;g.shadowOffsetY=5*r;g.shadowColor='#45377233'}
 g.fillStyle=outer?'#fcfaf1':'#fffef87a';g.fill();g.shadowColor='transparent'
 pts.forEach((p,i)=>stroke(...p,...pts[(i+1)%4],outer))
 }
 box(0,0,w,h,true)
 for(const field of fields){
 if(!field.offsetWidth)continue
 let x=0,y=0
 for(let el=field;el&&el!==f;el=el.offsetParent){x+=el.offsetLeft;y+=el.offsetTop}
 box(x,y,field.offsetWidth,field.offsetHeight,false)
 }
 }
 f.classList.add('sketch');render()
 const watcher=new ResizeObserver(render);[f,...fields].forEach(el=>watcher.observe(el))
 document.fonts.ready.then(render)
})()
