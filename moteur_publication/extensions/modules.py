"""Extension `modules` : une série de pages par module de code, lue dans ses fichiers Markdown."""

from ..rendu import BuildError, relative, split_title

# Pages d'un module après la Présentation : (suffixe d'id, libellé du menu, fichiers concaténés).
PAGES_MODULE = (
    ("fonctionnement", "Comment ça marche ?", ("comment-ca-marche.md", "fonctionnement.md")),
    ("utilisation", "Comment utiliser ?", ("utilisation.md",)),
    ("evaluation", "Évaluation", ("evaluation.md",)),
)


def module_id(module):
    return module.replace("_", "-")


def entries(cfg, module):
    """(chemin, front matter, corps) des pages d'un module : Présentation, puis chacune des PAGES_MODULE
    dont au moins un fichier existe."""
    readme = cfg.modules_dir / module / "README.md"
    if not readme.is_file():
        raise BuildError(f"site.yml : module sans README {readme.relative_to(cfg.depot)}")
    title, body = split_title(readme.read_text(encoding="utf-8"))
    ident = module_id(module)
    dossier = f"{cfg.modules_rel}/{module}/"
    code = (f'<p class="code-source">Code de l\'exemple : <a href="{cfg.github}/tree/main/{dossier}" target="_blank" '
            f'rel="noopener"><code>{dossier}</code></a> sur GitHub</p>\n\n')
    entries = [(readme, {"title": title, "nav": "Présentation", "id": ident, "subgroup": title}, code + body)]
    for suffixe, libelle, noms in PAGES_MODULE:
        fichiers = [cfg.modules_dir / module / nom for nom in noms if (cfg.modules_dir / module / nom).is_file()]
        if not fichiers:
            continue
        corps = "\n\n".join(split_title(f.read_text(encoding="utf-8"))[1].strip() for f in fichiers) + "\n"
        entries.append((fichiers[0], {"title": f"{libelle} {title}", "nav": libelle,
                                      "id": f"{ident}-{suffixe}", "subgroup": title,
                                      "description": f"{title} : {libelle.rstrip(' ?').lower()} de l'exemple {cfg.nom}."},
                        code + corps))
    return entries


def aliases(cfg, entries):
    """Les fichiers concaténés dans une page mènent tous à cette page."""
    out = {}
    for _, _, path, meta, _ in entries:
        for suffixe, _, noms in PAGES_MODULE:
            if meta["id"].endswith(f"-{suffixe}") and path.parent.parent == cfg.modules_dir:
                out.update({relative(cfg, path.parent / nom): meta["id"] for nom in noms})
    return out
