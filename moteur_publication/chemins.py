"""Chemins des sites construits sur le poste, pour les liens entre sites ouverts depuis des fichiers."""

import os
from pathlib import Path

import yaml


def projets_visibles(projets, www):
    """Les projets à citer : un projet `en_ligne: false` n'est cité que là où son dossier construit est connu."""
    locaux = chemins_locaux(www)
    return [p for p in projets if p.get("en_ligne", True) or p["url"] in locaux]


def chemins_locaux(www):
    """Adresse de chaque site -> chemin de son dossier construit, relatif à `www`, d'après le fichier
    `chemins-locaux.yml` (adresse : dossier, relatif au fichier) du premier dossier parent qui en porte un.
    Ce fichier décrit un poste : il n'est dans aucun dépôt, et les sites publiés n'en ont pas."""
    # à défaut d'un parent du site, un parent du moteur installé en mode éditable
    for dossier in [*www.parents, *Path(__file__).resolve().parents]:
        fichier = dossier / "chemins-locaux.yml"
        if fichier.is_file():
            chemins = yaml.safe_load(fichier.read_text(encoding="utf-8")) or {}
            return {url: Path(os.path.relpath(dossier / chemin, www)).as_posix()
                         + ("" if chemin.endswith(".html") else "/")
                    for url, chemin in chemins.items()}
    return {}
