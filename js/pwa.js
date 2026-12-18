/*
  Second Brain 3D: registro do service worker (PWA).

  O que faz: registra sw.js para o app abrir offline no celular.
  Só registra em http(s) com contexto seguro (HTTPS ou localhost); em file://
  ou em http://IP-da-rede o navegador não permite, e a página segue normal.
*/
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function (erro) {
      console.warn('PWA: service worker não registrado:', erro);
    });
  });
})();
