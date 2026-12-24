#!/usr/bin/env bash
# Install this file outside the Git checkout, owned by root.
set -Eeuo pipefail
umask 077
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH
base=/opt/mysoftcon-editorial
die(){ printf '%s\n' "$*" >&2; exit 1; }
valid(){ [[ "$1" =~ ^ghcr\.io/alexdiasadv/mysoftcon-editorial@sha256:[a-f0-9]{64}$ ]]; }
[[ "$(id -u)" == 0 ]] || die "Use a conta autorizada via sudo."
[[ $# == 2 ]] || die "Uso: release.sh homologacao|producao 'deploy IMAGE|rollback|approve IMAGE|backup'"
environment=$1; command=$2
case "$environment" in
  homologacao) port=18741;;
  producao) port=18742;;
  *) die "Ambiente inválido";;
esac
dir="$base/$environment"
[[ -d "$dir" && -f "$dir/.env" && -f "$base/compose.yaml" ]] || die "Configuração inicial pendente."
[[ "$(stat -c %u "$dir/.env")" == 0 && "$(stat -c %a "$dir/.env")" == 600 ]] || die ".env deve ser root:root 600."
exec 9>"$base/deploy.lock"
flock -w 120 9 || die "Outra implantação está em execução."
cd "$dir"
export EDITORIAL_PORT=$port
export EDITORIAL_ENV_FILE="$dir/.env"
read_state(){ [[ ! -f "$1" ]] || cat "$1"; }
write_state(){ printf '%s\n' "$2" > "$1.tmp"; mv -f "$1.tmp" "$1"; }
current=$(read_state current)
previous=$(read_state previous)
project="mysoftcon-editorial-$environment"
dc(){ EDITORIAL_IMAGE="$1" docker compose --project-name "$project" --project-directory "$dir" --env-file "$dir/.env" -f "$base/compose.yaml" "${@:2}"; }
health(){
  curl -fsS --max-time 8 "http://127.0.0.1:$port/editorial/health" | grep -q '"ok":true' &&
  curl -fsS --max-time 8 "http://127.0.0.1:$port/admin" | grep 'Painel editorial' >/dev/null &&
  curl -fsS --max-time 8 "http://127.0.0.1:$port/blog" | grep 'journal-grid' >/dev/null &&
  [[ "$(curl -sS --max-time 8 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/editorial/state")" == 401 ]] &&
  dc "$1" exec -T blog python ops.py check
}
backup(){
  valid "$current" || die "Nenhuma versão registrada para backup."
  mkdir -p backups
  local file="backups/editorial-$(date -u +%Y%m%dT%H%M%SZ)-$RANDOM.sqlite"
  if ! dc "$current" exec -T blog python ops.py backup > "$file.tmp" || [[ ! -s "$file.tmp" ]]; then
    rm -f "$file.tmp"; die "Backup falhou; implantação cancelada."
  fi
  mv "$file.tmp" "$file"; sha256sum "$file" > "$file.sha256"
  printf '%s\n' "$file"
}
case "$command" in
  backup) backup; exit;;
  approve\ *)
    # Only a designated human operator running sudo directly may call approve.
    [[ "$environment" == homologacao ]] || die "Aprovação exclusiva da homologação."
    image=${command#approve }
    valid "$image" && [[ "$current" == "$image" ]] && health "$image" || die "Versão não homologada."
    write_state approved "$image"; echo "Digest aprovado após os testes."; exit;;
  rollback) valid "$previous" || die "Sem versão anterior registrada."; image=$previous;;
  deploy\ *) image=${command#deploy }; valid "$image" || die "Digest inválido.";;
  *) die "Comando negado";;
esac
if [[ "$environment" == producao ]];then
  [[ -f "$dir/production-enabled" ]] || die "Produção bloqueada até migração e validação."
  if [[ "$command" != rollback ]];then
    [[ "$(read_state "$base/homologacao/current")" == "$image" && "$(read_state "$base/homologacao/approved")" == "$image" ]] || die "Digest não aprovado na homologação."
  fi
fi
if [[ "$current" == "$image" ]];then health "$image" || die "Versão atual indisponível."; exit;fi
if [[ -n "$current" ]];then backup; else
  [[ -z "$(dc "$image" ps -aq blog)" ]] || die "Serviço sem estado registrado; reconcile manualmente."
  [[ -z "$(ss -H -ltn "sport = :$port")" ]] || die "Porta ocupada."
fi
docker pull "$image"
if [[ "$environment" == homologacao ]];then rm -f approved; fi
if dc "$image" up -d --no-deps --wait --wait-timeout 120 blog && health "$image";then
  write_state previous "$current"
  write_state current "$image"
  echo "Implantação saudável: $image"
else
  echo "Falha; revertendo somente a imagem do painel." >&2
  if valid "$current";then
    dc "$current" up -d --no-deps --wait --wait-timeout 120 blog && health "$current" || die "Rollback falhou; intervenção necessária."
  else
    dc "$image" stop blog || true
  fi
  die "Implantação rejeitada. Banco preservado; consulte backups."
fi
