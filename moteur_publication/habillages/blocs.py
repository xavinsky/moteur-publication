"""Habillage `blocs` : une section est une suite de blocs (voir moteur_publication/blocs/), avec son propre
gabarit, qui porte style et JavaScript."""

import html
import json
import re
from importlib.resources import files

from ..blocs import Renderer
from ..rendu import BuildError, relative, slugify, split_front_matter
from ..statique import navigation, recherche

DESCRIPTION_MAX = 160
# Renvois qui supposent un ordre de lecture entre pages, alors qu'on arrive sur chacune par la
# recherche ou un lien. « ci-dessus » reste permis à l'intérieur d'une page.
RENVOI_POSITIONNEL = re.compile(
    r"\b(?:page|carte) (?:suivante|précédente)\b"
    r"|\]\(#[a-z0-9-]+\)\)?,? (?:ci-dessus|ci-dessous|plus haut|plus bas)"
    r"|\bgroupe [\w ]{1,30}?,? ci-(?:dessus|dessous)", re.I)


class Blocs:
    liens_onglets = True
    plan_accueil = True
    lexique_dans_donnees = True

    def __init__(self, cfg):
        self.cfg = cfg

    def pages(self, site):
        return site

    def renderer(self, published):
        return Renderer(self.cfg.racine, self.cfg.blocs)

    def section(self, renderer, page, group, path, meta, body):
        rel = path.relative_to(self.cfg.racine)
        renderer.lien_notations = ""
        if meta.get("notations"):
            cible = self.cfg.notations
            if not cible:
                raise BuildError(f"{rel}: `notations` demande le réglage `notations` de site.yml")
            renderer.links.append((rel, cible))
            libelle = html.escape(self.cfg.libelle_notations)
            renderer.lien_notations = (f'<a class="lien-notations" href="#{cible}" title="{libelle}" '
                                       f'aria-label="{libelle}">n</a>')
        contenu = renderer.section(meta, body, rel)
        if meta["id"] == self.cfg.notations:
            contenu = f'<div class="fiche-notations">{contenu}</div>'
        return {
            "id": meta["id"], "page": page, "group": group, "subgroup": meta.get("subgroup"),
            "subsubgroup": meta.get("subsubgroup"), "title": meta["title"],
            "html": contenu, "source": relative(self.cfg, path),
        }

    def ordonner(self, sections):
        """Les sections d'un même sous-groupe (et sous-sous-groupe) se suivent : le menu latéral ouvre une
        nouvelle boîte à chaque changement de valeur."""
        vus, dernier = {}, {}
        for sec in sections:
            cle = (sec["page"], sec["group"])
            nav = (sec["subgroup"], sec["subsubgroup"])
            for niveau in (nav[:1], nav):
                if niveau[-1] and niveau != dernier.get(cle, (None, None))[:len(niveau)] and niveau in vus.setdefault(cle, set()):
                    raise BuildError(f"{sec['source']}: sous-groupe « {niveau[-1]} » non contigu dans {sec['group']}/")
                vus.setdefault(cle, set()).add(niveau)
            dernier[cle] = nav
        return sections

    def lexique(self, renderer):
        """Termes de content/lexique.md, un par titre `## Terme`, dans l'ordre du fichier."""
        path = self.cfg.content / "lexique.md"
        rel = path.relative_to(self.cfg.racine)
        parts = re.split(r"^## +(.+)$", path.read_text(encoding="utf-8"), flags=re.MULTILINE)
        return [{"t": term.strip(), "id": "lexterm-" + slugify(term.strip()),
                 "html": renderer.inline(" ".join(body.split()), rel)}
                for term, body in zip(parts[1::2], parts[2::2])]

    def accueil(self, site, renderer):
        path = self.cfg.content / "accueil.md"
        meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
        rel = path.relative_to(self.cfg.racine)
        if "title" not in meta:
            raise BuildError(f"{rel}: `title` manquant dans le front matter")
        return {"title": meta["title"], "html": renderer.section(meta, body, rel), "anchors": []}

    def controles(self, sections, lexique):
        """Ancres des lettres du lexique ; renvois positionnels à remplacer par un lien."""
        lettres = ["lex-" + entry["t"][:1].lower() for entry in lexique]
        erreurs = [f"{sec['source']}:{n} : renvoi positionnel « {m[0]} », mettre un lien"
                   for sec in sorted(sections, key=lambda s: s["source"])
                   for n, line in enumerate((self.cfg.depot / sec["source"]).read_text(encoding="utf-8").splitlines(), 1)
                   for m in RENVOI_POSITIONNEL.finditer(line)]
        return lettres, erreurs

    def titres(self, site, sections):
        """Titre unique de chaque section : précisé par l'onglet puis le groupe en cas d'homonymie."""
        labels = {p["key"]: p for p in site["pages"]}
        candidates = [lambda s: s["title"],
                      lambda s: f"{s['title']} ({labels[s['page']]['label']})",
                      lambda s: f"{s['title']} ({labels[s['page']]['label']}, {labels[s['page']]['groups'][s['group']]})",
                      lambda s: f"{s['title']} ({s['id']})"]
        titles = {}
        for candidate in candidates:
            rest = [s for s in sections if s["id"] not in titles]
            names = [candidate(s) for s in rest]
            titles.update({s["id"]: n for s, n in zip(rest, names) if names.count(n) == 1})
        return titles

    def description(self, section):
        """Texte du premier paragraphe, coupé à DESCRIPTION_MAX caractères. Un paragraphe qui commence par
        une minuscule (résumé d'une catégorie) est précédé du titre de la page."""
        m = re.search(r"<p\b[^>]*>(.*?)</p>", section["html"], re.S)
        if not m:
            return ""
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(1)))).strip()
        if text[:1].islower():
            text = f"{section['title']} : {text}"
        if len(text) <= DESCRIPTION_MAX:
            return text
        return text[:DESCRIPTION_MAX - 1].rsplit(" ", 1)[0].rstrip(" ,;:.(") + "…"

    def panneau(self, section):
        return (f'<section class="panel active"><div class="panel-header"><h1>{html.escape(section["title"])}</h1></div>'
                f'{section["html"]}</section>')

    def panneau_accueil(self, accueil):
        return self.panneau(accueil)

    def panneau_lexique(self, entries):
        return self.panneau({"title": "Lexique", "html": entries})

    def fichiers(self):
        cfg = self.cfg
        cfg.www.mkdir(parents=True, exist_ok=True)
        image = cfg.groupe["image"]
        (cfg.www / image).write_bytes((cfg.dossier_groupe / image).read_bytes())

    def gabarit(self):
        """Gabarit de toutes les pages, aux réglages du site et de son groupe."""
        cfg = self.cfg
        g = {cle: html.escape(str(v)) for cle, v in cfg.groupe.items() if isinstance(v, str)}
        valeurs = {"TITRE": html.escape(cfg.titre, quote=False).replace('"', "&quot;"),
                   "DESCRIPTION": html.escape(cfg.description, quote=False).replace('"', "&quot;"),
                   "DESCRIPTION_DONNEES": json.dumps(cfg.description_donnees, ensure_ascii=False)[1:-1],
                   "URL": cfg.url, "NOM": cfg.nom, "CLE": cfg.cle, "MARQUE": cfg.marque, "LANGUE": g["langue"],
                   "LOCALE": g["locale"], "FAVICON": g["favicon"], "GROUPE_NOM": g["nom"], "GROUPE_URL": g["url"],
                   "GROUPE_IMAGE": g["image"]}
        dossier = files("moteur_publication") / "static" / "blocs"

        def lire(nom):
            return (dossier / nom).read_text(encoding="utf-8")

        coque = "".join((dossier.parent / "css" / f).read_text(encoding="utf-8")
                        for f in ("coque.css", "menu-sites.css"))
        out = lire("gabarit.html").replace("@@STYLE@@", coque + lire("style.css"))
        if cfg.lexique_commun:
            # pas de page lexique : ses titres ne figurent pas dans le HTML des pages
            out, n = re.subn(r'(<div id="mainpage-lexique" class="page-main">).*?(\n  </div>\n</main>)', r"\1\2", out, flags=re.S)
            if n != 1:
                raise BuildError("gabarit : bloc du lexique introuvable")
        out = re.sub(r"@@JS:([\w.-]+)@@", lambda m: lire(m[1]), out)
        out = out.replace("@@NAVIGATION@@", navigation(cfg, 0.8, 0)).replace("@@RECHERCHE@@", recherche())
        for nom, valeur in valeurs.items():
            out = out.replace(f"@@{nom}@@", valeur)
        return out

    def inserer(self, page, contenu):
        return page.replace('<main id="main-root">', f'<main id="main-root"><div id="statique">{contenu}</div>', 1)
