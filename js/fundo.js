/*
  Second Brain 3D: fundo da cena (céu escuro com poucas estrelas e a nuvem violeta atrás da galáxia).

  O que faz: SB.criarFundo(cena, camera, renderer) devolve { atualizar(t) }, chamado a cada quadro.
    - estrelas distantes, poucas e fracas;
    - a nuvem: cinza-violeta com manchas bege, atrás e acima do globo, com buracos escuros.

  Como usar: carregar depois de config.js e antes de app.js. Intensidade em SB.config.nuvem.

  Perguntas rápidas:
  - É uma imagem? Não, é ruído calculado na placa de vídeo. Imagem de textura é bloqueada em file://.
  - Não pesa? O ruído pesado é calculado UMA vez, ao abrir, e guardado numa textura. Depois disso cada
    quadro só lê essa textura, que é barato (importante porque o Ultron tem outra cena WebGL aberta).
  - Por que a nuvem fica "em pé" mesmo olhando de lado? Ela é desenhada na tela, presa ao centro da
    galáxia, e só desliza conforme a câmera gira. Assim nunca aparece de perfil, como um papelão.
*/

window.SB = window.SB || {};

SB.criarFundo = function (cena, camera, renderer) {
  'use strict';

  var cfg = SB.config;

  // ---- Estrelas distantes --------------------------------------------------
  var n = cfg.ceu.quantidade;
  var pos = new Float32Array(n * 3), brilho = new Float32Array(n), dir = new THREE.Vector3();
  for (var i = 0; i < n; i++) {
    dir.randomDirection();
    var r = cfg.ceu.raioMin + Math.random() * (cfg.ceu.raioMax - cfg.ceu.raioMin);
    pos[i * 3] = dir.x * r; pos[i * 3 + 1] = dir.y * r; pos[i * 3 + 2] = dir.z * r;
    brilho[i] = 0.12 + Math.pow(Math.random(), 4) * 0.6; // quase todas fracas, algumas vivas
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('brilho', new THREE.BufferAttribute(brilho, 1));
  var ceu = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uPR: SB.escalaPonto },
    vertexShader: [
      'attribute float brilho; uniform float uPR; varying float vB;',
      'void main() { vB = brilho; gl_PointSize = (1.1 + brilho * 1.6) * uPR;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
    ].join('\n'),
    fragmentShader: [
      'varying float vB;',
      'void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));',
      '  gl_FragColor = vec4(vec3(0.86, 0.84, 1.0) * vB * a, 1.0); }'
    ].join('\n'),
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
  }));
  ceu.frustumCulled = false;
  cena.add(ceu);

  // ---- Textura da nuvem: calculada uma vez ---------------------------------
  // Eixo x = volta completa em torno da galáxia (sem emenda, por isso cos/sin); eixo y = altura.
  // Canais: R massa da nuvem, G buracos e fiapos, B onde fica bege.
  var pequeno = window.innerWidth < cfg.larguraCelular;
  var alvo = new THREE.WebGLRenderTarget(pequeno ? 1024 : 2048, pequeno ? 512 : 1024, {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, depthBuffer: false
  });
  var VERT_TELA = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';

  function assar() {
    var cenaTmp = new THREE.Scene();
    var mat = new THREE.ShaderMaterial({
      vertexShader: VERT_TELA,
      fragmentShader: [
        'precision highp float;',
        SB.glslRuido,
        'varying vec2 vUv;',
        'void main() {',
        '  float a = vUv.x * 6.2831853;',
        '  vec3 p = vec3(cos(a) * 2.3, vUv.y * 4.6, sin(a) * 2.3);',
        '  // deslocar o ruído com outro ruído é o que dá cara de fumaça, e não de mancha',
        '  vec3 q = vec3(sbFbm(p + 1.7), sbFbm(p + vec3(5.2, 1.3, 8.1)), sbFbm(p + vec3(9.4, 7.7, 2.8)));',
        '  float massa = sbFbm(p * 1.15 + q * 2.1);',
        '  float fiapo = sbFbm(p * 2.1 + q * 3.4 + 4.0);',
        '  float tom = sbFbm(p * 0.8 + q * 0.8 + 12.0);',
        '  gl_FragColor = vec4(massa, fiapo, tom, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    var malha = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    malha.frustumCulled = false;
    cenaTmp.add(malha);
    renderer.setRenderTarget(alvo);
    renderer.render(cenaTmp, camera);
    renderer.setRenderTarget(null);
    mat.dispose();
  }
  assar();
  // Se a placa de vídeo reiniciar o contexto, a textura some: refaz
  renderer.domElement.addEventListener('webglcontextrestored', assar);

  // ---- Nuvem na tela -------------------------------------------------------
  var matNuvem = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: alvo.texture }, uT: { value: 0 }, uForca: { value: cfg.nuvem.intensidade },
      uCentro: { value: new THREE.Vector2() },  // centro da galáxia na tela (-1 a 1)
      uAsp: { value: 1 }, uZoom: { value: 1 }, uGiro: { value: 0 }
    },
    vertexShader: VERT_TELA,
    fragmentShader: [
      'uniform sampler2D uTex; uniform float uT, uForca, uAsp, uZoom, uGiro; uniform vec2 uCentro;',
      'varying vec2 vUv;',
      'void main() {',
      '  // s: distância ao centro da galáxia, em metades da altura da tela',
      '  vec2 s = (vUv * 2.0 - 1.0 - uCentro) * vec2(uAsp, 1.0) / uZoom;',
      '  vec2 uv = vec2(uGiro + s.x * 0.115, 0.5 + s.y * 0.36);',
      '  vec3 a = texture2D(uTex, uv + vec2(uT, uT * 0.4)).rgb;',
      '  vec3 b = texture2D(uTex, uv * vec2(1.0, 1.3) + vec2(0.37 - uT * 1.6, 0.21)).rgb;',
      '  float massa = smoothstep(0.34, 0.56, a.r * 0.75 + b.r * 0.25);',
      '  float buraco = smoothstep(0.49, 0.60, a.g);',
      '  // máscara: a nuvem mora acima do centro, com borda irregular; embaixo só fica a névoa lisa',
      '  vec2 m = (s - vec2(0.0, 0.27)) / vec2(1.02, 0.68);',
      '  float M = exp(-pow(dot(m, m), 1.25) * (1.0 + (0.5 - b.g) * 1.8));',
      '  vec2 h = (s - vec2(0.0, 0.02)) / vec2(1.12, 0.74);',
      '  float H = exp(-dot(h, h) * 1.5);',
      '  float bege = smoothstep(0.46, 0.60, a.b + s.x * 0.06 + s.y * 0.05);',
      '  vec3 cor = mix(vec3(0.405, 0.375, 0.49), vec3(0.52, 0.45, 0.42), bege);',
      '  float dens = massa * (1.0 - buraco * 0.62);',
      '  vec3 c = vec3(0.150, 0.118, 0.228) * H * (0.72 + 0.5 * a.r) + cor * dens * M * 0.92;',
      '  c *= uForca;',
      '  // granulado de menos de um tom: evita as faixas visíveis em degradê escuro',
      '  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;',
      '  gl_FragColor = vec4(max(c, 0.0), 1.0);',
      '}'
    ].join('\n'),
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true
  });
  var nuvem = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matNuvem);
  nuvem.frustumCulled = false;
  nuvem.renderOrder = -10; // antes de tudo: as estrelas ficam por cima
  cena.add(nuvem);

  var origem = new THREE.Vector3(), U = matNuvem.uniforms;
  var distBase = Math.hypot(cfg.camera.posicao[0], cfg.camera.posicao[1], cfg.camera.posicao[2]);
  return {
    atualizar: function (t) {
      ceu.rotation.y = t * 0.0015;
      origem.set(0, 0, 0).project(camera);
      // Voando até uma nota o centro pode sair da tela: a nuvem acompanha só até certo ponto
      var atras = origem.z > 1;
      U.uCentro.value.set(
        atras ? 0 : THREE.MathUtils.clamp(origem.x, -0.8, 0.8) * 0.75,
        atras ? 0 : THREE.MathUtils.clamp(origem.y, -0.8, 0.8) * 0.75
      );
      U.uAsp.value = camera.aspect;
      // Chegar perto aumenta a nuvem menos do que aumenta os anéis: dá sensação de distância
      var emPe = camera.aspect < 1 ? Math.max(0.55, camera.aspect * 1.15) : 1;
      U.uZoom.value = Math.pow(distBase / Math.max(20, camera.position.length()), 0.4) * emPe;
      U.uGiro.value = Math.atan2(camera.position.x, camera.position.z) / 6.2831853 + 0.13;
      U.uT.value = t * cfg.nuvem.velocidade;
    }
  };
};
