const source = 'https://mysoftcon-inteligencia.allydiass.chatgpt.site'
module.exports = async function handler(req,res) {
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
