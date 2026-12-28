import os, re, json, time, hashlib, secrets, hmac, sqlite3, ssl, smtplib, io
from pathlib import Path
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from html import escape as esc
from email.message import EmailMessage
from fastapi import FastAPI, HTTPException, Request, BackgroundTasks
from fastapi.responses import HTMLResponse, JSONResponse, Response
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

root=Path(__file__).parent
@asynccontextmanager
async def lifespan(app):
    app.state.limit=asyncio.Semaphore(1)
    yield

async def derive(pw,salt):
    if not hasattr(app.state,"limit"):app.state.limit=asyncio.Semaphore(1)
    async with app.state.limit:return await run_in_threadpool(password,pw,salt)

app=FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
origin=os.getenv('SITE_URL','https://mysoftcon.com').rstrip('/')
zone=timezone(timedelta(hours=-3))
cookie='__Host-editorial'
def require(ok,message='Acesso restrito.',code=403):
    if not ok: raise HTTPException(code,message)
def digest(x):return hashlib.sha256(x.encode()).hexdigest()
def password(value,salt):
    return hashlib.scrypt(value.encode(),salt=bytes.fromhex(salt),n=2**17,r=8,p=1,maxmem=180000000).hex()
def email(value):
    v=value.strip().lower()
    require(len(v)<200 and re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',v),'Confira seu e-mail.',400)
    return v
db=sqlite3.connect(os.getenv('DB_PATH','/data/blog.db'),isolation_level=None)
db.row_factory=sqlite3.Row
q=db.execute
db.executescript("""
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,role TEXT,salt TEXT,pw TEXT,active INT DEFAULT 1);
CREATE TABLE IF NOT EXISTS tokens(id TEXT PRIMARY KEY,email TEXT,kind TEXT,expires INT);
CREATE TABLE IF NOT EXISTS posts(slug TEXT PRIMARY KEY,data TEXT,live INT,rev INT);
CREATE TABLE IF NOT EXISTS hits(slug TEXT,day TEXT,total INT,PRIMARY KEY(slug,day));
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,label TEXT,content BLOB);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,count INT,expires INT);
""")
owner=email(os.environ['OWNER_EMAIL'])
q("INSERT OR IGNORE INTO users(email,role) VALUES(?,'admin')",(owner,))
assets=['/caderno/assets/'+x+'.webp' for x in ['sketch-hero','sketch-notebook','solution-crm','solution-gestao','solution-restaurantes','solution-educ','solution-obras']]
def timestamp(d):return int(datetime.fromisoformat(d.replace('Z','+00:00')).timestamp()) if d else None
def seed(posts):
    for p in posts:
        if p['cover'].startswith('assets/'):p['cover']='/caderno/'+p['cover']
        q('INSERT OR IGNORE INTO posts VALUES(?,?,?,1)',(p['slug'],json.dumps(p),timestamp(p.get('date'))))
seed(json.loads((root/'seed.json').read_text()))
def throttle(key,limit,seconds=900):
    now=int(time.time())
    q('DELETE FROM attempts WHERE expires<=?',(now,))
    q('DELETE FROM tokens WHERE expires<=?',(now,))
    k=digest(key)
    q('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1',(k,now+seconds))
    require(q('SELECT count FROM attempts WHERE id=?',(k,)).fetchone()[0]<=limit,'Muitas tentativas. Tente mais tarde.',429)
def issue(user,kind,lifetime):
    token=secrets.token_urlsafe(36)
    q('INSERT INTO tokens VALUES(?,?,?,?)',(digest(token),user,kind,int(time.time())+lifetime))
    return token
def mail(to,token):
    m=EmailMessage()
    m['Subject']='Acesso ao painel editorial da MYSOFTCON'
    m['From']=os.environ['SMTP_FROM']
    m['To']=to
    m.set_content('Para definir sua senha, abra o link em até 30 minutos.\n\n'+origin+'/admin#senha='+token+'\n\nSe você não solicitou o acesso, ignore esta mensagem.')
    try:
        with smtplib.SMTP_SSL(os.environ['SMTP_HOST'],int(os.getenv('SMTP_PORT','465')),context=ssl.create_default_context(),timeout=15) as s:
            s.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD'])
            s.send_message(m)
    except Exception as e:print('Falha de SMTP',type(e).__name__,flush=True)
def send_link(addr,bg):
    bg.add_task(mail,addr,issue(addr,'reset',1800))
def auth(req):
    bearer=req.headers.get('authorization','')
    if bearer:
        row=q("SELECT kind FROM tokens WHERE id=? AND kind IN ('draft','schedule') AND expires>?",(digest(bearer.removeprefix('Bearer ')),time.time())).fetchone()
        require(bearer.startswith('Bearer ') and row)
        return {'email':'Muse','role':row[0]}
    u=q("SELECT users.email,role FROM users JOIN tokens USING(email) WHERE tokens.id=? AND active=1 AND kind='session' AND expires>?",(digest(req.cookies.get(cookie,'')),time.time())).fetchone()
    require(u,'Entre para continuar.',401)
    return dict(u)
@app.middleware('http')
async def protect(req,call):
    if req.method=='POST' and req.headers.get('authorization') and not req.headers.get('authorization').startswith('Bearer '):return JSONResponse({'detail':'Acesso restrito.'},403)
    if req.method=='POST' and not req.headers.get('authorization') and req.headers.get('origin') not in (origin,'https://www.mysoftcon.com'):
        return JSONResponse({'detail':'Origem inválida.'},403)
    r=await call(req)
    r.headers.update({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'})
    if req.url.path.startswith(('/admin','/editorial')):
        r.headers['X-Robots-Tag']='noindex, nofollow'
    return r
@app.get('/admin')
async def panel():return HTMLResponse((root/'admin.html').read_text())
@app.get('/editorial/health')
async def health():return {'ok':q('SELECT 1').fetchone()[0]==1}
@app.post('/editorial/{op}')
async def action(op:str,req:Request,bg:BackgroundTasks):
    if op not in ('login','forgot','reset'):auth(req)
    raw=bytearray()
    async for chunk in req.stream():
        raw.extend(chunk)
        require(len(raw)<=(3000000 if op=='upload' else 400000),'Arquivo ou texto muito grande.',413)
    try:d={} if op=='upload' else json.loads(raw)
    except ValueError:raise HTTPException(400,'Dados inválidos.')
    require(isinstance(d,dict),'Dados inválidos.',400)
    if op in ('login','forgot'):throttle('access',120,60)
    if op=='invite':require(auth(req)['role']=='admin')
    if op in ('login','forgot','invite'):
        addr=email(str(d.get('email','')))
        user=q('SELECT * FROM users WHERE email=? AND active=1',(addr,)).fetchone()
    if op=='forgot':
        throttle('mail:'+addr,3)
        if user:
            send_link(addr,bg)
        return {'ok':True}
    if op in ('login','reset'):
        pw=str(d.get('password',''))
        require(0<len(pw)<=256,'Confira a senha.',400)
        if op=='login':
            throttle('login:'+addr,10)
            throttle('total',200,60)
            valid=user and user['pw']
            hashed=await derive(pw,user['salt'] if valid else '00'*16)
            require(valid and hmac.compare_digest(hashed,user['pw']) and q('SELECT 1 FROM users WHERE email=? AND active AND pw=?',(addr,hashed)).fetchone(),'E-mail ou senha inválidos.',401)
            r=JSONResponse({'ok':True})
            r.set_cookie(cookie,issue(addr,'session',28800),secure=True,httponly=True,samesite='lax',max_age=28800)
            return r
        require(12<=len(pw)<=256,'Use pelo menos 12 caracteres.',400)
        token=digest(str(d.get('token','')))
        sql="SELECT email FROM tokens WHERE kind='reset' AND id=? AND expires>?"
        require(q(sql,(token,time.time())).fetchone(),'Link inválido ou expirado.',400)
        salt=secrets.token_hex(16)
        hashed=await derive(pw,salt)
        row=q(sql,(token,time.time())).fetchone()
        require(row,'Link inválido ou expirado.',400)
        q('UPDATE users SET salt=?,pw=? WHERE email=?',(salt,hashed,row[0]))
        q('DELETE FROM tokens WHERE email=?',(row[0],))
        return {'ok':True}
    u=auth(req)
    role=u['role']
    if role in ('draft','schedule'):require(op=='save')
    if op=='logout':
        q('DELETE FROM tokens WHERE id=?',(digest(req.cookies.get(cookie,'')),))
        r=JSONResponse({'ok':True});r.delete_cookie(cookie,secure=True,httponly=True);return r
    if op=='save':
        throttle('save:'+u['email'],60,60)
        return save(d,role)
    if op=='upload':
        throttle('upload:'+u['email'],40,60)
        key,content=await run_in_threadpool(convert,raw)
        label=req.query_params.get('name','Imagem')[:100]
        q('INSERT OR IGNORE INTO media VALUES(?,?,?)',(key,label,content))
        return {'url':'/capas/'+key}
    require(role=='admin')
    if op=='invite':
        require(addr not in (owner,u['email']) and d.get('role') in ('admin','editor'),'Confira a conta e a função.',400)
        throttle('mail:'+addr,3)
        q('INSERT INTO users(email,role) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role,active=1,salt=NULL,pw=NULL',(addr,d['role']))
        q('DELETE FROM tokens WHERE email=?',(addr,))
        send_link(addr,bg)
    elif op=='disable':
        addr=email(d['email'])
        require(addr!=owner and addr!=u['email'])
        q('UPDATE users SET active=0 WHERE email=?',(addr,))
        q('DELETE FROM tokens WHERE email=?',(addr,))
    elif op in ('key','revoke'):
        q("DELETE FROM tokens WHERE kind IN ('draft','schedule')")
        if op=='key':return {'key':issue(u['email'],'schedule' if d.get('schedule') is True else 'draft',90*86400)}
    else:raise HTTPException(404)
    return {'ok':True}

def convert(raw):
    try:
        im=Image.open(io.BytesIO(raw),formats=['JPEG','PNG','WEBP'])
        if im.width*im.height>16000000:raise ValueError()
        im=ImageOps.exif_transpose(im)
        im.thumbnail((1800,1800))
        buf=io.BytesIO();im.convert('RGBA').save(buf,'WEBP',quality=85)
        content=buf.getvalue()
        return digest(content.hex())+'.webp',content
    except Exception:raise HTTPException(400,'Use uma imagem JPEG, PNG ou WebP de até 16 megapixels.')
@app.get('/capas/{key}')
async def picture(key:str,req:Request):
    img=q('SELECT content FROM media WHERE id=?',(key,)).fetchone()
    require(img,'Imagem não encontrada.',404)
    if not q("SELECT 1 FROM posts WHERE live<=? AND json_extract(data,'$.cover')=?",(time.time(),'/capas/'+key)).fetchone():
        require(auth(req)['role'] in ('admin','editor'))
    return Response(img[0],media_type='image/webp')
def save(d,role):
    mode=d.get('action','draft')
    require(mode in ('draft','schedule','publish'),'Ação inválida.',400)
    p={k:str(d.get(k,'')).strip() for k in ['title','summary','slug','body','author','category','tags','alt','cover']}
    p['cover']=p['cover'] or assets[0]
    slug=p['slug']
    require(re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',slug) and len(slug)<=100 and p['title'] and len(p['body'])<=120000 and all(len(v)<=500 for k,v in p.items() if k!='body'),'Confira título, tamanho e endereço do artigo.',400)
    require(p['cover'] in assets or (p['cover'].startswith('/capas/') and q('SELECT 1 FROM media WHERE id=?',(p['cover'][7:],)).fetchone()),'Capa inválida.',400)
    old=q('SELECT rev,live FROM posts WHERE slug=?',(slug,)).fetchone()
    if role in ('draft','schedule'):
        require(not old and (mode=='draft' or role==mode=='schedule'),'O Muse só pode criar novos textos no escopo da chave.')
    rev=old['rev'] if old else 0
    require(rev==d.get('rev',0),'Este endereço já existe ou o artigo mudou. Atualize antes de continuar.',409)
    live=None
    if mode!='draft':
        require(all(p[k] for k in ('body','category','summary','author')),'Preencha autor, categoria, resumo e texto.',400)
        live=old['live'] if old and old['live'] and old['live']<=time.time() else int(time.time())
        if mode=='schedule':
            try:
                dt=datetime.fromisoformat(d['date'].replace('Z','+00:00'))
                if not dt.tzinfo: raise ValueError()
                live=int(dt.timestamp())
            except Exception:raise HTTPException(400,'Informe a data com fuso horário.')
            require(live>time.time(),'Escolha uma data futura.',400)
    p['date']=datetime.fromtimestamp(live,zone).isoformat() if live else None
    q('INSERT INTO posts VALUES(?,?,?,?) ON CONFLICT(slug) DO UPDATE SET data=excluded.data,live=excluded.live,rev=excluded.rev',(slug,json.dumps(p),live,rev+1))
    return dict(p,rev=rev+1)

@app.get('/editorial/state')
async def state(req:Request):
    u=auth(req)
    require(u['role'] in ('admin','editor'))
    posts=[dict(json.loads(r['data']),rev=r['rev']) for r in q('SELECT * FROM posts ORDER BY rowid DESC')]
    media=[{'url':'/capas/'+r[0],'name':r[1]} for r in q('SELECT id,label FROM media ORDER BY rowid DESC')]
    media.extend(dict(url=a,name=a.split('/')[-1].split('.')[0]) for a in assets)
    result=dict(user=u,posts=posts,media=media,views=[dict(r) for r in q('SELECT slug,SUM(total) AS total,SUM(CASE WHEN day>=date(?, "-29 days") THEN total ELSE 0 END) AS recent FROM hits GROUP BY slug',(datetime.now(zone).date().isoformat(),))])
    if u['role']=='admin':
        result.update(owner=owner,users=[dict(r) for r in q('SELECT email,role,active FROM users')],muse=[dict(r) for r in q("SELECT kind,expires FROM tokens WHERE kind IN ('draft','schedule') AND expires>?",(time.time(),))])
    return result

template=(root/'blog.html').read_text()
def render(text):
    result=[]
    for line in text.splitlines():
        if not line.strip():continue
        tag='h2' if line.startswith('## ') else 'p'
        text=esc(line[3:] if tag=='h2' else line)
        text=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',text)
        text=re.sub(r'\*(.+?)\*',r'<em>\1</em>',text)
        result.append(f'<{tag}>{text}</{tag}>')
    return ''.join(result)
def public(p):
    d={k:esc(str(v or '')) for k,v in p.items()}
    d['day']=datetime.fromtimestamp(timestamp(p['date']),zone).strftime('%d/%m/%Y')
    return d
@app.get('/blog')
async def listing():
    posts=[public(json.loads(r[0])) for r in q('SELECT data FROM posts WHERE live<=? ORDER BY live DESC,rowid',(time.time(),))]
    out=''.join(f'<button class="filter" data-filter="{cat}" aria-pressed="false">{cat}</button>' for cat in dict.fromkeys(p['category'] for p in posts))
    out+='</div><div class="journal-grid">'
    for i,p in enumerate(posts):
        out+=f'''<article class="journal-card journal-{i%3}" data-category="{p['category']}"><a href="/blog-{p['slug']}"><div class="journal-image"><img src="{p['cover']}" alt="{p.get('alt','')}"></div><div class="journal-info"><p class="eyebrow">{p['category']} · {p['day']}</p><h2>{p['title']}</h2><p>{p['summary']}</p><span class="text-link">Ler artigo</span></div></a></article>'''
    return HTMLResponse(template.replace('@@LIST@@',out+'</div>'))
@app.get('/blog-{slug}')
async def article(slug:str):
    row=q('SELECT data FROM posts WHERE slug=? AND live<=?',(slug,time.time())).fetchone()
    require(row,'Artigo não encontrado.',404)
    raw=json.loads(row[0]);p=public(raw)
    out=f'''<article class="article wrap"><a class="back-link" href="/blog">Voltar ao blog</a><p class="eyebrow">{p['category']} · {p['day']} · {p['author']}</p><h1>{p['title']}</h1><p class="chapter-lead">{p['summary']}</p><img class="article-image" src="{p['cover']}" alt="{p.get('alt','')}"><div class="article-body">{render(raw['body'])}</div><p class="eyebrow">{p.get('tags','')}</p></article>'''
    body=re.sub(r'<main id="main">.*?<section class="chapter-cta"',lambda _:'<main id="main">'+out+'<section class="chapter-cta"',template,flags=re.S)
    body=re.sub('<title>.*?</title>',lambda _:'<title>'+p['title']+' — MYSOFTCON</title>',body)
    body=re.sub('<meta name="description" content=".*?">',lambda _:'<meta name="description" content="'+p['summary']+'">',body)
    q('INSERT INTO hits VALUES(?,?,1) ON CONFLICT(slug,day) DO UPDATE SET total=total+1',(slug,datetime.now(zone).date().isoformat()))
    return HTMLResponse(body)

from fastapi.staticfiles import StaticFiles
app.mount('/caderno',StaticFiles(directory=root/'caderno'),name='caderno')
