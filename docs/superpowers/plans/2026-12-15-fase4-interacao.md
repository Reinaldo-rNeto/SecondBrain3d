# Fase 4 — Interação: plano de implementação

Spec: `docs/superpowers/specs/2026-12-15-fase4-interacao-design.md`

**Meta:** hover com nome, clique que voa até a estrela e acende as ligações, painel de detalhe e lista de páginas com busca.

**Arquitetura:** três scripts novos (`busca.js` puro e testável, `painel.js` DOM, `interacao.js` ponteiro e câmera) e extensões em `estrelas.js`. Sem servidor, sem dependência nova, tudo em `file://`.

**Regras do projeto:** comentário no topo de cada script (o que faz, como usar, perguntas rápidas); interface sem emoji; texto do vault só por `textContent`; Claude não faz commit (bloco de git no fim).

Rodar testes: `node tests/test_busca.js` e `node tests/test_layout.js`. Conferir sintaxe de um script: `node --check js/arquivo.js`.

---

## Tarefa 1 — Funções puras de busca (TDD)

**Arquivos:** criar `tests/test_busca.js`, criar `js/busca.js`.

- [ ] **1.1 Escrever o teste que falha** em `tests/test_busca.js`:

```js
/*
  Testes do js/busca.js (funções puras, sem WebGL nem DOM).
  Como rodar (na pasta do projeto): node tests/test_busca.js
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const raiz = path.resolve(__dirname, '..');
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'js/busca.js'), 'utf8'), ctx, { filename: 'js/busca.js' });
const B = ctx.SB.busca;

// maisProximo: escolhe a estrela mais perto do ponteiro dentro do raio
const pontos = [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 110, y: 100 }, { id: 'c', x: 300, y: 300 }];
assert.strictEqual(B.maisProximo(pontos, 108, 100, 18), 'b');
assert.strictEqual(B.maisProximo(pontos, 101, 100, 18), 'a');
assert.strictEqual(B.maisProximo(pontos, 200, 200, 18), null, 'fora do raio não escolhe nada');
assert.strictEqual(B.maisProximo([], 0, 0, 18), null, 'lista vazia');

// vizinhos: ids ligados à nota, sem repetir e sem ela mesma
const links = [['a', 'b'], ['c', 'a'], ['a', 'b'], ['x', 'y'], ['a', 'a']];
assert.deepStrictEqual(B.vizinhos(links, 'a').sort(), ['b', 'c']);
assert.deepStrictEqual(B.vizinhos(links, 'z'), []);
assert.deepStrictEqual(B.vizinhos(null, 'a'), []);

// filtrarNotas: sem acento, sem maiúscula, casa título, área e tag; mais ligações primeiro
const notas = [
  { id: '1', titulo: 'Segurança de API', area: 'seguranca', tags: ['api'], grau: 2 },
  { id: '2', titulo: 'Pipeline de dados', area: 'dados', tags: ['seguranca'], grau: 5 },
  { id: '3', titulo: 'Diário', area: 'diario', tags: [], grau: 0 }
];
const areas = { seguranca: 'Segurança', dados: 'Dados', diario: 'Diário' };
assert.deepStrictEqual(B.filtrarNotas(notas, 'SEGURANCA', areas).map((n) => n.id), ['2', '1']);
assert.deepStrictEqual(B.filtrarNotas(notas, 'diario', areas).map((n) => n.id), ['3']);
assert.deepStrictEqual(B.filtrarNotas(notas, '', areas).map((n) => n.id), ['2', '1', '3'], 'termo vazio lista tudo');
assert.deepStrictEqual(B.filtrarNotas(notas, 'inexistente', areas), []);

console.log('test_busca: ok');
```

- [ ] **1.2 Rodar e ver falhar:** `node tests/test_busca.js` deve falhar por `js/busca.js` não existir.

- [ ] **1.3 Implementar** `js/busca.js`:

