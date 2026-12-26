"""Format `cartes` : pages faites de cartes et de blocs (comparaisons, dérivations, syntaxes, lexique,
références), rendues aux classes CSS du gabarit de ce format. Format des fichiers : content/README.md
du site. Le gabarit porte son propre style et son propre JavaScript."""

import datetime
import html
import json
import re
import subprocess
from importlib.resources import files

from ..blocs import Renderer
from ..pages import SEO_BLOCK_RE, seo_head
from ..rendu import BuildError, slugify, split_front_matter, texte

# Réglages du site en cours de construction, posés par `construire`
cfg = ROOT = CONTENT = WWW = OUTPUT = SITEMAP = None
MAIN_TAG = '<main id="main-root">'
RESERVED_PAGES = {"index", "sitemap"}
DESCRIPTION_MAX = 160

# ---------- Assemblage ----------

class SubgroupOrder:  # pylint: disable=too-few-public-methods  # petit objet à état, une seule opération
    """Vérifie que les sections d'un même sous-groupe (et sous-sous-groupe) se suivent : le menu
    latéral ouvre une nouvelle boîte à chaque changement de valeur."""

    def __init__(self, group):
        self.group = group
        self.seen = set()
        self.last = (None, None)

    def check(self, meta, rel):
        """Enregistre la section suivante du groupe ; erreur si elle rouvre un sous-groupe fermé."""
        nav = (meta.get("subgroup"), meta.get("subsubgroup"))
        for level in (nav[:1], nav):
            if level[-1] and level != self.last[:len(level)] and level in self.seen:
                raise BuildError(f"{rel}: sous-groupe « {level[-1]} » non contigu dans {self.group}/")
            self.seen.add(level)
        self.last = nav


def load_group(page_key, group, renderer):
    """Sections d'un dossier de groupe, dans l'ordre des noms de fichiers."""
    order = SubgroupOrder(group)
    sections = []
    for path in sorted((CONTENT / page_key / group).glob("*.md")):
        meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
        rel = path.relative_to(ROOT)
        if "title" not in meta:
            raise BuildError(f"{rel}: `title` manquant dans le front matter")
        order.check(meta, rel)
        sections.append({
            "id": re.sub(r"^[a-z]?\d+-", "", path.stem), "page": page_key, "group": group,
            "subgroup": meta.get("subgroup"), "subsubgroup": meta.get("subsubgroup"),
            "title": meta["title"], "html": renderer.section(meta, body, rel), "source": str(rel),
        })
    return sections


def load_sections(site, renderer):
    """Sections de tous les onglets à groupes, dans l'ordre de site.yml."""
    sections = []
    for page in site["pages"]:
        if "groups" not in page:
            continue
        page_dir = CONTENT / page["key"]
        unknown = {p.name for p in page_dir.iterdir() if p.is_dir()} - set(page["groups"])
        if unknown:
            raise BuildError(f"{page_dir}: dossiers absents de site.yml : {sorted(unknown)}")
        for group in page["groups"]:
            sections += load_group(page["key"], group, renderer)
    return sections


def load_lexique(renderer):
    """Termes de content/lexique.md, un par titre `## Terme`, dans l'ordre du fichier."""
    path = CONTENT / "lexique.md"
    rel = path.relative_to(ROOT)
    parts = re.split(r"^## +(.+)$", path.read_text(encoding="utf-8"), flags=re.MULTILINE)
    return [{"t": term.strip(), "id": "lexterm-" + slugify(term.strip()),
             "html": renderer.inline(" ".join(body.split()), rel)}
            for term, body in zip(parts[1::2], parts[2::2])]


def load_accueil(renderer):
    """Page d'accueil (content/accueil.md) : une carte concept hors de toute section."""
    path = CONTENT / "accueil.md"
    meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
    rel = path.relative_to(ROOT)
    if "title" not in meta:
        raise BuildError(f"{rel}: `title` manquant dans le front matter")
    return {"title": meta["title"], "html": renderer.section(meta, body, rel)}


