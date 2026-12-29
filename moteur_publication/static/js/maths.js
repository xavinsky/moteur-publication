/* ---------- Formules TeX écrites en texte ---------- */
// Formule TeX en texte lisible (α, Σ, (a)/(b)) : les extraits de recherche et les infobulles ne
// passent pas par KaTeX.
const TEX_SYMBOLS = {alpha:'α', beta:'β', gamma:'γ', delta:'δ', epsilon:'ε', eta:'η', theta:'θ', lambda:'λ', mu:'μ',
  nu:'ν', pi:'π', sigma:'σ', phi:'φ', Sigma:'Σ', Omega:'Ω', Phi:'Φ', sum:'Σ', prod:'Π', int:'∫', partial:'∂',
  nabla:'∇', infty:'∞', cdot:'·', cdots:'⋯', times:'×', pm:'±', approx:'≈', sim:'∼', propto:'∝', ne:'≠', le:'≤',
  ge:'≥', geq:'≥', ll:'≪', to:'→', rightarrow:'→', xrightarrow:'→', leftarrow:'←', Rightarrow:'⇒', in:'∈',
  cap:'∩', cup:'∪', setminus:'∖', mid:'|', parallel:'∥', lVert:'‖', rVert:'‖', top:'ᵀ', lceil:'⌈', rceil:'⌉'};
const TEX_SILENT = new Set(['left', 'right', 'big', 'Big', 'displaystyle']);
function texToText(tex){
  const tokens = tex.match(/\\[a-zA-Z]+|\\.|[{}]|[^\\{}]/g) || [];
  let i = 0;
  const group = () => {
    let out = '';
    while (i < tokens.length && tokens[i] !== '}') out += atom();
    i++;
    return out;
  };
  const wrap = s => s.trim().length > 1 && /[\s+\-=\/·×]/.test(s.trim()) ? '(' + s.trim() + ')' : s.trim();
  const arg = () => { while (tokens[i] === ' ') i++; return i < tokens.length ? atom() : ''; };
  function atom(){
    const tok = tokens[i++];
    if (tok === '{') return group();
    if (tok === '&') return ' ';
    if (tok === '_' || tok === '^'){ const a = arg().trim(); return a === 'ᵀ' ? a : tok + wrap(a); }
    if (tok[0] !== '\\') return tok;
    const name = tok.slice(1);
    if (/^[^a-zA-Z]$/.test(name)) return /[,;! \\]/.test(name) ? ' ' : name === '|' ? '‖' : name;
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac'){ const a = arg(), b = arg(); return wrap(a) + '/' + wrap(b); }
    if (name === 'dbinom'){ const a = arg(), b = arg(); return 'C(' + a + ', ' + b + ')'; }
    if (name === 'sqrt') return '√' + wrap(arg());
    if (name === 'hat' || name === 'bar' || name === 'overline'){
      const a = arg().trim(); return a.length === 1 ? a + (name === 'hat' ? '\u0302' : '\u0304') : a;
    }
    if (name === 'textcolor'){ arg(); return arg(); }
    if (name === 'text' || name === 'mathcal' || name === 'mathbb' || name === 'underbrace') return arg();
    if (name === 'begin' || name === 'end'){ arg(); return ' '; }
    if (name === 'quad' || name === 'qquad') return ' ';
    if (TEX_SILENT.has(name)) return '';
    return TEX_SYMBOLS[name] || name;
  }
  let out = '';
  while (i < tokens.length) out += tokens[i] === '}' ? (i++, '') : atom();
  return out.replace(/\s+/g, ' ').trim();
}
// Copie d'un élément dont les formules ($…$, $$…$$) sont écrites en texte ; le code reste tel quel.
function plainMathText(element){
  const copy = element.cloneNode(true);
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());){
    if (node.parentElement && node.parentElement.closest('code, pre')) continue;
    node.nodeValue = node.nodeValue.replace(/\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g, (m, bloc, ligne) => texToText(bloc || ligne));
  }
  return copy.textContent;
}