```js
/*
  Second Brain 3D: funções puras de escolha e busca (fase 4).

  O que faz: SB.busca.maisProximo escolhe a estrela sob o ponteiro (em pixels de tela),
  SB.busca.vizinhos lista as notas ligadas a uma nota e SB.busca.filtrarNotas filtra a lista de páginas.

  Como usar: carregar antes de painel.js e interacao.js. Testes: node tests/test_busca.js

  Perguntas rápidas:
  - Por que separado? Não toca em WebGL nem DOM, então roda em Node e fica fácil de testar.
  - Como a busca ignora acento? Normaliza para NFD e remove as marcas combinantes.
*/
window.SB = window.SB || {};

SB.busca = (function () {
  'use strict';

  // Minúsculas e sem acento: "Segurança" vira "seguranca"
  function normalizar(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // Estrela mais próxima de (x, y) dentro de raio px; null se nenhuma
  function maisProximo(pontos, x, y, raio) {
    var melhor = null, menor = raio * raio;
    for (var i = 0; i < pontos.length; i++) {
      var dx = pontos[i].x - x, dy = pontos[i].y - y, d2 = dx * dx + dy * dy;
      if (d2 <= menor) { menor = d2; melhor = pontos[i].id; }
    }
    return melhor;
  }

  // Ids ligados a `id`, sem repetir e sem a própria nota
  function vizinhos(links, id) {
    var vistos = {}, saida = [];
    (links || []).forEach(function (l) {
      var outro = l[0] === id ? l[1] : (l[1] === id ? l[0] : null);
      if (outro !== null && outro !== id && !vistos[outro]) { vistos[outro] = true; saida.push(outro); }
    });
    return saida;
  }

  // Filtra por título, nome da área ou tag; mais ligações primeiro, depois ordem alfabética
  function filtrarNotas(notas, termo, nomeArea) {
    var t = normalizar(termo).trim();
    var lista = (notas || []).filter(function (n) {
      if (!t) return true;
      var alvo = normalizar(n.titulo) + ' ' + normalizar((nomeArea || {})[n.area] || n.area) + ' ' +
        normalizar((n.tags || []).join(' '));
      return alvo.indexOf(t) !== -1;
    });
    lista.sort(function (a, b) {
      return (b.grau || 0) - (a.grau || 0) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR');
    });
    return lista;
  }

  return { maisProximo: maisProximo, vizinhos: vizinhos, filtrarNotas: filtrarNotas };
})();
```

- [ ] **1.4 Rodar:** `node tests/test_busca.js` deve imprimir `test_busca: ok`.

---

## Tarefa 2 — Configuração da interação

**Arquivo:** editar `js/config.js`, logo antes do fecha-chaves de `SB.config` (depois de `sincronia`).

- [ ] Trocar `sincronia: { intervaloMs: 3000, atrasoAvisoMs: 15000 }` por:

```js
  sincronia: { intervaloMs: 3000, atrasoAvisoMs: 15000 },

  // Fase 4: interação. Raios de captura em px (mouse e toque), distância final do voo (unidades da cena),
  // duração do voo (ms) e limites de um toque (px andados e ms) para não confundir com arrastar a câmera.
  interacao: {
    raioMouse: 18, raioToque: 28, distanciaVoo: 45, vooMs: 1200,
    toqueMaxPx: 6, toqueMaxMs: 400, multVizinha: 1.4, multSelecionada: 2.2, opacidadeDestaque: 0.85
  }
```

- [ ] `node --check js/config.js` sem erro.

---

## Tarefa 3 — `estrelas.js`: projetar, destacar, posicaoDe

**Arquivo:** editar `js/estrelas.js`.

- [ ] **3.1 Cabeçalho:** na linha `Devolve { atualizar(t, dt), aplicarDados(dados), contagem() }` trocar por `{ atualizar(t, dt), aplicarDados(dados), contagem(), projetar(camera, w, h), destacar(id | null), posicaoDe(id) }` e acrescentar na lista:
  - `projetar`: estrelas visíveis em pixels de tela, para escolher a estrela sob o ponteiro.
  - `destacar(id)`: aumenta a estrela e as vizinhas e acende só as ligações dela; `null` limpa.
  - `posicaoDe(id)`: `[x, y, z]` da estrela, ou `null`.

- [ ] **3.2 Estado novo** (junto de `var animando = false;`):

```js
  var selId = null;           // nota destacada (ou null)
  var vizinhosSel = {};       // ids ligados à nota destacada
  var destPos, destCor;       // buffers das ligações destacadas
  var geoDest = new THREE.BufferGeometry();
```

- [ ] **3.3 `garantirLinhas`:** depois das duas linhas `geoLinhas.setAttribute(...)` acrescentar:

```js
    destPos = new Float32Array(nova * 6);
    destCor = new Float32Array(nova * 6);
    geoDest.setAttribute('position', new THREE.BufferAttribute(destPos, 3));
    geoDest.setAttribute('color', new THREE.BufferAttribute(destCor, 3));
```

- [ ] **3.4 Objeto da cena:** depois de `cena.add(linhas);`:

```js
  // Ligações da nota destacada: mesma geometria de pontas, mais opacas, desenhadas por cima
  var matDest = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: SB.config.interacao.opacidadeDestaque,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  var linhasDest = new THREE.LineSegments(geoDest, matDest);
  linhasDest.frustumCulled = false;
  cena.add(linhasDest);
```

  E, junto de `geoLinhas.setDrawRange(0, 0);`, acrescentar `geoDest.setDrawRange(0, 0);`.

