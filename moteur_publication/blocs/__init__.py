"""Rendu par blocs : chaque paragraphe, liste ou conteneur devient un bloc aux classes CSS du gabarit.
Les blocs optionnels sont les modules voisins, activés par le réglage `blocs` d'un site."""

import re

from markdown_it import MarkdownIt

from ..rendu import BuildError
from . import badges, categorie, compare, derivation, maths, refs, syntaxes
from .conteneurs import split_containers
from .outils import bold_code, close_index, esc

DISPONIBLES = {"maths": maths, "badges": badges, "compare": compare, "categorie": categorie,
               "derivation": derivation, "refs": refs, "syntaxes": syntaxes}
BLOCS_A_NOTATIONS = {"block-formula", "concept-derivation", "concept-steps", "block-table-wrap"}
CALLOUTS = {"TIP": "tip", "NOTE": "tip", "WARNING": "warning", "CAUTION": "warning"}


def render_code_inline(_self, tokens, idx, _options, _env):
    """Code en ligne, où **gras** reste interprété."""
    return "<code>" + bold_code(tokens[idx].content) + "</code>"


def render_link_open(_self, tokens, idx, _options, env):
    """Ouverture de lien : relève les liens internes, ouvre les externes dans un nouvel onglet."""
    href = tokens[idx].attrGet("href") or ""
    external = bool(re.match(r"https?://", href))
    env.setdefault("open_links", []).append(external)
    if href.startswith("#"):
        env.setdefault("links", []).append(href[1:])
    extra = ' target="_blank" rel="noopener"' if external else ""
    return f'<a href="{esc(href)}"{extra}>'


def render_link_close(_self, _tokens, _idx, _options, env):
    """Fermeture de lien : ↗ après un lien externe, sauf dans les Refs."""
    external = env["open_links"].pop()
    return " ↗</a>" if external and not env.get("refs") else "</a>"


def make_parser():
    """Parseur CommonMark + tableaux + barré, sans les règles des blocs optionnels."""
    md = MarkdownIt("commonmark", {"html": True})
    md.enable(["table", "strikethrough"])
    md.add_render_rule("code_inline", render_code_inline)
    md.add_render_rule("link_open", render_link_open)
    md.add_render_rule("link_close", render_link_close)
    return md


