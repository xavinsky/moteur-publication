# moteur-publication

Construit un site de documentation statique depuis des fichiers Markdown : une page HTML par section,
menu, recherche, lexique, métadonnées de référencement et `sitemap.xml`.

## Trois niveaux de réglages

| Niveau | Où | Contenu |
|---|---|---|
| Moteur | ce paquet | gabarit, `engine.js`, feuilles de style, rendu Markdown ; rien de propre à un groupe ou à un site |
| Groupe de publication | un paquet de données avec `groupe.yml` | `nom`, `url`, `image`, `favicon`, `langue`, `locale` ; facultatifs : `projets` (autres projets listés dans le menu de chaque site, `index: false` pour ceux sans recherche, `en_ligne: false` pour ceux cités seulement en lecture locale), `lexique_commun`, `indexer_lexique` |
| Site | `content/site.yml`, clé `moteur` | `groupe`, `nom`, `cle`, `url`, `titre`, `description`, `marque` ; facultatifs : `github`, `scripts`, `lexique_titre`, `lexique_description`, `extensions`, `modules`, `schema` |

La coque (couleurs, bandeau, recherche, thème, menu latéral, mobile) est dans `static/css/coque.css`, commune aux
deux habillages ; `style.css` et `static/blocs/style.css` ne portent que le style de leur contenu.

Un `theme.css` à côté de `content/` s'ajoute au style commun.

## Habillages et blocs

La génération est la même pour tous les sites (lecture, liens, pages, sitemap, référencement). Le réglage
`habillage` choisit la présentation :

- `texte` (défaut) : une section est un document Markdown ; gabarit, `engine.js` et `style.css`.
- `blocs` : une section est une suite de blocs ; gabarit dans `static/blocs/`. Le réglage `blocs` active les
  modules de `moteur_publication/blocs/` : `maths`, `badges`, `compare`, `categorie`, `derivation`, `refs`,
  `syntaxes`.

Une extension est un module de `moteur_publication/extensions/` ou un fichier `.py` du dépôt du site. Elle
peut définir `preparer`, `entrees`, `aliases`, `avant`, `tokens`, `apres` et `motif_titre`.

## Fiche des notations

Avec `notations: <id de section>` dans les réglages `moteur` du site, une section dont le front matter porte
`notations: true` (habillage `blocs`) affiche sur chacun de ses blocs à formules un lien « n » vers cette fiche, qui porte le même signe devant son titre.
`libelle_notations` change le texte au survol.

## Lecture depuis des fichiers

Les sites s'ouvrent aussi sans serveur. Pour que leurs liens entre eux, la recherche commune et le lexique
restent locaux, un fichier `chemins-locaux.yml`, dans un dossier parent des sites et hors de tout dépôt,
donne le dossier construit de chacun, relatif à ce fichier :

```yaml
https://tekio.org/memoria/: memoria/www
https://tekio.org/exemplia/: exemplia/site/www
```

Une application écrite à la main reçoit le même menu des sites et les mêmes liens locaux par
`python -m moteur_publication.sites www https://exemple.org/appli/`.

## Recherche et lexique communs

Chaque site publie `data/index.js` : le texte de ses sections et son lexique. La recherche d'un site lit le
sien puis ceux des autres `projets` du groupe, et affiche ses propres résultats en premier. Un bouton du champ
limite la recherche au site affiché (épingle) ou l'étend à tous (globe).

La page du lexique commun lit les mêmes index au chargement. Elle se construit à part, et ne demande
une nouvelle construction que si la liste des sites change :

```bash
python -m moteur_publication.lexiquia DOSSIER --groupe groupe_tekio
```

Elle prend son nom, son adresse et sa marque dans `lexique_commun` de `groupe.yml`. Ce réglage fait aussi
de cette page le lexique des sites : leur onglet prend son nom et y mène, `lexique.html` y renvoie.

## Vérifier un changement

```bash
outils/tekio.sh                      # les quatre sites, comparés à v0.1.0 et au site en ligne
outils/tekio.sh --essais --captures ../../captures --pages index.html ml-workflow.html
```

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