- [ ] **3.5 `reconstruirLigacoes`:** trocar o `push` por `ligacoes.push({ a: a, b: b, ia: lista[k][0], ib: lista[k][1], cor: corPorId[lista[k][0]] || '#ffffff' });`

- [ ] **3.6 Multiplicador de tamanho** (depois de `tamanhoDe`):

```js
  // Estrela destacada cresce mais; as vizinhas crescem um pouco
  function multDe(id) {
    var ic = SB.config.interacao;
    return id === selId ? ic.multSelecionada : (vizinhosSel[id] ? ic.multVizinha : 1);
  }
```

- [ ] **3.7 `aplicarDados`:** trocar `tam[s.i] = tamanhoDe(nota);` por `s.base = tamanhoDe(nota); tam[s.i] = s.base * multDe(nota.id);`.

- [ ] **3.8 `escreverLigacoes`:** no começo da função declarar `var d = 0;`. Dentro do `for (var k...)`, depois do `for (var v...)`, acrescentar:

```js
      if (selId !== null && (l.ia === selId || l.ib === selId)) {
        for (var q = 0; q < 6; q++) {
          destPos[d * 6 + q] = linPos[k * 6 + q];
          destCor[d * 6 + q] = linCor[k * 6 + q] * 3; // mais viva que a ligação comum
        }
        d++;
      }
```

  Depois do loop, antes dos `needsUpdate` existentes:

```js
    geoDest.setDrawRange(0, d * 2);
    geoDest.attributes.position.needsUpdate = true;
    geoDest.attributes.color.needsUpdate = true;
```

- [ ] **3.9 Novas funções** (antes do `return`):

```js
  // Estrelas visíveis em pixels de tela: [{ id, x, y }]
  var vProj = new THREE.Vector3();
  function projetar(camera, w, h) {
    var saida = [];
    slots.forEach(function (s, id) {
      if (s.alvo !== 1 || s.alfa < 0.5) return;
      vProj.set(pos[s.i * 3], pos[s.i * 3 + 1], pos[s.i * 3 + 2]).project(camera);
      if (vProj.z > 1 || vProj.z < -1) return; // atrás da câmera
      saida.push({ id: id, x: (vProj.x + 1) / 2 * w, y: (1 - vProj.y) / 2 * h });
    });
    return saida;
  }

  // Destaca uma nota (ou limpa com null): tamanhos e ligações acesas
  function destacar(id) {
    selId = id;
    vizinhosSel = {};
    if (id !== null) SB.busca.vizinhos((ultimoDados && ultimoDados.links) || [], id).forEach(function (v) { vizinhosSel[v] = true; });
    slots.forEach(function (s, nid) { if (s.alvo === 1) tam[s.i] = (s.base || 0) * multDe(nid); });
    sujo = true;
    animando = true;
  }

  function posicaoDe(id) {
    var s = slots.get(id);
    return s && s.alvo === 1 ? [pos[s.i * 3], pos[s.i * 3 + 1], pos[s.i * 3 + 2]] : null;
  }
```

  E trocar o `return` final por `return { atualizar: atualizar, aplicarDados: aplicarDados, contagem: contagem, projetar: projetar, destacar: destacar, posicaoDe: posicaoDe };`.

- [ ] `node --check js/estrelas.js` sem erro. (`busca.js` precisa carregar antes de `estrelas.js`; ver Tarefa 6.)

---

## Tarefa 4 — Painel e lista (`js/painel.js`), HTML e CSS

**Arquivos:** criar `js/painel.js`; editar `index.html` e `css/estilo.css`.

- [ ] **4.1 `index.html`:** depois de `<p id="sync"></p>` acrescentar:

```html
  <!-- Barra superior (fase 4): botão da lista de páginas -->
  <nav id="barra"><button type="button" id="btn-paginas">Páginas</button></nav>

  <!-- Tooltip do hover, painel de detalhe e lista de páginas (js/painel.js, js/interacao.js) -->
  <div id="dica" hidden></div>
  <aside id="painel" hidden aria-label="Detalhe da nota"></aside>
  <section id="lista" hidden aria-label="Páginas"></section>
```

- [ ] **4.2 `js/painel.js`:**