class Renderer:
    """Rend le contenu en HTML et relève les liens internes et les ancres pour le contrôle final. Les blocs
    (réglage `blocs` du site) y ajoutent leurs conteneurs, types de section, blocs ``` et règles."""

    def __init__(self, racine, blocs):
        self.racine = racine
        self.md = make_parser()
        self.links = []    # (fichier source, id cible)
        self.anchors = []  # (fichier source, id posé dans le contenu)
        self.divider = False  # un `---` attend le bloc suivant
        self.lien_notations = ""  # posé sur les blocs à formules de la section en cours
        self.containers = {}
        self.types = {}    # `type` d'une section -> fonction qui la rend
        self.fences = {}   # langage d'un bloc ``` -> fonction qui le rend
        self.token_handlers = {
            "paragraph_open": self._tok_paragraph, "fence": self._tok_fence, "hr": self._tok_hr,
            "ordered_list_open": self._tok_ordered_list, "bullet_list_open": self._tok_bullet_list,
            "blockquote_open": self._tok_blockquote, "table_open": self._tok_table,
            "heading_open": self._tok_heading, "html_block": self._tok_html,
        }
        for nom in DISPONIBLES if blocs is None else blocs:
            if nom not in DISPONIBLES:
                raise BuildError(f"site.yml, moteur : bloc inconnu `{nom}`")
            DISPONIBLES[nom].installer(self)

    def section(self, meta, body, rel):
        """HTML d'une section : selon son `type`, sinon une carte concept."""
        if meta.get("type") in self.types:
            return self.types[meta["type"]](self, meta, body, rel)
        intro = f'<p class="concept-intro">{self.inline(meta["intro"], rel)}</p>' if meta.get("intro") else ""
        return '<div class="concept-body">' + intro + self.card(body, rel) + "</div>"

    def _tok_fence(self, tokens, i, _path, _refs):
        """Bloc ``` → bloc de code, ou le rendu d'un bloc ajouté pour ce langage."""
        info = tokens[i].info.strip().split(" ")[0]
        content = tokens[i].content.rstrip("\n")
        if info in self.fences:
            return self.fences[info](self, content), i + 1
        return self._block("div", "block-code", f"<code>{bold_code(content)}</code>"), i + 1

    def inline(self, src, path, env=None):
        """Markdown inline (texte source) → HTML."""
        env = env if env is not None else {}
        out = self.md.renderInline(src, env)
        self.links += [(path, t) for t in env.get("links", [])]
        return out

    def inline_tokens(self, tok, path, env=None):
        """Token inline déjà parsé → HTML."""
        env = env if env is not None else {}
        out = self.md.renderer.renderInline(tok.children, self.md.options, env)
        self.links += [(path, t) for t in env.pop("links", [])]
        return out

    def _anchor(self, attrs, path):
        """Relève l'ancre {#id} d'un conteneur, pour le contrôle des doublons et des liens."""
        if attrs.get("id"):
            self.anchors.append((path, attrs["id"]))

    def card(self, body, path):
        """Corps d'une carte concept."""
        self.divider = False
        return self._nodes(split_containers(body, path), path)

    def _cls(self, base):
        """Classes d'un bloc, plus `with-divider` si un `---` le précède."""
        if self.divider:
            self.divider = False
            return base + " with-divider"
        return base

    def _block(self, tag, classes, inner, attrs=""):
        """Bloc de premier niveau d'une carte, avec le filet de séparation en attente éventuel."""
        lien = self.lien_notations
        if lien and classes in BLOCS_A_NOTATIONS and "$" in inner:
            # un seul lien par bloc : celui du bloc englobant remplace ceux de ses blocs intérieurs
            inner = inner.replace(lien, "")
        else:
            lien = ""
        bloc = f'<{tag} class="{self._cls("concept-block " + classes)}"{attrs}>{inner}</{tag}>'
        return f'<div class="avec-notations">{bloc}{lien}</div>' if lien else bloc

    def _nodes(self, nodes, path, refs=False):
        """Suite de morceaux Markdown et de conteneurs → HTML."""
        return "".join(self._md_blocks(n["md"], path, refs) if "md" in n else self._container(n, path)
                       for n in nodes)

    def _container(self, node, path):
        """Conteneur :::nom → HTML."""
        handler = self.containers.get(node["name"])
        if handler is None:
            raise BuildError(f"{path}: conteneur inconnu :::{node['name']}")
        self._anchor(node["attrs"], path)
        return handler(self, node, path)

    def _md_blocks(self, text, path, refs=False):
        """Morceau de Markdown simple → blocs du site."""
        tokens = self.md.parse(text)
        out, i = [], 0
        while i < len(tokens):
            handler = self.token_handlers.get(tokens[i].type)
            if handler is None:
                raise BuildError(f"{path}: élément Markdown non pris en charge ({tokens[i].type})")
            html_out, i = handler(tokens, i, path, refs)
            out.append(html_out)
        return "".join(out)

    def _tok_paragraph(self, tokens, i, path, _refs):
        """Paragraphe → bloc de texte, ou schéma s'il ne contient qu'une image."""
        inline = tokens[i + 1]
        kids = inline.children or []
        if len(kids) == 1 and kids[0].type == "image":
            return self._block("div", "block-diagram", self._diagram(kids[0], path)), i + 3
        return self._block("p", "block-text", self.inline_tokens(inline, path)), i + 3

    def _tok_hr(self, _tokens, i, _path, _refs):
        """`---` → filet de séparation sur le bloc suivant."""
        self.divider = True
        return "", i + 1

    def _tok_ordered_list(self, tokens, i, path, _refs):
        """Liste `1.` → étapes numérotées."""
        end = close_index(tokens, i)
        items = "".join(f'<li><div class="step-text">{it}</div></li>'
                        for it in self._list_items(tokens[i:end + 1], path))
        return self._block("ol", "concept-steps", items), end + 1

    def _tok_bullet_list(self, tokens, i, path, refs):
        """Liste à puces → liste, ou ligne de liens entre crochets dans les Refs."""
        end = close_index(tokens, i)
        items = self._list_items(tokens[i:end + 1], path, refs)
        if refs:
            return "<p>" + " ".join(f"[{it}]" for it in items) + "</p>", end + 1
        return self._block("ul", "", "".join(f"<li>{it}</li>" for it in items)), end + 1

    def _tok_blockquote(self, tokens, i, path, _refs):
        """Citation `> [!TIP]` / `> [!WARNING]` → encart."""
        end = close_index(tokens, i)
        inlines = [x for x in tokens[i:end] if x.type == "inline"]
        kids = inlines[0].children if inlines and inlines[0].children else []
        m = re.match(r"\[!(\w+)\]\s*", kids[0].content) if kids and kids[0].type == "text" else None
        if not m or m.group(1).upper() not in CALLOUTS:
            raise BuildError(f"{path}: citation sans [!TIP] ou [!WARNING]")
        kids[0].content = kids[0].content[m.end():]
        if not kids[0].content and len(kids) > 1 and kids[1].type == "softbreak":
            del kids[:2]
        body = "<br>".join(self.inline_tokens(x, path) for x in inlines)
        return self._block("div", "block-note " + CALLOUTS[m.group(1).upper()], body), end + 1

    def _tok_table(self, tokens, i, path, _refs):
        """Tableau → mini-tableau."""
        end = close_index(tokens, i)
        rows, row = [], []
        for tok in tokens[i:end + 1]:
            if tok.type == "tr_open":
                row = []
            elif tok.type == "tr_close":
                rows.append(row)
            elif tok.type == "inline":
                row.append(self.inline_tokens(tok, path))
        thead = "<tr>" + "".join(f"<th>{c}</th>" for c in rows[0]) + "</tr>"
        tbody = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows[1:])
        table = f'<table class="concept-mini-table"><thead>{thead}</thead><tbody>{tbody}</tbody></table>'
        return self._block("div", "block-table-wrap", table), end + 1

    def _tok_heading(self, tokens, i, path, refs):
        """Titre → sous-titre à puce dans les Refs, titre simple ailleurs."""
        text = self.inline_tokens(tokens[i + 1], path, {"refs": refs})
        if refs:
            dot = '<span class="dot" style="background:var(--accent)"></span>'
            return f'<h3 class="ref-subheading">{dot}{text}</h3>', i + 3
        tag = tokens[i].tag
        return f"<{tag}>{text}</{tag}>", i + 3

    def _tok_html(self, tokens, i, _path, _refs):
        """Bloc HTML brut, recopié tel quel."""
        return tokens[i].content, i + 1

    def _list_items(self, tokens, path, refs=False):
        """Contenu HTML de chaque élément d'une liste."""
        items, current = [], None
        for tok in tokens:
            if tok.type == "list_item_open":
                current = []
            elif tok.type == "list_item_close":
                items.append("<br>".join(current))
            elif tok.type == "inline" and current is not None:
                current.append(self.inline_tokens(tok, path, {"refs": refs}))
        return items

    def _diagram(self, img, path):
        """Contenu d'un schéma, inséré tel quel ; ses liens internes sont contrôlés."""
        target = (self.racine / path.parent / img.attrGet("src")).resolve()
        if not target.is_file():
            raise BuildError(f"{path}: schéma introuvable {img.attrGet('src')}")
        content = target.read_text(encoding="utf-8").strip()
        self.links += [(path, h) for h in re.findall(r'href="#([^"]+)"', content)]
        return content
