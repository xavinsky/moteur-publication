#!/usr/bin/env python3
"""Vérifie qu'un changement du moteur ne modifie pas les sites.

Chaque site est cloné deux fois dans un dossier temporaire : construit par la version de référence du moteur
(une étiquette git), puis par le code courant. Les deux résultats sont comparés.

Usage : verifier.py [--ref v0.1.0] [--groupe CHEMIN] [--captures DOSSIER] [--essais] SITE...

SITE : dépôt[:sous-dossier][=url], par exemple `../exemplia:site=https://tekio.org/exemplia/`. Avec une
url, le résultat courant est aussi comparé au site en ligne.

--captures : captures d'écran avant et après (grand écran, petit écran, thème sombre) des pages passées par
--pages, et nombre de pixels différents (demande Pillow). --essais : actionne recherche, thème, zoom et menu.
"""

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

MOTEUR = Path(__file__).resolve().parent.parent
NAVIGATEUR = os.environ.get("NAVIGATEUR", "google-chrome")


def lancer(*commande, **options):
    r = subprocess.run(commande, capture_output=True, text=True, **options)
    if r.returncode:
        sys.exit(f"Échec : {' '.join(map(str, commande))}\n{r.stderr[-2000:]}")
    return r.stdout


def environnement(dossier, source, groupe):
    """Un venv avec le moteur pris dans `source` et le groupe de publication."""
    lancer(sys.executable, "-m", "venv", str(dossier))
    lancer(str(dossier / "bin" / "pip"), "install", "-q", str(source), str(groupe))
    return dossier / "bin" / "python"


def construire(python, depot, sous, cible, revision=None):
    lancer("git", "clone", "-q", str(depot), str(cible))
    if revision:
        revision = lancer("git", "-C", str(depot), "rev-parse", revision).strip()
        lancer("git", "-C", str(cible), "checkout", "-q", revision)
    lancer(str(python), str(cible / sous / "build" / "build.py"), cwd=cible / sous)
    return cible / sous / "www"


def donnees(path):
    text = path.read_text(encoding="utf-8")
    try:
        return json.loads(text[text.index("= ") + 2:].rstrip().rstrip(";"))
    except ValueError:
        return text


def comparer(avant, apres):
    """Écarts entre deux sites générés : fichiers texte octet par octet, données comme JSON."""
    ecarts = []
    fichiers = {p.relative_to(d).as_posix() for d in (avant, apres) for p in d.rglob("*") if p.is_file()}
    for nom in sorted(fichiers):
        a, b = avant / nom, apres / nom
        if not a.is_file() or not b.is_file():
            ecarts.append(f"{nom} : seulement {'après' if b.is_file() else 'avant'}")
        elif a.read_bytes() != b.read_bytes():
            if nom.startswith("data/") and donnees(a) == donnees(b):
                continue
            ecarts.append(nom)
    return ecarts


def en_ligne(www, url):
    ecarts = []
    for path in sorted([*www.glob("*.html"), www / "sitemap.xml"]):
        try:
            contenu = urllib.request.urlopen(url + path.name, timeout=30).read()
        except OSError as err:
            ecarts.append(f"{path.name} ({err})")
            continue
        if contenu != path.read_bytes():
            ecarts.append(path.name)
    return ecarts


def chrome(profil, *options):
    return lancer(NAVIGATEUR, "--headless=new", "--disable-gpu", f"--user-data-dir={profil}",
                  "--allow-file-access-from-files", "--hide-scrollbars", "--virtual-time-budget=8000", *options,
                  timeout=180)


VUES = {"large": ("1400,2400", False), "etroit": ("500,2400", False), "sombre": ("1400,2400", True)}


def captures(site, avant, apres, pages, sortie, tmp):
    from PIL import Image, ImageChops

    out = []
    for page in pages:
        if not (avant / page).is_file():
            continue
        for vue, (taille, sombre) in VUES.items():
            images = []
            for nom, www in (("avant", avant), ("apres", apres)):
                image = sortie / f"{site}-{page[:-5]}-{vue}-{nom}.png"
                options = ["--blink-settings=preferredColorScheme=0"] if sombre else []
                chrome(tmp / "profil", *options, f"--window-size={taille}", f"--screenshot={image}",
                       f"file://{www}/{page}")
                images.append(Image.open(image).convert("RGB"))
            diff = ImageChops.difference(*images)
            boite = diff.getbbox()
            if boite:
                n = sum(1 for p in diff.getdata() if p != (0, 0, 0))
                out.append(f"{page} {vue} : {n} pixels, zone {boite}")
    return out


