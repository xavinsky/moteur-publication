"""Extension `marqueurs` : [!NOM] dans le Markdown devient un badge avec infobulle à cet endroit ; en tête
d'une puce ou d'une ligne de tableau, l'élément entier est grisé. Réglage `marqueurs` :
NOM: [classe CSS, libellé du badge, infobulle]."""

import html
import re

from markdown_it.token import Token


def motif(cfg):
    return re.compile(r"\[!(" + "|".join(map(re.escape, cfg.marqueurs)) + r")\]\s*")


def tokens(cfg, toks):
    marker_re = motif(cfg)
    for j, tok in enumerate(toks):
        if tok.type != "inline" or not tok.children:
            continue
        container = None
        if j >= 2 and toks[j - 1].type == "paragraph_open" and toks[j - 2].type == "list_item_open":
            container = toks[j - 2]
        elif j >= 2 and toks[j - 1].type in ("td_open", "th_open") and toks[j - 2].type == "tr_open":
            container = toks[j - 2]
        children = []
        for k, child in enumerate(tok.children):
            if child.type != "text" or "[!" not in child.content:
                children.append(child)
                continue
            parts = marker_re.split(child.content)
            for n, part in enumerate(parts):
                if n % 2 == 0:
                    if part:
                        text = Token("text", "", 0)
                        text.content = part
                        children.append(text)
                    continue
                css, label, title = cfg.marqueurs[part]
                if container is not None and k == 0 and n == 1 and not parts[0].strip():
                    container.attrSet("class", css)
                    container.attrSet("title", title)
                badge = Token("html_inline", "", 0)
                badge.content = f'<span class="status-badge {css}" title="{html.escape(title)}">{label}</span> '
                children.append(badge)
        tok.children = children
        if children and children[0].type == "text":
            children[0].content = children[0].content.lstrip()