```js
/*
  Second Brain 3D: painel de detalhe da nota e lista de páginas (fase 4).

  O que faz: SB.criarPainel({ aoEscolher(id), aoFechar() }) monta o conteúdo de #painel (detalhe)
  e #lista (páginas com busca) e devolve
    { abrir(nota, area, vizinhas), fechar(), definirDados(dados), abrirLista(), fecharLista() }.

  Como usar: criado por interacao.js. #painel, #lista e #btn-paginas vêm do index.html.

  Perguntas rápidas:
  - Por que só textContent? Título e tags vêm do vault; innerHTML abriria brecha de injeção.
  - E o botão do Obsidian? O href só é definido se começar com "obsidian://open?"; senão o botão some.
  - Como fica no celular? O CSS transforma #painel em bottom sheet e #lista em tela cheia.
*/
window.SB = window.SB || {};

SB.criarPainel = function (ops) {
  'use strict';

  var elPainel = document.getElementById('painel');
  var elLista = document.getElementById('lista');
  var btnPaginas = document.getElementById('btn-paginas');
  var dados = { areas: [], notas: [], links: [] };
  var nomeArea = {};

  // Cria um elemento com classe e texto (sempre textContent)
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }

  // ---- Detalhe ------------------------------------------------------------
  function abrir(nota, area, vizinhas) {
    elPainel.textContent = '';
    var topo = el('div', 'painel-topo');
    var fechar = el('button', 'painel-fechar', 'Fechar');
    fechar.type = 'button';
    fechar.addEventListener('click', function () { ops.aoFechar(); });
    topo.appendChild(fechar);
    elPainel.appendChild(topo);

    elPainel.appendChild(el('h2', 'painel-titulo', nota.titulo));

    var linhaArea = el('p', 'painel-area');
    var ponto = el('span', 'painel-ponto');
    ponto.style.background = (area && area.cor) || '#6b7385';
    linhaArea.appendChild(ponto);
    linhaArea.appendChild(document.createTextNode((area && area.nome) || nota.area));
    elPainel.appendChild(linhaArea);

    if (nota.tags && nota.tags.length) {
      var tags = el('ul', 'painel-tags');
      nota.tags.forEach(function (t) { tags.appendChild(el('li', null, '#' + t)); });
      elPainel.appendChild(tags);
    }

    var info = el('dl', 'painel-info');
    [['Alterada', nota.alterada || 'sem data'], ['Ligações', String(nota.grau || 0)]]
      .concat(nota.status ? [['Status', nota.status]] : [])
      .forEach(function (par) {
        info.appendChild(el('dt', null, par[0]));
        info.appendChild(el('dd', null, par[1]));
      });
    elPainel.appendChild(info);

    if (vizinhas && vizinhas.length) {
      elPainel.appendChild(el('h3', 'painel-sub', 'Notas ligadas'));
      var ul = el('ul', 'painel-ligadas');
      vizinhas.forEach(function (v) {
        var li = document.createElement('li');
        var b = el('button', null, v.titulo);
        b.type = 'button';
        b.addEventListener('click', function () { ops.aoEscolher(v.id); });
        li.appendChild(b);
        ul.appendChild(li);
      });
      elPainel.appendChild(ul);
    }

    if (typeof nota.obsidian === 'string' && nota.obsidian.indexOf('obsidian://open?') === 0) {
      var a = el('a', 'painel-obsidian', 'Abrir no Obsidian');
      a.href = nota.obsidian;
      a.rel = 'noopener';
      elPainel.appendChild(a);
    }
    elPainel.hidden = false;
  }

  function fechar() {
    elPainel.hidden = true;
    elPainel.textContent = '';
  }

  // ---- Lista de páginas ---------------------------------------------------
  var campo = null, ulLista = null;

  function montarLista() {
    elLista.textContent = '';
    var topo = el('div', 'lista-topo');
    campo = el('input', 'lista-busca');
    campo.type = 'search';
    campo.placeholder = 'Buscar por título, área ou tag';
    campo.setAttribute('aria-label', 'Buscar páginas');
    campo.addEventListener('input', preencherLista);
    var x = el('button', 'painel-fechar', 'Fechar');
    x.type = 'button';
    x.addEventListener('click', fecharLista);
    topo.appendChild(campo);
    topo.appendChild(x);
    ulLista = el('ul', 'lista-itens');
    elLista.appendChild(topo);
    elLista.appendChild(ulLista);
  }

  function preencherLista() {
    ulLista.textContent = '';
    SB.busca.filtrarNotas(dados.notas, campo.value, nomeArea).forEach(function (n) {
      var li = document.createElement('li');
      var b = el('button', null, n.titulo);
      b.type = 'button';
      b.appendChild(el('span', 'lista-area', nomeArea[n.area] || n.area));
      b.addEventListener('click', function () { fecharLista(); ops.aoEscolher(n.id); });
      li.appendChild(b);
      ulLista.appendChild(li);
    });
    if (!ulLista.firstChild) ulLista.appendChild(el('li', 'lista-vazia', 'Nenhuma página encontrada'));
  }

  function abrirLista() {
    elLista.hidden = false;
    preencherLista();
    campo.focus();
  }

  function fecharLista() { elLista.hidden = true; }

  // Atualiza o que a lista usa; se estiver aberta, refaz os itens
  function definirDados(novos) {
    dados = novos || dados;
    nomeArea = {};
    (dados.areas || []).forEach(function (a) { nomeArea[a.id] = a.nome; });
    if (!elLista.hidden) preencherLista();
  }

  montarLista();
  btnPaginas.addEventListener('click', function () { if (elLista.hidden) abrirLista(); else fecharLista(); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!elLista.hidden) fecharLista(); else ops.aoFechar();
  });

  return { abrir: abrir, fechar: fechar, definirDados: definirDados, abrirLista: abrirLista, fecharLista: fecharLista };
};
```

