const menu=document.querySelector('.menu-toggle'),nav=document.querySelector('#navlinks');
menu?.addEventListener('click',()=>{menu.setAttribute('aria-expanded',String(nav.classList.toggle('open')))});
nav?.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false')}));
const filters=[...document.querySelectorAll('.filter')],cards=[...document.querySelectorAll('.journal-card')];
filters.forEach(btn=>btn.addEventListener('click',()=>{filters.forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn))});cards.forEach(c=>c.hidden=btn.dataset.filter!=='all'&&c.dataset.category!==btn.dataset.filter)}));
const art=document.querySelector('.story-canvas'),steps=[...document.querySelectorAll('.story-step')];
if(art&&steps.length){const labels=['O primeiro traço','A ideia ganha forma','A obra ganha cor'];function render(){let active=0;const marker=innerHeight*.65;steps.forEach((s,i)=>{if(s.getBoundingClientRect().top<marker)active=i});art.className='story-canvas '+['stage-one','stage-two','stage-three'][active];document.querySelector('#story-label').textContent=labels[active]}addEventListener('scroll',render,{passive:true});addEventListener('resize',render);render()}
