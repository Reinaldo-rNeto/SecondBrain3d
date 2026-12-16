# Fase 2 — Cena base: plano de implementação

> **Para agentes:** SUB-SKILL: superpowers:executing-plans (execução nativa nesta sessão). Passos com checkbox (`- [ ]`).

**Objetivo:** página `index.html` que abre por `file://` e mostra o buraco negro (esfera, disco de acreção, anel de lente) sobre um fundo de estrelas, nebulosa e cometas, com bloom e câmera orbital.

**Arquitetura:** scripts clássicos, cada um pendura uma função em `window.SB`; `js/app.js` monta renderer, câmera, controles e bloom e chama `SB.criarFundo(cena)` e `SB.criarBuracoNegro(cena)`, que devolvem `{ atualizar(t, dt) }` para o loop.

**Stack:** HTML/CSS, Three.js r147 (`examples/js`), sem build.

**Spec:** `docs/superpowers/specs/2026-12-15-fase2-cena-base-design.md` (ver "Referência visual": paleta branca/cinza, nebulosa cinza, cometas em arcos longos concêntricos, disco Interstellar quase de perfil).

## Restrições globais
- Abre por duplo clique em `file://`: sem `type="module"`, sem `fetch`, sem CDN.
- Three.js exatamente `0.147.0`, em `vendor/three/`.
- Sem emoji. Mobile-first. Pixel ratio `Math.min(devicePixelRatio, 2)`.
- Comentário no topo de cada arquivo: o que faz, como usar, perguntas rápidas.

## Foco de revisão
1. Janela redimensionada ou celular girado: canvas e bloom acompanham o novo tamanho sem distorção.
2. Celular (largura < 768): bloom em meia resolução, fps aceitável.
3. Interação com o mouse ou toque: rotação automática pausa e volta após 4 s parado.
4. Aba em segundo plano e volta: `dt` limitado (máx. 0,1 s) para animação não dar salto.
5. WebGL indisponível: mensagem em texto na página em vez de tela preta.

Sem Node não há teste automático de JS: cada tarefa termina com verificação no navegador (console sem erro + print).

---

### Tarefa 1: vendor e esqueleto

**Arquivos:** criar `vendor/three/*`, `index.html`, `css/estilo.css`, `js/config.js`, `js/app.js`.

**Interfaces produzidas:** `SB.config` (cores, tamanhos, velocidades); `app.js` cria `cena`, `camera`, `renderer`, `composer`, `controles` e o loop.

- [ ] Baixar de `https://cdn.jsdelivr.net/npm/three@0.147.0/`: `build/three.min.js`, `examples/js/controls/OrbitControls.js`, `examples/js/postprocessing/{EffectComposer,RenderPass,ShaderPass,UnrealBloomPass}.js`, `examples/js/shaders/{CopyShader,LuminosityHighPassShader}.js`.
- [ ] `index.html` carrega vendor e depois `config.js`, `fundo.js`, `buracoNegro.js`, `app.js`; tela cheia, fundo `#02030a`.
- [ ] `app.js`: renderer com antialias, câmera em `(0, 18, 70)` olhando a origem, `OrbitControls` com `enableDamping`, `autoRotate` (velocidade `SB.config.rotacao`), pausa em `start` e retomada 4 s após `end`; `EffectComposer` + `RenderPass` + `UnrealBloomPass(força 1.1, raio 0.6, limiar 0.15)`; resize; `dt` limitado a 0,1; falha de WebGL mostra texto.
- [ ] Verificar: abrir `index.html` por `file://`, console sem erro.

### Tarefa 2: fundo

**Arquivo:** criar `js/fundo.js` com `SB.criarFundo(cena) -> { atualizar(t, dt) }`.

- [ ] Estrelas: `Points` com ~4000 pontos numa casca esférica (raio 400–900), tamanhos e brilhos variados, shader de ponto redondo.
- [ ] Nebulosa: esfera grande com `side: BackSide` e shader de ruído suave em roxo/azul, bem apagada.
- [ ] Cometas: 3 cometas em arco (linha curta com cauda que some), reaparecem em posição aleatória ao terminar o arco.
- [ ] Verificar: print com o fundo visível e cometas se movendo.

### Tarefa 3: buraco negro

**Arquivo:** criar `js/buracoNegro.js` com `SB.criarBuracoNegro(cena, camera) -> { atualizar(t, dt) }`.

- [ ] Esfera preta raio `SB.config.raioHorizonte` (6), `MeshBasicMaterial` preto.
- [ ] Disco: `RingGeometry(8, 22, 256, 1)` deitado, shader com ruído em coordenadas polares girando com `t`, gradiente laranja-branco perto da borda interna, lado que se aproxima mais claro (Doppler), alpha caindo na borda externa, `AdditiveBlending`.
- [ ] Anel de lente: outro anel fino (raio 6.6–9) com o mesmo shader, sempre virado para a câmera (`lookAt` a cada quadro), para imitar a luz curvada por cima e por baixo.
- [ ] Verificar: print de frente e de lado; bloom acende o disco; câmera girando sozinha e pausando ao arrastar.

### Tarefa 4: fechamento

- [ ] Testar em 375×812 (preset mobile) e desktop; conferir os 5 itens do foco de revisão.
- [ ] Atualizar `README.md` (como abrir) e a nota do vault (status e próximo passo: fase 3).
- [ ] Bloco de commit para o Reynas.
