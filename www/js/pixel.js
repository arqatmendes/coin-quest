/* Coin Quest — ícones 8-bit.
 * Cada emoji usado no app tem um desenho em pixel art (grade de pontos). Um observador troca qualquer
 * emoji que aparecer na tela pelo desenho correspondente, inclusive em avisos e listas montadas na hora.
 * Letras da paleta: o = contorno (segue o tema), @ = cor do texto ao redor, . = transparente. */
'use strict';

const PX_COR = {
  y: '#FACC15', Y: '#CA8A04', w: '#FEF08A', r: '#EF4444', R: '#991B1B', g: '#22C55E', G: '#15803D',
  b: '#3B82F6', B: '#1D4ED8', c: '#38BDF8', p: '#A855F7', P: '#EC4899', n: '#92400E', N: '#78350F',
  s: '#94A3B8', S: '#64748B', W: '#FFFFFF', O: '#F97316', e: '#F3E2B3', E: '#D6B370', t: '#14B8A6',
};

const PX = {
  moeda: ['................', '.....oooooo.....', '...ooyyyyyyoo...', '..oyyyyyyyyyyo..', '..oywwynnyyyyo..', '.oyywwynnyyyyyo.',
    '.oyyyyynnyyyyyo.', '.oyyyyynnyyyyyo.', '.oyyyyynnyyyyyo.', '.oyyyyynnyyyyyo.', '.oyyyyynnyyyyyo.', '..oYYYYnnYYYYo..',
    '..oYYYYYYYYYYo..', '...ooYYYYYYoo...', '.....oooooo.....', '................'],
  engrenagem: ['....oooo....', '.o..ossoo.o.', 'oso.ossso.so', '.ossssssssso', '..osssoosso.', 'ossso..osso.', 'ossso..ossso',
    '.osssoosssso', '.ossssssssso', 'oso.ossso.so', '.o..ossoo.o.', '....oooo....'],
  x: ['............', '.oo......oo.', 'orro....orro', '.orro..orro.', '..orroorro..', '...orrrro...', '...orrrro...',
    '..orroorro..', '.orro..orro.', 'orro....orro', '.oo......oo.', '............'],
  alerta: ['.....oo.....', '....oyyo....', '....oyyo....', '...oyyyyo...', '...oyooyo...', '..oyyooyyo..', '..oyyooyyo..',
    '.oyyyooyyyo.', '.oyyyyyyyyo.', 'oyyyyooyyyyo', 'oyyyyyyyyyyo', '.oooooooooo.'],
  pergaminho: ['.oooooooooo.', 'oNnnnnnnnnNo', '.ooooooooooo', '..oeeeeeeeo.', '..oeooooeeo.', '..oeeeeeeeo.', '..oeoooooeo.',
    '..oeeeeeeeo.', '..oeoooeeeo.', '.ooooooooooo', 'oNnnnnnnnnNo', '.oooooooooo.'],
  ampulheta: ['oooooooooooo', '.onnnnnnnno.', '..oyyyyyyo..', '...oyyyyo...', '....oyyo....', '.....oo.....', '.....oo.....',
    '....o..o....', '...o.yy.o...', '..oyyyyyyo..', '.onnnnnnnno.', 'oooooooooooo'],
  digital: ['...cccccc...', '..c......c..', '.c..cccc..c.', '.c.c....c.c.', 'c.c..cc..c.c', 'c.c.c..c.c.c', 'c.c.c.c..c.c',
    'c.c.c.c.c..c', '..c.c.c.c.c.', '..c..c..c.c.', '...c...c..c.', '....ccc.....'],
  diamante: ['............', '..oooooooo..', '.occcbbccco.', 'occcbbbbccco', 'oooooooooooo', '.ocbbbbbbco.', '..ocbbbbco..',
    '...ocbbco...', '....ocbo....', '.....oo.....', '............', '............'],
  banco: ['.....oo.....', '...oossoo...', '.oossssssoo.', 'oooooooooooo', '..os.os.os..', '..os.os.os..', '..os.os.os..',
    '..os.os.os..', '..os.os.os..', '.oooooooooo.', 'oooooooooooo', '............'],
  invasor: ['............', '............', '..p......p..', '...p....p...', '..pppppppp..', '.pp.pppp.pp.', 'pppppppppppp',
    'p.pppppppp.p', 'p.p......p.p', '...pp..pp...', '............', '............'],
  sol: ['.....yy.....', '.y...yy...y.', '..y......y..', '....yyyy....', '...yywwyy...', 'yy.ywwwwy.yy', 'yy.ywwwwy.yy',
    '...yywwyy...', '....yyyy....', '..y......y..', '.y...yy...y.', '.....yy.....'],
  baixar: ['....oooo....', '....oggo....', '....oggo....', '....oggo....', '.ooooggoooo.', '..oggggggo..', '...oggggo...',
    '....oggo....', '.....oo.....', 'o..........o', 'o..........o', 'oooooooooooo'],
  espada: ['..........ss', '.........sWs', '........sWs.', '.......sWs..', '......sWs...', '.n...sWs....', '..n.sWs.....',
    '...nWs......', '...yn.......', '..yyyn......', '.ny..n......', 'nn..........'],
  cadeado: ['...oooooo...', '..o......o..', '..o......o..', '..o......o..', '.oooooooooo.', '.oyyyyyyyyo.', '.oyyyooyyyo.',
    '.oyyyooyyyo.', '.oyyyyoyyyo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.', '.oooooooooo.'],
  cadeado_aberto: ['...oooooo...', '..o......o..', '..o.........', '..o.........', '.oooooooooo.', '.oyyyyyyyyo.', '.oyyyooyyyo.',
    '.oyyyooyyyo.', '.oyyyyoyyyo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.', '.oooooooooo.'],
  interrogacao: ['...cccccc...', '..cc....cc..', '..cc....cc..', '........cc..', '......ccc...', '.....cc.....', '.....cc.....',
    '............', '.....cc.....', '.....cc.....', '............', '............'],
  estorno: ['............', '...g........', '..gg........', '.gggggggg...', '..gg.....g..', '...g......g.', '..........g.',
    '..........g.', '.........g..', '.....gggg...', '............', '............'],
  olho: ['............', '............', '...oooooo...', '..o......o..', '.o..oooo..o.', 'o..obbWbo..o', 'o..obbbbo..o',
    '.o..oooo..o.', '..o......o..', '...oooooo...', '............', '............'],
  olho_fechado: ['............', '............', '............', '............', 'o..........o', '.o........o.', '..oooooooo..',
    '..o.o..o.o..', '.o..o..o..o.', '............', '............', '............'],
  brilho: ['.....y......', '....yyy.....', '.yyyywyyyy..', '....yyy.....', '.....y....w.', '.........www', '..w.......w.',
    '.www........', '..w...y.....', '.....yyy....', '......y.....', '............'],
  caveira: ['..ssssssss..', '.ssssssssss.', 'ssssssssssss', 'ssoossssooss', 'ssoossssooss', 'ssssssssssss', '.sssssoossss',
    '..ssssssss..', '..sosososs..', '..ssssssss..', '............', '............'],
  lapis: ['.........oo.', '........orro', '.......oyyo.', '......oyyo..', '.....oyyo...', '....oyyo....', '...oyyo.....',
    '..onyo......', '..onno......', '.oNo........', '.oo.........', '............'],
  recibo: ['.oooooooooo.', '.oWWWWWWWWo.', '.oWooooooWo.', '.oWWWWWWWWo.', '.oWoooooWWo.', '.oWWWWWWWWo.', '.oWooooooWo.',
    '.oWWWWWWWWo.', '.oWWWWoooWo.', '.oWWWWWWWWo.', '.oWoWoWoWoo.', '..o.o.o.o.o.'],
  coracao: ['............', '..rr....rr..', '.rrrr..rrrr.', 'rrWrrrrrrrrr', 'rWrrrrrrrrrr', 'rrrrrrrrrrrr', '.rrrrrrrrrr.',
    '..rrrrrrrr..', '...rrrrrr...', '....rrrr....', '.....rr.....', '............'],
  ciclo: ['............', '........b...', '.bbbbbbbbb..', '.b......b...', '.b..........', '.b..........', '..........b.',
    '..........b.', '...b......b.', '..bbbbbbbbb.', '...b........', '............'],
  saco: ['....onno....', '.....oo.....', '....onno....', '...onnnno...', '..onnnnnno..', '.onnnyynnno.', '.onnyynnnno.',
    '.onnnyynnno.', '.onnnnyynno.', '.onnnyynnno.', '..onnnnnno..', '...oooooo...'],
  lupa: ['...oooo.....', '..occcco....', '.occWccco...', '.occcccco...', '.occcccco...', '..occcco....', '...ooooo....',
    '.......nn...', '........nn..', '.........nn.', '..........nn', '............'],
  exclamacao: ['.....rr.....', '....rrrr....', '....rrrr....', '....rrrr....', '.....rr.....', '.....rr.....', '.....rr.....',
    '............', '.....rr.....', '....rrrr....', '.....rr.....', '............'],
  relogio: ['.rr......rr.', 'rr.oooooo.rr', '..oWWWWWWo..', '.oWWWWoWWWo.', '.oWWWWoWWWo.', '.oWWWWoWWWo.', '.oWWWWoooWo.',
    '.oWWWWWWWWo.', '..oWWWWWWo..', '...oooooo...', '..o......o..', '............'],
  disquete: ['oooooooooooo', 'obbsssssbbbo', 'obbsssnsbbbo', 'obbsssssbbbo', 'obbbbbbbbbbo', 'obbbbbbbbbbo', 'obWWWWWWWWbo',
    'obWooooooWbo', 'obWWWWWWWWbo', 'obWooooooWbo', 'obWWWWWWWWbo', 'oooooooooooo'],
  antena: ['............', '.........o..', '..ss....o.o.', '.ssss..o....', '.s..ss......', '.s...sso....', '.s....ss....',
    '..s....s....', '...s..ss....', '....ssss....', '.....oo.....', '...oooooo...'],
  estrela: ['.....yy.....', '....yyyy....', 'yyyyyyyyyyyy', '.yyyywwyyyy.', '..yyyyyyyy..', '..yyyyyyyy..', '.yyyy..yyyy.',
    '.yyy....yyy.', '.yy......yy.', '............', '............', '............'],
  grafico: ['............', '.........ggg', '..........gg', '.........g.g', 'o.......g...', 'o...g..g....', 'o..g.gg.....',
    'o.g.........', 'og..........', 'o...........', 'oooooooooooo', '............'],
  pao: ['............', '...nnnnnn...', '..nEEEEEEn..', '.nEEEEEEEEn.', '.nEeeeeeeEn.', '..neeeeeen..', '..neeeeeen..',
    '..neeeeeen..', '..neeeeeen..', '..nnnnnnnn..', '............', '............'],
  hamburguer: ['............', '...nnnnnn...', '..nOOOOOOn..', '.nOOeOOeOOn.', '.nnnnnnnnnn.', '.gggggggggg.', '.NNNNNNNNNN.',
    '.yyyyyyyyyy.', '.nOOOOOOOOn.', '..nnnnnnnn..', '............', '............'],
  cavalo: ['......nn....', '.....nNNn...', '....nNNNNn..', '...nNNNNNnn.', '..nNNoNNNNn.', '.nNNNNNNNNn.', 'nNNNNNNnnn..',
    'nNNNNNn.....', '.nnNNNn.....', '...nNNn.....', '...nNNn.....', '...nnnn.....'],
  pocao: ['....onno....', '....oeeo....', '.....oo.....', '....oWWo....', '...oWggWo...', '..oggggggo..', '.oggWgggggo.',
    '.oggggggggo.', '.oggggggggo.', '.oGGGGGGGGo.', '..oGGGGGGo..', '...oooooo...'],
  castelo: ['o.o.o..o.o.o', 'oooooooooooo', 'osssssssssso', 'osossssssoso', 'osssssssssso', 'osssssssssso', 'osssooooosso',
    'osssonnnosso', 'osssonnnosso', 'osssonnnosso', 'oooooooooooo', '............'],
  sacola: ['....oooo....', '...o....o...', '...o....o...', '.oooooooooo.', '.oPPPPPPPPo.', '.oPPPPPPPPo.', '.oPPWWPPPPo.',
    '.oPPPPPPPPo.', '.oPPPPPPPPo.', '.oPPPPPPPPo.', '.oooooooooo.', '............'],
  livros: ['............', 'oooooooooooo', 'orrrrrrrrrro', 'oooooooooooo', 'obbbbbbbbbbo', 'oooooooooooo', 'oggggggggggo',
    'oooooooooooo', 'oyyyyyyyyyyo', 'oooooooooooo', '............', '............'],
  controle: ['............', '............', '..oooooooo..', '.osssssssso.', 'ososssssrsso', 'oooosssrsrso', 'ososssssrsso',
    'osssssssssso', 'osssooooosso', '.ooo....ooo.', '............', '............'],
  balanca: ['.....yy.....', '.yyyyyyyyyy.', '.y...yy...y.', '.y...yy...y.', 'y.y..yy..y.y', 'yyy..yy..yyy', '.....yy.....',
    '.....yy.....', '....yyyy....', '..yyyyyyyy..', '............', '............'],
  escudo: ['oooooooooooo', 'obbbbWWbbbbo', 'obbbbWWbbbbo', 'obWWWWWWWWbo', 'obWWWWWWWWbo', 'obbbbWWbbbbo', '.obbbWWbbbo.',
    '.obbbWWbbbo.', '..obbWWbbo..', '...obbbbo...', '....oooo....', '............'],
  chave: ['..ss........', '.s..s.......', '.s..s.......', '..sss.......', '....ss......', '.....ss.....', '......ss....',
    '.......sss..', '.......s..s.', '.......s..s.', '........ss..', '............'],
  vassoura: ['.........nn.', '........nn..', '.......nn...', '......nn....', '.....nn.....', '...yyyy.....', '..yyyyyy....',
    '.yyyyyyyy...', 'yyyyyyyyy...', 'yYyYyYyY....', '............', '............'],
  bola_cristal: ['....pppp....', '..ppWpppPP..', '.pWWppppppP.', '.pWpppppppP.', '.ppppppppPP.', '..pppppppP..', '...ppppPP...',
    '..nnnnnnnn..', '.nNNNNNNNNn.', '.nnnnnnnnnn.', '............', '............'],
  luz_verde: ['............', '...oooooo...', '..oggggggo..', '.ogWWgggggo.', '.ogWggggggo.', '.oggggggggo.', '.oggggggggo.',
    '.oGGGGGGGGo.', '..oGGGGGGo..', '...oooooo...', '............', '............'],
  luz_amarela: ['............', '...oooooo...', '..oyyyyyyo..', '.oyWWyyyyyo.', '.oyWyyyyyyo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.',
    '.oYYYYYYYYo.', '..oYYYYYYo..', '...oooooo...', '............', '............'],
  luz_vermelha: ['............', '...oooooo...', '..orrrrrro..', '.orWWrrrrro.', '.orWrrrrrro.', '.orrrrrrrro.', '.orrrrrrrro.',
    '.oRRRRRRRRo.', '..oRRRRRRo..', '...oooooo...', '............', '............'],
  // símbolos pequenos (8×8) na cor do texto ao redor
  seta_baixo: ['........', '........', '@@@@@@@@', '.@@@@@@.', '..@@@@..', '...@@...', '........', '........'],
  seta_cima: ['........', '........', '...@@...', '..@@@@..', '.@@@@@@.', '@@@@@@@@', '........', '........'],
  play: ['.@......', '.@@.....', '.@@@....', '.@@@@...', '.@@@....', '.@@.....', '.@......', '........'],
  seta_dir: ['........', '.....@..', '......@.', '@@@@@@@@', '......@.', '.....@..', '........', '........'],
  voltar: ['...@@@..', '..@...@.', '.@.....@', '.@......', '.@......', '@@@.....', '.@......', '........'],
  certo: ['........', '.......@', '......@@', '@....@@.', '@@..@@..', '.@@@@...', '..@@....', '........'],
};

