const {randomBytes,createHash}=require('node:crypto')
const site='https://mysoftcon-inteligencia.allydiass.chatgpt.site'
const origin='https://mysoftcon.com'
const valid=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)
const cookie=(k,value)=>'__Host-ms'+k+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(value?28800:0)
const login=`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Painel editorial — MYSOFTCON</title><link rel="stylesheet" href="/caderno/styles.css"><style>
body{min-height:100svh;display:flex;flex-direction:column}header{display:flex;align-items:center;justify-content:space-between;padding:26px 0;border-bottom:1px solid #39364a55}header div{display:flex;align-items:center;gap:12px;font-weight:700;letter-spacing:.09em}main{margin:auto;width:min(90%,840px);padding:10vh 0;text-align:center}h1{font:500 clamp(54px,9vw,110px)/1.12 Fraunces,serif;letter-spacing:-.055em;margin:24px 0}em{font:700 1.12em Caveat,cursive;color:#3029bc;letter-spacing:-.03em}main p{max-width:460px;margin:0 auto 32px}small{display:block;margin:36px 0;font:700 26px Caveat,cursive;color:#3029bc}header a{font-size:15px}@media(max-width:480px){header div{font-size:13px}}
</style></head><body><header class="wrap"><div><img width="42" src="/caderno/assets/logo.png" alt="">MYSOFTCON</div><a href="/blog">Ver blog ↗</a></header><main><div class="eyebrow">Painel editorial</div><h1>Caderno <em>aberto.</em></h1><p>Entre com a conta responsável pelo blog para escrever, revisar e agendar seus artigos.</p><a class="button primary" target="_top" href="/api/editorial?op=entrar">Entrar com ChatGPT →</a><small>Do rascunho à publicação.</small></main></body></html>`
function editor(html){
 return html.replace('href="/styles.css','href="/caderno/styles.css').replace('href="/chapters.css','href="/caderno/chapters.css')
 .replace('src="assets/','src="/caderno/assets/').replace('href="/blog.html"','href="/blog"')
 .replace('<a href="/signout-with-chatgpt?return_to=%2Fblog.html" target="_top">Sair</a>','<form method="post" action="/api/editorial?op=sair"><button>Sair</button></form>')
 .replaceAll('/api/artigos','/api/editorial?op=artigos').replaceAll('/api/capa','/api/editorial?op=capa')
 .replace("src='/'+key","src=imageURL(key)").replace("src='/'+$('gallery').value","src=imageURL($('gallery').value)")
 .replace('<script>',`<script>
 const imageURL=k=>k.startsWith('assets/')?'/caderno/'+k:'/api/editorial?op=imagem&key='+encodeURIComponent(k)
 `).replace('r.html;document','r.html;const img=$("reading").querySelector("img");if(img)img.src=imageURL(post.cover);document')
 .replace("original+'.html'","original")
 .replace("if(!res.headers",`if(res.status===403)throw Error('Sessão encerrada. Copie seu texto antes de entrar novamente.');if(!res.headers`)
}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Robots-Tag','noindex, nofollow')
 res.setHeader('X-Frame-Options','DENY')
 const redirect=to=>{res.setHeader('Location',to);return res.status(303).end()}
 const {op='painel',nonce,key}=req.query
 // Keep authentication, cookies and password-reset flows on the homologation origin.
 if(process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='feat/editorial-vercel-contabo' && process.env.EDITORIAL_PREVIEW_ENABLED==='true'){
  if(req.method!=='GET'||op!=='painel')return res.status(404).end()
  return redirect('https://editorial.mysoftcon-crm.duckdns.org/admin')
 }
 if(req.headers.host==='www.mysoftcon.com'&&req.method==='GET')return redirect(origin+'/admin')
 if(req.headers.host!=='mysoftcon.com')return res.status(403).end()
 const proof=req.cookies['__Host-msP'], token=req.cookies['__Host-msN']
 const post=req.method==='POST'
 if(post&&req.headers.origin!==origin)return res.status(403).end()
 if(!post&&req.method!=='GET')return res.status(405).end()
 if(op==='entrar'&&!post){
  const secret=randomBytes(32).toString('hex')
  const ch=createHash('sha256').update(secret).digest('hex')
  res.setHeader('Set-Cookie',[cookie('P',secret),cookie('N','')])
  return redirect(site+'/signin-with-chatgpt?return_to='+encodeURIComponent('/vincular?ch='+ch))
 }
 if(op==='voltar'&&!post){
  if(valid(proof)&&valid(nonce))res.setHeader('Set-Cookie',cookie('N',nonce))
  return redirect('/admin')
 }
 const page=body=>{res.setHeader('Content-Type','text/html; charset=utf-8');return res.status(200).send(body)}
 const authorized=valid(proof)&&valid(token)
 const headers={'x-editor-proof':proof,'x-editor-nonce':token,'x-editor':'1',origin:site}
 if(op==='sair'&&post){
  res.setHeader('Set-Cookie',[cookie('P',''),cookie('N','')])
  if(authorized)await fetch(site+'/api/sair',{headers,method:'POST',signal:AbortSignal.timeout(5000)}).catch(()=>{})
  return redirect(site+'/signout-with-chatgpt?return_to=%2Fblog.html')
 }
 if(!authorized)return op==='painel'&&!post?page(login):res.status(403).json({error:'Acesso restrito.'})
 let path
 if(op==='painel'&&!post)path='/admin'
 else if(op==='artigos')path='/api/artigos'
 else if(op==='capa'&&post)path='/api/capa'
 else if(op==='imagem'&&!post&&typeof key==='string'&&/^capas\/[a-f0-9-]{36}\.webp$/.test(key))path='/'+key
 else return res.status(404).end()
 let body
 if(post){
  const type=op==='capa'?'image/webp':'application/json'
  if(req.headers['x-editor']!=='1'||req.headers['content-type']?.split(';')[0]!==type)return res.status(403).end()
  headers['content-type']=type
  body=op==='capa'?req.body:JSON.stringify(req.body)
 }
 try{
  const r=await fetch(site+path,{headers,body,method:req.method,redirect:'error',signal:AbortSignal.timeout(12000)})
  if(op==='painel'){
   if(r.status===403)return page(login)
   const html=await r.text()
   if(!r.ok||!html.includes('id="newPost"'))throw Error()
   return page(editor(html))
  }
  if(op==='imagem'){
   if(!r.ok)return res.status(404).end()
   res.setHeader('Content-Type','image/webp')
   return res.status(200).send(Buffer.from(await r.arrayBuffer()))
  }
  return res.status(r.status).json(await r.json())
 }catch{return res.status(503).json({error:'Não foi possível acessar o blog. Tente novamente.'})}
}
