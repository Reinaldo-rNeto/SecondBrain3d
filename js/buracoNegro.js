/*
  Second Brain 3D: buraco negro no centro da cena.

  O que faz: SB.criarBuracoNegro(cena, camera) coloca na origem
    - o horizonte: esfera preta que esconde o que está atrás dela;
    - o disco de acreção: anel deitado com ruído girando, dourado por fora e branco por dentro,
      mais claro do lado que vem na direção da câmera (efeito Doppler);
    - o anel de lente: anel fino sempre virado para a câmera, que imita a luz do disco
      curvada por cima e por baixo da esfera (o "arco" do Interstellar).
  Devolve { atualizar(t, dt) }, chamado a cada quadro pelo app.js.

  Como usar: carregar depois de config.js e antes de app.js. Raios, velocidade e cores ficam em SB.config.

  Perguntas rápidas:
  - Por que o lado esquerdo é o mais claro? O disco gira de modo que, de qualquer ângulo
    da câmera, o material que se aproxima aparece à esquerda; o shader calcula isso
    com a posição da câmera (cameraPosition), então continua certo enquanto ela gira.
  - Por que o anel de lente usa lookAt a cada quadro? Ele não é físico: é um truque visual que
    só funciona de frente para quem olha.
  - Por que AdditiveBlending? Luz somada sobre o preto dá o brilho que o bloom realça.
*/

window.SB = window.SB || {};

SB.criarBuracoNegro = function (cena, camera) {
  'use strict';

  var cfg = SB.config;

  // ---- Horizonte de eventos ----------------------------------------------
  var horizonte = new THREE.Mesh(
    new THREE.SphereGeometry(cfg.raioHorizonte, 64, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000 })
  );
  cena.add(horizonte);

  // ---- Shader do disco e da lente ----------------------------------------
  // Mesmo shader para os dois anéis; uModoLente = 1 troca o cálculo do Doppler
  // (a lente gira com a câmera, então usa o lado esquerdo da própria geometria).
  var vertexDisco = [
    'varying vec2 vLocal;',
    'varying vec3 vMundo;',
    'void main() {',
    '  vLocal = position.xy;',
    '  vMundo = (modelMatrix * vec4(position, 1.0)).xyz;',
    '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
    '}'
  ].join('\n');

  var fragmentDisco = [
    SB.glslRuido,
    'uniform float uTempo;',
    'uniform float uRaioInterno;',
    'uniform float uRaioExterno;',
    'uniform float uVelocidade;',
    'uniform float uIntensidade;',
    'uniform float uModoLente;',
    'uniform vec3 uCorQuente;',
    'uniform vec3 uCorBranca;',
    'varying vec2 vLocal;',
    'varying vec3 vMundo;',
    'void main() {',
    '  float r = length(vLocal);',
    '  float u = clamp((r - uRaioInterno) / (uRaioExterno - uRaioInterno), 0.0, 1.0);',
    '  float ang = atan(vLocal.y, vLocal.x);',
    '',
    '  // rotação diferencial: perto do centro gira mais rápido (proporção de Kepler, r^-1.5)',
    '  float a = ang - uTempo * uVelocidade * pow(uRaioInterno / r, 1.5);',
    '',
    '  // ruído em coordenadas polares sem emenda (cos/sin do ângulo), esticado na volta: faixas de gás',
    '  float n = sbFbm(vec3(cos(a) * 2.0, sin(a) * 2.0, r * 1.4));',
    '  float faixas = sbFbm(vec3(cos(a) * 5.0, sin(a) * 5.0, r * 3.5));',
    '  float gas = 0.3 + 0.9 * n + 0.4 * faixas;',
    '',
    '  // Doppler: d = 1 onde o gás vem na direção da câmera, -1 onde se afasta',
    '  float d;',
    '  if (uModoLente > 0.5) {',
    '    d = -vLocal.x / r;',
    '  } else {',
    '    vec3 tangente = vec3(vMundo.z, 0.0, -vMundo.x) / max(length(vMundo.xz), 0.001);',
    '    d = dot(tangente, normalize(cameraPosition - vMundo));',
    '  }',
    '  float doppler = 0.3 + 1.7 * pow(d * 0.5 + 0.5, 2.5);',
    '',
    '  // brilho maior na borda interna, com um filete forte bem na beirada',
    '  float brilho = pow(1.0 - u, 1.8) + exp(-u * 25.0) * 1.2 + 0.06;',
    '  vec3 cor = mix(uCorQuente, uCorBranca, pow(1.0 - u, 3.0));',
    '',
    '  // máscara: entra rápido na borda interna e some devagar na externa',
    '  float mascara = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.55, 1.0, u));',
    '',
    '  gl_FragColor = vec4(cor * brilho * gas * doppler * mascara * uIntensidade, 1.0);',
    '}'
  ].join('\n');

  // Cria um anel com o shader acima
  function criarAnel(raioInterno, raioExterno, intensidade, modoLente) {
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTempo: { value: 0 },
        uRaioInterno: { value: raioInterno },
        uRaioExterno: { value: raioExterno },
        uVelocidade: { value: cfg.disco.velocidade },
        uIntensidade: { value: intensidade },
        uModoLente: { value: modoLente ? 1 : 0 },
        uCorQuente: { value: new THREE.Vector3().fromArray(cfg.corDiscoQuente) },
        uCorBranca: { value: new THREE.Vector3().fromArray(cfg.corDiscoBranca) }
      },
      vertexShader: vertexDisco,
      fragmentShader: fragmentDisco,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false, // não esconde nada; só a esfera escreve profundidade
      transparent: true
    });
    return new THREE.Mesh(new THREE.RingGeometry(raioInterno, raioExterno, 256, 1), mat);
  }

  // ---- Disco de acreção ---------------------------------------------------
  var disco = criarAnel(cfg.disco.raioInterno, cfg.disco.raioExterno, cfg.disco.intensidade, false);
  disco.rotation.x = -Math.PI / 2; // RingGeometry nasce no plano XY; deita no plano XZ
  cena.add(disco);

  // ---- Anel de lente ------------------------------------------------------
  var lente = criarAnel(cfg.lente.raioInterno, cfg.lente.raioExterno, cfg.lente.intensidade, true);
  cena.add(lente);

  // ---- Atualização por quadro --------------------------------------------
  return {
    atualizar: function (t) {
      disco.material.uniforms.uTempo.value = t;
      lente.material.uniforms.uTempo.value = t;
      lente.lookAt(camera.position); // sempre de frente para a câmera
    }
  };
};