ESSAI = """<script>
const attendre = ms => new Promise(r => setTimeout(r, ms));
const erreurs = []; addEventListener("error", e => erreurs.push(e.message));
addEventListener("load", async () => {
  const q = s => document.querySelector(s), out = [];
  await attendre(2000);
  const champ = q("#search-input");
  champ.focus(); champ.value = "de"; champ.dispatchEvent(new Event("input", {bubbles: true}));
  await attendre(2000);
  out.push("recherche " + (q("#search-results") && !q("#search-results").hidden ? q("#search-results").textContent.length : 0));
  const fond = () => getComputedStyle(document.body).backgroundColor;
  const f0 = fond(); q("#theme-toggle").click(); await attendre(300); out.push("thème " + (fond() !== f0));
  const z0 = document.documentElement.style.zoom; q("#zoom-in").click(); await attendre(300);
  out.push("zoom " + (document.documentElement.style.zoom !== z0));
  const visible = () => getComputedStyle(q("#sidebar")).display !== "none";
  const v0 = visible(); q("#sidebar-toggle").click(); await attendre(300); const v1 = visible();
  q("#sidebar-show").click(); await attendre(300); out.push("menu " + [v0, v1, visible()]);
  out.push("menus " + document.querySelectorAll(".nav-item").length);
  out.push("erreurs " + erreurs.length + " " + (erreurs[0] || ""));
  const r = document.createElement("div"); r.id = "essai"; r.textContent = out.join(" | "); document.body.appendChild(r);
});
</script>"""


def essayer(www, page, tmp):
    copie = tmp / "essai"
    shutil.rmtree(copie, ignore_errors=True)
    shutil.copytree(www, copie)
    cible = copie / page
    cible.write_text(cible.read_text(encoding="utf-8").replace("<head>", "<head>" + ESSAI, 1), encoding="utf-8")
    dom = chrome(tmp / "profil", "--window-size=1400,900", "--dump-dom", f"file://{cible}")
    m = re.search(r'<div id="essai">(.*?)</div>', dom, re.S)
    return html.unescape(m[1]) if m else "pas de résultat"


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("sites", nargs="+")
    args.add_argument("--ref", default="v0.1.0")
    args.add_argument("--groupe", default=str(MOTEUR.parent / "groupe-tekio"))
    args.add_argument("--captures", type=Path)
    args.add_argument("--pages", nargs="*", default=["index.html", "lexique.html"])
    args.add_argument("--essais", action="store_true")
    args.add_argument("--ref-site", help="révision du site que construit la référence (défaut : la même)")
    opts = args.parse_args()
    echec = False
    with tempfile.TemporaryDirectory() as dossier:
        tmp = Path(dossier)
        lancer("git", "clone", "-q", "--branch", opts.ref, str(MOTEUR), str(tmp / "moteur-ref"))
        shutil.copytree(MOTEUR, tmp / "moteur-courant",
                        ignore=shutil.ignore_patterns(".git", ".venv", "*.egg-info", "build", "__pycache__"))
        ref = environnement(tmp / "venv-ref", tmp / "moteur-ref", opts.groupe)
        courant = environnement(tmp / "venv", tmp / "moteur-courant", opts.groupe)
        for spec in opts.sites:
            spec, _, url = spec.partition("=")
            depot, _, sous = spec.partition(":")
            nom = Path(depot).resolve().name
            avant = construire(ref, Path(depot).resolve(), sous or ".", tmp / f"avant-{nom}" / nom, opts.ref_site)
            apres = construire(courant, Path(depot).resolve(), sous or ".", tmp / f"apres-{nom}" / nom)
            ecarts = comparer(avant, apres)
            echec |= bool(ecarts)
            print(f"{nom} : {len(ecarts)} fichier(s) différent(s) {ecarts[:8]}")
            if url:
                distants = en_ligne(apres, url)
                print(f"  en ligne : {len(distants)} écart(s) {distants[:8]}")
            if opts.captures:
                opts.captures.mkdir(parents=True, exist_ok=True)
                diffs = captures(nom, avant, apres, opts.pages, opts.captures.resolve(), tmp)
                echec |= bool(diffs)
                print("  captures : " + ("identiques" if not diffs else "; ".join(diffs)))
            if opts.essais:
                page = next(p for p in opts.pages if (apres / p).is_file())
                a, b = essayer(avant, page, tmp), essayer(apres, page, tmp)
                echec |= a != b
                print(f"  essais : {'identiques' if a == b else 'DIFFÉRENTS avant ' + a} | {b}")
    sys.exit(1 if echec else 0)


if __name__ == "__main__":
    main()
