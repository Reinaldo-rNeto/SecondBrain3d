/*
  Second Brain 3D: service worker (offline do PWA).

  O que faz: guarda o app no aparelho para abrir sem rede e mostra a última
  versão das notas quando o PC estiver desligado ou fora do alcance.

  Estratégia:
  - data.js e vivo.js: rede primeiro (dados novos); sem rede, usa a última cópia.
    (a página pede "data.js?t=...": ignoreSearch junta todas na mesma entrada)
  - o resto (HTML, CSS, JS, Three.js, ícones): cache primeiro, atualiza ao fundo.

  Perguntas rápidas:
  - Como forçar atualização do app? Aumentar VERSAO abaixo; o cache antigo é apagado.
  - Funciona em http://IP-do-PC? Não: service worker exige HTTPS ou localhost
    (veja README, seção "Celular").
*/
const VERSAO = 'sb3d-v5'; // v5: galáxia em anéis, ajustes e modo embutido; v4: câmera do celular mostra a galáxia inteira; v3: Home (js/home.js); v2: lista da categoria ao clicar no rótulo
const DADOS = ['data.js', 'vivo.js'];

// Arquivos guardados na instalação, para o app abrir 100% offline depois
const BASE = [
  './', 'index.html', 'manifest.webmanifest', 'data.js', 'css/estilo.css',
  'icones/icone-192.png', 'icones/icone-512.png',
  'vendor/three/three.min.js', 'vendor/three/CopyShader.js',
  'vendor/three/LuminosityHighPassShader.js', 'vendor/three/EffectComposer.js',
  'vendor/three/RenderPass.js', 'vendor/three/ShaderPass.js',
  'vendor/three/UnrealBloomPass.js', 'vendor/three/OrbitControls.js',
  'js/config.js', 'js/layout.js', 'js/busca.js', 'js/fundo.js', 'js/nucleo.js',
  'js/estrelas.js', 'js/galaxia.js', 'js/rotulos.js', 'js/sincronia.js',
  'js/home.js', 'js/painel.js', 'js/interacao.js', 'js/ajustes.js', 'js/embutido.js', 'js/app.js', 'js/pwa.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Apaga caches de versões antigas
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  const arquivo = url.pathname.split('/').pop();
  if (DADOS.includes(arquivo)) {
    // Rede primeiro; guarda a cópia; sem rede cai na última guardada
    e.respondWith(
      fetch(req).then((r) => {
        const copia = r.clone();
        caches.open(VERSAO).then((c) => c.put(url.pathname, copia));
        return r;
      }).catch(() => caches.match(url.pathname, { ignoreSearch: true }))
    );
    return;
  }

  // Cache primeiro, atualizando ao fundo para a próxima abertura
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((guardado) => {
      const rede = fetch(req).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return r;
      }).catch(() => guardado);
      return guardado || rede;
    })
  );
});
