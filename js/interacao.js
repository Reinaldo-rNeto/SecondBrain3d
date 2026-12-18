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
    temSelecao: function () { return selId !== null; }, selecionar: selecionar, fechar: fechar,
    // Clique no rótulo de uma área: lista as notas dela (por cima do painel de detalhe, se aberto)
    abrirCategoria: function (idArea) { ocultarDica(); painel.abrirLista(idArea); },
    // Voa a câmera até o centro de uma área (usado pela Home); centro = [x,y,z], raio = tamanho do aglomerado
    irParaArea: function (centro, raio) {
      if (!centro) return;
      if (selId !== null) { selId = null; estrelas.destacar(null); painel.fechar(); } // sem voltar ao ponto antigo
      var alvo = new THREE.Vector3(centro[0], centro[1], centro[2]);
      var dir = camera.position.clone().sub(controles.target).normalize();
      controles.autoRotate = false;
      iniciarVoo(alvo, alvo.clone().add(dir.multiplyScalar((raio || 20) * 2.4 + 20)));
    }
  };
};
