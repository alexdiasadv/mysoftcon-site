const source = 'https://mysoftcon-inteligencia.allydiass.chatgpt.site'
const previewSource = 'https://editorial.mysoftcon-crm.duckdns.org'
const previewEnabled = () => process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'feat/editorial-vercel-contabo' &&
  process.env.EDITORIAL_PREVIEW_ENABLED === 'true'
const htmlType = value => /^text\/html(?:;|$)/i.test(value || '')
const coverId = /^[a-f0-9]{64}\.webp$/

async function preview(req,res) {
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  if (!['GET','HEAD'].includes(req.method)) {
    res.setHeader('Allow','GET, HEAD')
    return res.status(405).end()
  }
  const {slug,cover} = req.query
  if (slug !== undefined && (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length>100)) return res.status(404).end()
  if (cover !== undefined && (slug !== undefined || typeof cover !== 'string' || !coverId.test(cover))) return res.status(404).end()
  const path = cover !== undefined ? '/capas/'+cover : slug ? '/blog-'+slug : '/blog'
  try {
    // Never forward browser cookies, authorization headers, query or arbitrary URLs.
    const response = await fetch(previewSource+path, {method:'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:cover!==undefined?'image/webp':'text/html'}})
    if ([401,403,404].includes(response.status)) return res.status(404).send('Conteúdo não encontrado.')
    if (!response.ok) throw Error('upstream unavailable')
    if (cover !== undefined) {
      if (!/^image\/webp(?:;|$)/i.test(response.headers.get('content-type')||'')) throw Error('invalid cover')
      const declared = Number(response.headers.get('content-length')||0)
      if (declared>4000000) throw Error('cover exceeds response budget')
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.length>4000000) throw Error('cover exceeds response budget')
      res.setHeader('Content-Type','image/webp')
      return req.method==='HEAD'?res.status(200).end():res.status(200).send(bytes)
    }
    if (!htmlType(response.headers.get('content-type'))) throw Error('invalid blog response')
    const html=await response.text()
    if (!html.includes('<main id="main">')) throw Error('invalid blog markup')
    const rewritten=html
      .replace(/src="\/capas\/([a-f0-9]{64}\.webp)"/g,'src="/api/caderno?cover=$1"')
      .replace(/href="\/admin"/g,'href="'+previewSource+'/admin"')
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return req.method==='HEAD'?res.status(200).end():res.status(200).send(rewritten)
  } catch {
    return res.status(503).send('Blog de homologação temporariamente indisponível.')
  }
}

module.exports = async function handler(req,res) {
  if (previewEnabled()) return preview(req,res)
  const {slug} = req.query
  if (slug !== undefined && (typeof slug !== 'string' || !/^[a-z0-9-]{1,100}$/.test(slug))) return res.status(404).end()
  res.setHeader('Cache-Control','private, no-store')
  try {
    const response = await fetch(source + (slug ? '/blog-'+slug : '/blog') + '.html', {redirect:'error',signal:AbortSignal.timeout(8000)})
    if(response.status===404) return res.status(404).send('Artigo não encontrado.')
    if(!response.ok) throw Error()
    const html=await response.text()
    if(!html.includes('<main id="main">')) throw Error()
    res.setHeader('Content-Type','text/html; charset=utf-8')
    const links = slug ? '<nav aria-label="Soluções MYSOFTCON"><p>Conheça também: <a href="/gestao-criae">Gestão Criae, planos a partir de R$ 79,90/mês</a> · <a href="/restaurantes">Gestão do seu restaurante, planos a partir de R$ 169,99/mês</a> · <a href="/solucoes">Todas as soluções MYSOFTCON</a></p></nav>' : ''
    return res.status(200).send(html.replace('</main>', links + '</main>')
      .replace(/(href|src)="\/?assets\//g,'$1="/caderno/assets/')
      .replace(/(href|src)="([a-z-]+\.(?:js|css))/g,'$1="/caderno/$2')
      .replace(/href="\/?index\.html/g,'href="/')
      .replace(/href="\/?([a-z0-9-]+)\.html/g,'href="/$1'))
  } catch {
    return res.status(503).send('Blog temporariamente indisponível. Tente novamente em instantes.')
  }
}
