/*
  Second Brain 3D: mouse, toque, seleção e voo da câmera.

  O que faz: SB.criarInteracao({ canvas, camera, controles, estrelas, nucleo, rotulos, aoGlobo, aoMudar })
  - Mouse sobre uma nota: todas as ligações dela explodem em linhas claras e aparece a caixa com título,
    área, número de ligações e quando mudou; parado um instante, aparece também o resumo.
  - Clique ou toque curto: seleciona, voa a câmera até a nota e abre o painel.
  - Clique no globo: abre a Home. Clique no vazio, Esc ou Fechar: limpa e a câmera volta.
  Devolve { atualizar(dt), aoDados(dados), temSelecao(), cancelarVoo(), selecionar(id), fechar(),
  abrirCategoria(id), irParaArea(centro, raio), painelAberto() }.

  Como usar: criado pelo app.js; o app chama atualizar(dt) a cada quadro e aoDados(dados) a cada data.js novo.

  Perguntas rápidas:
  - Como diferencia toque de arrasto? Só vira clique se o ponteiro andou menos de toqueMaxPx e
    durou menos de toqueMaxMs entre pointerdown e pointerup (js/config.js, interacao).
  - Passar o mouse move a câmera? Não. Só o clique move. Ela também para de girar enquanto há uma nota
    apontada, senão a nota fugiria do mouse.
  - Por que procurar a nota a cada quadro e não a cada movimento? A câmera gira sozinha: a nota debaixo
    do mouse muda mesmo com ele parado.
*/
window.SB = window.SB || {};

