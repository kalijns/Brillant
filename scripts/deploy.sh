#!/usr/bin/env bash
# Publie Brillant sur https://www.chess.scoremind.fr : construit dist/, puis le copie dans
# /srv/brillant sur le serveur, où Caddy (projet analyse-solfege) le sert tel quel.
#   bash scripts/deploy.sh
# Prérequis : l'alias SSH « vps-solfege » dans ~/.ssh/config.
#
# Le dossier /srv/brillant est monté dans le conteneur Caddy : on remplace son contenu, jamais le
# dossier lui-même (le montage pointerait encore vers l'ancien). Les nouveaux fichiers sont posés
# d'abord, puis les anciens supprimés : une page déjà ouverte trouve encore ses fichiers.
set -euo pipefail
cd "$(dirname "$0")/.."

HOTE="${HOTE:-vps-solfege}"
CIBLE=/srv/brillant
URL=https://www.chess.scoremind.fr

npm run build

tar -C dist -cf - . | ssh "$HOTE" "set -e
  rm -rf $CIBLE.nouveau && mkdir -p $CIBLE $CIBLE.nouveau
  tar -C $CIBLE.nouveau -xf -
  cp -a $CIBLE.nouveau/. $CIBLE/
  cd $CIBLE && find . -type f | while read -r f; do [ -e \"$CIBLE.nouveau/\$f\" ] || rm -f \"\$f\"; done
  find $CIBLE -mindepth 1 -type d -empty -delete
  rm -rf $CIBLE.nouveau"

echo "Publié : $URL"
# Accès sur invitation : sans le cookie du lien, le site répond 401, ce qui prouve qu'il est en ligne.
code=$(curl -sS -o /dev/null -w "%{http_code}" "$URL/" || true)
case "$code" in
  401|200) echo "Le site répond (HTTP $code)." ;;
  *) echo "Réponse inattendue : HTTP $code" ;;
esac
