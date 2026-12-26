"""Lecture du contenu d'un site : entrées, sections, contrôles, dates, images."""

import re
import shutil
import subprocess

from .rendu import BuildError, relative, split_front_matter, split_title


def content_entries(cfg, site):
    """Toutes les entrées, dans l'ordre du menu : (page, groupe, chemin, front matter, corps)."""
    out = []
    for page in site["pages"]:
        if page.get("type", "sections") != "sections" or "groups" not in page:
            continue
        page_dir = cfg.content / page["key"]
        unknown = {p.name for p in page_dir.glob("*/") if p.is_dir()} - set(page["groups"])
        if unknown:
            raise BuildError(f"{page_dir}: dossiers absents de site.yml : {sorted(unknown)}")
        for group in page["groups"]:
            for path in sorted((page_dir / group).glob("*.md")):
                meta, body = split_front_matter(path.read_text(encoding="utf-8"), path)
                meta.setdefault("id", re.sub(r"^[a-z]?\d+-", "", path.stem))
                if meta.get("source"):
                    source = cfg.depot / meta["source"]
                    if not source.is_file():
                        raise BuildError(f"{path}: source introuvable {meta['source']}")
                    titre, texte = split_title(source.read_text(encoding="utf-8"))
                    meta.setdefault("title", titre)
                    body = texte.rstrip() + ("\n\n" + body.strip() if body.strip() else "") + "\n"
                    path = source
                out.append((page["key"], group, path, meta, body))
            for extension in cfg.extensions.values():
                if hasattr(extension, "entrees"):
                    for path, meta, body in extension.entrees(cfg, page["key"], group):
                        out.append((page["key"], group, path, meta, body))
            for module in page.get("modules", {}).get(group, []):
                out += [(page["key"], group, p, m, b) for p, m, b in cfg.extension("modules").entries(cfg, module)]
    for _, _, path, meta, _ in out:
        if not meta.get("title"):
            raise BuildError(f"{path}: `title` manquant")
    return out


def load_sections(habillage, entries, renderer):
    return habillage.ordonner([habillage.section(renderer, *entry) for entry in entries])


def check_ids_and_links(cfg, habillage, site, sections, lexique, accueil, renderer):
    """Ids en double et liens internes vers une cible inexistante."""
    known = {page["key"]: "page" for page in site["pages"]}
    known.update({anchor: "accueil" for anchor in (accueil["anchors"] if accueil else [])})

    def poser(anchor, source):
        if anchor in known and known[anchor] != source:
            raise BuildError(f"{source}: id `{anchor}` déjà utilisé ({known[anchor]})")
        known[anchor] = source

    for sec in sections:
        if sec["id"] in known:
            raise BuildError(f"{sec['source']}: id `{sec['id']}` déjà utilisé")
        known[sec["id"]] = sec["source"]
        for anchor in sec.get("anchors", []):
            if anchor in known:
                raise BuildError(f"{sec['source']}: id `{anchor}` déjà utilisé")
            known[anchor] = sec["source"]
    for src, anchor in getattr(renderer, "anchors", []):
        poser(anchor, relative(cfg, cfg.racine / src))
    for entry in lexique:
        known[entry["id"]] = "lexique"
    ancres, erreurs = habillage.controles(sections, lexique)
    known.update({anchor: "lexique" for anchor in ancres})
    broken = sorted({f"{relative(cfg, cfg.racine / src)}: lien vers #{target} introuvable"
                     for src, target in renderer.links if target not in known})
    broken += erreurs
    if broken:
        raise BuildError("\n".join(broken))


def git_dates(cfg, paths):
    """Date du dernier commit de chaque fichier (chemin dans le dépôt -> AAAA-MM-JJ), d'un seul git log."""
    try:
        out = subprocess.run(["git", "log", "--format=@%cs", "--name-only", "--", *paths],
                             cwd=cfg.depot, capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return {}
    dates, current = {}, None
    for line in out.splitlines():
        if line.startswith("@"):
            current = line[1:]
        elif line.strip():
            dates.setdefault(line.strip(), current)
    return dates


def copy_media(cfg, media):
    dossier = cfg.www / "media"
    if dossier.exists():
        shutil.rmtree(dossier)
    for rel in sorted(media):
        dest = dossier / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(cfg.depot / rel, dest)
