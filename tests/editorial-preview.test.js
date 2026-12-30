const test=require('node:test')
const assert=require('node:assert/strict')
const blog=require('../api/caderno')
const admin=require('../api/editorial')
const stage='https://editorial.mysoftcon-crm.duckdns.org'
const old='https://mysoftcon-inteligencia.allydiass.chatgpt.site'
const cover='a'.repeat(64)+'.webp'
function response(){
 return {headers:{},statusCode:0,body:null,setHeader(k,v){this.headers[k]=v},status(v){this.statusCode=v;return this},send(v){this.body=v;return this},end(){return this},json(v){return this.send(v)}}
}
const request=(query={},method='GET')=>({query,method,headers:{host:'preview.vercel.app',cookie:'DO_NOT_FORWARD',authorization:'DO_NOT_FORWARD'},cookies:{}})
function config(env='preview',branch='feat/editorial-vercel-contabo',enabled='true'){
 process.env.VERCEL_ENV=env;process.env.VERCEL_GIT_COMMIT_REF=branch;process.env.EDITORIAL_PREVIEW_ENABLED=enabled
}
const html='<main id="main"><img src="/capas/'+cover+'"><a href="/admin">Área editorial</a></main>'
test('preview editorial isolated routing',async t=>{
 const savedFetch=global.fetch
 const savedEnv=Object.fromEntries(['VERCEL_ENV','VERCEL_GIT_COMMIT_REF','EDITORIAL_PREVIEW_ENABLED'].map(k=>[k,process.env[k]]))
 let calls=[]
 const mock=(status=200,body=html,type='text/html; charset=utf-8')=>{
  calls=[]
  global.fetch=async (url,options)=>{calls.push({url,options});return new Response(body,{status,headers:{'content-type':type}})}
 }
 try {
 await t.test('preview list, no cookies forwarded, no indexing, cover and admin references',async()=>{
  config();mock();const r=response();await blog(request(),r)
  assert.equal(r.statusCode,200);assert.equal(calls[0].url,stage+'/blog')
  assert.deepEqual(calls[0].options.headers,{Accept:'text/html'});assert.equal(calls[0].options.redirect,'error')
  assert.equal(r.headers['X-Robots-Tag'],'noindex, nofollow');assert.match(r.body,/api\/caderno\?cover=/)
  assert.ok(r.body.includes(stage+'/admin'))
 })
 await t.test('article and uploaded cover use correct routes',async()=>{
  config();mock();let r=response();await blog(request({slug:'artigo-teste'}),r);assert.equal(calls[0].url,stage+'/blog-artigo-teste');assert.equal(r.statusCode,200)
  mock(200,Buffer.from('RIFF'),'image/webp');r=response();await blog(request({cover}),r);assert.equal(calls[0].url,stage+'/capas/'+cover);assert.equal(r.headers['Content-Type'],'image/webp');assert.equal(r.body.toString(),'RIFF')
 })
 await t.test('reject invalid routes, writes and unpublished cover',async()=>{
  config();mock();for(const query of [{slug:'../../admin'},{cover:'https://evil.invalid'},{cover,slug:'test'}]){const r=response();await blog(request(query),r);assert.equal(r.statusCode,404)}
  const r=response();await blog(request({},'POST'),r);assert.equal(r.statusCode,405);assert.equal(calls.length,0)
  mock(401,'no');const privateImage=response();await blog(request({cover}),privateImage);assert.equal(privateImage.statusCode,404)
 })
 await t.test('upstream failures fail closed without old-content fallback',async()=>{
  config();mock(500,'bad');let r=response();await blog(request(),r);assert.equal(r.statusCode,503);assert.equal(calls.length,1)
  mock(200,'<html>wrong</html>');r=response();await blog(request(),r);assert.equal(r.statusCode,503)
 })
 await t.test('production, other preview branches and disabled flag retain legacy',async()=>{
  for(const args of [['production','feat/editorial-vercel-contabo','true'],['preview','other','true'],['preview','feat/editorial-vercel-contabo','false']]){
   config(...args);mock();const r=response();await blog(request(),r);assert.equal(calls[0].url,old+'/blog.html');assert.equal(r.statusCode,200)
  }
 })
 await t.test('admin stays on homologation origin, no forwarded credential or POST',async()=>{
  config();mock();let r=response();await admin(request(),r);assert.equal(r.statusCode,303);assert.equal(r.headers.Location,stage+'/admin')
  r=response();await admin(request({},'POST'),r);assert.equal(r.statusCode,404);assert.equal(calls.length,0)
 })
 } finally {
 global.fetch=savedFetch
 for(const [k,v] of Object.entries(savedEnv)){if(v===undefined)delete process.env[k];else process.env[k]=v}
 }
})
