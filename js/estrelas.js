/*
  Second Brain 3D: notas como estrelas e ligações entre elas.

  O que faz: SB.criarEstrelas(cena) cria um THREE.Points (todas as notas, 1 draw call) e um
  THREE.LineSegments (todas as ligações, 1 draw call). Devolve
    { atualizar(t, dt), aplicarDados(dados), contagem(), projetar(camera, w, h), destacar(id | null), posicaoDe(id) }
  - aplicarDados(dados): recebe o conteúdo de data.js, calcula as posições (SB.calcularLayout) e
    reconcilia com o que já está na cena: nota nova entra com fade, nota removida some com fade,
    nota existente só muda tamanho, cor e (suavemente) posição.
  - atualizar(t, dt): anima fade e movimento; chamado a cada quadro pelo app.js.
  - contagem(): { estrelas, linhas } presentes (para conferir contra o data.js; ver docs/verificacao-fase3.md).
  - projetar: estrelas visíveis em pixels de tela, para escolher a estrela sob o ponteiro.
  - destacar(id): aumenta a estrela e as vizinhas e faz as ligações dela explodirem em linhas claras,
    crescendo da nota até cada vizinha; null limpa.
  - mostrarLinhas(sim): liga ou desliga as ligações de fundo.
  - posicaoDe(id): [x, y, z] da estrela, ou null.

  Como usar: carregar depois de config.js e layout.js e antes de app.js.
    var estrelas = SB.criarEstrelas(cena);
    estrelas.aplicarDados(window.VAULT_DATA);

  Perguntas rápidas:
  - Por que um Points e um LineSegments só? Mais de 300 notas e centenas de ligações em poucos
    draw calls mantêm o celular fluido.
  - Como uma nota some sem deixar buraco? Ela mantém o slot com alvo 0 até o alfa chegar a 0;
    só então o slot volta para a lista de livres e pode ser reaproveitado.
  - Por que as notas não têm a cor da área? Visual de referência: branco e lavanda, e dourado só nas
    mais ligadas do vault (estrelas3d.douradas em config.js).
  - E se o vault ficar vazio? aplicarDados aceita dados sem notas: todas as estrelas apagam.
  - Por que o buffer cresce em potência de 2? Evita realocar a cada nota nova.
*/

window.SB = window.SB || {};