- [ ] **4.3 `css/estilo.css`:** acrescentar ao fim:

```css
/* ---- Fase 4: barra superior, tooltip, painel de detalhe e lista de páginas ---- */
#barra {
  position: fixed;
  top: max(0.5rem, env(safe-area-inset-top));
  right: 0.75rem;
  display: flex;
  gap: 0.5rem;
}

#barra button,
.painel-fechar,
.painel-obsidian {
  font: inherit;
  font-size: 0.8rem;
  color: #dfe3ee;
  background: rgba(20, 24, 38, 0.75);
  border: 1px solid rgba(200, 204, 214, 0.25);
  border-radius: 0.4rem;
  padding: 0.45rem 0.8rem;
  cursor: pointer;
  text-decoration: none;
}

#barra button:hover,
.painel-fechar:hover,
.painel-obsidian:hover {
  border-color: rgba(200, 204, 214, 0.6);
}

#barra button:focus-visible,
.painel-fechar:focus-visible,
.painel-obsidian:focus-visible,
.lista-itens button:focus-visible,
.painel-ligadas button:focus-visible {
  outline: 2px solid #4895ef;
  outline-offset: 2px;
}

#dica {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 5;
  max-width: 16rem;
  padding: 0.25rem 0.55rem;
  font-size: 0.8rem;
  color: #fff;
  background: rgba(10, 12, 22, 0.85);
  border: 1px solid rgba(200, 204, 214, 0.25);
  border-radius: 0.3rem;
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

#painel {
  position: fixed;
  top: 3rem;
  right: 0.75rem;
  bottom: 0.75rem;
  width: min(22rem, 90vw);
  overflow-y: auto;
  padding: 0.9rem 1rem;
  background: rgba(10, 12, 22, 0.88);
  border: 1px solid rgba(200, 204, 214, 0.2);
  border-radius: 0.6rem;
  z-index: 4;
}

.painel-topo { display: flex; justify-content: flex-end; }
.painel-titulo { margin: 0.4rem 0; font-size: 1.15rem; color: #fff; overflow-wrap: anywhere; }
.painel-area { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.6rem; font-size: 0.85rem; }
.painel-ponto { width: 0.6rem; height: 0.6rem; border-radius: 50%; }
.painel-tags { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0 0 0.8rem; padding: 0; list-style: none; font-size: 0.75rem; }
.painel-tags li { padding: 0.1rem 0.45rem; border: 1px solid rgba(200, 204, 214, 0.25); border-radius: 1rem; }
.painel-info { display: grid; grid-template-columns: auto 1fr; gap: 0.2rem 0.8rem; margin: 0 0 0.8rem; font-size: 0.8rem; }
.painel-info dt { color: #8a8f9c; }
.painel-info dd { margin: 0; }
.painel-sub { margin: 0.6rem 0 0.3rem; font-size: 0.8rem; color: #8a8f9c; font-weight: 600; }

.painel-ligadas,
.lista-itens { margin: 0 0 0.9rem; padding: 0; list-style: none; }

.painel-ligadas button,
.lista-itens button {
  display: flex;
  justify-content: space-between;
  gap: 0.6rem;
  width: 100%;
  padding: 0.5rem 0.4rem;
  font: inherit;
  font-size: 0.85rem;
  color: #c8ccd6;
  text-align: left;
  background: none;
  border: 0;
  border-bottom: 1px solid rgba(200, 204, 214, 0.1);
  cursor: pointer;
}

.painel-ligadas button:hover,
.lista-itens button:hover { background: rgba(200, 204, 214, 0.08); }
.lista-area { color: #8a8f9c; font-size: 0.75rem; white-space: nowrap; }
.lista-vazia { padding: 0.8rem 0.4rem; color: #8a8f9c; font-size: 0.85rem; }
.painel-obsidian { display: inline-block; margin-top: 0.4rem; background: rgba(72, 149, 239, 0.25); }

#lista {
  position: fixed;
  top: 3rem;
  right: 0.75rem;
  bottom: 0.75rem;
  width: min(24rem, 92vw);
  overflow-y: auto;
  padding: 0.8rem;
  background: rgba(10, 12, 22, 0.94);
  border: 1px solid rgba(200, 204, 214, 0.2);
  border-radius: 0.6rem;
  z-index: 6;
}

.lista-topo { display: flex; gap: 0.5rem; margin-bottom: 0.6rem; }
.lista-busca {
  flex: 1;
  min-width: 0;
  font: inherit;
  font-size: 0.9rem; /* 16px evitaria o zoom do iOS; ajustado no media query abaixo */
  color: #fff;
  background: rgba(20, 24, 38, 0.9);
  border: 1px solid rgba(200, 204, 214, 0.3);
  border-radius: 0.4rem;
  padding: 0.45rem 0.6rem;
}

@media (max-width: 768px) {
  /* Detalhe vira bottom sheet; lista ocupa a tela toda */
  #painel {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    width: auto;
    max-height: 55dvh;
    border-radius: 0.8rem 0.8rem 0 0;
    padding-bottom: max(0.9rem, env(safe-area-inset-bottom));
  }
  #lista { top: 0; left: 0; right: 0; bottom: 0; width: auto; border-radius: 0; padding-top: max(0.8rem, env(safe-area-inset-top)); }
  .lista-busca { font-size: 1rem; }
}
```

