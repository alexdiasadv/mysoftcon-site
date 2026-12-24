#!/usr/bin/env bash
set -euo pipefail
cmd=${SSH_ORIGINAL_COMMAND:-}
case "$cmd" in
  deploy\ *|rollback) exec sudo -n /opt/mysoftcon-editorial/release.sh homologacao "$cmd";;
  *) echo 'Comando não autorizado' >&2; exit 1;;
esac
