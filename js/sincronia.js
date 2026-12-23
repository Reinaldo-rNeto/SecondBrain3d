/*
  Second Brain 3D: sincronia da página com o vault (recarrega data.js sozinha).

  O que faz: SB.iniciarSincronia(aoMudar) devolve { parar(), agora(), aoVivo(), pausar(), retomar() }.
  - Chama aoMudar(window.VAULT_DATA) uma vez ao iniciar e depois só quando o gerado_em muda.
  - A cada sincronia.intervaloMs injeta <script src="data.js?t=..."> e <script src="vivo.js?t=...">
    (funciona em file://, onde fetch é bloqueado).
  - Escreve no elemento #sync (só textContent): "atualizado há Xs" ou "observador desligado".

  Como usar: o observador roda em outro terminal: python gerar.py --observar
    SB.iniciarSincronia(function (dados) { estrelas.aplicarDados(dados); });

  Perguntas rápidas:
  - Como a página sabe que o observador parou? O observador grava vivo.js (carimbo de tempo) a cada
    ciclo, mesmo sem mudança no vault. Carimbo mais velho que atrasoAvisoMs = observador desligado.
    (data.js só muda quando o vault muda, então não serve para isso.)
  - E se data.js vier corrompido? Erro de sintaxe não executa a atribuição, então window.VAULT_DATA
    segue o anterior; se vier um objeto inválido, restauro a última cópia boa. A cena não quebra.
  - Os ciclos podem se sobrepor? Não: o próximo só é agendado depois do onload/onerror dos dois scripts.
  - pausar/retomar para quê? Dentro do Ultron a galáxia fica carregada e escondida; pausada, não lê o disco.
  - E com a aba escondida? Pausa; ao voltar faz um ciclo na hora.
*/

window.SB = window.SB || {};

SB.iniciarSincronia = function (aoMudar) {
  'use strict';

  var cfg = SB.config.sincronia;
  var rotulo = document.getElementById('sync');

  // Só aceita dados com a forma esperada
  function valido(d) {
    return !!d && typeof d === 'object' && Array.isArray(d.notas) && Array.isArray(d.links) && Array.isArray(d.areas);
  }

  var ultimoBom = valido(window.VAULT_DATA) ? window.VAULT_DATA : null; // última cópia válida
  var ultimoGerado = ultimoBom ? ultimoBom.gerado_em : null;
  var vivoEm = 0;             // hora do último batimento do observador (0 = nunca vi, então não digo que está ao vivo)
  var timer = null, tick = null, parado = false, rodando = false;

  // Injeta um script com cache-buster e chama pronto() ao terminar (certo ou errado)
  function carregar(arquivo, pronto) {
    var s = document.createElement('script');
    s.src = arquivo + '?t=' + Date.now();
    s.onload = s.onerror = function () {
      if (s.parentNode) s.parentNode.removeChild(s);
      pronto();
    };
    document.head.appendChild(s);
  }

  // Aplica o que veio do data.js: valida, restaura se inválido, avisa só se gerado_em mudou
  function processar() {
    if (!valido(window.VAULT_DATA)) {
      if (ultimoBom) window.VAULT_DATA = ultimoBom;
      return;
    }
    ultimoBom = window.VAULT_DATA;
    if (ultimoBom.gerado_em !== ultimoGerado) {
      ultimoGerado = ultimoBom.gerado_em;
      aoMudar(ultimoBom);
    }
  }

  // Batimento: se o carimbo do vivo.js avançou, o observador está ligado
  function processarVivo() {
    if (typeof window.SB_VIVO === 'number') vivoEm = window.SB_VIVO; // hora real (ms) do último batimento
  }

  function ciclo() {
    if (parado || rodando) return;
    rodando = true;
    carregar('data.js', function () {
      processar();
      carregar('vivo.js', function () {
        processarVivo();
        rodando = false;
        agendar();
      });
    });
  }

  var pausado = false;
  function agendar() {
    clearTimeout(timer);
    if (!parado && !pausado && !document.hidden) timer = setTimeout(ciclo, cfg.intervaloMs);
  }

  function aoVivo() { return Date.now() - vivoEm <= cfg.atrasoAvisoMs; }

  // "AO VIVO 22:57:30" só quando o observador está mesmo rodando; senão mostra de quando são os dados
  function agora() {
    if (aoVivo()) return 'AO VIVO ' + new Date().toLocaleTimeString('pt-BR');
    var m = /^(\d+)-(\d+)-(\d+)T(\d+:\d+)/.exec(ultimoGerado || '');
    return m ? 'DADOS DE ' + m[3] + '/' + m[2] + ' ' + m[4] : 'SEM DADOS';
  }

  function pintar() {
    if (!rotulo) return;
    rotulo.textContent = agora();
    rotulo.classList.toggle('vivo', aoVivo());
    rotulo.title = aoVivo() ? 'Acompanhando o vault' : 'O observador está desligado. Para acompanhar ao vivo: python gerar.py --observar';
  }

  function aoVoltar() {
    if (!document.hidden) { clearTimeout(timer); ciclo(); }
  }

  function parar() {
    parado = true;
    clearTimeout(timer);
    clearInterval(tick);
    document.removeEventListener('visibilitychange', aoVoltar);
  }

  // Início: entrega os dados já carregados pelo index.html e começa o ciclo
  if (ultimoBom) aoMudar(ultimoBom);
  document.addEventListener('visibilitychange', aoVoltar);
  tick = setInterval(pintar, 1000);
  pintar();
  ciclo();

  return {
    parar: parar, agora: agora, aoVivo: aoVivo,
    pausar: function () { pausado = true; clearTimeout(timer); },
    retomar: function () { pausado = false; clearTimeout(timer); ciclo(); } // já busca o que mudou
  };
};