- [ ] Conferir: `node --check js/painel.js`.

---

## Tarefa 5 — Interação (`js/interacao.js`)

**Arquivo:** criar `js/interacao.js`.

```js
/*
  Second Brain 3D: hover, clique/toque, seleção e voo da câmera (fase 4).

  O que faz: SB.criarInteracao({ canvas, camera, controles, estrelas }) escuta o ponteiro no canvas.
  - Mouse parado sobre uma estrela: tooltip com o título (#dica).
  - Clique ou toque curto: seleciona a estrela, acende as ligações, voa a câmera até ela e abre o painel.
  - Clique no vazio, Esc ou botão Fechar: limpa a seleção e a câmera volta ao ponto de antes.
  Devolve { atualizar(dt), aoDados(dados), temSelecao(), cancelarVoo(), selecionar(id), fechar() }.

  Como usar: criado pelo app.js; o app chama atualizar(dt) a cada quadro e aoDados(dados) a cada data.js novo.

  Perguntas rápidas:
  - Como diferencia toque de arrasto? Só vira clique se o ponteiro andou menos de toqueMaxPx e
    durou menos de toqueMaxMs entre pointerdown e pointerup (js/config.js, interacao).
  - E se a nota aberta some do vault? aoDados fecha o painel e limpa a seleção.
  - Por que a câmera orbita a estrela depois do voo? O voo move controles.target até ela.
*/
window.SB = window.SB || {};

SB.criarInteracao = function (o) {
  'use strict';

  var cfg = SB.config.interacao;
  var camera = o.camera, controles = o.controles, estrelas = o.estrelas, canvas = o.canvas;
  var dica = document.getElementById('dica');

  var dados = { areas: [], notas: [], links: [] };
  var notas = {}, areas = {};
  var selId = null;
  var posAntes = null;       // onde a câmera estava antes da primeira seleção
  var voo = null;            // { t, dur, t0, t1, c0, c1 }
  var inicio = null;         // pointerdown em andamento: { x, y, em }

  var painel = SB.criarPainel({
    aoEscolher: function (id) { selecionar(id); },
    aoFechar: function () { fechar(); }
  });

  // Estrela sob o ponteiro (raio maior para o dedo)
  function achar(e) {
    var raio = e.pointerType === 'mouse' ? cfg.raioMouse : cfg.raioToque;
    return SB.busca.maisProximo(estrelas.projetar(camera, window.innerWidth, window.innerHeight), e.clientX, e.clientY, raio);
  }

  function iniciarVoo(alvo, posCamera) {
    voo = {
      t: 0, dur: cfg.vooMs / 1000,
      t0: controles.target.clone(), t1: alvo,
      c0: camera.position.clone(), c1: posCamera
    };
  }

  function cancelarVoo() { voo = null; }

  function ocultarDica() {
    dica.hidden = true;
    canvas.style.cursor = '';
  }

  // ---- Seleção ------------------------------------------------------------
  function mostrarPainel(id) {
    var nota = notas[id];
    var ligadas = SB.busca.vizinhos(dados.links, id).map(function (v) { return notas[v]; }).filter(Boolean);
    painel.abrir(nota, areas[nota.area], ligadas);
  }

  function selecionar(id) {
    var p = estrelas.posicaoDe(id);
    if (!notas[id] || !p) return;
    if (selId === null) posAntes = camera.position.clone();
    selId = id;
    estrelas.destacar(id);
    controles.autoRotate = false;
    var alvo = new THREE.Vector3(p[0], p[1], p[2]);
    // Chega pelo mesmo lado de onde o usuário estava olhando
    var dir = camera.position.clone().sub(controles.target).normalize();
    iniciarVoo(alvo, alvo.clone().add(dir.multiplyScalar(cfg.distanciaVoo)));
    painel.fecharLista();
    mostrarPainel(id);
    ocultarDica();
  }

  function fechar() {
    if (selId === null) return;
    selId = null;
    estrelas.destacar(null);
    painel.fechar();
    iniciarVoo(new THREE.Vector3(0, 0, 0), posAntes || camera.position.clone());
    controles.autoRotate = true;
  }

  // ---- Ponteiro -----------------------------------------------------------
  canvas.addEventListener('pointerdown', function (e) {
    // Segundo dedo (pinça) cancela o toque em andamento
    inicio = e.isPrimary ? { x: e.clientX, y: e.clientY, em: performance.now() } : null;
  });

  canvas.addEventListener('pointerup', function (e) {
    var i = inicio;
    inicio = null;
    if (!i || !e.isPrimary) return;
    var andou = Math.hypot(e.clientX - i.x, e.clientY - i.y);
    if (andou > cfg.toqueMaxPx || performance.now() - i.em > cfg.toqueMaxMs) return; // foi arrasto
    var id = achar(e);
    if (id) selecionar(id);
    else fechar(); // clique no vazio
  });

  canvas.addEventListener('pointercancel', function () { inicio = null; });

  // Hover só com mouse e sem botão apertado (arrastar a câmera não mostra tooltip)
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || e.buttons) { ocultarDica(); return; }
    var id = achar(e);
    if (!id || !notas[id]) { ocultarDica(); return; }
    dica.textContent = notas[id].titulo;
    dica.style.transform = 'translate(' + (e.clientX + 14) + 'px,' + (e.clientY + 14) + 'px)';
    dica.hidden = false;
    canvas.style.cursor = 'pointer';
  });
  canvas.addEventListener('pointerleave', ocultarDica);

  // ---- Dados e quadro -----------------------------------------------------
  // Chamado a cada data.js novo: refaz os índices e trata a nota aberta ter mudado ou sumido
  function aoDados(novos) {
    dados = novos || dados;
    notas = {}; areas = {};
    (dados.notas || []).forEach(function (n) { notas[n.id] = n; });
    (dados.areas || []).forEach(function (a) { areas[a.id] = a; });
    painel.definirDados(dados);
    if (selId === null) return;
    if (!notas[selId]) { fechar(); return; }
    estrelas.destacar(selId); // vizinhas podem ter mudado
    mostrarPainel(selId);
  }

  function atualizar(dt) {
    if (!voo) return;
    voo.t = Math.min(1, voo.t + dt / voo.dur);
    var k = voo.t * voo.t * (3 - 2 * voo.t); // smoothstep
    controles.target.lerpVectors(voo.t0, voo.t1, k);
    camera.position.lerpVectors(voo.c0, voo.c1, k);
    if (voo.t >= 1) voo = null;
  }

  return {
    atualizar: atualizar, aoDados: aoDados, cancelarVoo: cancelarVoo,
    temSelecao: function () { return selId !== null; }, selecionar: selecionar, fechar: fechar
  };
};
```

