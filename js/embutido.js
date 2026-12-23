/*
  Second Brain 3D: modo embutido (dentro da interface do Ultron).

  O que faz: quando a página é aberta com ?embutido=1 dentro de um iframe, conversa por mensagens com quem
  a abriu. A galáxia carrega escondida, avisa que está pronta e PARA de desenhar até ser chamada: por isso
  aparece na hora, sem gastar placa de vídeo enquanto espera.

  Mensagens que chegam (de quem abriu):
    { sb3d: 'mostrar' }                 volta a desenhar e responde 'visivel' no primeiro quadro
    { sb3d: 'pausar' }                  para de desenhar e de ler o disco
    { sb3d: 'procurar', texto: '...' }  voa até a nota que melhor combina; responde 'achou' (sim ou nao)
  Mensagens que saem: 'pronto', 'visivel', 'fechar' (Esc com nada aberto) e 'achou'.

  Perguntas rápidas:
  - Por que não chamar funções direto? Duas páginas em file:// são consideradas sites diferentes; o
    navegador só deixa trocar mensagens.
  - Sai alguma nota do vault por aqui? Não. As respostas dizem só o que aconteceu, nunca título ou texto.
  - Qualquer página pode mandar mensagem? Só vale a da janela que abriu esta (e.source === parent).
*/
window.SB = window.SB || {};

SB.embutido = /[?&]embutido=1/.test(location.search) && window.parent !== window;

SB.ligarEmbutido = function (app) {
  'use strict';
  function avisar(tipo, extra) {
    window.parent.postMessage(Object.assign({ sb3d: tipo }, extra || {}), '*');
  }
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || typeof e.data.sb3d !== 'string') return;
    if (e.data.sb3d === 'mostrar') app.retomar(function () { avisar('visivel'); });
    else if (e.data.sb3d === 'pausar') app.pausar();
    else if (e.data.sb3d === 'procurar') avisar('achou', { sim: app.procurar(String(e.data.texto || '').slice(0, 200)) });
  });
  // Esc: primeiro fecha o que estiver aberto aqui; se não havia nada, pede para o Ultron fechar a galáxia
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !e.defaultPrevented) avisar('fechar');
  });
  // Desenha alguns quadros (compila tudo na placa de vídeo) e só então diz que está pronta
  app.aquecer(function () { app.pausar(); avisar('pronto'); });
};