SB.criarEstrelas = function (cena) {
  'use strict';

  var cfg = SB.config.estrelas3d;

  // ---- Estado por nota ----------------------------------------------------
  var slots = new Map();      // id -> { i, alfa, alvo, alvoPos: [x,y,z] }
  var livres = [];            // slots reaproveitáveis
  var usados = 0;             // maior slot em uso + 1 (vira drawRange)
  var capacidade = 0;
  var pos, cor, tam, alfa;    // Float32Array dos atributos de estrela
  var ligacoes = [];          // [{ a: slot, b: slot, cor: THREE.Color }]
  var capLinhas = 0;
  var linPos, linCor;         // Float32Array das ligações (2 vértices por ligação)
  var sujo = true;            // ligações precisam ser reconstruídas
  var animando = false;
  var selId = null;           // nota destacada (ou null)
  var vizinhosSel = {};       // ids ligados à nota destacada
  var destPos, destCor;       // buffers das ligações destacadas
  var explosao = 1;           // 0 a 1: quanto as linhas da nota destacada já cresceram
  var geoDest = new THREE.BufferGeometry();

  var geoPontos = new THREE.BufferGeometry();
  var geoLinhas = new THREE.BufferGeometry();

  // Aloca (ou cresce, copiando o conteúdo) os buffers das estrelas
  function garantirCapacidade(n) {
    if (n <= capacidade) return;
    var nova = Math.max(64, capacidade);
    while (nova < n) nova *= 2;
    function cresce(velho, comp) {
      var novo = new Float32Array(nova * comp);
      if (velho) novo.set(velho);
      return novo;
    }
    pos = cresce(pos, 3); cor = cresce(cor, 3); tam = cresce(tam, 1); alfa = cresce(alfa, 1);
    capacidade = nova;
    geoPontos.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geoPontos.setAttribute('cor', new THREE.BufferAttribute(cor, 3));
    geoPontos.setAttribute('tamanho', new THREE.BufferAttribute(tam, 1));
    geoPontos.setAttribute('alfa', new THREE.BufferAttribute(alfa, 1));
  }

  // Mesmo para as ligações (2 vértices por ligação)
  function garantirLinhas(n) {
    if (n <= capLinhas) return;
    var nova = Math.max(64, capLinhas);
    while (nova < n) nova *= 2;
    linPos = new Float32Array(nova * 6);
    linCor = new Float32Array(nova * 6);
    capLinhas = nova;
    geoLinhas.setAttribute('position', new THREE.BufferAttribute(linPos, 3));
    geoLinhas.setAttribute('color', new THREE.BufferAttribute(linCor, 3));
    destPos = new Float32Array(nova * 6);
    destCor = new Float32Array(nova * 6);
    geoDest.setAttribute('position', new THREE.BufferAttribute(destPos, 3));
    geoDest.setAttribute('color', new THREE.BufferAttribute(destCor, 3));
  }

  // ---- Objetos da cena ----------------------------------------------------
  var matPontos = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: SB.escalaPonto, uEscala: { value: 330 }, uT: { value: 0 } },
    vertexShader: [
      'attribute vec3 cor;',
      'attribute float tamanho;',
      'attribute float alfa;',
      'uniform float uPixelRatio;',
      'uniform float uEscala;',
      'uniform float uT;',
      'varying vec3 vCor;',
      'varying float vAlfa;',
      'varying float vTam;',
      'void main() {',
      '  vCor = cor;',
      '  vTam = tamanho;',
      '  // cintilar leve, cada nota no seu ritmo (a posição serve de sorteio)',
      '  vAlfa = alfa * (0.86 + 0.14 * sin(uT * 1.3 + position.x * 1.7 + position.z * 2.3));',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  // tamanho em px na distância de referência; perto cresce, longe encolhe (com teto)',
      '  float atenua = clamp(uEscala / max(-mv.z, 1.0), 0.6, 2.4);',
      '  gl_PointSize = tamanho * atenua * uPixelRatio * step(0.001, alfa);',
      '  gl_Position = projectionMatrix * mv;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying vec3 vCor;',
      'varying float vAlfa;',
      'varying float vTam;',
      'void main() {',
      '  // miolo pequeno e nítido com um halo fraco em volta',
      '  float d = length(gl_PointCoord - 0.5) * 2.0;',
      '  float miolo = smoothstep(0.42, 0.24, d);',
      '  float halo = pow(max(0.0, 1.0 - d), 2.6) * 0.5;',
      '  vec3 c = mix(vCor, vec3(1.0), smoothstep(0.26, 0.0, d) * (vCor.b < 0.4 ? 0.12 : 0.4));',
      '  gl_FragColor = vec4((c * miolo + vCor * halo) * vAlfa, 1.0);',
      '}'
    ].join('\n'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true
  });
  var pontos = new THREE.Points(geoPontos, matPontos);
  pontos.frustumCulled = false; // o buffer muda de tamanho; a esfera de corte ficaria desatualizada
  cena.add(pontos);

  var matLinhas = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: cfg.opacidadeLinha,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  var linhas = new THREE.LineSegments(geoLinhas, matLinhas);
  linhas.frustumCulled = false;
  cena.add(linhas);

  // Ligações da nota destacada: mesma geometria de pontas, mais opacas, desenhadas por cima
  var matDest = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: SB.config.interacao.opacidadeDestaque,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  var linhasDest = new THREE.LineSegments(geoDest, matDest);
  linhasDest.frustumCulled = false;
  cena.add(linhasDest);

  garantirCapacidade(64);
  garantirLinhas(64);
  geoPontos.setDrawRange(0, 0);
  geoLinhas.setDrawRange(0, 0);
  geoDest.setDrawRange(0, 0);

  // ---- Auxiliares ---------------------------------------------------------
  var corTmp = new THREE.Color();
  var corPerto = new THREE.Color(SB.config.interacao.corLinhaPerto), corLonge = new THREE.Color(SB.config.interacao.corLinhaLonge);

  // Tamanho em px base: cresce com o grau (ligações), com teto; hub é maior
  function tamanhoDe(nota) {
    var t = Math.min(cfg.tamanhoMax, cfg.tamanhoMin + (nota.grau || 0) * cfg.tamanhoPorGrau);
    return nota.hub ? t * cfg.tamanhoHub : t;
  }

  // Estrela destacada cresce mais; as vizinhas crescem um pouco
  function multDe(id) {
    var ic = SB.config.interacao;
    return id === selId ? ic.multSelecionada : (vizinhosSel[id] ? ic.multVizinha : 1);
  }

  function escreverCor(slot, hex) {
    corTmp.set(hex);
    cor[slot * 3] = corTmp.r; cor[slot * 3 + 1] = corTmp.g; cor[slot * 3 + 2] = corTmp.b;
  }

  // Pega um slot livre ou abre um novo no fim do buffer
  function novoSlot() {
    if (livres.length) return livres.pop();
    garantirCapacidade(usados + 1);
    return usados++;
  }

  // Reconstrói a lista de ligações: só entre ids presentes, com a cor da área de uma ponta
  function reconstruirLigacoes(dados, corPorId) {
    ligacoes = [];
    var lista = (dados && dados.links) || [];
    for (var k = 0; k < lista.length; k++) {
      var a = slots.get(lista[k][0]), b = slots.get(lista[k][1]);
      if (!a || !b) continue;
      ligacoes.push({ a: a, b: b, ia: lista[k][0], ib: lista[k][1], cor: corPorId[lista[k][0]] || '#ffffff' });
    }
    garantirLinhas(ligacoes.length);
    geoLinhas.setDrawRange(0, ligacoes.length * 2);
    sujo = true;
  }

  // Reescreve posições e cores das ligações (cor escurece quando uma ponta está apagada)
  function escreverLigacoes() {
    var d = 0;
    for (var k = 0; k < ligacoes.length; k++) {
      var l = ligacoes[k];
      var f = Math.min(alfa[l.a.i], alfa[l.b.i]);
      corTmp.set(l.cor);
      for (var v = 0; v < 2; v++) {
        var s = (v === 0 ? l.a : l.b).i, o = (k * 2 + v) * 3;
        linPos[o] = pos[s * 3]; linPos[o + 1] = pos[s * 3 + 1]; linPos[o + 2] = pos[s * 3 + 2];
        linCor[o] = corTmp.r * f; linCor[o + 1] = corTmp.g * f; linCor[o + 2] = corTmp.b * f;
      }
      if (selId !== null && (l.ia === selId || l.ib === selId)) {
        // Sai sempre da nota destacada e vai até a vizinha, parando em "explosao" (0 a 1) do caminho
        var de = (l.ia === selId ? 0 : 3), ate = 3 - de, u = 1 - Math.pow(1 - explosao, 3);
        for (var q = 0; q < 3; q++) {
          var p0 = linPos[k * 6 + de + q], p1 = linPos[k * 6 + ate + q];
          destPos[d * 6 + q] = p0;
          destPos[d * 6 + 3 + q] = p0 + (p1 - p0) * u;
        }
        destCor[d * 6] = corPerto.r * f; destCor[d * 6 + 1] = corPerto.g * f; destCor[d * 6 + 2] = corPerto.b * f;
        destCor[d * 6 + 3] = corLonge.r * f; destCor[d * 6 + 4] = corLonge.g * f; destCor[d * 6 + 5] = corLonge.b * f;
        d++;
      }
    }
    geoDest.setDrawRange(0, d * 2);
    geoDest.attributes.position.needsUpdate = true;
    geoDest.attributes.color.needsUpdate = true;
    geoLinhas.attributes.position.needsUpdate = true;
    geoLinhas.attributes.color.needsUpdate = true;
  }

  var ultimoDados = null, corPorId = {};

  // ---- API ----------------------------------------------------------------
  function aplicarDados(dados) {
    ultimoDados = dados || { areas: [], notas: [], links: [] };
    var notas = ultimoDados.notas || [];
    var layout = SB.calcularLayout(ultimoDados);

    var presentes = {};
    corPorId = {};
    // As N notas mais ligadas do vault ficam douradas
    var douradas = {};
    notas.slice().sort(function (a, b) { return (b.grau || 0) - (a.grau || 0); }).slice(0, cfg.douradas)
      .forEach(function (n) { if (n.grau > 0) douradas[n.id] = true; });
    notas.forEach(function (nota) {
      presentes[nota.id] = true;
      var p = layout.notas[nota.id];
      var hex = douradas[nota.id] ? cfg.corDourada : cfg.cores[SB.hash32(nota.id) % cfg.cores.length];
      corPorId[nota.id] = '#d8ceff';
      var s = slots.get(nota.id);
      if (!s) {
        // nota nova: nasce já na posição final, com alfa 0 e fade-in
        s = { i: novoSlot(), alfa: 0, alvo: 1, alvoPos: p };
        slots.set(nota.id, s);
        pos[s.i * 3] = p[0]; pos[s.i * 3 + 1] = p[1]; pos[s.i * 3 + 2] = p[2];
        alfa[s.i] = 0;
      }
      s.alvo = 1;
      s.alvoPos = p;
      s.base = tamanhoDe(nota); tam[s.i] = s.base * multDe(nota.id);
      escreverCor(s.i, hex);
    });
    // notas que sumiram: alvo 0 (o slot só é liberado quando o fade termina)
    slots.forEach(function (s, id) { if (!presentes[id]) s.alvo = 0; });

    geoPontos.setDrawRange(0, usados);
    ['cor', 'tamanho', 'position', 'alfa'].forEach(function (n) { geoPontos.attributes[n].needsUpdate = true; });
    reconstruirLigacoes(ultimoDados, corPorId);
    animando = true;
  }

  function atualizar(t, dt) {
    matPontos.uniforms.uT.value = t;
    if (explosao < 1) { explosao = Math.min(1, explosao + dt / SB.config.interacao.explosaoS); sujo = true; animando = true; }
    if (!animando) return;
    var passoFade = dt / (cfg.fadeMs / 1000);
    var suave = 1 - Math.exp(-dt * 4); // aproximação exponencial da posição
    var mexeu = false, liberou = false;

    slots.forEach(function (s, id) {
      var i = s.i;
      // fade em direção ao alvo
      if (s.alfa !== s.alvo) {
        s.alfa = s.alvo > s.alfa ? Math.min(s.alvo, s.alfa + passoFade) : Math.max(s.alvo, s.alfa - passoFade);
        alfa[i] = s.alfa;
        mexeu = true;
      }
      // posição suave até o destino
      for (var c = 0; c < 3; c++) {
        var d = s.alvoPos[c] - pos[i * 3 + c];
        if (Math.abs(d) > 0.001) { pos[i * 3 + c] += d * suave; mexeu = true; }
        else pos[i * 3 + c] = s.alvoPos[c];
      }
      // terminou de apagar: libera o slot
      if (s.alvo === 0 && s.alfa === 0) {
        tam[i] = 0;
        livres.push(i);
        slots.delete(id);
        liberou = true;
      }
    });

    if (liberou) reconstruirLigacoes(ultimoDados, corPorId);
    if (mexeu || liberou || sujo) {
      geoPontos.attributes.position.needsUpdate = true;
      geoPontos.attributes.alfa.needsUpdate = true;
      geoPontos.attributes.tamanho.needsUpdate = true;
      escreverLigacoes();
      sujo = false;
    }
    animando = mexeu || liberou;
  }

  function contagem() {
    var n = 0;
    slots.forEach(function (s) { if (s.alvo === 1) n++; });
    var l = 0;
    ligacoes.forEach(function (k) {
      if (k.a.alvo === 1 && k.b.alvo === 1) l++;
    });
    return { estrelas: n, linhas: l };
  }

  // Estrelas visíveis em pixels de tela: [{ id, x, y }]
  var vProj = new THREE.Vector3();
  function projetar(camera, w, h) {
    var saida = [];
    slots.forEach(function (s, id) {
      if (s.alvo !== 1 || s.alfa < 0.5) return;
      vProj.set(pos[s.i * 3], pos[s.i * 3 + 1], pos[s.i * 3 + 2]).project(camera);
      if (vProj.z > 1 || vProj.z < -1) return; // atrás da câmera
      saida.push({ id: id, x: (vProj.x + 1) / 2 * w, y: (1 - vProj.y) / 2 * h });
    });
    return saida;
  }

  // Destaca uma nota (ou limpa com null): tamanhos e ligações acesas
  function destacar(id) {
    if (id !== null && id !== selId) explosao = 0; // nota nova: as linhas crescem de novo
    selId = id;
    vizinhosSel = {};
    if (id !== null) SB.busca.vizinhos((ultimoDados && ultimoDados.links) || [], id).forEach(function (v) { vizinhosSel[v] = true; });
    slots.forEach(function (s, nid) { if (s.alvo === 1) tam[s.i] = (s.base || 0) * multDe(nid); });
    sujo = true;
    animando = true;
  }

  function posicaoDe(id) {
    var s = slots.get(id);
    return s && s.alvo === 1 ? [pos[s.i * 3], pos[s.i * 3 + 1], pos[s.i * 3 + 2]] : null;
  }

  return { atualizar: atualizar, aplicarDados: aplicarDados, contagem: contagem, projetar: projetar, destacar: destacar, posicaoDe: posicaoDe,
    mostrarLinhas: function (sim) { linhas.visible = !!sim; } };
};
