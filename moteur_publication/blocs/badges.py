"""Badges de modèle `[[P:Classe|Nom|id]]` (paramétrique) et `[[NP:...]]` (non paramétrique)."""

import re

from .outils import esc

MODEL_TAG = re.compile(r"\[\[(N?P):(.+?)\]\]")


def model_tag(state, silent):
    """[[P:Classe|Nom convivial|id]] / [[NP:...]] : badge de modèle."""
    m = MODEL_TAG.match(state.src, state.pos)
    if not m:
        return False
    if not silent:
        kind = m.group(1)
        name, friendly, target = (m.group(2).replace("\\|", "|").split("|") + [None, None])[:3]
        cls = "model-tag model-tag-" + kind.lower()
        tooltip = f' data-tooltip="{esc(friendly)}"' if friendly else ""
        inner = f'{esc(name)}<span class="tag-suffix"> &#91;{kind}&#93;</span>'
        tok = state.push("model_tag", "", 0)
        tok.meta = {"target": target}
        if target:
            tok.content = f'<a href="#{esc(target)}" class="{cls} model-tag-link"{tooltip}>{inner}</a>'
        else:
            tok.content = f'<span class="{cls}"{tooltip}>{inner}</span>'
    state.pos = m.end()
    return True


def render_model_tag(_self, tokens, idx, _options, env):
    """Badge de modèle ; sa cible est relevée au rendu pour le contrôle des liens."""
    if target := tokens[idx].meta["target"]:
        env.setdefault("links", []).append(target)
    return tokens[idx].content


def render_text(_self, tokens, idx, _options, _env):
    """Texte, avec les suffixes [P]/[NP] mis en forme."""
    return (esc(tokens[idx].content)
            .replace("[NP]", '<span class="tag-np">[NP]</span>')
            .replace("[P]", '<span class="tag-p">[P]</span>'))


def installer(r):
    r.md.inline.ruler.before("link", "model_tag", model_tag)
    r.md.add_render_rule("text", render_text)
    r.md.add_render_rule("model_tag", render_model_tag)
