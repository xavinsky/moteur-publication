"""Chemins des sites construits sur le poste, pour les liens entre sites ouverts depuis des fichiers."""

import os
from pathlib import Path

import yaml


def chemins_locaux(www):
    """Adresse de chaque site -> chemin de son dossier construit, relatif à `www`, d'après le fichier
    `chemins-locaux.yml` (adresse : dossier, relatif au fichier) du premier dossier parent qui en porte un.
    Ce fichier décrit un poste : il n'est dans aucun dépôt, et les sites publiés n'en ont pas."""
    for dossier in www.parents:
        fichier = dossier / "chemins-locaux.yml"
        if fichier.is_file():
            chemins = yaml.safe_load(fichier.read_text(encoding="utf-8")) or {}
            return {url: Path(os.path.relpath(dossier / chemin, www)).as_posix() + "/"
                    for url, chemin in chemins.items()}
    return {}