// emoji → desenho
const PX_EMOJI = {
  '🪙': 'moeda', '⚙': 'engrenagem', '✖': 'x', '⚠': 'alerta', '📜': 'pergaminho', '📄': 'pergaminho', '⏳': 'ampulheta',
  '👆': 'digital', '💎': 'diamante', '🏦': 'banco', '👾': 'invasor', '☀': 'sol', '⬇': 'baixar', '⚔': 'espada',
  '🔒': 'cadeado', '🔓': 'cadeado_aberto', '❔': 'interrogacao', '↩': 'estorno', '👁': 'olho', '🙈': 'olho_fechado',
  '✨': 'brilho', '💀': 'caveira', '✎': 'lapis', '🧾': 'recibo', '🤝': 'coracao', '💞': 'coracao', '🔁': 'ciclo',
  '💰': 'saco', '🔍': 'lupa', '🔎': 'lupa', '❗': 'exclamacao', '⏰': 'relogio', '💾': 'disquete', '📂': 'baixar', '📡': 'antena',
  '🆕': 'estrela', '📈': 'grafico', '🍞': 'pao', '🍔': 'hamburguer', '🐎': 'cavalo', '🧪': 'pocao', '🏰': 'castelo',
  '🛍': 'sacola', '📚': 'livros', '🎮': 'controle', '⚖': 'balanca', '🛡': 'escudo', '🔧': 'chave', '🧹': 'vassoura',
  '🔮': 'bola_cristal', '🟢': 'luz_verde', '🟡': 'luz_amarela', '🔴': 'luz_vermelha',
  '▼': 'seta_baixo', '▲': 'seta_cima', '▶': 'play', '→': 'seta_dir', '↺': 'voltar', '✔': 'certo',
};
const PX_RE = new RegExp('(' + Object.keys(PX_EMOJI).sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\uFE0F?', 'gu');

// desenha um ícone como SVG; pontos vizinhos da mesma cor viram um retângulo só
const PX_CACHE = {};
function pxSvg(nome) {
  const linhas = PX[nome]; if (!linhas) return null;
  if (!PX_CACHE[nome]) {
    const h = linhas.length, w = linhas[0].length; let rects = '';
    linhas.forEach((l, y) => {
      for (let x = 0; x < w;) {
        const ch = l[x]; let n = 1; while (x + n < w && l[x + n] === ch) n++;
        if (ch !== '.') rects += ch === 'o' ? `<rect class="pl" x="${x}" y="${y}" width="${n}" height="1"/>` : ch === '@' ? `<rect class="pc" x="${x}" y="${y}" width="${n}" height="1"/>` : `<rect fill="${PX_COR[ch]}" x="${x}" y="${y}" width="${n}" height="1"/>`;
        x += n;
      }
    });
    PX_CACHE[nome] = { w, h, rects };
  }
  const { w, h, rects } = PX_CACHE[nome];
  const tmp = document.createElement('span');
  tmp.className = 'pxi' + (w === 8 ? ' pxi-s' : '');
  tmp.setAttribute('aria-hidden', 'true');
  // os desenhos vêm só deste arquivo (nada externo), então montar o SVG por texto é seguro
  tmp.innerHTML = `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" focusable="false">${rects}</svg>`;
  return tmp;
}

// troca emojis por ícones dentro de um trecho da página (não mexe em campos de texto nem em opções de lista)
const PX_PULAR = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'TITLE', 'svg']);
function pixelizar(raiz) {
  if (!raiz) return;
  if (raiz.nodeType === 3) { trocarTexto(raiz); return; }
  if (raiz.nodeType !== 1 || PX_PULAR.has(raiz.nodeName) || raiz.closest && raiz.closest('svg,select,textarea')) return;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentNode && !PX_PULAR.has(n.parentNode.nodeName) && !n.parentNode.closest('svg,select,textarea') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const nos = []; while (w.nextNode()) nos.push(w.currentNode);
  nos.forEach(trocarTexto);
}
function trocarTexto(no) {
  const t = no.nodeValue; PX_RE.lastIndex = 0;
  if (!t || !PX_RE.test(t) || !no.parentNode || PX_PULAR.has(no.parentNode.nodeName)) return;
  PX_RE.lastIndex = 0;
  const frag = document.createDocumentFragment(); let i = 0, m;
  while ((m = PX_RE.exec(t))) {
    if (m.index > i) frag.append(t.slice(i, m.index));
    frag.append(pxSvg(PX_EMOJI[m[1]]) || m[0]);
    i = m.index + m[0].length;
  }
  if (i < t.length) frag.append(t.slice(i));
  no.parentNode.replaceChild(frag, no);
}
pixelizar(document.body);
new MutationObserver((ms) => {
  for (const m of ms) {
    if (m.type === 'characterData') pixelizar(m.target);
    else m.addedNodes.forEach((n) => pixelizar(n));
  }
}).observe(document.body, { childList: true, subtree: true, characterData: true });
