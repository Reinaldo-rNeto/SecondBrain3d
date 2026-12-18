/*
  Second Brain 3D: layout das notas (window.SB.calcularLayout e window.SB.hash32).

  O que faz: dado o conteúdo de data.js, devolve a posição 3D de cada nota e o centro e o
  raio de cada área. Função pura: sem WebGL, sem Math.random, mesma entrada gera mesma saída.

  Como usar:
    const L = SB.calcularLayout(SB_DATA);   // { notas: { id: [x,y,z] }, areas: [{ id, nome, cor, n, centro, raio }] }
  Testar (na pasta do projeto):
    node tests/test_layout.js

  Perguntas rápidas:
  - Por que a estrela não pula quando o vault muda? A direção da nota a partir do centro da área
    vem só do hash do id; o que muda com a quantidade de notas é o raio, que escala a distância.
  - Por que área nova não move as outras? As áreas de config.layout.ordemAreas têm ângulo fixo
    no anel; as demais vão para uma órbita externa, com ângulo vindo do hash do id.
  - Por que o raio usa raiz quadrada? Pesquisa (193 notas) fica maior que Projetos (34) sem ser 6x maior.
  - Por que não há passo de atração entre vizinhos (previsto no plano)? Ele deslocaria a estrela
    quando uma vizinha entra ou sai, quebrando a estabilidade; fica fora de propósito.
*/

window.SB = window.SB || {};

// Hash FNV-1a de 32 bits: texto -> inteiro sem sinal estável entre execuções e máquinas
SB.hash32 = function (texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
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

  // Junta áreas declaradas e áreas que só aparecem nas notas; conta notas por área
  const info = {};
  // Cor da área: paleta neon da config (se a área estiver nela) ou a cor que veio do data.js
  const corDe = (id, corDados) => (cfg.paleta === 'neon' && cfg.coresNeon && cfg.coresNeon[id]) || corDados;
  areasDados.forEach((a) => { info[a.id] = { id: a.id, nome: a.nome || a.id, cor: corDe(a.id, a.cor || '#ffffff'), n: 0 }; });
  notas.forEach((nt) => {
    const id = nt.area;
    if (!info[id]) info[id] = { id: id, nome: id, cor: corDe(id, '#ffffff'), n: 0 };
    info[id].n++;
  });

  // Ordem: as fixas da config primeiro (na ordem dela), as extras depois por id
  const fixas = cfg.ordemAreas.filter((id) => info[id]);
  const extras = Object.keys(info).filter((id) => cfg.ordemAreas.indexOf(id) < 0).sort();
  const inc = cfg.inclinacao;

  // Ponto do anel inclinado em torno do eixo X, para um ângulo e um raio de órbita
  const noAnel = (ang, R) => {
    const x = Math.cos(ang) * R, z = Math.sin(ang) * R;
    return [x, -z * Math.sin(inc), z * Math.cos(inc)];
  };

  const areas = [];
  const porId = {};
  const registrar = (id, ang, R) => {
    const a = info[id];
    a.centro = noAnel(ang, R);
    // Altura própria do aglomerado (só depende do id, então não muda quando entram outras áreas)
    a.centro[1] += (2 * SB._unidade(id, 'alt') - 1) * (cfg.alturaMax || 0);
    a.raio = cfg.raioBase + cfg.raioPorRaiz * Math.sqrt(a.n);
    areas.push(a);
    porId[id] = a;
  };
  fixas.forEach((id) => {
    registrar(id, (2 * Math.PI * cfg.ordemAreas.indexOf(id)) / cfg.ordemAreas.length, cfg.raioAnel);
  });
  extras.forEach((id) => {
    registrar(id, 2 * Math.PI * SB._unidade(id, 'ang'), cfg.raioAnel * cfg.orbitaExtra);
  });

  // Posição de cada nota: direção esférica uniforme e distância pelo hash do id
  const pos = {};
  notas.forEach((nt) => {
    const a = porId[nt.area];
    const u1 = SB._unidade(nt.id, 'a'), u2 = SB._unidade(nt.id, 'b'), u3 = SB._unidade(nt.id, 'c');
    const cosT = 2 * u1 - 1, senT = Math.sqrt(1 - cosT * cosT), fi = 2 * Math.PI * u2;
    const dist = a.raio * (nt.hub ? 0.4 : 1) * Math.cbrt(u3);
    pos[nt.id] = [
      a.centro[0] + dist * senT * Math.cos(fi),
      a.centro[1] + dist * cosT,
      a.centro[2] + dist * senT * Math.sin(fi)
    ];
  });

  return { notas: pos, areas: areas };
};
