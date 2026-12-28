// Recebe o diagnóstico da homepage e envia por e-mail via Brevo.
// Requer BREVO_API_KEY nas variáveis de ambiente da Vercel.
// Sem a chave, responde 503 e o formulário segue pelo WhatsApp oficial.
module.exports=async function handler(req,res){
  if(req.method!=='POST')return res.status(405).json({ok:false});
  const{nome,segmento,desafio}=req.body||{};
  if(!nome||!segmento||!desafio)return res.status(400).json({ok:false});
  const key=process.env.BREVO_API_KEY;
  if(!key)return res.status(503).json({ok:false,reason:'email_nao_configurado'});
  try{
    const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',
      headers:{'api-key':key,'Content-Type':'application/json'},
      body:JSON.stringify({sender:{name:'Site MYSOFTCON',email:'comercial@mysoftcon.com'},
        to:[{email:'comercial@mysoftcon.com'}],
        subject:'Diagnóstico pelo site — '+String(nome).slice(0,80),
        textContent:'Nome: '+nome+'\nSegmento: '+segmento+'\nDesafio: '+desafio+'\nOrigem: homepage [ref:homepage-formulario]'})});
    if(!r.ok)throw Error();
    return res.status(200).json({ok:true});
  }catch{return res.status(502).json({ok:false});}
};
