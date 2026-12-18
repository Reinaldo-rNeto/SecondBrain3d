/*
  Second Brain 3D: Home com cartões e gráficos (fase 5).

  O que faz:
  - SB.resumoHome(dados, { limiteConectadas, limiteSessoes }) calcula os números da Home a partir do
    data.js. É função pura (sem DOM nem WebGL), por isso roda em Node.
  - SB.criarHome({ aoArea(id), aoNota(id) }) monta o conteúdo de #home (cartões, gráfico de notas
    alteradas nos últimos 30 dias, notas por área, mais conectadas e últimas sessões) e devolve
    { abrir(), fechar(), alternar(), aberta(), definirDados(dados) }.

  Como usar: criado pelo app.js; #home e #btn-home vêm do index.html.
  Testar (na pasta do projeto): node tests/test_home.js

  Perguntas rápidas:
  - Por que o gráfico é um canvas 2D próprio? Sem biblioteca de gráfico: menos peso e funciona offline.
  - Por que só textContent? Títulos e sessões vêm do vault; innerHTML abriria brecha de injeção.
  - A Home abre sozinha? Sim, ao carregar (decisão do plano). "Explorar" ou Esc fecham; o botão Home reabre.
  - O que acontece ao clicar numa área ou nota? A Home fecha e a câmera voa até lá (callbacks do app.js).
*/
window.SB = window.SB || {};

// ---- Parte pura: números da Home -------------------------------------------
SB.resumoHome = function (dados, opcoes) {
  'use strict';
  var d = dados || {};
  var op = opcoes || {};
  var notas = d.notas || [];
  var areas = d.areas || [];

  // Notas por área: só áreas com nota, maior primeiro
  var contagem = {};
  notas.forEach(function (n) { contagem[n.area] = (contagem[n.area] || 0) + 1; });
  var porArea = areas
    .filter(function (a) { return contagem[a.id]; })
    .map(function (a) { return { id: a.id, nome: a.nome || a.id, cor: a.cor || '#8a8f9c', n: contagem[a.id] }; })
    .sort(function (a, b) { return b.n - a.n || String(a.nome).localeCompare(String(b.nome), 'pt-BR'); });

  // Mais conectadas: maior grau primeiro, ignora notas sem ligação
  var maisConectadas = notas
    .filter(function (n) { return (n.grau || 0) > 0; })
    .sort(function (a, b) { return (b.grau || 0) - (a.grau || 0) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR'); })
    .slice(0, op.limiteConectadas || 8)
    .map(function (n) { return { id: n.id, titulo: n.titulo, grau: n.grau }; });

  // Sessões: data mais recente primeiro (datas ISO ordenam como texto)
  var sessoes = (d.sessoes || []).slice()
    .sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); })
    .slice(0, op.limiteSessoes || 5);

  var serie = d.alteradas_30d || [];
  var maxSerie = serie.reduce(function (m, p) { return Math.max(m, p.n || 0); }, 1); // mínimo 1: evita dividir por zero

  return {
    notas: notas.length,
    ligacoes: (d.links || []).length,
    hubs: notas.filter(function (n) { return n.hub; }).length,
    projetosAtivos: (d.projetos_ativos || []).length,
    alteradasSemana: typeof d.alteradas_7d === 'number' ? d.alteradas_7d : 0,
    porArea: porArea,
    maisConectadas: maisConectadas,
    sessoes: sessoes,
    serie: serie,
    maxSerie: maxSerie
  };
};

