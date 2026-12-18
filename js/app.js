/*
  Second Brain 3D: montagem da cena e loop de animação.

  O que faz: cria o renderer, a câmera, os controles orbitais e o bloom; chama
  SB.criarFundo, SB.criarBuracoNegro e SB.criarEstrelas, liga os rótulos das áreas, a interação
  (SB.criarInteracao: hover, clique, painel) e a sincronia com o vault (SB.iniciarSincronia),
  e atualiza tudo a cada quadro.

  Como usar: último script do index.html. Para depurar no console do navegador,
  tudo o que este arquivo cria fica em window.SB.app (cena, camera, renderer, controles, bloom,
  estrelas, rotulos, interacao, sincronia). Para ver mudanças do vault ao vivo: python gerar.py --observar.

  Perguntas rápidas:
  - Por que a câmera para de girar quando arrasto? O evento 'start' dos controles desliga a
    rotação automática; ela volta SB.config.retomadaMs depois do 'end' (soltar o mouse ou o dedo).
  - Por que o dt é limitado? Com a aba em segundo plano o navegador para o loop; ao voltar, o
    primeiro dt seria de vários segundos e os cometas dariam um salto.
  - E se não houver WebGL? Aparece o texto #erro do index.html no lugar da tela preta.
*/

(function () {
  'use strict';

  var cfg = SB.config;

  // Mostra a mensagem de erro do index.html quando o WebGL não funciona
  function mostrarErro(motivo) {
    document.getElementById('erro').hidden = false;
    if (motivo) console.error('Second Brain 3D:', motivo);
  }

  // Testa se o navegador consegue criar um contexto WebGL antes de montar a cena
  function suportaWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) {
      return false;
    }
  }

  if (!window.THREE || !suportaWebGL()) {
    mostrarErro(window.THREE ? 'WebGL indisponível' : 'Three.js não carregou (vendor/three/)');
    return;
  }

  // ---- Renderer -----------------------------------------------------------
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    mostrarErro(e);
    return;
  }
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2); // teto 2: telas 3x pesam demais
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('cena').appendChild(renderer.domElement);

  // ---- Cena e câmera ------------------------------------------------------
  var cena = new THREE.Scene();
  cena.background = new THREE.Color(cfg.corFundo);

  var camera = new THREE.PerspectiveCamera(
    cfg.camera.fov, window.innerWidth / window.innerHeight, 0.1, 4000 // far cobre a nebulosa (raio 1500)
  );
  camera.position.fromArray(cfg.camera.posicao);
  camera.lookAt(0, 0, 0);

  // ---- Controles orbitais -------------------------------------------------
  var controles = new THREE.OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;     // movimento com inércia
  controles.dampingFactor = 0.05;
  controles.enablePan = false;        // o centro é sempre o buraco negro
  controles.minDistance = cfg.camera.distMin;
  controles.maxDistance = cfg.camera.distMax;
  controles.autoRotate = true;
  controles.autoRotateSpeed = cfg.rotacao;

  // Pausa a rotação automática ao interagir e retoma depois de um tempo parado
  var timerRetomada = null;
  controles.addEventListener('start', function () {
    controles.autoRotate = false;
    interacao.cancelarVoo(); // o usuário pegou a câmera: o voo automático para
    clearTimeout(timerRetomada);
  });
  controles.addEventListener('end', function () {
    clearTimeout(timerRetomada);
    timerRetomada = setTimeout(function () { if (!interacao.temSelecao()) controles.autoRotate = true; }, cfg.retomadaMs);
  });

  // ---- Pós-processamento (bloom) -----------------------------------------
  var composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(cena, camera));
  var bloom = new THREE.UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    cfg.bloom.forca, cfg.bloom.raio, cfg.bloom.limiar
  );
  composer.addPass(bloom);

  // ---- Partes da cena -----------------------------------------------------
  var estrelas = SB.criarEstrelas(cena);
  // Clique no rótulo de uma área abre a lista da categoria (interacao é criada logo abaixo)
  var rotulos = SB.criarRotulos(document.getElementById('rotulos'), camera, function (idArea) {
    interacao.abrirCategoria(idArea);
  });
  var interacao = SB.criarInteracao({ canvas: renderer.domElement, camera: camera, controles: controles, estrelas: estrelas });
  var galaxia = SB.criarGalaxia(cena);
  // Home (fase 5): cartões e gráficos; clique numa área voa até ela, numa nota abre o painel dela
  var areasLayout = {};
  var home = SB.criarHome({
    aoArea: function (id) { if (areasLayout[id]) interacao.irParaArea(areasLayout[id].centro, areasLayout[id].raio); },
    aoNota: function (id) { interacao.selecionar(id); }
  });
  var partes = [
    SB.criarFundo(cena),
    SB.criarBuracoNegro(cena, camera),
    galaxia,
    estrelas
  ];

  // Aplica um data.js: estrelas, raios e rótulos acompanham o vault
  function aplicarDados(dados) {
    estrelas.aplicarDados(dados);
    var areas = SB.calcularLayout(dados).areas;
    galaxia.definirAreas(areas);
    rotulos.definirAreas(areas);
    areasLayout = {};
    areas.forEach(function (a) { areasLayout[a.id] = a; });
    interacao.aoDados(dados);
    home.definirDados(dados);
  }

  // ---- Tamanho da tela ----------------------------------------------------
  // Chamado no início e a cada resize/giro do celular: canvas, câmera e bloom acompanham.
  function ajustarTamanho() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    camera.aspect = w / h;
    // Tela em pé (celular): abre o campo de visão vertical para o disco caber na largura.
    // 1.0 = a largura mostra o mesmo que o fov padrão mostraria; com as áreas espalhadas
    // pela galáxia, 0.7 cortava as áreas das bordas no celular.
    var fov = cfg.camera.fov;
    if (camera.aspect < 1) {
      var meio = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 1.0 / camera.aspect;
      fov = Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan(meio)));
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    // O pixel ratio muda com zoom do navegador ou ao arrastar a janela para outro monitor
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h); // repassa w*pixelRatio x h*pixelRatio para todos os passes
    // No celular o bloom roda em meia resolução: o brilho é borrado, a perda não aparece e o fps sobe
    if (w < cfg.larguraCelular) {
      bloom.setSize(Math.round(w * pixelRatio / 2), Math.round(h * pixelRatio / 2));
    }
  }
  window.addEventListener('resize', ajustarTamanho);
  window.addEventListener('orientationchange', ajustarTamanho);
  ajustarTamanho();

  // ---- Loop ---------------------------------------------------------------
  var relogio = new THREE.Clock();
  var t = 0;

  function quadro() {
    requestAnimationFrame(quadro);
    var dt = Math.min(relogio.getDelta(), cfg.dtMax);
    t += dt;
    for (var i = 0; i < partes.length; i++) partes[i].atualizar(t, dt);
    interacao.atualizar(dt);
    controles.update();
    rotulos.atualizar(); // depois de mover a câmera, para o texto não ficar um quadro atrasado
    composer.render(dt);
  }
  quadro();

  // Exposto para depuração no console e para as próximas fases (notas, painel)
  // A sincronia chama aplicarDados já na largada e depois só quando o vault muda
  var sincronia = SB.iniciarSincronia(aplicarDados);

  SB.app = {
    cena: cena, camera: camera, renderer: renderer, controles: controles, composer: composer, bloom: bloom,
    estrelas: estrelas, galaxia: galaxia, rotulos: rotulos, interacao: interacao, sincronia: sincronia, home: home
  };
})();
