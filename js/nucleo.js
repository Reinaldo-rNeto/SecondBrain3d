/*
  Second Brain 3D: globo de arame no centro da galáxia (o "seu vault inteiro").

  O que faz: SB.criarNucleo(cena) desenha um globo só de linhas (meridianos e paralelos), inclinado e
  girando devagar. Devolve { atualizar(t, dt), realcar(sim) }.
  O nome e a contagem embaixo dele são HTML e ficam em js/rotulos.js.

  Como usar: carregar depois de config.js e antes de app.js. Tamanho, cor e giro em SB.config.globo.

  Perguntas rápidas:
  - Por que não usar WireframeGeometry? Ela desenha triângulos; aqui queremos só as linhas de um globo.
  - O que é realcar? Com o mouse em cima, o globo clareia para mostrar que é clicável (abre a Home).
*/

window.SB = window.SB || {};

SB.criarNucleo = function (cena) {
  'use strict';

  var cfg = SB.config.globo, pts = [], N = 64;

  // Junta um ponto (ângulos de volta e de altura) à lista de linhas
  function ponto(volta, altura) {
    pts.push(Math.cos(volta) * Math.sin(altura) * cfg.raio, Math.cos(altura) * cfg.raio, Math.sin(volta) * Math.sin(altura) * cfg.raio);
  }
  var i, k;
  for (k = 0; k < cfg.meridianos; k++) {          // círculos que passam pelos polos
    var v = Math.PI * k / cfg.meridianos;
    for (i = 0; i < N; i++) { ponto(v, 2 * Math.PI * i / N); ponto(v, 2 * Math.PI * (i + 1) / N); }
  }
  for (k = 1; k < cfg.paralelos; k++) {           // círculos deitados
    var h = Math.PI * k / cfg.paralelos;
    for (i = 0; i < N; i++) { ponto(2 * Math.PI * i / N, h); ponto(2 * Math.PI * (i + 1) / N, h); }
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  var mat = new THREE.LineBasicMaterial({
    color: cfg.cor, transparent: true, opacity: cfg.opacidade, blending: THREE.AdditiveBlending, depthWrite: false
  });
  var globo = new THREE.LineSegments(geo, mat);
  var eixo = new THREE.Object3D();                // o eixo fica torto; o globo gira em volta dele
  eixo.rotation.z = 0.32;
  eixo.add(globo);
  cena.add(eixo);

  var alvo = cfg.opacidade;
  return {
    atualizar: function (t, dt) {
      globo.rotation.y += cfg.giro * dt;
      mat.opacity += (alvo - mat.opacity) * Math.min(1, dt * 8);
    },
    realcar: function (sim) { alvo = sim ? Math.min(1, cfg.opacidade * 2) : cfg.opacidade; }
  };
};