# Renvois qui supposent un ordre de lecture entre cartes, alors qu'on arrive sur chacune par la
# recherche ou un lien. « ci-dessus » reste permis à l'intérieur d'une carte.
RENVOI_POSITIONNEL = re.compile(
    r"\b(?:page|carte) (?:suivante|précédente)\b"
    r"|\]\(#[a-z0-9-]+\)\)?,? (?:ci-dessus|ci-dessous|plus haut|plus bas)"
    r"|\bgroupe [\w ]{1,30}?,? ci-(?:dessus|dessous)", re.I)


def positional_references(sources):
    """« fichier:ligne : texte » pour chaque renvoi positionnel à remplacer par un lien."""
    return [f"{src}:{n} : renvoi positionnel « {m[0]} », mettre un lien"
            for src in sources
            for n, line in enumerate((ROOT / src).read_text(encoding="utf-8").splitlines(), 1)
            for m in RENVOI_POSITIONNEL.finditer(line)]


def check(site, sections, lexique, renderer):
    """Ids en double et liens internes vers une cible inexistante."""
    known = {p["key"]: "page" for p in site["pages"]}
    for sec in sections:
        if sec["id"] in known:
            raise BuildError(f"{sec['source']}: id `{sec['id']}` déjà utilisé")
        known[sec["id"]] = sec["source"]
    for src, anchor in renderer.anchors:
        if anchor in known and known[anchor] != str(src):
            raise BuildError(f"{src}: id `{anchor}` déjà utilisé ({known[anchor]})")
        known[anchor] = str(src)
    for entry in lexique:
        known[entry["id"]] = "lexique"
        known["lex-" + entry["t"][:1].lower()] = "lexique"
    broken = sorted({f"{src}: lien vers #{target} introuvable"
                     for src, target in renderer.links if target not in known})
    broken += positional_references(sorted({str(sec["source"]) for sec in sections}))
    if broken:
        raise BuildError("\n".join(broken))


def last_updated():
    """Date du dernier commit touchant content/, sinon date du jour."""
    return git_date("content", fmt="%d/%m/%Y")


def git_date(*paths, fmt="%Y-%m-%d"):
    """Date du dernier commit touchant `paths`, sinon date du jour."""
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%cd", f"--date=format:{fmt}", "--", *paths],
                             cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        out = ""
    return out or datetime.datetime.now().astimezone().strftime(fmt)


def describe(body_html, title=""):
    """Texte du premier paragraphe, sans balises, coupé à DESCRIPTION_MAX caractères. Un paragraphe qui
    commence par une minuscule (résumé d'une catégorie) est précédé du titre de la page."""
    m = re.search(r"<p\b[^>]*>(.*?)</p>", body_html, re.S)
    if not m:
        return ""
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(1)))).strip()
    if title and text[:1].islower():
        text = f"{title} : {text}"
    if len(text) <= DESCRIPTION_MAX:
        return text
    return text[:DESCRIPTION_MAX - 1].rsplit(" ", 1)[0].rstrip(" ,;:.(") + "…"


def page_titles(site, sections):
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


def panel(title, body):
    return (f'<section class="panel active"><div class="panel-header"><h1>{html.escape(title)}</h1></div>'
            f"{body}</section>")


def liens_statiques(body, page_id, cibles, urls, onglets):
    """Remplace les liens `#ancre` vers une autre page par l'URL de cette page."""
    def reecrire(m):
        cible = cibles.get(m[2])
        if cible in (None, page_id):
            return m[0]
        ancre = "" if m[2] == cible or m[2] in onglets else f"#{m[2]}"
        return f'{m[1]}{urls[cible]}{ancre}"'
    return re.sub(r'(<a\b[^>]*?\shref=")#([^"]+)"', reecrire, body)


