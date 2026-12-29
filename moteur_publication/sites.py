"""Menu des sites pour une application du groupe écrite à la main : `python -m moteur_publication.sites DIR URL`
écrit dans DIR `sites.js` et `sites.css`. La page porte `#topnav .brand` avec `.home-link` et `.marque`,
et charge sites.js après son contenu ; un élément `[data-sites]` reçoit la liste des sites."""

import argparse
import importlib
from pathlib import Path

import yaml

from .chemins import projets_visibles
from .statique import _lire, liens_sites


def construire(dossier, url, groupe="groupe_tekio"):
    dossier = Path(dossier).resolve()
    paquet = importlib.import_module(groupe)
    g = yaml.safe_load((Path(paquet.__file__).parent / "groupe.yml").read_text(encoding="utf-8"))
    cfg = argparse.Namespace(www=dossier, url=url, groupe=g, lexique_commun=g.get("lexique_commun"),
                             projets=projets_visibles(g["projets"], dossier))
    code = liens_sites(cfg) + _lire("js/liste-sites.js")
    (dossier / "sites.js").write_text("(function(){\n" + code + "})();\n", encoding="utf-8")
    (dossier / "sites.css").write_text(_lire("css/menu-sites.css"), encoding="utf-8")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    args.add_argument("dossier")
    args.add_argument("url")
    args.add_argument("--groupe", default="groupe_tekio")
    a = args.parse_args()
    construire(a.dossier, a.url, a.groupe)
