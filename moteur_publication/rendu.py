"""Rendu Markdown en HTML : encarts, schémas, liens et images."""

import html
import re
import unicodedata

import yaml
from markdown_it import MarkdownIt
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound

DESCRIPTION_MAX = 160
CALLOUTS = {"NOTE": "tip", "TIP": "tip", "IMPORTANT": "tip", "WARNING": "warning", "CAUTION": "warning"}
FORMATTER = HtmlFormatter(nowrap=True, classprefix="tok-")


class BuildError(Exception):
    pass


def slugify(text):
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def split_front_matter(text, path):
    if not text.startswith("---\n"):
        return {}, text
    end = text.find("\n---\n", 4)
    if end < 0:
        raise BuildError(f"{path}: front matter non fermé")
    meta = yaml.safe_load(text[4:end]) or {}
    return meta, text[end + 5:]


def split_title(text):
    """(titre de premier niveau, reste) d'un fichier Markdown du dépôt."""
    m = re.match(r"\s*# +(.+?)\s*\n", text)
    return (m.group(1), text[m.end():]) if m else (None, text)


def depot_path(cfg, path):
    """Chemin d'un fichier relatif à la racine du dépôt, en notation POSIX."""
    return path.resolve().relative_to(cfg.depot).as_posix()


def relative(cfg, path):
    try:
        return depot_path(cfg, path)
    except ValueError:
        return str(path)


def highlight_code(code, lang, _attrs):
    lang = (lang or "").strip()
    if lang == "mermaid":
        # Schéma rendu dans le navigateur par Mermaid (www/engine.js), sur fond clair dans les deux thèmes
        return f'<pre class="mermaid">{html.escape(code)}</pre>\n'
    try:
        body = highlight(code, get_lexer_by_name(lang), FORMATTER) if lang else html.escape(code)
    except ClassNotFound:
        body = html.escape(code)
    cls = f' class="language-{lang}"' if lang else ""
    return f'<pre class="block-code"><code{cls}>{body}</code></pre>\n'


def make_parser(cfg):
    md = MarkdownIt("commonmark", {"html": True, "highlight": highlight_code})
    md.enable(["table", "strikethrough"])
    return cfg.schema.installer(md) if cfg.schema else md


