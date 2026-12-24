import os,tempfile
from pathlib import Path
from fastapi.testclient import TestClient
tmp=tempfile.TemporaryDirectory()
os.environ.update(DB_PATH=tmp.name+'/test.db',OWNER_EMAIL='admin@example.invalid',SITE_URL='https://mysoftcon.com')
import sqlite3
connect=sqlite3.connect
sqlite3.connect=lambda *a,**kw:connect(*a,check_same_thread=False,**kw)
import main as m
sqlite3.connect=connect
client=TestClient(m.app,base_url=m.origin,headers={'origin':m.origin})
tokens={}
m.mail=lambda addr,token:tokens.update({addr:token})
def call(op,data={},status=200,headers=None):
    r=client.post('/editorial/'+op,json=data,headers=headers or {})
    assert r.status_code==status,(op,r.status_code,r.text[:160])
    return r.json()
def access(addr):
    pw=m.secrets.token_urlsafe(20)
    d={'token':tokens[addr],'password':pw}
    call('reset',d);call('reset',d,400)
    call('login',{'email':addr,'password':pw})
def state():return client.get('/editorial/state').json()
def verify():
    assert client.get('/editorial/state').status_code==401
    assert client.get('/blog').text.count('article class="journal-card')==3
    call('forgot',{'email':m.owner})
    access(m.owner)
    p=state()['posts'][0].copy()
    assert client.get('/blog-'+p['slug']).status_code==200
    assert state()['views'][0]['total']==1
    call('save',p,403,{'origin':'https://other.invalid'})
    p.update(slug='teste',body='<script>alert(1)</script>',rev=0,action='draft')
    call('save',p);call('save',p,409)
    assert client.get('/blog-teste').status_code==404
    p.update(rev=1,action='publish')
    call('save',p)
    assert '&lt;script&gt;' in client.get('/blog-teste').text
    k={'authorization':'Bearer '+call('key')['key']}
    p.update(slug='novo',rev=0)
    call('save',p,403,k)
    p.update(action='draft');call('save',p,200,k)
    call('save',p,403,k);call('revoke');call('save',p,403,k)
    k={'authorization':'Bearer '+call('key',{'schedule':True})['key']}
    p.update(action='schedule',date='2099-05-01T11:30:00-03:00',slug='futuro');call('save',p,200,k)
    assert client.get('/blog-futuro').status_code==404
    m.q("UPDATE posts SET live=1 WHERE slug='futuro'")
    assert client.get('/blog-futuro').status_code==200
    buf=m.io.BytesIO();m.Image.new('RGB',(30,20)).save(buf,'PNG')
    r=client.post('/editorial/upload',content=buf.getvalue())
    url=r.json()['url']
    assert client.get(url).headers['content-type']=='image/webp'
    other='editor@example.invalid'
    call('invite',{'email':other,'role':'editor'})
    call('logout');assert client.get(url).status_code!=200
    access(other);call('key',{},403);assert 'users' not in state()
    call('logout');assert client.get('/editorial/state').status_code==401
    print('OK • autenticação, perfis, links, mídia, revisão, agenda, artigos, métricas e Muse')
if __name__=='__main__':verify()
