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
