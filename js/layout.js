/*
  Second Brain 3D: layout das notas em anéis (window.SB.calcularLayout e window.SB.hash32).

  O que faz: dado o conteúdo de data.js, devolve a posição 3D de cada nota e a posição de cada área
  no anel. Função pura: sem WebGL, sem Math.random, mesma entrada gera mesma saída.

  Como usar:
    const L = SB.calcularLayout(VAULT_DATA);
    // { notas: { id: [x,y,z] }, areas: [{ id, nome, cor, n, centro, raio }] }
  Testar (na pasta do projeto):
    node tests/test_layout.js

  Perguntas rápidas:
  - Quem fica onde? Hub (ou nota com muitas ligações) fica perto do globo; Pesquisa tem um anel só dela; as outras áreas dividem o anel
    do meio em setores; área que não está na config vai para a órbita de fora.
  - Por que a estrela não pula quando o vault muda? Ângulo, raio e altura vêm só do id da nota e do setor
    fixo da área. Quantidade de notas não entra na conta.
  - Para que serve "centro"? É um ponto EM CIMA do anel, no meio do setor: o nome da área aparece ali e a
    câmera voa até ali. "raio" é o tamanho do setor, usado para saber de que distância olhar.
*/

window.SB = window.SB || {};

// Hash FNV-1a de 32 bits: texto -> inteiro sem sinal estável entre execuções e máquinas
SB.hash32 = function (texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Embaralhada final: sem ela, ids parecidos ("nota 1", "nota 2") cairiam em ângulos vizinhos
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
};

// Número em [0, 1) derivado do texto e de um sufixo (permite vários valores independentes por nota)
SB._unidade = function (texto, sufixo) {
  return SB.hash32(texto + '|' + sufixo) / 4294967296;
};

SB.calcularLayout = function (dados) {
  const cfg = SB.config.layout;
  const notas = (dados && dados.notas) || [];
  const areasDados = (dados && dados.areas) || [];
  const rad = Math.PI / 180;

  // Junta áreas declaradas e áreas que só aparecem nas notas; conta notas por área
  const info = {};
  areasDados.forEach((a) => { info[a.id] = { id: a.id, nome: a.nome || a.id, cor: a.cor || '#ffffff', n: 0 }; });
  notas.forEach((nt) => {
    if (!info[nt.area]) info[nt.area] = { id: nt.area, nome: nt.area, cor: '#ffffff', n: 0 };
    info[nt.area].n++;
  });

  // Órbita de cada área: raio, ângulo inicial e largura (em radianos)
  const orbita = (id) => {
    if (id === cfg.anelPesquisa.id) return { R: cfg.anelPesquisa.raio, ini: 0, larg: 2 * Math.PI };
    const s = Object.prototype.hasOwnProperty.call(cfg.setores, id) ? cfg.setores[id] : null;
    if (s) return { R: cfg.anelAreas, ini: s[0] * rad, larg: s[1] * rad };
    return { R: cfg.extra.raio, ini: 2 * Math.PI * SB._unidade(id, 'ang'), larg: cfg.extra.largura * rad };
  };

  const areas = Object.keys(info).map((id) => {
    const a = info[id], o = orbita(id);
    // Anel inteiro não tem "meio": o nome da Pesquisa fica num ponto fixo, na frente
    const ang = o.larg > 6 ? Math.PI * 0.5 : o.ini + o.larg / 2;
    a.orbita = o;
    a.centro = [Math.cos(ang) * o.R, 0, Math.sin(ang) * o.R];
    a.raio = Math.max(18, Math.min(60, o.R * o.larg * 0.3));
    return a;
  });

  // Desvio com mais notas perto do meio do anel (média de dois sorteios), de -1 a 1
  const desvio = (id, s) => SB._unidade(id, s + '1') + SB._unidade(id, s + '2') - 1;

  const pos = {};
  notas.forEach((nt) => {
    let ang, r;
    if (nt.hub || (nt.grau || 0) >= cfg.hubs.grauMin) {
      ang = 2 * Math.PI * SB._unidade(nt.id, 'a');
      r = cfg.hubs.raioMin + (cfg.hubs.raioMax - cfg.hubs.raioMin) * Math.sqrt(SB._unidade(nt.id, 'r'));
    } else {
      const o = info[nt.area].orbita;
      ang = o.ini + o.larg * SB._unidade(nt.id, 'a');
      r = o.R + desvio(nt.id, 'r') * cfg.espessura;
    }
    pos[nt.id] = [Math.cos(ang) * r, desvio(nt.id, 'y') * cfg.altura, Math.sin(ang) * r];
  });

  return { notas: pos, areas: areas };
};
