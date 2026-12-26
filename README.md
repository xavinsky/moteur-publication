# moteur-publication

Construit un site de documentation statique depuis des fichiers Markdown : une page HTML par section,
menu, recherche, lexique, métadonnées de référencement et `sitemap.xml`.

## Trois niveaux de réglages

| Niveau | Où | Contenu |
|---|---|---|
| Moteur | ce paquet | gabarit, `engine.js`, `style.css`, rendu Markdown ; rien de propre à un groupe ou à un site |
| Groupe de publication | un paquet de données avec `groupe.yml` | `nom`, `url`, `image`, `favicon`, `langue`, `locale` ; facultatifs : `projets` (autres projets listés dans le menu de chaque site), `indexer_lexique` |
| Site | `content/site.yml`, clé `moteur` | `groupe`, `nom`, `cle`, `url`, `titre`, `description`, `marque` ; facultatifs : `github`, `scripts`, `lexique_titre`, `lexique_description`, `extensions`, `modules`, `schema` |

Un `theme.css` à côté de `content/` s'ajoute au style commun.

## Formats de site

`format: sections` (défaut) : une page par fichier Markdown, gabarit, `engine.js` et `style.css` communs.
`format: cartes` : cartes, comparaisons, dérivations et syntaxes, avec son propre gabarit
(`moteur_publication/cartes/`).

Une extension est un module de `moteur_publication/extensions/` ou un fichier `.py` du dépôt du site. Elle
peut définir `preparer`, `entrees`, `aliases`, `avant`, `tokens`, `apres` et `motif_titre`.

## Utilisation

```python
from pathlib import Path
from moteur_publication import publier

publier(Path(__file__).resolve().parent.parent)   # <racine>/content -> <racine>/www
```

La racine du site est un sous-dossier du dépôt : les chemins des réglages partent de la racine du dépôt.

## Développement

```bash
python3 -m venv .venv
.venv/bin/pip install -e . -e ../groupe-tekio
.venv/bin/python ../exemplia/site/build/build.py
```