// ---- Parte visual ------------------------------------------------------------
SB.criarHome = function (ops) {
  'use strict';

  var elHome = document.getElementById('home');
  var btnHome = document.getElementById('btn-home');
  var dados = null;
  var canvas = null, serieAtual = null, maxAtual = 1;

  // Cria um elemento com classe e texto (sempre textContent)
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function botao(classe, aoClicar) {
    var b = el('button', classe);
    b.type = 'button';
    b.addEventListener('click', aoClicar);
    return b;
  }

  // "2026-12-15" -> "15/12" (a Home mostra datas curtas)
  function dataCurta(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] : String(iso || '');
  }

  // Gráfico de barras das notas alteradas por dia, desenhado no canvas 2D
  function desenharGrafico() {
    if (!canvas || !serieAtual || elHome.hidden) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    var n = serieAtual.length;
    if (!n) return;
    var base = h - 14;                 // reserva uma faixa embaixo para as datas
    var passo = w / n;
    var larg = Math.max(2, passo * 0.62);
    g.fillStyle = '#4895ef';
    serieAtual.forEach(function (p, i) {
      var alt = Math.max(p.n ? 2 : 1, (p.n / maxAtual) * (base - 4));
      g.globalAlpha = p.n ? 0.9 : 0.25;
      g.fillRect(i * passo + (passo - larg) / 2, base - alt, larg, alt);
    });
    g.globalAlpha = 0.7;
    g.fillStyle = '#8a8f9c';
    g.font = '10px system-ui, sans-serif';
    g.textBaseline = 'bottom';
    g.textAlign = 'left';
    g.fillText(dataCurta(serieAtual[0].dia), 0, h);
    g.textAlign = 'right';
    g.fillText(dataCurta(serieAtual[n - 1].dia), w, h);
    g.globalAlpha = 1;
  }

  function secao(titulo) {
    var s = el('section', 'home-secao');
    s.appendChild(el('h3', 'home-sub', titulo));
    return s;
  }

  function montar() {
    elHome.textContent = '';
    var r = SB.resumoHome(dados);

    var topo = el('div', 'home-topo');
    topo.appendChild(el('h2', 'home-titulo', 'Visão geral'));
    topo.appendChild(botao('painel-fechar', fechar)).textContent = 'Explorar';
    elHome.appendChild(topo);

    // Cartões de números
    var cartoes = el('div', 'home-cartoes');
    [['Notas', r.notas], ['Ligações', r.ligacoes], ['Hubs', r.hubs],
      ['Projetos ativos', r.projetosAtivos], ['Alteradas na semana', r.alteradasSemana]]
      .forEach(function (c) {
        var card = el('div', 'home-cartao');
        card.appendChild(el('strong', 'home-num', String(c[1])));
        card.appendChild(el('span', 'home-rotulo', c[0]));
        cartoes.appendChild(card);
      });
    elHome.appendChild(cartoes);

    // Gráfico dos últimos 30 dias
    var sGraf = secao('Notas alteradas nos últimos 30 dias');
    canvas = el('canvas', 'home-grafico');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Gráfico de barras das notas alteradas por dia nos últimos 30 dias');
    sGraf.appendChild(canvas);
    elHome.appendChild(sGraf);
    serieAtual = r.serie;
    maxAtual = r.maxSerie;

    // Notas por área: barra proporcional na cor da área; clique voa até ela
    var sAreas = secao('Notas por área');
    var maiorArea = r.porArea.length ? r.porArea[0].n : 1;
    var ulAreas = el('ul', 'home-lista');
    r.porArea.forEach(function (a) {
      var li = document.createElement('li');
      var b = botao('home-linha', function () { fechar(); ops.aoArea(a.id); });
      var nome = el('span', 'home-linha-nome');
      var ponto = el('span', 'painel-ponto');
      ponto.style.background = a.cor;
      nome.appendChild(ponto);
      nome.appendChild(document.createTextNode(a.nome));
      var barra = el('span', 'home-barra');
      var enche = el('span', 'home-barra-cheia');
      enche.style.width = Math.max(4, Math.round(a.n / maiorArea * 100)) + '%';
      enche.style.background = a.cor;
      barra.appendChild(enche);
      b.appendChild(nome);
      b.appendChild(barra);
      b.appendChild(el('span', 'lista-area', String(a.n)));
      li.appendChild(b);
      ulAreas.appendChild(li);
    });
    sAreas.appendChild(ulAreas);
    elHome.appendChild(sAreas);

    // Mais conectadas: clique abre a nota
    var sTop = secao('Mais conectadas');
    var ulTop = el('ul', 'home-lista');
    r.maisConectadas.forEach(function (n) {
      var li = document.createElement('li');
      var b = botao('home-linha home-linha-nota', function () { fechar(); ops.aoNota(n.id); });
      b.appendChild(el('span', 'lista-titulo', n.titulo));
      b.appendChild(el('span', 'lista-area', n.grau + ' ligações'));
      li.appendChild(b);
      ulTop.appendChild(li);
    });
    sTop.appendChild(ulTop);
    elHome.appendChild(sTop);

    // Últimas sessões registradas no vault
    if (r.sessoes.length) {
      var sSes = secao('Últimas sessões');
      r.sessoes.forEach(function (s) {
        var item = el('div', 'home-sessao');
        item.appendChild(el('span', 'home-sessao-data', dataCurta(s.data)));
        item.appendChild(el('p', 'home-sessao-feito', s.feito || ''));
        if (s.proximo) item.appendChild(el('p', 'home-sessao-prox', 'Próximo: ' + s.proximo));
        sSes.appendChild(item);
      });
      elHome.appendChild(sSes);
    }
    desenharGrafico();
  }

  function abrir() {
    if (!dados) return;
    elHome.hidden = false;
    btnHome.setAttribute('aria-pressed', 'true');
    elHome.scrollTop = 0;
    desenharGrafico(); // o canvas só tem tamanho depois de visível
  }

  function fechar() {
    elHome.hidden = true;
    btnHome.setAttribute('aria-pressed', 'false');
  }

  function alternar() { if (elHome.hidden) abrir(); else fechar(); }

  // Chamado a cada data.js novo; refaz o conteúdo e mantém aberta ou fechada como estava
  function definirDados(novos) {
    var primeira = dados === null;
    dados = novos;
    montar();
    if (primeira) abrir(); // abre por padrão só na primeira carga; atualizações ao vivo não reabrem
  }

  btnHome.addEventListener('click', alternar);
  window.addEventListener('resize', desenharGrafico);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !elHome.hidden) fechar();
  });

  return { abrir: abrir, fechar: fechar, alternar: alternar, aberta: function () { return !elHome.hidden; }, definirDados: definirDados };
};
