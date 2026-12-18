/*
  Second Brain 3D: fundo da cena (estrelas, nebulosa e cometas).

  O que faz: SB.criarFundo(cena) coloca na cena
    - estrelas distantes numa casca esférica, com brilho piscando de leve;
    - uma nebulosa colorida (auras azul, violeta, magenta e verde-água) com auroras, bem suave (esfera grande vista por dentro);
    - cometas em arcos longos e finos, quase concêntricos ao buraco negro.
  Devolve { atualizar(t, dt) }, chamado a cada quadro pelo app.js.

  Como usar: carregar depois de config.js e antes de app.js. Quantidades e raios ficam em SB.config.

  Perguntas rápidas:
  - Por que as estrelas não mudam de tamanho com o zoom? São tão distantes que o tamanho
    é fixo em pixels; só a posição na tela muda.
  - Por que a nebulosa não brilha no bloom? A intensidade fica abaixo do limiar do bloom de propósito.
  - O cometa some de repente? Não: cada um nasce e morre com fade (seno da vida de 0 a 1)
    e renasce em outro raio, inclinação e ângulo.
*/

window.SB = window.SB || {};

SB.criarFundo = function (cena) {
  'use strict';

  var cfg = SB.config;
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  // Número aleatório entre a e b
  function entre(a, b) { return a + Math.random() * (b - a); }

  // ---- Estrelas -----------------------------------------------------------
  var nEstrelas = cfg.estrelas.quantidade;
  var posicoes = new Float32Array(nEstrelas * 3);
  var tamanhos = new Float32Array(nEstrelas);
  var brilhos = new Float32Array(nEstrelas);
  var fases = new Float32Array(nEstrelas);
  var dir = new THREE.Vector3();

  for (var i = 0; i < nEstrelas; i++) {
    dir.randomDirection(); // direção uniforme na esfera
    var r = entre(cfg.estrelas.raioMin, cfg.estrelas.raioMax);
    posicoes[i * 3] = dir.x * r;
    posicoes[i * 3 + 1] = dir.y * r;
    posicoes[i * 3 + 2] = dir.z * r;
    // Maioria pequena e fraca, poucas grandes e fortes (potência deixa a distribuição desigual)
    tamanhos[i] = 1.0 + Math.pow(Math.random(), 6) * 3.5;
    brilhos[i] = 0.25 + Math.pow(Math.random(), 3) * 0.95;
    fases[i] = Math.random() * Math.PI * 2;
  }

  var geoEstrelas = new THREE.BufferGeometry();
  geoEstrelas.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
  geoEstrelas.setAttribute('tamanho', new THREE.BufferAttribute(tamanhos, 1));
  geoEstrelas.setAttribute('brilho', new THREE.BufferAttribute(brilhos, 1));
  geoEstrelas.setAttribute('fase', new THREE.BufferAttribute(fases, 1));

  var matEstrelas = new THREE.ShaderMaterial({
    uniforms: {
      uTempo: { value: 0 },
      uPixelRatio: { value: pixelRatio }
    },
    vertexShader: [
      'attribute float tamanho;',
      'attribute float brilho;',
      'attribute float fase;',
      'uniform float uTempo;',
      'uniform float uPixelRatio;',
      'varying float vBrilho;',
      'void main() {',
      '  // cintilar leve: cada estrela oscila no seu próprio ritmo',
      '  vBrilho = brilho * (0.8 + 0.2 * sin(uTempo * (0.6 + fase * 0.3) + fase));',
      '  gl_PointSize = tamanho * uPixelRatio;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying float vBrilho;',
      'void main() {',
      '  // ponto redondo com borda suave em vez do quadrado padrão',
      '  float d = length(gl_PointCoord - 0.5);',
      '  float a = smoothstep(0.5, 0.0, d);',
      '  gl_FragColor = vec4(vec3(0.92, 0.94, 1.0) * vBrilho * a, 1.0);',
      '}'
    ].join('\n'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  });

  var estrelas = new THREE.Points(geoEstrelas, matEstrelas);
  cena.add(estrelas);

  // ---- Nebulosa -----------------------------------------------------------
  var matNebulosa = new THREE.ShaderMaterial({
    uniforms: {
      uTempo: { value: 0 },
      uIntensidade: { value: cfg.nebulosa.intensidade }
    },
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      // celular: 3 oitavas de ruído em vez de 5 (nebulosa mais leve para a GPU)
      (window.innerWidth < cfg.larguraCelular ? SB.glslRuido.replace('i < 5', 'i < 3') : SB.glslRuido),
      'uniform float uTempo;',
      'uniform float uIntensidade;',
      'varying vec3 vDir;',
      'void main() {',
      '  // fumaça: fbm na direção do olhar, deslocada devagar com o tempo',
      '  vec3 p = vDir * 2.2 + vec3(uTempo * 0.004, 0.0, uTempo * 0.003);',
      '  float n = sbFbm(p);',
      '  float m = sbFbm(p * 2.5 + n);',
      '  float fumaca = pow(clamp(n * 0.7 + m * 0.5, 0.0, 1.0), 2.4);',
      '  // auras: a cor muda de azul para violeta, magenta e verde-água conforme o ruído',
      '  float k = sbFbm(vDir * 1.3 + vec3(3.1, uTempo * 0.002, 7.7));',
      '  vec3 azul = vec3(0.10, 0.28, 0.75);',
      '  vec3 violeta = vec3(0.45, 0.18, 0.80);',
      '  vec3 magenta = vec3(0.80, 0.16, 0.50);',
      '  vec3 agua = vec3(0.10, 0.70, 0.62);',
      '  vec3 aura = mix(azul, violeta, smoothstep(0.30, 0.50, k));',
      '  aura = mix(aura, magenta, smoothstep(0.50, 0.65, k));',
      '  aura = mix(aura, agua, smoothstep(0.62, 0.80, sbFbm(vDir * 1.1 + vec3(9.0, 2.0, uTempo * 0.002))));',
      '  // aurora: cortinas verticais ondulando, concentradas em duas faixas de altura',
      '  float onda = sbFbm(vec3(vDir.x * 3.0 + uTempo * 0.02, vDir.z * 3.0, uTempo * 0.01));',
      '  float faixa = exp(-pow((vDir.y - 0.28 - 0.18 * (onda - 0.5)) * 5.0, 2.0));',
      '  float faixa2 = exp(-pow((vDir.y + 0.35 + 0.15 * (onda - 0.5)) * 6.0, 2.0));',
      '  float cortina = pow(sbFbm(vec3(vDir.x * 9.0 + uTempo * 0.03, vDir.y * 1.5, vDir.z * 9.0)), 2.0);',
      '  vec3 corAurora = mix(vec3(0.15, 0.95, 0.55), vec3(0.55, 0.30, 0.95), smoothstep(0.35, 0.65, onda));',
      '  vec3 cor = aura * fumaca * uIntensidade * 1.6 + corAurora * (faixa + 0.6 * faixa2) * cortina * uIntensidade * 3.6;',
      '  gl_FragColor = vec4(cor, 1.0);',
      '}'
    ].join('\n'),
    side: THREE.BackSide,
    depthWrite: false
  });

  var nebulosa = new THREE.Mesh(new THREE.SphereGeometry(cfg.nebulosa.raio, 64, 32), matNebulosa);
  nebulosa.renderOrder = -1; // desenhada antes de tudo, atrás das estrelas
  cena.add(nebulosa);

  // ---- Cometas ------------------------------------------------------------
  // Cada cometa é um arco de círculo (cauda) mais um ponto brilhante na cabeça.
  // O arco fica num plano levemente inclinado em volta do centro e anda pelo ângulo.
  var nPontos = cfg.cometas.pontosCauda;
  var cometas = [];

  var matCabeca = new THREE.ShaderMaterial({
    uniforms: { uOpacidade: { value: 1 }, uTamanho: { value: 5 * pixelRatio } },
    vertexShader: [
      'uniform float uTamanho;',
      'void main() {',
      '  gl_PointSize = uTamanho;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float uOpacidade;',
      'void main() {',
      '  float d = length(gl_PointCoord - 0.5);',
      '  float a = smoothstep(0.5, 0.0, d);',
      '  gl_FragColor = vec4(vec3(1.0) * a * a * uOpacidade * 1.5, 1.0);',
      '}'
    ].join('\n'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  });

  function criarCometa() {
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nPontos * 3), 3));
    // Cor por vértice: a cauda escurece até sumir na ponta
    var cores = new Float32Array(nPontos * 3);
    for (var i = 0; i < nPontos; i++) {
      var f = Math.pow(1 - i / (nPontos - 1), 2.2);
      cores[i * 3] = cores[i * 3 + 1] = cores[i * 3 + 2] = f;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cores, 3));

    var mat = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    var linha = new THREE.Line(geo, mat);

    var geoCabeca = new THREE.BufferGeometry();
    geoCabeca.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    var cabeca = new THREE.Points(geoCabeca, matCabeca.clone());

    var grupo = new THREE.Group(); // a inclinação do plano do arco fica no grupo
    grupo.add(linha);
    grupo.add(cabeca);
    cena.add(grupo);

    var c = { grupo: grupo, linha: linha, cabeca: cabeca };
    renascer(c, Math.random()); // começa em ponto aleatório da vida para não nascerem juntos
    return c;
  }

  // Sorteia raio, inclinação, ângulo inicial, velocidade e tamanho da cauda
  function renascer(c, vidaInicial) {
    c.raio = entre(cfg.cometas.raioMin, cfg.cometas.raioMax);
    c.grupo.rotation.set(entre(-0.35, 0.35), entre(0, Math.PI * 2), entre(-0.35, 0.35));
    c.anguloInicial = entre(0, Math.PI * 2);
    c.percurso = entre(1.2, 2.6);             // quanto do círculo percorre na vida (rad)
    c.cauda = entre(0.35, 0.8);               // comprimento da cauda (rad)
    c.duracao = entre(9, 16);                 // segundos de vida
    c.sentido = Math.random() < 0.5 ? 1 : -1;
    c.vida = vidaInicial || 0;
  }

  // Posiciona cauda e cabeça conforme a vida (0 a 1) do cometa
  function desenhar(c) {
    var pos = c.linha.geometry.attributes.position.array;
    var cabecaAng = c.anguloInicial + c.sentido * c.percurso * c.vida;
    for (var i = 0; i < nPontos; i++) {
      var a = cabecaAng - c.sentido * c.cauda * (i / (nPontos - 1));
      pos[i * 3] = Math.cos(a) * c.raio;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = Math.sin(a) * c.raio;
    }
    c.linha.geometry.attributes.position.needsUpdate = true;
    c.linha.geometry.computeBoundingSphere();

    var pc = c.cabeca.geometry.attributes.position.array;
    pc[0] = pos[0]; pc[1] = 0; pc[2] = pos[2];
    c.cabeca.geometry.attributes.position.needsUpdate = true;
    c.cabeca.geometry.computeBoundingSphere();

    var opacidade = Math.sin(Math.PI * c.vida); // fade de entrada e saída
    c.linha.material.opacity = opacidade;
    c.cabeca.material.uniforms.uOpacidade.value = opacidade;
  }

  for (var k = 0; k < cfg.cometas.quantidade; k++) cometas.push(criarCometa());

  // ---- Atualização por quadro --------------------------------------------
  return {
    atualizar: function (t, dt) {
      matEstrelas.uniforms.uTempo.value = t;
      matNebulosa.uniforms.uTempo.value = t;
      estrelas.rotation.y = t * 0.002; // deriva lentíssima do céu
      for (var j = 0; j < cometas.length; j++) {
        var c = cometas[j];
        c.vida += dt / c.duracao;
        if (c.vida >= 1) renascer(c, 0);
        desenhar(c);
      }
    }
  };
};