def write_pages(site, sections, lexique, accueil):
    """Les pages HTML (une par section, une pour le lexique, et l'accueil) puis sitemap.xml. Chaque
    page (gabarit du format cartes) porte ses métadonnées, le contenu de sa seule section et un
    plan du site en HTML statique, lisibles sans JavaScript.
    Retourne le nombre d'URL du sitemap."""
    template = gabarit()
    if not SEO_BLOCK_RE.search(template) or MAIN_TAG not in template:
        raise BuildError("gabarit du format cartes : bloc <!-- seo --> ou <main id=\"main-root\"> introuvable")
    for old in WWW.glob("*.html"):
        if old.name != "index.html" and cfg.mark in old.read_text(encoding="utf-8"):
            old.unlink()

    titles = page_titles(site, sections)
    labels = {p["key"]: p["label"] for p in site["pages"]}
    pages = [(s["id"], titles[s["id"]], describe(s["html"], s["title"])
              or f"{titles[s['id']]} : {labels[s['page']]}, dans {cfg.nom}.",
              panel(s["title"], s["html"]), git_date(s["source"])) for s in sections]
    entries = "".join(f'<div class="lex-entry" id="{e["id"]}"><div class="lex-term">{html.escape(e["t"])}</div>'
                      f'<div class="lex-def">{e["html"]}</div></div>' for e in lexique)
    pages.append(("lexique", cfg.lexique_titre,
                  cfg.lexique_description.replace("{n}", str(len(lexique))),
                  panel("Lexique", entries), git_date("content/lexique.md")))

    urls = {p[0]: f"{p[0]}.html" for p in pages}
    urls["index"] = "./"
    cibles = {ancre: p[0] for p in pages for ancre in re.findall(r'\bid="([^"]+)"', p[3])}
    cibles.update({p[0]: p[0] for p in pages})
    cibles["accueil"] = "index"
    cibles.update({ancre: "index" for ancre in re.findall(r'\bid="([^"]+)"', accueil["html"])})
    onglets = {p["key"] for p in site["pages"]} - {"lexique"}
    for sec in sections:
        cibles.setdefault(sec["page"], sec["id"])
    plan = '<li><a href="./">Accueil</a></li>' + "".join(
        f'<li><a href="{urls[p[0]]}">{html.escape(p[1])}</a></li>' for p in pages)
    plan = f'<nav class="plan-statique"><h2>Toutes les pages</h2><ul>{plan}</ul></nav>'

    def with_content(page, page_id, body):
        static = f'<div id="statique">{liens_statiques(body, page_id, cibles, urls, onglets)}{plan}</div>'
        return page.replace(MAIN_TAG, MAIN_TAG + static, 1)

    for page_id, title, description, body, _ in pages:
        if page_id in RESERVED_PAGES:
            raise BuildError(f"id `{page_id}` réservé : il donnerait la page www/{page_id}.html")
        head = seo_head(cfg.groupe, cfg.mark, f"{title} | {cfg.nom}", description, f"{cfg.url}{page_id}.html")
        out = SEO_BLOCK_RE.sub(lambda _: head, template)
        if page_id == "lexique" and not cfg.indexer_lexique:
            out = out.replace(cfg.mark, f'<meta name="robots" content="noindex">\n{cfg.mark}', 1)
        langue = f'<html lang="{cfg.groupe["langue"]}"'
        out = out.replace(f"{langue}>", f'{langue} data-route="{page_id}">', 1)
        (WWW / f"{page_id}.html").write_text(with_content(out, page_id, body), encoding="utf-8")
    home = with_content(template, "index", panel(accueil["title"], accueil["html"]))
    (WWW / "index.html").write_text(home, encoding="utf-8")

    for nom, cible in cfg.redirections.items():
        (WWW / nom).write_text(
            f'<!DOCTYPE html>\n<!-- {cfg.mark} -->\n<html lang="{cfg.groupe["langue"]}">\n<meta charset="UTF-8">\n'
            f'<title>{html.escape(cible["titre"])}</title>\n<link rel="canonical" href="{cible["url"]}">\n'
            f'<meta http-equiv="refresh" content="0; url={cible["url"]}">\n<a href="{cible["url"]}">{html.escape(cible["libelle"])}</a>\n',
            encoding="utf-8")

    entries = [(cfg.url, git_date("content"))] + [(f"{cfg.url}{p[0]}.html", p[4]) for p in pages
                                                 if p[0] != "lexique" or cfg.indexer_lexique]
    SITEMAP.write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                       '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                       + "".join(f"  <url><loc>{html.escape(u)}</loc><lastmod>{d}</lastmod></url>\n"
                                 for u, d in entries)
                       + "</urlset>\n", encoding="utf-8")
    return len(entries), cibles