- [ ] `node --check js/interacao.js` sem erro.

---

## Tarefa 6 — Ligar tudo (`index.html` e `js/app.js`)

- [ ] **6.1 `index.html`:** na lista de scripts, inserir `busca.js` antes de `estrelas.js`, e `painel.js` e `interacao.js` depois de `sincronia.js`:

```html
  <script src="js/layout.js"></script>
  <script src="js/busca.js"></script>
  <script src="js/fundo.js"></script>
  <script src="js/buracoNegro.js"></script>
  <script src="js/estrelas.js"></script>
  <script src="js/rotulos.js"></script>
  <script src="js/sincronia.js"></script>
  <script src="js/painel.js"></script>
  <script src="js/interacao.js"></script>
  <script src="js/app.js"></script>
```

  Atualizar também o comentário do topo ("fase 4, interação") e a lista "Perguntas rápidas" com uma linha sobre busca.js, painel.js e interacao.js.

- [ ] **6.2 `js/app.js`:**
  1. Depois de `var rotulos = SB.criarRotulos(...)`:
     `var interacao = SB.criarInteracao({ canvas: renderer.domElement, camera: camera, controles: controles, estrelas: estrelas });`
  2. Em `aplicarDados`, depois da linha de `rotulos.definirAreas`: `interacao.aoDados(dados);`
  3. No listener `'start'`: acrescentar `interacao.cancelarVoo();`
  4. No `setTimeout` do `'end'`: trocar `controles.autoRotate = true;` por `if (!interacao.temSelecao()) controles.autoRotate = true;`
  5. No `quadro()`, antes de `controles.update();`: `interacao.atualizar(dt);`
  6. No objeto `SB.app`: acrescentar `interacao: interacao`.
  7. Atualizar o comentário do topo para citar `interacao`.

