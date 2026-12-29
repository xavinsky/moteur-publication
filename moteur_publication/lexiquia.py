"""Page du lexique commun aux sites d'un groupe de publication, qu'elle lit dans leurs index.

Usage : python -m moteur_publication.lexiquia DOSSIER [--groupe groupe_tekio]

Les sites sont les `projets` de groupe.yml, sauf ceux marqués `index: false` ; `lexique_commun` y donne
le nom, l'adresse et la marque de la page, et dans `reunir` des listes de noms d'un même terme (le premier
titre l'entrée)."""

import argparse
import html
import json
import re
from importlib.resources import files
from pathlib import Path

import yaml

from .pages import SEO_BLOCK_RE, seo_head
from .statique import STATIC, navigation, recherche
from .chemins import projets_visibles


def _lire(nom):
    return (STATIC / nom).read_text(encoding="utf-8")


def construire(dossier, groupe="groupe_tekio"):
    source = files(groupe)
    g = yaml.safe_load((source / "groupe.yml").read_text(encoding="utf-8"))
    lexique = g["lexique_commun"]
    donnees = {"nom": lexique["nom"], "url": lexique["url"], "reunir": lexique.get("reunir", []),
               "sites": [{"nom": p["nom"], "url": p["url"]} for p in projets_visibles(g["projets"], Path(dossier).resolve())
                         if p.get("index", True)]}
    dossier = Path(dossier).resolve()
    cfg = argparse.Namespace(www=dossier, cle="lexiquia", libelle_aka="", url=lexique["url"], projets=projets_visibles(g["projets"], dossier),
                             lexique_commun=None, groupe=g)
    script = "\n\n".join([navigation_sans_pages(cfg), _lire("lexiquia/globales.js"), recherche(),
                            _lire("lexiquia/lexiquia.js")])

    seo = seo_head(g, '<meta name="robots" content="noindex">', lexique["titre"], lexique["description"],
                   lexique["url"]).lstrip("\n")
    valeurs = {"LANGUE": g["langue"], "FAVICON": g["favicon"], "GROUPE_URL": g["url"], "GROUPE_NOM": g["nom"],
               "GROUPE_IMAGE": g["image"], "CLE": cfg.cle, "DEPOT": "", "SCRIPTS": ""}
    page = SEO_BLOCK_RE.sub(lambda _: f"<!-- seo -->\n{seo}\n<!-- /seo -->", _lire("gabarit.html"))
    for nom, valeur in valeurs.items():
        page = page.replace(f"@@{nom}@@", html.escape(valeur))
    page = page.replace("@@MARQUE@@", lexique["marque"])
    scripts = (f"<script>const LEXIQUIA = {json.dumps(donnees, ensure_ascii=False)};</script>\n"
               '<script src="lexiquia.js"></script>\n')
    page, n = re.subn(r'<script src="data/content\.js">.*?<script src="engine\.js"></script>\n',
                      lambda _: scripts, page, flags=re.S)
    if n != 1:
        raise SystemExit("gabarit : scripts du moteur introuvables")

    dossier.mkdir(parents=True, exist_ok=True)
    (dossier / "index.html").write_text(page, encoding="utf-8")
    (dossier / "lexiquia.js").write_text(script, encoding="utf-8")
    (dossier / "style.css").write_text(
        "\n".join(_lire(f) for f in ("css/coque.css", "css/menu-sites.css", "style.css", "lexiquia/style.css")), encoding="utf-8")
    (dossier / g["image"]).write_bytes((source / g["image"]).read_bytes())


def navigation_sans_pages(cfg):
    """Préférences et formules, sans la navigation entre les pages d'un site."""
    code = navigation(cfg, 0.7, 12)
    debut = code.index("/* ---------- Navigation :")
    fin = code.index("/* ---------- Formules TeX")
    return code[:debut].rstrip() + "\n\n" + code[fin:]


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("dossier", type=Path)
    args.add_argument("--groupe", default="groupe_tekio")
    opts = args.parse_args()
    construire(opts.dossier, opts.groupe)
    print(f"{opts.dossier}/index.html")
