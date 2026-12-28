import tempfile,pathlib,subprocess,os
from pathlib import Path
from shutil import which
src=Path(__file__).with_name('release.sh').read_text()
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp);bin=root/'bin';bin.mkdir()
 base=root/'deploy';base.mkdir();(base/'compose.yaml').write_text('mock')
 for env in ['homologacao','producao']:
  d=base/env;d.mkdir();(d/'.env').write_text('SITE_URL=https://example.invalid');(d/'.env').chmod(0o600)
 def stub(name,body):
  p=bin/name;p.write_text('#!/usr/bin/env bash\n'+body);p.chmod(0o755)
 stub('id','echo 0')
 stub('stat','if [[ "$2" == %u ]];then echo 0;else echo 600;fi')
 stub('ss','true')
 stub('docker','''if [[ "$1" == pull ]]; then exit 0; fi
if [[ " $* " == *" ps -aq blog "* ]];then exit 0; fi
if [[ " $* " == *" ops.py backup "* ]];then echo backup;exit 0;fi
if [[ " $* " == *" up -d "* && "$EDITORIAL_IMAGE" == *"${BAD_DIGEST:-never}" ]];then exit 1;fi
exit 0''')
 stub('curl','''case "$*" in
*editorial/health*) echo '{"ok":true}';;
*editorial/state*) echo -n 401;;
*/admin*) echo "Painel editorial";;
*/blog*) echo "journal-grid";;
*) exit 1;;
esac''')
 p=root/'release.sh';p.write_text(src.replace('PATH=/usr/sbin:/usr/bin:/sbin:/bin',f'PATH={bin}:/usr/sbin:/usr/bin:/sbin:/bin').replace('base=/opt/mysoftcon-editorial',f'base={base}'))
 def call(env,cmd,expect=0,**envs):
  r=subprocess.run(['bash',str(p),env,cmd],capture_output=True,text=True,env={**os.environ,**envs})
  assert r.returncode==expect,(cmd,r.returncode,r.stdout,r.stderr)
 prefix='ghcr.io/alexdiasadv/mysoftcon-editorial@sha256:'
 first=prefix+'a'*64;second=prefix+'b'*64;third=prefix+'c'*64
 h=base/'homologacao';prod=base/'producao'
 call('producao','deploy '+first,1)
 call('homologacao','deploy bad',1)
 call('homologacao','deploy '+first)
 assert (h/'current').read_text().strip()==first
 call('homologacao','approve '+first)
 (prod/'production-enabled').touch()
 call('producao','deploy '+second,1)
 call('producao','deploy '+first)
 call('homologacao','deploy '+second)
 assert not (h/'approved').exists()
 call('producao','deploy '+second,1)
 call('homologacao','approve '+second)
 call('producao','deploy '+second,1,BAD_DIGEST='b'*64)
 assert (prod/'current').read_text().strip()==first
 assert list((prod/'backups').glob('*.sqlite'))
 call('producao','deploy '+second)
 assert (prod/'current').read_text().strip()==second
 call('producao','rollback')
 assert (prod/'current').read_text().strip()==first
 print('OK: ambiente isolado, digest inválido, trava de produção, aprovação, backup, fallback, rollback.')
