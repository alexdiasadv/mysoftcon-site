import sys,sqlite3,os,ssl,smtplib,shutil,uuid
from email.message import EmailMessage
from pathlib import Path
file=Path(os.getenv('DB_PATH','/data/blog.db'))
task=sys.argv[1]
def check(c):
    if c.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise RuntimeError('Banco inconsistente')
    for table in ['posts','users','hits','media','tokens','attempts']:c.execute('SELECT 1 FROM '+table+' LIMIT 1')
if task=='smtp':
    msg=EmailMessage()
    msg['To']=os.environ['OWNER_EMAIL'];msg['From']=os.environ['SMTP_FROM']
    msg['Subject']='Teste de entrega do painel MYSOFTCON'
    msg.set_content('Teste de entrega. Nenhuma alteração foi feita na sua conta.')
    with smtplib.SMTP_SSL(os.environ['SMTP_HOST'],int(os.environ['SMTP_PORT']),context=ssl.create_default_context(),timeout=15) as server:
        server.login(os.environ['SMTP_USER'],os.environ['SMTP_PASSWORD'])
        server.send_message(msg)
    print('SMTP aceitou o e-mail. Confirme o recebimento.')
elif task=='restore':
    tmp=file.parent/('restore-'+uuid.uuid4().hex)
    try:
        with tmp.open('xb') as f:shutil.copyfileobj(sys.stdin.buffer,f)
        backup=sqlite3.connect('file:'+str(tmp)+'?mode=ro',uri=True)
        check(backup)
        db=sqlite3.connect(file)
        backup.backup(db)
        db.execute('DELETE FROM tokens');db.commit();check(db);db.close();backup.close()
        print('Restauração verificada. Sessões e chaves revogadas.')
    finally:tmp.unlink(missing_ok=True)
else:
    c=sqlite3.connect('file:'+str(file)+'?mode=ro',uri=True)
    if task=='check':
        check(c);print('SQLite íntegro. Artigos:',c.execute('SELECT COUNT(*) FROM posts').fetchone()[0])
    elif task=='backup':
        tmp=file.parent/('backup-'+uuid.uuid4().hex)
        try:
            b=sqlite3.connect(tmp);c.backup(b);check(b);b.close()
            with tmp.open('rb') as f:shutil.copyfileobj(f,sys.stdout.buffer)
        finally:tmp.unlink(missing_ok=True)
    else:raise SystemExit('Use check, backup, restore ou smtp')
