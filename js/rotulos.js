/*
  Second Brain 3D: textos que acompanham a cena (HTML por cima do WebGL).

  O que faz: SB.criarRotulos({ contenedor, camera, estrelas, aoArea, aoNota, aoGlobo }) cuida de três coisas:
  - o nome e a contagem embaixo do globo;
  - os nomes das áreas em volta dos anéis (ligados pela tecla N ou pelos ajustes);
  - os nomes das notas mais próximas do mouse.
  Devolve { definirDados(dados, areas), atualizar(), definirMouse(x, y | null), mostrarAreas(sim),
  mostrarPerto(sim), globoEm(x, y) }.

  Como usar: criado pelo app.js; atualizar() roda a cada quadro, depois de mover a câmera.

  Perguntas rápidas:
  - Por que HTML e não texto dentro do WebGL? Fica nítido em qualquer zoom e é texto de verdade.
  - É seguro com título esquisito (ex.: "<b>x</b>")? Sim: tudo entra por textContent, nunca por innerHTML.
  - Os nomes perto do mouse criam elementos o tempo todo? Não: são sempre os mesmos poucos elementos,
    reaproveitados.
*/

window.SB = window.SB || {};

SB.criarRotulos = function (o) {
  'use strict';

  var cfg = SB.config.interacao, caixa = o.contenedor, camera = o.camera;
  var v = new THREE.Vector3(), borda = new THREE.Vector3();
  var titulos = {}, itens = new Map(), mouse = null, areasOn = false, pertoOn = true;

  function el(tag, classe, pai) {
    var e = document.createElement(tag);
    e.className = classe;
    pai.appendChild(e);
    return e;
  }

  // ---- Nome do globo -------------------------------------------------------
  var nomeGlobo = el('button', 'nome-globo', caixa);
  nomeGlobo.type = 'button';
  var gTitulo = el('strong', '', nomeGlobo), gConta = el('span', '', nomeGlobo);
  nomeGlobo.addEventListener('click', o.aoGlobo);
  var globoTela = { x: 0, y: 0, r: 0 };

  // ---- Nomes perto do mouse: poucos elementos fixos -------------------------
  var perto = [];
  for (var i = 0; i < cfg.nomesMax; i++) perto.push(el('span', 'nome-nota', caixa));

  // ---- Dados ---------------------------------------------------------------
  function definirDados(dados, areas) {
    titulos = {};
    (dados.notas || []).forEach(function (n) { titulos[n.id] = n.titulo; });
    gTitulo.textContent = dados.vault || 'Vault';
    var comNota = areas.filter(function (a) { return a.n; });
    gConta.textContent = (dados.notas || []).length + ' notas · ' + comNota.length + ' áreas';

    var vistas = {};
    comNota.forEach(function (a) {
      vistas[a.id] = true;
      var it = itens.get(a.id);
      if (!it) {
        var b = el('button', 'rotulo-area', caixa);
        b.type = 'button';
        it = { el: b, nome: el('span', 'rotulo-nome', b), conta: el('span', 'rotulo-contagem', b), area: a };
        b.addEventListener('click', function () { o.aoArea(it.area.id); });
        itens.set(a.id, it);
      }
      it.area = a;
      it.nome.textContent = a.nome;
      it.conta.textContent = a.n;
    });
    itens.forEach(function (it, id) { if (!vistas[id]) { caixa.removeChild(it.el); itens.delete(id); } });
  }

  // Projeta um ponto da cena para pixels; null se estiver atrás da câmera ou fora da tela
  function tela(x, y, z, w, h) {
    v.set(x, y, z).project(camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return null;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
  }
  function por(e, p, extra) {
    e.style.visibility = p ? 'visible' : 'hidden';
    if (p) e.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)' + (extra || '');
  }

  function atualizar() {
    var w = caixa.clientWidth, h = caixa.clientHeight, k;

    // Globo: o raio na tela diz onde o nome começa e onde o clique vale
    var c = tela(0, 0, 0, w, h);
    if (c) {
      borda.set(0, SB.config.globo.raio, 0).applyQuaternion(camera.quaternion).project(camera);
      globoTela = { x: c.x, y: c.y, r: Math.hypot((borda.x * 0.5 + 0.5) * w - c.x, (-borda.y * 0.5 + 0.5) * h - c.y) };
      por(nomeGlobo, { x: c.x, y: c.y + globoTela.r + 8 }, ' translate(-50%,0)');
    } else { globoTela = { x: 0, y: 0, r: 0 }; por(nomeGlobo, null); }

    // Áreas maiores primeiro; nome que cairia em cima de outro fica escondido até a câmera girar
    var postos = [];
    Array.from(itens.values()).sort(function (x, y) { return y.area.n - x.area.n; }).forEach(function (it) {
      var a = it.area.centro, p = areasOn ? tela(a[0], a[1] + 9, a[2], w, h) : null, meio = (it.nome.textContent.length + 5) * 3.6;
      if (p && postos.some(function (u) { return Math.abs(u.y - p.y) < 17 && Math.abs(u.x - p.x) < u.meio + meio; })) p = null;
      if (p) postos.push({ x: p.x, y: p.y, meio: meio });
      por(it.el, p, ' translate(-50%,-50%)');
    });

    // Notas mais próximas do mouse, da mais perto para a mais longe, sem um nome cair em cima do outro
    var lista = [], usados = [];
    if (mouse && pertoOn) {
      o.estrelas.projetar(camera, w, h).forEach(function (p) {
        var d = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (d < cfg.nomesRaio) lista.push({ p: p, d: d });
      });
      lista.sort(function (a, b) { return a.d - b.d; });
    }
    k = 0;
    lista.forEach(function (q) {
      if (k >= perto.length || q.p.id === mouse.sobre) return; // a nota apontada já tem a caixa dela
      if (usados.some(function (u) { return Math.abs(u.y - q.p.y) < 15 && Math.abs(u.x - q.p.x) < 170; })) return;
      usados.push(q.p);
      var e = perto[k++], t = titulos[q.p.id] || '';
      if (e.textContent !== t) e.textContent = t;
      e.style.opacity = (0.85 * (1 - q.d / cfg.nomesRaio) + 0.12).toFixed(2);
      por(e, { x: q.p.x + 9, y: q.p.y - 7 });
    });
    for (; k < perto.length; k++) perto[k].style.visibility = 'hidden';
  }

  return {
    definirDados: definirDados, atualizar: atualizar,
    definirMouse: function (x, y, sobre) { mouse = x === null ? null : { x: x, y: y, sobre: sobre }; },
    mostrarAreas: function (s) { areasOn = !!s; },
    mostrarPerto: function (s) { pertoOn = !!s; },
    globoEm: function (x, y) { return globoTela.r > 0 && Math.hypot(x - globoTela.x, y - globoTela.y) < Math.max(14, globoTela.r); }
  };
};
