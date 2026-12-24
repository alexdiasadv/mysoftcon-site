(()=>{
 const get=s=>document.querySelector(s),svg=get('.rota'),pin=get('.pin'),button=get('.nav-cta'),area=get('.mapa')
 function route(){
 const origin=svg.getBoundingClientRect(),a=pin.getBoundingClientRect(),b=button.getBoundingClientRect()
 const small=matchMedia('(max-width:760px)').matches
 const x=a.right-origin.left+9,y=a.top-origin.top+a.height*.35
 const end=b.left+b.width*.5-origin.left,top=b.bottom-origin.top+5
 const w=end-x,h=y-top
 const p=(i,j)=>[x+w*i,y-h*j].join(' ')
 const d=small?
 'M'+p(0,0)+' C'+p(.21,.12)+' '+p(.18,.78)+' '+p(.47,.52)+' S'+p(.99,-.02)+' '+p(1,.82):
 'M'+p(0,0)+' C'+p(.3,.01)+' '+p(.13,.37)+' '+p(.45,.32)+' S'+p(.98,.09)+' '+p(1.02,.37)+' C'+p(1.055,.57)+' '+p(.5,.57)+' '+p(.66,.73)+' S'+p(1,.74)+' '+p(1,.955)
 svg.querySelectorAll('path:not(.ponta)').forEach(el=>el.setAttribute('d',d))
 get('.ponta').setAttribute('transform','translate('+end+' '+top+') scale('+(small?.64:1)+')')
 }
 route()
 const obs=new ResizeObserver(route);[area,button,pin,document.querySelector('.nav-inner')].forEach(el=>obs.observe(el))
 window.addEventListener('resize',route);document.fonts.ready.then(route)
})()
