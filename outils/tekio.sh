#!/bin/sh
# Vérifie les quatre sites de tekio.org, voisins de ce dépôt. Les options sont transmises à verifier.py.
cd "$(dirname "$0")/../.." || exit 1
exec moteur-publication/outils/verifier.py \
    memoria=https://tekio.org/memoria/ \
    memoria-gcp-builder/memoria-gcp=https://tekio.org/memoria-gcp/ \
    amelioria:site=https://tekio.org/amelioria/ \
    exemplia:site=https://tekio.org/exemplia/ "$@"