def gabarit():
    """Gabarit de toutes les pages, aux réglages du site et de son groupe."""
    g = {cle: html.escape(str(v)) for cle, v in cfg.groupe.items() if isinstance(v, str)}
    valeurs = {"TITRE": html.escape(cfg.titre, quote=False).replace('"', "&quot;"),
               "DESCRIPTION": html.escape(cfg.description, quote=False).replace('"', "&quot;"),
               "DESCRIPTION_DONNEES": json.dumps(cfg.description_donnees, ensure_ascii=False)[1:-1],
               "URL": cfg.url, "NOM": cfg.nom, "CLE": cfg.cle, "MARQUE": cfg.marque, "LANGUE": g["langue"],
               "LOCALE": g["locale"], "FAVICON": g["favicon"], "GROUPE_NOM": g["nom"], "GROUPE_URL": g["url"],
               "GROUPE_IMAGE": g["image"]}
    out = (files("moteur_publication") / "cartes" / "gabarit.html").read_text(encoding="utf-8")
    for nom, valeur in valeurs.items():
        out = out.replace(f"@@{nom}@@", valeur)
    return out


def construire(config):
    """Compile content/, écrit www/data/content.js, les pages HTML et www/sitemap.xml."""
    global cfg, ROOT, CONTENT, WWW, OUTPUT, SITEMAP
    cfg = config
    ROOT, CONTENT, WWW = cfg.racine, cfg.content, cfg.www
    OUTPUT, SITEMAP = WWW / "data" / "content.js", WWW / "sitemap.xml"
    site = cfg.site
    WWW.mkdir(parents=True, exist_ok=True)
    (WWW / cfg.groupe["image"]).write_bytes((cfg.dossier_groupe / cfg.groupe["image"]).read_bytes())
    renderer = Renderer(ROOT, cfg.blocs)
    sections = load_sections(site, renderer)
    lexique = load_lexique(renderer)
    accueil = load_accueil(renderer)
    check(site, sections, lexique, renderer)
    url_count, ancres = write_pages(site, sections, lexique, accueil)
    recherche = {s["id"]: texte(s.pop("html")) for s in sections}
    recherche.update({e["id"]: texte(e["html"]) for e in lexique})
    del accueil["html"]
    for sec in sections:
        del sec["source"]
    data = {"title": site["title"], "updated": last_updated(), "pages": site["pages"], "ancres": ancres,
            "accueil": accueil, "projets": cfg.projets, "sections": sections, "lexique": lexique}
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.with_name("search.js").write_text("const SEARCH = " + json.dumps(recherche, ensure_ascii=False) + ";\n",
                                             encoding="utf-8")
    OUTPUT.write_text("// Généré par build/build.py depuis content/ : ne pas éditer à la main.\n"
                      "const SITE = " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(f"{OUTPUT.relative_to(ROOT)} : {len(sections)} sections, {len(lexique)} termes")
    print(f"www/*.html et {SITEMAP.relative_to(ROOT)} : {url_count} pages")

