/*
  Second Brain 3D: painel de detalhe da nota e lista de páginas (fase 4).

  O que faz: SB.criarPainel({ aoEscolher(id), aoFechar() }) monta o conteúdo de #painel (detalhe)
  e #lista (páginas com busca) e devolve
    { abrir(nota, area, vizinhas), fechar(), definirDados(dados), abrirLista(), fecharLista() }.

  Como usar: criado por interacao.js. #painel, #lista e #btn-paginas vêm do index.html.

  Perguntas rápidas:
  - Por que só textContent? Título e tags vêm do vault; innerHTML abriria brecha de injeção.
  - E o botão do Obsidian? O href só é definido se começar com "obsidian://open?"; senão o botão some.
  - Como abre a lista de uma categoria? abrirLista('id-da-area'), chamado ao clicar no rótulo da área
    (rotulos.js); mostra só as notas dela, cada uma com a breve descrição (campo "resumo" do data.js).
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
    if (nota.resumo) elPainel.appendChild(el('p', 'painel-resumo', nota.resumo));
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
  var campo = null, ulLista = null, cabecalho = null;
  var filtroArea = null; // id da categoria aberta pelo rótulo; null = todas as páginas

  function montarLista() {
    elLista.textContent = '';
    // Cabeçalho da categoria (ponto colorido, nome, contagem e "Ver todas"); só aparece com filtroArea
    cabecalho = el('div', 'lista-cab');
    cabecalho.hidden = true;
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
    elLista.appendChild(cabecalho);
    elLista.appendChild(ulLista);
  }

  // Monta o cabeçalho da categoria aberta (ou esconde se for a lista geral)
  function montarCabecalho(todas) {
    cabecalho.textContent = '';
    cabecalho.hidden = filtroArea === null;
    if (filtroArea === null) return;
    var area = null;
    (dados.areas || []).forEach(function (a) { if (a.id === filtroArea) area = a; });
    var ponto = el('span', 'painel-ponto');
    ponto.style.background = (area && area.cor) || '#6b7385';
    cabecalho.appendChild(ponto);
    cabecalho.appendChild(el('strong', 'lista-cab-nome', (area && area.nome) || filtroArea));
    cabecalho.appendChild(el('span', 'lista-area', todas + (todas === 1 ? ' nota' : ' notas')));
    var ver = el('button', 'lista-cab-todas', 'Ver todas');
    ver.type = 'button';
    ver.addEventListener('click', function () { filtroArea = null; preencherLista(); });
    cabecalho.appendChild(ver);
  }

  function preencherLista() {
    ulLista.textContent = '';
    // Com categoria aberta, só as notas dela; a busca do campo filtra dentro dela
    var base = filtroArea === null ? dados.notas : dados.notas.filter(function (n) { return n.area === filtroArea; });
    montarCabecalho(base.length);
    SB.busca.filtrarNotas(base, campo.value, nomeArea).forEach(function (n) {
      var li = document.createElement('li');
      var b = el('button', null);
      b.type = 'button';
      b.appendChild(el('span', 'lista-titulo', n.titulo));
      // Na lista geral mostra a área; na da categoria seria repetição
      if (filtroArea === null) b.appendChild(el('span', 'lista-area', nomeArea[n.area] || n.area));
      if (n.resumo) b.appendChild(el('span', 'lista-resumo', n.resumo));
      b.addEventListener('click', function () { fecharLista(); ops.aoEscolher(n.id); });
      li.appendChild(b);
      ulLista.appendChild(li);
    });
    if (!ulLista.firstChild) ulLista.appendChild(el('li', 'lista-vazia', 'Nenhuma página encontrada'));
  }

  // idArea opcional: abre só a categoria (clique no rótulo); sem ele, todas as páginas (botão Páginas)
  function abrirLista(idArea) {
    filtroArea = typeof idArea === 'string' ? idArea : null;
    campo.value = '';
    elLista.hidden = false;
    preencherLista();
    elLista.scrollTop = 0;
    // No celular não foca o campo: o teclado cobriria a lista que acabou de abrir
    if (window.matchMedia('(pointer: fine)').matches) campo.focus();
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
  btnPaginas.addEventListener('click', function () {
    // Aberta na lista geral: fecha; aberta numa categoria ou fechada: mostra todas as páginas
    if (!elLista.hidden && filtroArea === null) fecharLista(); else abrirLista();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (e.defaultPrevented) return; // outro painel já usou este Esc
    if (!elLista.hidden) { fecharLista(); e.preventDefault(); } else if (!elPainel.hidden) { ops.aoFechar(); e.preventDefault(); }
  });

  return { abrir: abrir, fechar: fechar, definirDados: definirDados, abrirLista: abrirLista, fecharLista: fecharLista,
    aberto: function () { return !elPainel.hidden || !elLista.hidden; } };
};
