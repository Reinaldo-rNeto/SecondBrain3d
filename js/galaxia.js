/*
  Second Brain 3D: forma da galáxia (raios do núcleo e anéis de pontos em órbita).

  O que faz: SB.criarGalaxia(cena) acrescenta à cena dois elementos inspirados no vídeo de referência:
  - raios finos saindo do buraco negro até cada aglomerado (na cor da área) e alguns raios soltos
    em todas as direções, bem fracos;
  - anéis elípticos de pontos pequenos, inclinados, que giram devagar (um deles verde e mais vivo).
  Devolve { atualizar(t, dt), definirAreas(areas) }.
  - definirAreas(areas): areas vem de SB.calcularLayout(dados).areas ({ id, cor, n, centro, raio });
    refaz só os raios dos aglomerados, então vale chamar a cada mudança do vault.
  - atualizar(t, dt): gira os anéis; chamado a cada quadro pelo app.js (lista "partes").

  Como usar: carregar depois de layout.js e antes de app.js.
    var galaxia = SB.criarGalaxia(cena);
    galaxia.definirAreas(SB.calcularLayout(VAULT_DATA).areas);
  Para ajustar o visual: SB.config.galaxia em js/config.js.

  Perguntas rápidas:
  - Por que os raios não usam Math.random? Os pontos finais vêm do hash do id da área (SB._unidade),
    então os raios não mudam de lugar a cada recarga nem quando o vault muda.
  - Por que a ponta do raio perto do núcleo é mais clara? É o brilho do vídeo: a luz sai do centro
    e some no caminho. A cor vai de brilhoRaio (núcleo) a 15% (aglomerado).
  - Por que os anéis são THREE.Points e não linhas? Ficam pontilhados como no vídeo, em 1 draw call por anel.
*/

window.SB = window.SB || {};

SB.criarGalaxia = function (cena) {
  'use strict';

  var cfg = SB.config.galaxia;
  var raioAnel = SB.config.layout.raioAnel;
  var raioInicio = SB.config.raioHorizonte + 1; // os raios nascem logo fora do horizonte de eventos
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  var cor = new THREE.Color();

  // Material de linhas compartilhado pelos dois conjuntos de raios
  function materialRaios() {
    return new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: cfg.opacidadeRaio,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
  }

  // Escreve um raio (2 vértices) em pos/cor a partir da origem até o ponto final
  function escreverRaio(pos, cores, k, dir, fim, hex, brilho) {
    cor.set(hex);
    var o = k * 6;
    pos[o] = dir[0] * raioInicio; pos[o + 1] = dir[1] * raioInicio; pos[o + 2] = dir[2] * raioInicio;
    pos[o + 3] = fim[0]; pos[o + 4] = fim[1]; pos[o + 5] = fim[2];
    cores[o] = cor.r * brilho; cores[o + 1] = cor.g * brilho; cores[o + 2] = cor.b * brilho;
    cores[o + 3] = cor.r * 0.15; cores[o + 4] = cor.g * 0.15; cores[o + 5] = cor.b * 0.15;
  }

  // Direção unitária determinística a partir de um texto e um sufixo
  function direcao(texto, sufixo) {
    var u1 = SB._unidade(texto, sufixo + 'a'), u2 = SB._unidade(texto, sufixo + 'b');
    var cosT = 2 * u1 - 1, senT = Math.sqrt(1 - cosT * cosT), fi = 2 * Math.PI * u2;
    return [senT * Math.cos(fi), cosT, senT * Math.sin(fi)];
  }

  // ---- Raios soltos (fixos, não dependem do vault) ------------------------
  (function criarExtras() {
    var n = cfg.raiosExtras;
    var pos = new Float32Array(n * 6), cores = new Float32Array(n * 6);
    for (var k = 0; k < n; k++) {
      var d = direcao('extra' + k, 'r');
      var alcance = cfg.alcanceExtras * (0.5 + 0.5 * SB._unidade('extra' + k, 'len'));
      escreverRaio(pos, cores, k, d, [d[0] * alcance, d[1] * alcance, d[2] * alcance], '#dfe6ff', cfg.brilhoRaio * 0.4);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    var obj = new THREE.LineSegments(geo, materialRaios());
    obj.frustumCulled = false;
    cena.add(obj);
  })();

  // ---- Raios até os aglomerados (refeitos em definirAreas) ----------------
  var geoRaios = new THREE.BufferGeometry();
  var raiosArea = new THREE.LineSegments(geoRaios, materialRaios());
  raiosArea.frustumCulled = false;
  cena.add(raiosArea);

  function definirAreas(areas) {
    areas = areas || [];
    // quantidade de raios por área cresce devagar com o número de notas
    var total = 0, contagens = areas.map(function (a) {
      var c = cfg.raiosPorArea + Math.floor(a.n / 6);
      total += c;
      return c;
    });
    var pos = new Float32Array(total * 6), cores = new Float32Array(total * 6);
    var k = 0;
    areas.forEach(function (a, i) {
      for (var j = 0; j < contagens[i]; j++) {
        // ponto dentro do aglomerado, sorteado pelo id da área
        var d = direcao(a.id, 'p' + j);
        var dist = a.raio * Math.cbrt(SB._unidade(a.id, 'q' + j));
        var fim = [a.centro[0] + d[0] * dist, a.centro[1] + d[1] * dist, a.centro[2] + d[2] * dist];
        var norma = Math.hypot(fim[0], fim[1], fim[2]) || 1;
        escreverRaio(pos, cores, k++, [fim[0] / norma, fim[1] / norma, fim[2] / norma], fim, a.cor, cfg.brilhoRaio);
      }
    });
    geoRaios.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geoRaios.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    geoRaios.setDrawRange(0, total * 2);
  }

  // ---- Anéis de pontos ----------------------------------------------------
  // Pontos redondos que somem na borda, tamanho em px independente da distância
  var matAnel = function (hex, tam) {
    return new THREE.ShaderMaterial({
      uniforms: { uCor: { value: new THREE.Color(hex) }, uTam: { value: tam * pixelRatio } },
      vertexShader: [
        'uniform float uTam;',
        'void main() {',
        '  gl_PointSize = uTam;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uCor;',
        'void main() {',
        '  float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));',
        '  gl_FragColor = vec4(uCor * a, 1.0);',
        '}'
      ].join('\n'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
    });
  };

  var aneis = cfg.aneis.map(function (def, idx) {
    var n = def.pontos, pos = new Float32Array(n * 3);
    var R = def.raio * raioAnel;
    for (var i = 0; i < n; i++) {
      // ângulo quase uniforme, com pequeno desvio de raio e altura para o anel não parecer régua
      var ang = 2 * Math.PI * (i + SB._unidade('anel' + idx, 'j' + i)) / n;
      var r = R * (1 + (SB._unidade('anel' + idx, 'r' + i) - 0.5) * 0.04);
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = (SB._unidade('anel' + idx, 'y' + i) - 0.5) * 3;
      pos[i * 3 + 2] = Math.sin(ang) * r * 0.62; // elipse
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(geo, matAnel(def.cor, def.tam));
    pts.frustumCulled = false;
    var plano = new THREE.Object3D();      // inclina o plano do anel; o Points gira dentro dele
    plano.rotation.set(def.inclinacao, def.giro, 0);
    plano.add(pts);
    cena.add(plano);
    return { pts: pts, vel: def.vel };
  });

  function atualizar(t, dt) {
    for (var i = 0; i < aneis.length; i++) aneis[i].pts.rotation.y += aneis[i].vel * dt;
  }

  return { atualizar: atualizar, definirAreas: definirAreas };
};
