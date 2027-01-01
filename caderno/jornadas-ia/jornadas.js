(()=>{
const $=s=>document.querySelector(s), menu=$('.menu-toggle'), nav=$('#navlinks'), d=$('dialog'), f=$('form'), review=$('#review'), msg=$('#message');
function toggle(on){nav.classList.toggle('open',on);menu.setAttribute('aria-expanded',String(on))}
menu.onclick=()=>toggle(!nav.classList.contains('open'));
nav.onclick=()=>toggle(false);
function step(show){review.hidden=!show;f.hidden=show;d.scrollTop=0;$('[role=status]').textContent=''}
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>{
 toggle(false);step(false);d.showModal();d.scrollTop=0;
 if(b.dataset.start){
 const field=[...f.querySelectorAll('fieldset')].find(x=>x.querySelector('legend').textContent===b.dataset.start);
 field.querySelector('input').focus();field.scrollIntoView({block:'center'});
 }
});
$('#close').onclick=()=>d.close();
$('#edit').onclick=()=>{step(false);f.elements.city.focus()};
f.onsubmit=e=>{
 e.preventDefault();const data=new FormData(f),v=k=>String(data.get(k)||'').trim(), list=data.getAll('service');
 if(!v('city')||(!list.length&&!v('other'))){$('[role=alert]').textContent='Informe a região e escolha ou descreva pelo menos um serviço.';return}
 $('[role=alert]').textContent='';
 msg.value=['Olá, '+f.dataset.agent+'! '+f.dataset.intent+'.','Região: '+v('city'),v('when')&&'Quando: '+v('when'),v('extra'),list.length?'Serviços: '+list.join(', '):'',v('other'),'Opções por serviço: '+v('qty')].filter(Boolean).join('\n');
 step(true);msg.focus();msg.setSelectionRange(0,0);d.scrollTop=0;
};
$('#mail').onclick=e=>{e.currentTarget.href='mailto:comercial@mysoftcon.com?subject='+encodeURIComponent(f.dataset.intent)+'&body='+encodeURIComponent(msg.value)};
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(msg.value);$('[role=status]').textContent='Pedido copiado.'}catch{msg.focus();msg.select();$('[role=status]').textContent='Selecione Copiar no seu dispositivo.'}};
})();
