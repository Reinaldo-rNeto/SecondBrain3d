/*
  Second Brain 3D: montagem da cena e loop de animação.

  O que faz: cria o renderer, a câmera, os controles orbitais e o bloom; monta o fundo, o globo, a poeira,
  as notas e os pulsos; liga os nomes, a interação, os ajustes, a Home e a sincronia com o vault,
  e atualiza tudo a cada quadro. Também cuida do passeio automático e da pausa usada pelo Ultron.

  Como usar: último script do index.html. Para depurar no console do navegador,
  tudo o que este arquivo cria fica em window.SB.app (cena, camera, renderer, controles, bloom,
  estrelas, rotulos, interacao, sincronia). Para ver mudanças do vault ao vivo: python gerar.py --observar.

  Perguntas rápidas:
  - Por que a câmera para de girar quando arrasto? O evento 'start' dos controles desliga a
    rotação automática; ela volta SB.config.retomadaMs depois do 'end' (soltar o mouse ou o dedo).
  - Por que o dt é limitado? Com a aba em segundo plano o navegador para o loop; ao voltar, o
    primeiro dt seria de vários segundos e os cometas dariam um salto.
  - O que é o passeio? Sem ninguém mexer (ajuste "Quando parado", ou tecla T), a câmera visita as notas
    mais ligadas, uma por vez. Qualquer clique, tecla ou movimento do mouse encerra.
  - Como o Ultron abre isto tão rápido? A página já fica carregada e pausada; ver js/embutido.js.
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
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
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
  camera.lookAt(cfg.camera.alvo[0], cfg.camera.alvo[1], cfg.camera.alvo[2]);

  // ---- Controles orbitais -------------------------------------------------
  var controles = new THREE.OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;     // movimento com inércia
  controles.dampingFactor = 0.05;
  controles.enablePan = false;        // o centro é sempre o globo
  controles.target.fromArray(cfg.camera.alvo);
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
    timerRetomada = setTimeout(function () { if (!interacao.ocupado()) controles.autoRotate = true; }, cfg.retomadaMs);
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
  var nucleo = SB.criarNucleo(cena);
  var pulsos = SB.criarPulsos(cena, estrelas);
  var home, ajustes, areasLayout = {}, dadosTodos = null;

  var rotulos = SB.criarRotulos({
    contenedor: document.getElementById('rotulos'), camera: camera, estrelas: estrelas,
    aoArea: function (id) { interacao.abrirCategoria(id); },
    aoGlobo: abrirHome
  });
  var interacao = SB.criarInteracao({
    canvas: renderer.domElement, camera: camera, controles: controles, estrelas: estrelas,
    nucleo: nucleo, rotulos: rotulos, aoGlobo: abrirHome,
    aoMudar: function () { if (home) home.fechar(); }
  });
  // Home: cartões e gráficos; clique numa área voa até ela, numa nota abre o painel dela
  home = SB.criarHome({
    aoArea: function (id) { if (areasLayout[id]) interacao.irParaArea(areasLayout[id].centro, areasLayout[id].raio); },
    aoNota: function (id) { interacao.selecionar(id); }
  });
  function abrirHome() { interacao.fechar(); home.abrir(); }

  ajustes = SB.criarAjustes({
    embutido: SB.embutido,
    aoAplicar: aplicarAjustes,
    aoEscolher: function (id) { interacao.selecionar(id); },
    passeio: function () { passeio.ligado ? pararPasseio() : comecarPasseio(); }
  });

  var partes = [SB.criarFundo(cena, camera, renderer), nucleo, SB.criarGalaxia(cena), pulsos, estrelas];

  // Desenha só as notas das áreas ligadas nos ajustes
  function desenharNotas() {
    var fora = ajustes.valores().fora, d = dadosTodos;
    if (!d) return;
    if (fora.length) {
      var tem = {};
      var notas = d.notas.filter(function (n) { return fora.indexOf(n.area) < 0 && (tem[n.id] = true); });
      d = Object.assign({}, d, { notas: notas, links: d.links.filter(function (l) { return tem[l[0]] && tem[l[1]]; }) });
    }
    estrelas.aplicarDados(d);
    pulsos.definirLinks(d.links);
    var areas = SB.calcularLayout(d).areas;
    areasLayout = {};
    areas.forEach(function (a) { areasLayout[a.id] = a; });
    rotulos.definirDados(d, areas);
    interacao.aoDados(d);
  }

  // Aplica um data.js novo: cena, nomes, Home e ajustes acompanham o vault
  function aplicarDados(dados) {
    dadosTodos = dados;
    ajustes.definirDados(dados);
    home.definirDados(dados);
    desenharNotas();
  }

  var foraAntes = '', qualAntes = '';
  function aplicarAjustes(v) {
    rotulos.mostrarAreas(v.areas);
    rotulos.mostrarPerto(v.perto);
    estrelas.mostrarLinhas(v.linhas);
    if (v.qualidade !== qualAntes) { qualAntes = v.qualidade; ajustarTamanho(); }
    var f = v.fora.join('|');
    if (f !== foraAntes) { foraAntes = f; desenharNotas(); }
  }

  // ---- Passeio ------------------------------------------------------------
  var passeio = { ligado: false, i: 0, t: 0, parado: 0 };
  function comecarPasseio() { passeio.ligado = true; passeio.i = 0; passeio.t = cfg.passeio.porNotaS; interacao.esquecerMouse(); }
  function pararPasseio() { if (passeio.ligado) { passeio.ligado = false; interacao.fechar(); } }
  function andarPasseio(dt) {
    passeio.parado += dt;
    var min = ajustes.valores().passeio;
    if (!passeio.ligado) { if (min && passeio.parado > min * 60 && !interacao.temSelecao()) comecarPasseio(); return; }
    passeio.t += dt;
    if (passeio.t < cfg.passeio.porNotaS || !dadosTodos) return;
    passeio.t = 0;
    var fora = ajustes.valores().fora;
    var top = dadosTodos.notas.filter(function (n) { return fora.indexOf(n.area) < 0; })
      .sort(function (a, b) { return (b.grau || 0) - (a.grau || 0); }).slice(0, cfg.passeio.notas);
    if (top.length) interacao.selecionar(top[passeio.i++ % top.length].id);
  }
  // Qualquer sinal de gente zera a espera; clique ou tecla encerra o passeio (menos a própria tecla T)
  ['pointermove', 'pointerdown', 'wheel', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function (e) {
      passeio.parado = 0;
      if (passeio.ligado && ev !== 'pointermove' && !(e.key && e.key.toLowerCase() === 't') && !(e.target.closest && e.target.closest('#ajustes'))) pararPasseio();
    }, { capture: true, passive: true });
  });

  // ---- Tamanho da tela ----------------------------------------------------
  // Chamado no início e a cada resize/giro do celular: canvas, câmera e bloom acompanham.
  function ajustarTamanho() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    camera.aspect = w / h;
    // Tela em pé (celular): abre o campo de visão vertical para o disco caber na largura.
    // 1.0 = a largura mostra o mesmo que a altura mostraria: os anéis das notas cabem inteiros.
    var fov = cfg.camera.fov;
    if (camera.aspect < 1) {
      var meio = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 1.0 / camera.aspect;
      fov = Math.max(fov, THREE.MathUtils.radToDeg(2 * Math.atan(meio)));
    }
    camera.fov = fov;
    camera.updateProjectionMatrix();
    // O pixel ratio muda com zoom do navegador ou ao arrastar a janela para outro monitor
    // Qualidade (ajustes): equilibrada até 1.5x, alta até 2x, baixa 1x
    var teto = { alta: 2, baixa: 1 }[ajustes.valores().qualidade] || 1.5;
    pixelRatio = Math.min(window.devicePixelRatio || 1, teto);
    // Em tela pequena os pontos encolhem, senão os anéis viram uma massa
    SB.escalaPonto.value = pixelRatio * (w < cfg.larguraCelular ? 0.62 : Math.min(1.3, Math.max(0.85, h / 800)));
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
  var t = 0, quadros = 0, pausado = false, pedido = 0, avisos = [];

  function quadro() {
    pedido = pausado ? 0 : requestAnimationFrame(quadro);
    var dt = Math.min(relogio.getDelta(), cfg.dtMax);
    t += dt;
    quadros++;
    andarPasseio(dt);
    interacao.atualizar(dt);
    controles.update();
    for (var i = 0; i < partes.length; i++) partes[i].atualizar(t, dt);
    rotulos.atualizar(); // depois de mover a câmera, para o texto não ficar um quadro atrasado
    ajustes.esconder(interacao.painelAberto());
    composer.render(dt);
    if (avisos.length) avisos.splice(0).forEach(function (f) { f(); });
  }

  // Pausar para tudo: cena e leitura do disco. Retomar avisa depois do primeiro quadro desenhado.
  function pausar() {
    pausado = true;
    cancelAnimationFrame(pedido);
    pedido = 0;
    interacao.esquecerMouse();
    sincronia.pausar();
  }
  function retomar(aoDesenhar) {
    if (aoDesenhar) avisos.push(aoDesenhar);
    if (!pausado) return;
    pausado = false;
    passeio.parado = 0;
    relogio.getDelta(); // joga fora o tempo que ficou parado
    sincronia.retomar();
    quadro();
  }
  function aquecer(pronto) {
    var ate = quadros + 12;
    (function ver() { if (quadros >= ate) pronto(); else requestAnimationFrame(ver); })();
  }
  // Pedido do Ultron ("procura X no segundo cérebro"): vai na nota que melhor combina
  function procurar(texto) {
    var nomes = {};
    if (!dadosTodos) return false;
    dadosTodos.areas.forEach(function (a) { nomes[a.id] = a.nome; });
    var n = SB.busca.filtrarNotas(dadosTodos.notas, texto, nomes)[0];
    return !!(texto.trim() && n && interacao.selecionar(n.id));
  }

  // A sincronia chama aplicarDados já na largada e depois só quando o vault muda
  var sincronia = SB.iniciarSincronia(aplicarDados);
  aplicarAjustes(ajustes.valores());
  quadro();

  // Exposto para depuração no console
  SB.app = {
    cena: cena, camera: camera, renderer: renderer, controles: controles, composer: composer, bloom: bloom,
    estrelas: estrelas, rotulos: rotulos, interacao: interacao, sincronia: sincronia, home: home, ajustes: ajustes,
    pausar: pausar, retomar: retomar, aquecer: aquecer, procurar: procurar, quadros: function () { return quadros; }
  };
  if (SB.embutido) SB.ligarEmbutido(SB.app);
})();