- [ ] Conferir: `node --check js/app.js` e `node tests/test_busca.js` e `node tests/test_layout.js`.

---

## Tarefa 7 — Verificação no navegador

Abrir `index.html` por duplo clique (e uma vez com `python gerar.py --observar` rodando). Marcar cada item só depois de ver funcionando; registrar o resultado em `docs/verificacao-fase4.md`.

- [ ] Console sem erros ao abrir.
- [ ] Hover sobre uma estrela mostra o título e o cursor vira mão; fora das estrelas some.
- [ ] Clique: a câmera voa (~1,2 s), a estrela cresce, as ligações dela acendem, o painel abre com título, área, tags, data, número de ligações.
- [ ] Número de "Notas ligadas" no painel igual ao campo `grau` da nota.
- [ ] Clicar numa nota ligada pula para ela. Clicar no vazio, Esc ou Fechar volta a câmera ao ponto de antes e retoma a rotação.
- [ ] Arrastar a câmera sobre uma estrela não seleciona nada.
- [ ] "Abrir no Obsidian" abre a nota certa.
- [ ] Botão Páginas: lista ordenada, busca por título, área e tag (com e sem acento), item leva à estrela.
- [ ] Com o painel aberto, apagar a nota no vault (ou renomear): o painel fecha sozinho dentro de ~5 s. Editar a nota: o painel atualiza.
- [ ] Celular (ou emulação 390x844): painel como bottom sheet, toque seleciona, arrastar não, pinça não seleciona, lista em tela cheia, sem zoom ao focar a busca.
- [ ] Sem mexer em `gerar.py`; `data.js` sem mudança de formato.

---

## Tarefa 8 — Documentação e capturas

- [ ] Capturas reais em `docs/img/`: `fase4-painel-desktop.png`, `fase4-lista-desktop.png`, `fase4-painel-celular.png`. Censurar qualquer nome de terceiro, se aparecer.
- [ ] `README.md`: seção "Interação" com as capturas, como usar (hover, clique, Páginas, Esc) e a linha do `tests/test_busca.js`.
- [ ] `docs/PLANO.md`: marcar a fase 4 como concluída e deixar fases 5 e 6 como próximas (Home e barra inferior).
- [ ] `docs/verificacao-fase4.md`: resultado da Tarefa 7.
- [ ] Anotar em `projetos/Second Brain 3D.md` (vault): status e próximo passo.

---

## Entrega (quem faz commit é o usuário)

Commits pequenos por assunto, rodados da pasta do projeto. Ainda não há remote, então o `git push` só vale depois do `git remote add origin <url>`.

```
git add tests/test_busca.js
git add js/busca.js
git commit -m "feat(busca): funções puras de escolha, vizinhos e filtro com testes"

git add js/config.js
git add js/estrelas.js
git commit -m "feat(estrelas): projetar, destacar e posicaoDe para a interação"

git add js/painel.js
git add js/interacao.js
git add js/app.js
git add index.html
git add css/estilo.css
git commit -m "feat(interacao): hover, clique com voo de câmera, painel e lista de páginas"

git add docs/superpowers/specs/2026-12-15-fase4-interacao-design.md
git add docs/superpowers/plans/2026-12-15-fase4-interacao.md
git add docs/verificacao-fase4.md
git add docs/img
git add docs/PLANO.md
git add README.md
git commit -m "docs(fase4): spec, plano, verificação e capturas da interação"
```

`CLAUDE.md`, `data.js`, `data.json` e `vivo.js` ficam fora (já no `.gitignore`).
