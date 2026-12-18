/*
  Second Brain 3D: configuração da cena (window.SB.config) e ruído GLSL compartilhado (window.SB.glslRuido).

  O que faz: junta num lugar só as cores, tamanhos e velocidades que os outros scripts usam,
  para ajustar o visual sem caçar número no meio do código.

  Como usar: carregar antes de fundo.js, buracoNegro.js e app.js. Para testar um valor,
  mude aqui e recarregue a página (F5).

  Perguntas rápidas:
  - Por que o ruído GLSL está aqui? O disco, o anel de lente e a nebulosa usam o mesmo ruído;
    ficar num lugar só evita três cópias diferentes.
  - Por que as cores são quase todas cinza? Referência visual do vídeo (spec da fase 2):
    paleta monocromática, a única cor quente é o buraco negro.
*/

window.SB = window.SB || {};

SB.config = {
  // Cor de fundo da página e da cena
  corFundo: 0x02030a,

  // Câmera: posição inicial (y baixo = disco quase de perfil, como na referência) e limites de zoom
  camera: { fov: 50, posicao: [0, 110, 330], distMin: 20, distMax: 400 },

  // Rotação automática da câmera e tempo parado até ela voltar (ms)
  rotacao: 0.35,
  retomadaMs: 4000,

  // Bloom (UnrealBloomPass): força, raio e limiar de brilho
  bloom: { forca: 1.1, raio: 0.6, limiar: 0.15 },

  // Abaixo desta largura (px) a página é tratada como celular: bloom em meia resolução
  larguraCelular: 768,

  // Maior passo de tempo por quadro (s): evita salto na animação ao voltar de outra aba
  dtMax: 0.1,

  // Buraco negro
  raioHorizonte: 6,
  disco: { raioInterno: 8, raioExterno: 22, velocidade: 0.6, intensidade: 1.6 },
  lente: { raioInterno: 6.6, raioExterno: 9, intensidade: 1.1 },
  corDiscoQuente: [1.0, 0.72, 0.38],  // dourado (borda externa)
  corDiscoBranca: [1.0, 0.95, 0.86],  // branco quente (borda interna)

  // Fundo
  estrelas: { quantidade: 4000, raioMin: 400, raioMax: 900 },
  nebulosa: { raio: 1500, intensidade: 0.36 },
  cometas: { quantidade: 3, raioMin: 110, raioMax: 300, pontosCauda: 64 },

  // Fase 3: onde ficam os aglomerados de notas. Raio do aglomerado = raioBase + raioPorRaiz * sqrt(notas).
  // As áreas de ordemAreas têm ângulo fixo no anel (área nova não move as outras);
  // áreas fora da lista vão para uma órbita externa, com ângulo vindo do próprio id.
  layout: {
    raioAnel: 120, inclinacao: 0.35, raioBase: 6, raioPorRaiz: 4, orbitaExtra: 1.45,
    // Altura (eixo y) de cada aglomerado: sorteada pelo id da área, de -alturaMax a +alturaMax.
    // 0 devolve o anel plano da fase 3.
    alturaMax: 10,
    // 'neon' usa coresNeon (uma cor viva por área, como no vídeo de referência da galáxia);
    // 'cinza' volta a usar as cores do data.js (paleta antiga, quase monocromática).
    paleta: 'cinza',
    coresNeon: {
      projetos: '#FF9F43', dados: '#3DDCF5', sistemas: '#8C7BFF', pesquisa: '#5CFF8F',
      seguranca: '#FF3D6E', pessoal: '#FFD23F', diario: '#C77DFF', inbox: '#4DA8FF',
      arquivo: '#9AA5B8', Clippings: '#FF7AD9', outros: '#8791A5'
    },
    ordemAreas: ['projetos', 'dados', 'sistemas', 'pesquisa', 'seguranca', 'pessoal',
                 'diario', 'inbox', 'arquivo', 'Clippings', 'outros']
  },

  // Forma da galáxia (js/galaxia.js), inspirada no vídeo de referência:
  // raios saindo do núcleo até cada aglomerado e anéis de pontos em órbita.
  galaxia: {
    raiosPorArea: 6,          // raios até cada aglomerado, somados a 1 a cada 6 notas
    raiosExtras: 30,         // raios soltos em todas as direções, bem fracos
    alcanceExtras: 420,       // até onde vão os raios soltos (unidades da cena)
    brilhoRaio: 0.4,          // intensidade da ponta que sai do núcleo (0 a 1)
    opacidadeRaio: 0.15,
    // Anéis de pontos: raio (múltiplo de layout.raioAnel), inclinação e giro do plano (rad),
    // quantidade de pontos, velocidade de giro (rad/s), cor e tamanho do ponto (px)
    aneis: []   // anéis de pontos removidos (visual mais limpo); recoloque itens aqui para voltar
  },

  // Fase 3: aparência das estrelas (tamanho em px base, cresce com o grau) e das ligações
  estrelas3d: {
    tamanhoMin: 3.5, tamanhoPorGrau: 0.45, tamanhoMax: 14, tamanhoHub: 1.6,
    corHub: '#FFC857', fadeMs: 700, opacidadeLinha: 0.05
  },

  // Fase 3: com que frequência a página relê data.js e quando avisa que o observador parou
  sincronia: { intervaloMs: 3000, atrasoAvisoMs: 15000 },

  // Fase 4: interação. Raios de captura em px (mouse e toque), distância final do voo (unidades da cena),
  // duração do voo (ms) e limites de um toque (px andados e ms) para não confundir com arrastar a câmera.
  interacao: {
    raioMouse: 18, raioToque: 28, distanciaVoo: 45, vooMs: 1200,
    toqueMaxPx: 6, toqueMaxMs: 400, multVizinha: 1.4, multSelecionada: 2.2, opacidadeDestaque: 0.85
  }
};

// Ruído de valor 3D com fbm (soma de oitavas). Usado nos shaders do disco, da lente e da nebulosa.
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
  '  for (int i = 0; i < 5; i++) {',
  '    soma += amp * sbRuido(p);',
  '    p = p * 2.03 + vec3(1.7, 9.2, 4.1);',
  '    amp *= 0.5;',
  '  }',
  '  return soma;',
  '}'
].join('\n');
