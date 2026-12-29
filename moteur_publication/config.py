"""Réglages d'un site (clé `moteur` de content/site.yml) et de son groupe de publication (groupe.yml)."""

import importlib
import importlib.util
import sys
from importlib.resources import files
from pathlib import Path

import yaml

from .rendu import BuildError
from .chemins import projets_visibles

OBLIGATOIRES = ("groupe", "nom", "cle", "url", "titre", "description", "marque")
DU_GROUPE = ("nom", "url", "image", "favicon", "langue", "locale")


class Config:
    def __init__(self, racine):
        self.racine = Path(racine).resolve()
        self.content = self.racine / "content"
        self.www = self.racine / "www"
        self.site = yaml.safe_load((self.content / "site.yml").read_text(encoding="utf-8"))
        reglages = self.site.get("moteur") or {}
        self.depot = (self.racine / reglages.get("depot", "..")).resolve()
        self.content_rel = self.content.relative_to(self.depot).as_posix()
        manquants = [c for c in OBLIGATOIRES if not reglages.get(c)]
        if manquants:
            raise BuildError(f"site.yml, moteur : réglages manquants {manquants}")
        for cle in OBLIGATOIRES:
            if cle != "groupe":
                setattr(self, cle, reglages[cle])
        self.dossier_groupe = files(reglages["groupe"])
        self.groupe = yaml.safe_load((self.dossier_groupe / "groupe.yml").read_text(encoding="utf-8"))
        absents = [c for c in DU_GROUPE if not self.groupe.get(c)]
        if absents:
            raise BuildError(f"groupe.yml : réglages manquants {absents}")
        self.github = reglages.get("github")
        self.description_donnees = reglages.get("description_donnees", reglages["description"])
        self.marqueurs = reglages.get("marqueurs", {})
        self.credits_captures = reglages.get("credits_captures", {})
        self.titres_pages = reglages.get("titres_pages", {})
        self.descriptions_pages = reglages.get("descriptions_pages", {})
        self.libelle_aka = reglages.get("libelle_aka", "Aussi appelé")
        self.lexique_intro = reglages.get("lexique_intro", "Termes et sigles")
        self.scripts = reglages.get("scripts", [])
        self.lexique_titre = reglages.get("lexique_titre", "Lexique")
        self.lexique_description = reglages.get("lexique_description", "Lexique : {n} termes.")
        self.modules_rel = reglages.get("modules")
        self.modules_dir = self.depot / self.modules_rel if self.modules_rel else None
        self.schema = self._charger(reglages["schema"]) if reglages.get("schema") else None
        # `format: cartes` (réglage de la version 0.1) désigne l'habillage par blocs
        self.habillage = reglages.get("habillage") or ("blocs" if reglages.get("format") == "cartes" else "texte")
        self.indexer_lexique = reglages.get("indexer_lexique", self.groupe.get("indexer_lexique", True))
        # autres projets du groupe, sauf le site lui-même
        self.projets = self.site.get("projets") or [p for p in projets_visibles(self.groupe.get("projets", []), self.www)
                                                    if p["url"] != self.url]
        # page du lexique commun aux sites du groupe : elle tient lieu de lexique au site
        self.lexique_commun = reglages.get("lexique_commun", self.groupe.get("lexique_commun"))
        self.blocs = reglages.get("blocs")  # None : tous les blocs
        self.redirections = reglages.get("redirections", {})
        # id de la fiche des notations, et texte au survol du lien qui y mène
        self.notations = reglages.get("notations")
        self.libelle_notations = reglages.get("libelle_notations", "Explication des notations")
        self.onglet_github = reglages.get("onglet_github", False)
        # une extension est un module du moteur, ou un fichier .py du dépôt du site
        self.extensions = {}
        for nom in reglages.get("extensions", []):
            if nom.endswith(".py"):
                sys.path.insert(0, str((self.depot / nom).parent))
                self.extensions[nom] = self._charger(nom)
            else:
                self.extensions[nom] = importlib.import_module(f"moteur_publication.extensions.{nom}")
        self.mark = f'<meta name="generator" content="{reglages.get("generateur", self.cle + " site/build/build.py")}">'

    def extension(self, nom):
        if nom not in self.extensions:
            raise BuildError(f"site.yml, moteur : l'extension `{nom}` n'est pas déclarée")
        return self.extensions[nom]

    def _charger(self, chemin):
        """Module Python du dépôt du site, désigné par son chemin."""
        fichier = self.depot / chemin
        spec = importlib.util.spec_from_file_location(fichier.stem, fichier)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module
