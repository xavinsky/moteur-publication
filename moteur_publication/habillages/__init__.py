"""Habillage d'un site : ce qui distingue une présentation d'une autre dans l'enchaînement commun (rendu des
sections, titres, panneau, gabarit, données pour le navigateur). Réglage `habillage` : `texte` ou `blocs`."""

from ..rendu import BuildError
from .blocs import Blocs
from .texte import Texte

HABILLAGES = {"texte": Texte, "blocs": Blocs}


def creer(cfg):
    if cfg.habillage not in HABILLAGES:
        raise BuildError(f"site.yml, moteur : habillage inconnu `{cfg.habillage}`")
    return HABILLAGES[cfg.habillage](cfg)
