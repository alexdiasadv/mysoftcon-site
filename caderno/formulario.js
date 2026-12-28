(()=>{const f=document.getElementById('diagnostic');if(!f)return;
f.addEventListener('submit',async e=>{e.preventDefault();
const d=new FormData(f);
const nome=String(d.get('name')||'').trim(),seg=String(d.get('segment')||'').trim(),desafio=String(d.get('challenge')||'').trim();
const summary='Olá! Sou '+nome+'.\nSegmento: '+seg+'.\nGostaria de entender como a MYSOFTCON pode ajudar com: '+desafio+'\n[ref:homepage-formulario]';
const wa='https://wa.me/5561992036005?text='+encodeURIComponent(summary);
document.querySelector('#summary').value=summary;
document.querySelector('#whatsapp').href=wa;
document.querySelector('#form-result').hidden=false;
try{await fetch('/api/diagnostico',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nome,segmento:seg,desafio})});}catch(_){/* WhatsApp continua sendo o canal garantido */}
window.open(wa,'_blank','noopener');
});
const copy=document.querySelector('#copy');
if(copy)copy.addEventListener('click',async()=>{const s=document.querySelector('#summary'),st=document.querySelector('#copy-status');try{await navigator.clipboard.writeText(s.value);st.textContent='Resumo copiado.';}catch(_){s.focus();s.select();st.textContent='Selecione e copie o resumo manualmente.';}});
})();