class Renderer:
    """Rend un fichier Markdown en HTML, réécrit ses liens et images, relève ses liens internes."""

    def __init__(self, cfg, published):
        self.cfg = cfg
        self.md = make_parser(cfg)
        self.published = published  # chemin dans le dépôt d'un fichier Markdown -> id de section
        self.links = []             # (fichier source, cible #id)
        self.media = set()

    def render(self, text, source, section_id=None):
        tokens = self.md.parse(text)
        anchors = []
        self._callouts(tokens)
        self._tables(tokens)
        if section_id:
            anchors = self._headings(tokens, section_id)
        self._images(tokens, source)
        self._links(tokens, source)
        tokens = self._captures(tokens)
        return self.md.renderer.render(tokens, self.md.options, {}), anchors

    @staticmethod
    def _callouts(tokens):
        # > [!WARNING] ... → encart coloré (syntaxe des alertes GitHub)
        for i, tok in enumerate(tokens):
            if tok.type != "blockquote_open" or i + 2 >= len(tokens):
                continue
            inline = tokens[i + 2]
            if inline.type != "inline" or not inline.children:
                continue
            first = inline.children[0]
            m = re.match(r"\[!(\w+)\]\s*", first.content) if first.type == "text" else None
            if not m or m.group(1).upper() not in CALLOUTS:
                continue
            tok.attrSet("class", "block-note " + CALLOUTS[m.group(1).upper()])
            first.content = first.content[m.end():]
            if not first.content and len(inline.children) > 1 and inline.children[1].type == "softbreak":
                del inline.children[:2]

    @staticmethod
    def _tables(tokens):
        for tok in tokens:
            if tok.type == "table_open":
                tok.attrSet("class", "md-table")

    @staticmethod
    def _headings(tokens, section_id):
        anchors = []
        for i, tok in enumerate(tokens):
            if tok.type == "heading_open":
                anchor = f"{section_id}--{slugify(tokens[i + 1].content)}"
                tok.attrSet("id", anchor)
                anchors.append(anchor)
        return anchors

    def _images(self, tokens, source):
        # Image d'un fichier du dépôt → copie dans www/media/<chemin dans le dépôt>
        for tok in tokens:
            for child in tok.children or []:
                if child.type != "image":
                    continue
                src = child.attrGet("src") or ""
                if re.match(r"https?://", src):
                    continue
                path = (source.parent / src).resolve()
                if not path.is_file():
                    raise BuildError(f"{source}: image introuvable {src}")
                rel = depot_path(self.cfg, path)
                self.media.add(rel)
                child.attrSet("src", f"media/{rel}")
                child.attrSet("loading", "lazy")

    def _links(self, tokens, source):
        for tok in tokens:
            for child in tok.children or []:
                if child.type != "link_open":
                    continue
                href = child.attrGet("href") or ""
                if re.match(r"https?://|mailto:", href):
                    child.attrSet("target", "_blank")
                    child.attrSet("rel", "noopener")
                    continue
                if href.startswith("#"):
                    self.links.append((source, href[1:]))
                    continue
                target, _, fragment = href.partition("#")
                path = (source.parent / target).resolve()
                try:
                    rel = depot_path(self.cfg, path)
                except ValueError:
                    raise BuildError(f"{source}: lien hors du dépôt {href}") from None
                if rel in self.published:
                    anchor = self.published[rel] + (f"--{slugify(fragment)}" if fragment else "")
                    child.attrSet("href", f"#{anchor}")
                    self.links.append((source, anchor))
                elif path.exists():
                    kind = "tree" if path.is_dir() else "blob"
                    child.attrSet("href", f"{self.cfg.github}/{kind}/main/{rel}" + (f"#{fragment}" if fragment else ""))
                    child.attrSet("target", "_blank")
                    child.attrSet("rel", "noopener")
                else:
                    raise BuildError(f"{source}: lien vers un fichier introuvable {href}")

    @staticmethod
    def _captures(tokens):
        # Paragraphe réduit à une image → capture cliquable, légende = texte alternatif
        out, i = [], 0
        while i < len(tokens):
            tok = tokens[i]
            children = tokens[i + 1].children if tok.type == "paragraph_open" else None
            if children and len(children) == 1 and children[0].type == "image":
                img = children[0]
                src, alt = img.attrGet("src"), html.escape(img.content)
                figure = tokens[i + 1].__class__("html_block", "", 0)
                figure.content = (
                    f'<figure class="capture large"><a href="{src}" target="_blank" rel="noopener">'
                    f'<img src="{src}" alt="{alt}" loading="lazy"></a>'
                    f"<figcaption>{alt}</figcaption></figure>\n")
                out.append(figure)
                i += 3
                continue
            out.append(tok)
            i += 1
        return out


def describe(body_html):
    """Texte du premier paragraphe, sans balises, coupé à DESCRIPTION_MAX caractères."""
    m = re.search(r"<p>(.*?)</p>", body_html, re.S)
    if not m:
        return ""
    text = html.unescape(re.sub(r"<[^>]+>", "", m.group(1)))
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= DESCRIPTION_MAX:
        return text
    head = text[:DESCRIPTION_MAX]
    sentence = head.rfind(". ")
    if sentence >= DESCRIPTION_MAX // 2:
        return head[:sentence + 1]
    cut = head[:DESCRIPTION_MAX - 1].rsplit(" ", 1)[0].rstrip(" ,;:.(")
    return cut + "…"


def texte(body_html):
    """Texte brut d'un contenu HTML, pour la recherche."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", body_html))).strip()
