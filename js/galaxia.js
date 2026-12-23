/*
  Second Brain 3D: a matéria da galáxia (poeira dourada, linhas de órbita e pulsos nas ligações).

  O que faz:
  - SB.criarGalaxia(cena): faixas de grãos em anel que giram devagar e três linhas finas de órbita.
    Devolve { atualizar(t, dt) }.
  - SB.criarPulsos(cena, estrelas): de tempos em tempos escolhe uma ligação REAL entre duas notas e faz um
    arco claro correr de uma até a outra. Devolve { atualizar(t, dt), definirLinks(links) }.

  Como usar: carregar depois de config.js e antes de app.js. Ajustes em SB.config.poeira, orbitas e pulso.

  Perguntas rápidas:
  - A poeira representa alguma coisa? Não, é só visual. As notas são os pontos brancos e dourados.
  - Mais de dez mil grãos não travam? Cada faixa é um único desenho e fica parada na memória da placa;
    o giro é da faixa inteira, não de grão em grão.
*/

window.SB = window.SB || {};

SB.criarGalaxia = function (cena) {
  'use strict';

  var cfg = SB.config;
  var semente = 11; // sorteio com semente: a poeira fica igual em toda abertura
  function R() { semente = (semente * 16807) % 2147483647; return semente / 2147483647; }

  var faixas = cfg.poeira.map(function (f) {
    var n = f.graos, pos = new Float32Array(n * 3), cor = new Float32Array(n * 3), tam = new Float32Array(n);
    var cores = f.cores.map(function (h) { return new THREE.Color(h); });
    for (var i = 0; i < n; i++) {
      var ang = 2 * Math.PI * R();
      // Média de sorteios junta os grãos no meio da faixa; "forma" controla quanto
      var d = 0, v = Math.round(f.forma * 2);
      for (var k = 0; k < v; k++) d += R();
      d /= v;
      // A faixa respira: alarga e estreita ao longo da volta, para não parecer desenhada com compasso
      var onda = 2.2 * Math.sin(ang * 3 + f.raioMin) + 1.4 * Math.sin(ang * 7 + 1.3);
      var r = f.raioMin + (f.raioMax - f.raioMin) * d + onda;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = (R() + R() - 1) * f.altura;
      pos[i * 3 + 2] = Math.sin(ang) * r;
      var c = cores[Math.floor(R() * cores.length)], b = f.brilho * (0.35 + 0.65 * R());
      cor[i * 3] = c.r * b; cor[i * 3 + 1] = c.g * b; cor[i * 3 + 2] = c.b * b;
      tam[i] = f.tam * (0.7 + Math.pow(R(), 5) * 1.6); // poucos grãos grandes no meio de muitos pequenos
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('cor', new THREE.BufferAttribute(cor, 3));
    geo.setAttribute('tam', new THREE.BufferAttribute(tam, 1));
    var pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uPR: SB.escalaPonto },
      vertexShader: [
        'attribute vec3 cor; attribute float tam; uniform float uPR; varying vec3 vC;',
        'void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = cor;',
        '  gl_PointSize = max(1.0, tam * clamp(330.0 / max(-mv.z, 1.0), 0.75, 2.6) * uPR);',
        '  gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vC;',
        'void main() { float a = smoothstep(0.5, 0.2, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a, 1.0); }'
      ].join('\n'),
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
    }));
    pts.frustumCulled = false;
    cena.add(pts);
    return { pts: pts, giro: f.giro };
  });

  // Linhas de órbita: círculos quase invisíveis entre o globo e a poeira
  cfg.orbitas.raios.forEach(function (r) {
    var p = [];
    for (var i = 0; i < 160; i++) { var a = 2 * Math.PI * i / 160; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    cena.add(new THREE.LineLoop(g, new THREE.LineBasicMaterial({
      color: '#cfc6f2', transparent: true, opacity: cfg.orbitas.opacidade, blending: THREE.AdditiveBlending, depthWrite: false
    })));
  });

  return {
    atualizar: function (t, dt) {
      for (var i = 0; i < faixas.length; i++) faixas[i].pts.rotation.y += faixas[i].giro * dt;
    }
  };
};

SB.criarPulsos = function (cena, estrelas) {
  'use strict';

  var cfg = SB.config.pulso, N = cfg.pontos, links = [];
  var pos = new Float32Array(N * 3), cor = new Float32Array(N * 3);
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
  var linha = new THREE.Line(geo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  linha.frustumCulled = false;
  linha.visible = false;
  cena.add(linha);

  var vida = -1, espera = 1.5;

  // Escolhe uma ligação e desenha o arco: curva que abre para fora do centro
  function nascer() {
    for (var tent = 0; tent < 12; tent++) {
      var l = links[Math.floor(Math.random() * links.length)];
      var a = l && estrelas.posicaoDe(l[0]), b = l && estrelas.posicaoDe(l[1]);
      if (!a || !b) continue;
      var dist = Math.hypot(a[0] - b[0], a[2] - b[2]);
      if (dist < 40) continue; // ligação curta quase não aparece
      var mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, m = Math.hypot(mx, mz) || 1, abre = dist * 0.35;
      var c = [mx + mx / m * abre, dist * 0.06, mz + mz / m * abre];
      for (var i = 0; i < N; i++) {
        var u = i / (N - 1), w = 1 - u;
        for (var e = 0; e < 3; e++) pos[i * 3 + e] = w * w * a[e] + 2 * w * u * c[e] + u * u * b[e];
      }
      geo.attributes.position.needsUpdate = true;
      vida = 0;
      linha.visible = true;
      return;
    }
  }

  return {
    definirLinks: function (l) { links = l || []; },
    atualizar: function (t, dt) {
      if (vida < 0) {
        espera -= dt;
        if (espera <= 0 && links.length) { espera = cfg.intervalo * (0.6 + Math.random() * 0.8); nascer(); }
        return;
      }
      vida += dt / cfg.duracao;
      if (vida >= 1) { vida = -1; linha.visible = false; return; }
      // A ponta corre pelo arco e a cauda se apaga atrás dela
      var ponta = vida * 1.7;
      for (var i = 0; i < N; i++) {
        var d = ponta - i / (N - 1), f = d < 0 ? 0 : Math.pow(Math.max(0, 1 - d / 0.7), 1.6) * 0.85;
        cor[i * 3] = f; cor[i * 3 + 1] = f * 0.97; cor[i * 3 + 2] = f;
      }
      geo.attributes.color.needsUpdate = true;
    }
  };
};
