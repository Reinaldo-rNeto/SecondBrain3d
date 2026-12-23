/*
  Second Brain 3D: configuração da cena (window.SB.config) e ruído GLSL compartilhado (window.SB.glslRuido).

  O que faz: junta num lugar só as cores, tamanhos e velocidades que os outros scripts usam,
  para ajustar o visual sem caçar número no meio do código.

  Como usar: carregar antes de todos os outros scripts de js/. Para testar um valor,
  mude aqui e recarregue a página (F5).

  Perguntas rápidas:
  - Qual é o desenho da galáxia? Do centro para fora: globo de arame, notas principais (hubs), faixa de
    poeira dourada, anel das áreas, anel da Pesquisa, faixa de poeira mais rala e a órbita das áreas novas.
  - Por que as notas são todas claras, sem cor por área? É o visual de referência: branco e lavanda, com
    dourado só nas mais ligadas. A cor da área continua no painel, na lista e na Home.
  - Mudei um raio e as notas ficaram em cima da poeira. E agora? Os raios de "layout" e de "poeira" são
    pensados juntos: mexeu em um, confira o outro.
*/

window.SB = window.SB || {};

SB.config = {
  corFundo: 0x030306,

  // Câmera: posição inicial (inclinada, vendo os anéis como elipses), ponto para onde olha e zoom
  camera: { fov: 45, posicao: [0, 150, 292], alvo: [0, 8, 0], distMin: 30, distMax: 560 },

  // Rotação automática da câmera e tempo parado até ela voltar (ms)
  rotacao: 0.3,
  retomadaMs: 4000,

  // Bloom (brilho em volta do que é claro). Limiar alto: só as estrelas brilham, a nuvem não.
  bloom: { forca: 0.28, raio: 0.3, limiar: 0.75 },

  // Abaixo desta largura (px) a página é tratada como celular: bloom em meia resolução
  larguraCelular: 768,

  // Maior passo de tempo por quadro (s): evita salto na animação ao voltar de outra aba
  dtMax: 0.1,

  // Globo de arame no centro (js/nucleo.js)
  globo: { raio: 11, meridianos: 9, paralelos: 8, cor: '#d9d3bd', opacidade: 0.26, giro: 0.12 },

  // Fundo: estrelas distantes e nuvem violeta (js/fundo.js)
  ceu: { quantidade: 900, raioMin: 500, raioMax: 1100 },
  nuvem: { intensidade: 1, velocidade: 0.0011 },

  /*
    Onde fica cada nota (js/layout.js). Ângulos em graus.
    - hubs: notas com a tag hub, ou com grauMin ligações ou mais, espalhadas entre raioMin e raioMax,
      em volta do globo.
    - setores: áreas que dividem o anel do meio; cada uma tem começo e largura FIXOS, por isso
      uma área crescer não empurra as outras.
    - anelPesquisa: a área com mais notas ganha um anel só dela.
    - extra: áreas novas, que não estão na lista, vão para a órbita de fora.
    - espessura/altura: quanto a nota pode fugir do raio e do plano do anel.
  */
  layout: {
    hubs: { raioMin: 32, raioMax: 66, grauMin: 40 },
    anelAreas: 112,
    setores: {
      projetos: [0, 92], dados: [96, 62], sistemas: [162, 62], seguranca: [228, 32], pessoal: [264, 24],
      arquivo: [292, 18], diario: [313, 9], inbox: [324, 9], Clippings: [335, 9], outros: [346, 12]
    },
    anelPesquisa: { id: 'pesquisa', raio: 133 },
    extra: { raio: 186, largura: 16 },
    espessura: 9,
    altura: 4
  },

  // Poeira (js/galaxia.js): faixas de grãos. forma: concentração no meio da faixa (maior = mais fina)
  poeira: [
    { graos: 5200, raioMin: 74, raioMax: 99, forma: 2.2, cores: ['#e6c27a', '#bf9f62', '#ffeabf', '#9c8354'], tam: 1.7, brilho: 0.8, altura: 3.2, giro: 0.006 },
    { graos: 3600, raioMin: 146, raioMax: 176, forma: 1.8, cores: ['#d6bd86', '#ad9668', '#f2e4c4', '#8f86a8'], tam: 1.5, brilho: 0.62, altura: 4, giro: 0.0035 },
    { graos: 1500, raioMin: 178, raioMax: 270, forma: 1, cores: ['#b9b2d6', '#8d86ad', '#e9e4ff'], tam: 1.25, brilho: 0.4, altura: 12, giro: 0.002 }
  ],
  // Linhas finas de órbita na parte de dentro (raios) e a opacidade delas
  orbitas: { raios: [38, 50, 63], opacidade: 0.07 },
  // Pulso: de tempos em tempos um arco claro percorre uma ligação real entre duas notas
  pulso: { intervalo: 3.2, duracao: 2.6, pontos: 72 },

  // Aparência das notas e das ligações
  estrelas3d: {
    tamanhoMin: 7, tamanhoPorGrau: 0.16, tamanhoMax: 13, tamanhoHub: 1.1,
    cores: ['#f4f1ff', '#cdc4ff', '#b0a4ff', '#ded8ff'],
    douradas: 3, corDourada: '#ffa81f',        // as N notas mais ligadas ficam douradas
    fadeMs: 700, opacidadeLinha: 0.014
  },

  // Com que frequência a página relê data.js e quando avisa que o observador parou
  sincronia: { intervaloMs: 3000, atrasoAvisoMs: 15000 },

  // Interação. Raios de captura em px (mouse e toque), distância final do voo, duração (ms), limites de um
  // toque (px andados e ms), aumento da nota apontada/vizinha e tempo da explosão de linhas (s).
  interacao: {
    raioMouse: 16, raioToque: 28, distanciaVoo: 120, vooMs: 1200,
    toqueMaxPx: 6, toqueMaxMs: 400, multVizinha: 1.25, multSelecionada: 2.1,
    opacidadeDestaque: 0.36, corLinhaPerto: '#ffe68a', corLinhaLonge: '#fff2c4', explosaoS: 0.32,
    resumoMs: 350,                              // parado na nota por este tempo: mostra o resumo
    nomesRaio: 130, nomesMax: 7                 // nomes perto do mouse: alcance (px) e quantos
  },

  // Passeio: segundos em cada nota
  passeio: { porNotaS: 8, notas: 12 }
};