SB.criarInteracao = function (o) {
  'use strict';

  var cfg = SB.config.interacao;
  var camera = o.camera, controles = o.controles, estrelas = o.estrelas, canvas = o.canvas, rotulos = o.rotulos;
  var dica = document.getElementById('dica');
  var dTitulo = dica.querySelector('strong'), dMeta = dica.querySelector('span'), dResumo = dica.querySelector('p');
  var ALVO0 = new THREE.Vector3().fromArray(SB.config.camera.alvo);

  var dados = { areas: [], notas: [], links: [] };
  var notas = {}, areas = {};
  var selId = null, sobreId = null, sobreDesde = 0;
  var mouse = null;          // { x, y } do mouse sobre a cena, ou null
  var posAntes = null;       // onde a câmera estava antes da primeira seleção
  var voo = null;            // { t, dur, t0, t1, c0, c1 }
  var inicio = null;         // pointerdown em andamento: { x, y, em }

  var painel = SB.criarPainel({
    aoEscolher: function (id) { selecionar(id); },
    aoFechar: function () { fechar(); }
  });

  function achar(x, y, raio) {
    return SB.busca.maisProximo(estrelas.projetar(camera, window.innerWidth, window.innerHeight), x, y, raio);
  }

  function iniciarVoo(alvo, posCamera) {
    voo = { t: 0, dur: cfg.vooMs / 1000, t0: controles.target.clone(), t1: alvo, c0: camera.position.clone(), c1: posCamera };
  }
  function cancelarVoo() { voo = null; }

  // ---- Caixa preta ao lado do mouse ----------------------------------------
  function mostrarDica(titulo, meta) {
    dTitulo.textContent = titulo;
    dMeta.textContent = meta;
    dResumo.hidden = true;
    dica.hidden = false;
    canvas.style.cursor = 'pointer';
  }
  function posicionarDica() {
    if (dica.hidden || !mouse) return;
    // Perto da borda direita ou de baixo, a caixa abre para o outro lado
    var w = dica.offsetWidth, h = dica.offsetHeight;
    var x = mouse.x + 16 + w > window.innerWidth ? mouse.x - 14 - w : mouse.x + 16;
    var y = mouse.y + 10 + h > window.innerHeight ? mouse.y - 10 - h : mouse.y + 10;
    dica.style.transform = 'translate(' + Math.max(4, x) + 'px,' + Math.max(4, y) + 'px)';
  }
  function limparSobre() {
    if (sobreId !== null) {
      sobreId = null;
      if (sobreGlobo !== true) dica.hidden = true;
      estrelas.destacar(selId);                 // volta a mostrar só a nota selecionada, se houver
      if (selId === null) controles.autoRotate = true;
    }
  }
  var sobreGlobo = false;

  // Roda a cada quadro: descobre o que está debaixo do mouse
  function olharMouse() {
    var id = mouse ? achar(mouse.x, mouse.y, cfg.raioMouse) : null;
    if (id && !notas[id]) id = null;
    var globo = !!(mouse && !id && rotulos.globoEm(mouse.x, mouse.y));

    if (globo !== sobreGlobo) {
      sobreGlobo = globo;
      o.nucleo.realcar(globo);
      if (globo) { limparSobre(); mostrarDica('O vault inteiro', (dados.notas || []).length + ' notas · clique para ver o resumo'); }
      else if (!id) dica.hidden = true;
    }
    if (id !== sobreId) {
      if (!id) limparSobre();
      else {
        sobreId = id;
        sobreDesde = performance.now();
        var n = notas[id], a = areas[n.area], q = SB.busca.haQuanto(n, Date.now());
        mostrarDica(n.titulo, ((a && a.nome) || n.area) + ' · ' + (n.grau || 0) + (n.grau === 1 ? ' ligação' : ' ligações') + (q ? ' · editada ' + q : ''));
        estrelas.destacar(id);
        controles.autoRotate = false;
      }
    }
    if (sobreId && dResumo.hidden && notas[sobreId] && notas[sobreId].resumo && performance.now() - sobreDesde > cfg.resumoMs) {
      dResumo.textContent = notas[sobreId].resumo;
      dResumo.hidden = false;
    }
    if (!id && !globo) { dica.hidden = true; canvas.style.cursor = ''; }
    posicionarDica();
    rotulos.definirMouse(mouse ? mouse.x : null, mouse ? mouse.y : null, sobreId);
  }

  // ---- Seleção ------------------------------------------------------------
  function mostrarPainel(id) {
    var nota = notas[id];
    var ligadas = SB.busca.vizinhos(dados.links, id).map(function (v) { return notas[v]; }).filter(Boolean);
    painel.abrir(nota, areas[nota.area], ligadas);
    o.aoMudar();
  }

  // semPainel: o passeio e o Ultron usam para só mostrar a nota na cena
  function selecionar(id) {
    var p = estrelas.posicaoDe(id);
    if (!notas[id] || !p) return false;
    if (selId === null) posAntes = camera.position.clone();
    selId = id;
    estrelas.destacar(id);
    controles.autoRotate = false;
    var alvo = new THREE.Vector3(p[0], p[1], p[2]);
    // Chega pelo mesmo lado de onde o usuário estava olhando, nunca por baixo do plano dos anéis
    var dir = camera.position.clone().sub(controles.target).normalize();
    if (dir.y < 0.2) { dir.y = 0.35; dir.normalize(); }
    iniciarVoo(alvo, alvo.clone().add(dir.multiplyScalar(cfg.distanciaVoo)));
    painel.fecharLista();
    mostrarPainel(id);
    return true;
  }

  function fechar() {
    if (selId === null) return;
    selId = null;
    estrelas.destacar(sobreId);
    painel.fechar();
    iniciarVoo(ALVO0.clone(), posAntes || camera.position.clone());
    controles.autoRotate = true;
    o.aoMudar();
  }

  // ---- Ponteiro -----------------------------------------------------------
  canvas.addEventListener('pointerdown', function (e) {
    // Segundo dedo (pinça) cancela o toque em andamento
    inicio = e.isPrimary ? { x: e.clientX, y: e.clientY, em: performance.now() } : null;
    mouse = null; // arrastar a câmera não explode linhas
  });

  canvas.addEventListener('pointerup', function (e) {
    var i = inicio, ehMouse = e.pointerType === 'mouse';
    inicio = null;
    if (ehMouse) mouse = { x: e.clientX, y: e.clientY };
    if (!i || !e.isPrimary) return;
    var andou = Math.hypot(e.clientX - i.x, e.clientY - i.y);
    if (andou > cfg.toqueMaxPx || performance.now() - i.em > cfg.toqueMaxMs) return; // foi arrasto
    var id = achar(e.clientX, e.clientY, ehMouse ? cfg.raioMouse : cfg.raioToque);
    if (id) selecionar(id);
    else if (rotulos.globoEm(e.clientX, e.clientY)) o.aoGlobo();
    else fechar(); // clique no vazio
  });

  canvas.addEventListener('pointercancel', function () { inicio = null; });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') mouse = e.buttons ? null : { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerleave', function () { mouse = null; });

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
    olharMouse();
    if (!voo) return;
    voo.t = Math.min(1, voo.t + dt / voo.dur);
    var k = voo.t * voo.t * (3 - 2 * voo.t); // smoothstep
    controles.target.lerpVectors(voo.t0, voo.t1, k);
    camera.position.lerpVectors(voo.c0, voo.c1, k);
    if (voo.t >= 1) voo = null;
  }

  return {
    atualizar: atualizar, aoDados: aoDados, cancelarVoo: cancelarVoo,
    temSelecao: function () { return selId !== null; },
    ocupado: function () { return selId !== null || sobreId !== null; },
    selecionar: selecionar, fechar: fechar,
    painelAberto: function () { return painel.aberto(); },
    esquecerMouse: function () { mouse = null; olharMouse(); },
    // Clique no nome de uma área: lista as notas dela
    abrirCategoria: function (idArea) { painel.abrirLista(idArea); o.aoMudar(); },
    // Voa a câmera até o setor de uma área (usado pela Home); centro = [x,y,z], raio = tamanho do setor
    irParaArea: function (centro, raio) {
      if (!centro) return;
      if (selId !== null) { selId = null; estrelas.destacar(null); painel.fechar(); } // sem voltar ao ponto antigo
      var alvo = new THREE.Vector3(centro[0], centro[1], centro[2]);
      // Olha o setor de fora para dentro, com o globo ao fundo
      var fora = new THREE.Vector3(centro[0], 0, centro[2]).normalize().multiplyScalar(raio * 1.9 + 40);
      controles.autoRotate = false;
      iniciarVoo(alvo, alvo.clone().add(fora).add(new THREE.Vector3(0, raio * 1.1 + 25, 0)));
      o.aoMudar();
    }
  };
};
