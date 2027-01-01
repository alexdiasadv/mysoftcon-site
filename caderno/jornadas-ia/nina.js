(()=>{
const $=s=>document.querySelector(s), d=$('#nina'), form=$('#quiz'), stage=$('#stage'), menu=$('.menu-toggle'),nav=$('#navlinks');
function toggle(v){menu.setAttribute('aria-expanded',v);nav.classList.toggle('open',v)}
menu.onclick=()=>toggle(!nav.classList.contains('open'));nav.onclick=()=>toggle(false);
const groups=[...document.querySelectorAll('.plan')].map(card=>({name:card.querySelector('h3').textContent,items:[...card.querySelectorAll('li')].map(e=>e.textContent)}));
const tips={
'Roupinhas':'Confira os tamanhos que você já ganhou antes de comprar mais peças.',
'Banho':'Separe o que já tem para banho e troca e anote o que falta.',
'Bolsas':'Compare o tamanho, as divisórias e a facilidade de limpeza.',
'Passeio':'Confira as medidas quando fechado e se cabe no espaço disponível.',
'Móveis':'Meça o espaço e as portas antes de pedir preços com frete.',
'Cortinas':'Anote a largura e a altura da janela e confira se a instalação está incluída.',
'Decoração':'Separe duas referências das cores e materiais que você gosta.',
'Montagem':'Confirme a entrega dos móveis antes de reservar a montagem.',
'Chá de bebê':'Estime quantas pessoas vão participar antes de escolher o espaço.',
'Ensaio gestante':'Compare locais, duração e quantidade de fotos editadas.',
'Fotografia de família':'Confira quantas pessoas podem participar e o prazo das fotos.',
'Lembrancinhas':'Defina a quantidade e confira o prazo de personalização.'
};
let answers={},page='groups',excluded=new Set();
const picked=key=>answers[key]||[], active=()=>groups.filter(g=>picked('groups').includes(g.name));
const tasks=()=>active().flatMap(g=>picked(g.name)).concat(picked('groups').includes('Outro')&&answers.other?[answers.other]:[]);
const steps=()=>['groups',...active().map(g=>g.name),'time','list','city','budget','qty','review'];
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;');
function choice(v,sub='',on=false,kind='checkbox',label=v){
return '<label class="choice"><input type="'+kind+'" name="option" value="'+esc(v)+'" '+(on?'checked':'')+'><span>'+esc(label)+(sub?'<span>'+esc(sub)+'</span>':'')+'</span></label>'
}
function field(key,label,hint,max=90){return '<label>'+label+'<input name="'+key+'" maxlength="'+max+'" value="'+esc(answers[key])+'" placeholder="'+hint+'"></label>'}
function show(key){
 page=key;let title,help,body='',next='Continuar';
 const flow=steps(),idx=flow.indexOf(key),limit=flow.indexOf('list'), group=groups.find(g=>g.name===key);
 let counter=idx===0?'Minha lista · Comece aqui':idx<limit?'Minha lista · '+(idx+1)+' de '+limit:idx===limit?'Minha lista · pronta':idx===flow.length-1?'Meu pedido · revisão':'Orçamento · '+(idx-limit)+' de 3';
 $('.bar div').style.width=(idx<=limit?(idx+1)/(limit+1):(idx-limit)/4)*100+'%';
 if(key==='groups'){
 title='Por onde vamos começar?';help='Escolha uma ou mais áreas. A Nina vai perguntar só sobre o que você marcar.';
 body=groups.map(g=>choice(g.name,g.items.slice(0,3).join(', '),picked(key).includes(g.name))).join('')+choice('Outro','',picked(key).includes('Outro'),'checkbox','Quero incluir outra coisa')+'<div id="extra" '+(picked(key).includes('Outro')?'':'hidden')+'>'+field('other','O que você quer incluir?','Ex. organização do armário',65)+'</div>';
 }else if(group){
 title={Enxoval:'O que falta no enxoval?',Quarto:'O que falta no quarto?',Lembranças:'Que momentos quer registrar ou celebrar?'}[key];
 help='Marque só o que ainda precisa resolver.';body=group.items.map(v=>choice(v,'',picked(key).includes(v))).join('')+'<button type="button" id="all">Marcar todos</button>';
 }else if(key==='time'){
 title='Quando quer ter tudo pronto?';help='Uma estimativa já ajuda a organizar as prioridades.';
 body=['Nas próximas 2 semanas','Em até 1 mês','Daqui a 2 ou 3 meses','Mais adiante','Ainda não sei'].map(v=>choice(v,'',answers.time===v,'radio')).join('');next='Ver minha lista';
 }else if(key==='list'){
 title='Sua lista para a chegada do bebê';help=answers.time==='Nas próximas 2 semanas'?'Comece confirmando disponibilidade e prazos.':answers.time==='Ainda não sei'?'Você pode decidir os prazos depois.':'Seu prazo • '+answers.time;
 body='<p class="note">Deixe marcados os itens que deseja orçar. Você pode copiar a lista completa agora.</p>'+tasks().map(v=>choice(v,Object.hasOwn(tips,v)?tips[v]:'Anote os detalhes para comparar propostas.',!excluded.has(v))).join('')+'<div class="row"><button type="button" id="copyList">Copiar lista completa</button><button type="button" id="editList">Editar lista</button></div><p role="status"></p>';
 next='Pedir orçamentos';
 }else if(key==='city'){
 title='Onde você precisa de atendimento?';help='A cidade e o estado ajudam a encontrar fornecedores próximos. O bairro é opcional.';
 body=field('city','Cidade e estado','Ex. Brasília, DF')+field('area','Bairro (opcional)','Ex. Águas Claras');
 }else if(key==='budget'){
 title='Tem um limite para gastar?';help='Se ainda estiver pesquisando preços, pode seguir sem preencher.';
 body=field('budget','Limite total (opcional)','Ex. R$ 2.000',35)+field('notes','Alguma preferência? (opcional)','Medidas, cores ou prazo de entrega',220)+'<p class="mini">Inclua apenas detalhes do pedido. Não precisamos de informações de saúde.</p>';
 }else if(key==='qty'){
 title='Quantas opções por item?';help='Sugerimos três para comparar preço, prazo e o que está incluído. A oferta depende da região.';
 body='<label>Opções por item<select name="qty">'+Array.from({length:10},(_,i)=>'<option '+(String(i+1)===(answers.qty||'3')?'selected':'')+'>'+(i+1)+'</option>').join('')+'</select></label>';next='Revisar pedido';
 }else{
 title='Ficou tudo certinho?';help='Confira a mensagem para a Nina. Nada foi enviado ainda.';
 body='<label>Meu pedido<textarea id="message" rows="8" readonly>'+esc(summary())+'</textarea></label><div class="row"><button type="button" class="button primary" id="copy">Copiar pedido</button><a href="mailto:comercial@mysoftcon.com?subject=Pedido%20mamae.ia&body='+encodeURIComponent(summary())+'">Abrir e-mail</a></div><p role="status" class="mini">Abra seu e-mail para enviar o pedido ou copie o texto para usar depois.</p><button type="button" id="editList">Rever minha lista</button>';
 }
 stage.innerHTML='<small>'+counter+'</small><h2 tabindex="-1" id="question">'+title+'</h2><p>'+help+'</p>'+body;
 $('#next').hidden=key==='review';$('#next').textContent=next;$('#back').hidden=!idx;$('#error').textContent='';
 $('#question').focus({preventScroll:true});d.scrollTop=0;
 if($('#all')&&picked(key).length===group.items.length)$('#all').textContent='Desmarcar todos';
 if($('#all'))$('#all').onclick=()=>{let opts=[...stage.querySelectorAll('input')],on=opts.some(x=>!x.checked);opts.forEach(x=>x.checked=on);record()};
 if($('#copyList'))$('#copyList').onclick=()=>copy(['Minha lista • mamae.ia',answers.time,...tasks().map(t=>'□ '+t+(Object.hasOwn(tips,t)?' — '+tips[t]:''))].join('\n'));
 if($('#editList'))$('#editList').onclick=()=>show(key==='list'?'groups':'list');
 if($('#copy'))$('#copy').onclick=()=>copy(summary());
}
function record(){
 const data=new FormData(form),sel=data.getAll('option');
 if(page==='groups'||groups.some(g=>g.name===page))answers[page]=sel;
 if(page==='time')answers.time=sel[0];
 if(page==='list')excluded=new Set(tasks().filter(v=>!sel.includes(v)));
 if($('#extra'))$('#extra').hidden=!sel.includes('Outro');
 if($('#all'))$('#all').textContent=sel.length===stage.querySelectorAll('input').length?'Desmarcar todos':'Marcar todos';
 for(const [k,v] of data)if(k!=='option')answers[k]=v.trim();
 $('#error').textContent='';
}
function summary(){return ['Olá, Nina! Quero preparar a chegada do bebê.','Região: '+[answers.city,answers.area].filter(Boolean).join(' • '),'Itens: '+tasks().filter(t=>!excluded.has(t)).join(', '),'Prazo: '+answers.time,answers.budget&&'Limite total: '+answers.budget,answers.notes&&'Preferências: '+answers.notes,'Opções por item: '+answers.qty].filter(Boolean).join('\n')}
async function copy(value){const status=$('[role=status]');try{await navigator.clipboard.writeText(value);status.textContent='Copiado!'}catch{status.textContent='Selecione e copie o texto abaixo.';const area=document.createElement('textarea');area.value=value;area.readOnly=true;status.append(area);area.select()}}
form.oninput=record;
form.onsubmit=e=>{
 e.preventDefault();record();let err='';
 if(page==='groups'&&!picked(page).length)err='Escolha uma área para começar.';
 else if(page==='groups'&&picked(page).includes('Outro')&&!answers.other)err='Conte o que deseja incluir.';
 else if(groups.some(g=>g.name===page)&&!picked(page).length)err='Marque ao menos um item ou volte para mudar a área.';
 else if(page==='time'&&!answers.time)err='Escolha um prazo ou marque “Ainda não sei”.';
 else if(page==='list'&&!tasks().some(t=>!excluded.has(t)))err='Selecione pelo menos um item para orçar.';
 else if(page==='city'&&!answers.city)err='Informe sua cidade e estado para continuar.';
 if(err){$('#error').textContent=err;return}
 if(page!=='review')show(steps()[steps().indexOf(page)+1]);
};
$('#back').onclick=()=>{record();show(steps()[steps().indexOf(page)-1])};
$('#close').onclick=()=>d.close();
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>{
 toggle(false);const name=b.dataset.start;
 if(name){answers.groups=[...new Set([...picked('groups'),name])];page=answers.groups.length===1?name:'groups'}
 d.showModal();show(page);
});
})();