// Escala dos pontos em pixels, dividida por todos os desenhos de pontos. O app.js atualiza quando muda a tela ou a qualidade.
SB.escalaPonto = { value: 1 };

// Ruído de valor 3D com fbm (soma de oitavas). Usado uma vez, para desenhar a textura da nuvem.
SB.glslRuido = [
  'float sbHash(vec3 p) {',
  '  p = fract(p * 0.3183099 + 0.1);',
  '  p *= 17.0;',
  '  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));',
  '}',
  'float sbRuido(vec3 x) {',
  '  vec3 i = floor(x);',
  '  vec3 f = fract(x);',
  '  f = f * f * (3.0 - 2.0 * f);',
  '  return mix(mix(mix(sbHash(i + vec3(0,0,0)), sbHash(i + vec3(1,0,0)), f.x),',
  '                 mix(sbHash(i + vec3(0,1,0)), sbHash(i + vec3(1,1,0)), f.x), f.y),',
  '             mix(mix(sbHash(i + vec3(0,0,1)), sbHash(i + vec3(1,0,1)), f.x),',
  '                 mix(sbHash(i + vec3(0,1,1)), sbHash(i + vec3(1,1,1)), f.x), f.y), f.z);',
  '}',
  'float sbFbm(vec3 p) {',
  '  float soma = 0.0;',
  '  float amp = 0.5;',
  '  for (int i = 0; i < 6; i++) {',
  '    soma += amp * sbRuido(p);',
  '    p = p * 2.03 + vec3(1.7, 9.2, 4.1);',
  '    amp *= 0.5;',
  '  }',
  '  return soma;',
  '}'
].join('\n');
