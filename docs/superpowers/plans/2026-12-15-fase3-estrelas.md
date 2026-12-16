# Fase 3 — Estrelas, ligações e sincronização Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar todas as notas do vault como estrelas ligadas na galáxia e refletir criação, edição, renomeação e remoção de notas sozinho, sem recarregar a página.

**Architecture:** `gerar.py --observar` faz polling do vault e regrava `data.js` de forma atômica. A página recarrega `data.js` por `<script>` injetado a cada ~3 s e atualiza buffers no lugar. Layout é função pura (semente fixa pelo caminho da nota), então nota existente não muda de posição.

**Tech Stack:** Python 3 (só biblioteca padrão, unittest), Three.js r147 em scripts clássicos (`window.SB`), JS sem build, abre por `file://`.

**Spec:** `docs/superpowers/specs/2026-12-15-fase3-estrelas-design.md` (contexto geral: `docs/PLANO.md`, seções 4 e 5).

## Global Constraints

- Abre por duplo clique em `index.html` (`file://`): sem módulos ES, sem `fetch`, sem servidor, sem internet.
- Three.js r147 já em `vendor/three/`; nenhuma dependência nova (Python e JS).
- Título, tag e texto de nota entram na página só por `textContent`, nunca `innerHTML`.
- `gerar.py` grava só metadados; corpo de nota nunca vai para `data.js`.
- Pastas de configuração e arquivos de segredo continuam excluídos (`PASTAS_IGNORADAS`, `ARQUIVOS_IGNORADOS` em `gerar.py`). Só `.md` vira estrela.
- Escrita de `data.js`/`data.json` sempre atômica (arquivo temporário + `os.replace`).
- Intervalos: observador 2 s, página 3 s, ambos em config (`--intervalo`, `SB.config.sincronia.intervaloMs`).
- Raio do aglomerado proporcional a `sqrt(notas da área)`.
- Interface sem emojis, mobile-first, comentários no topo de cada script (o que faz, como usar, perguntas rápidas).
- Claude não faz commit. Cada tarefa termina entregando o bloco `git add` por arquivo, `git commit -m "tipo(escopo): mensagem em português"` e `git push` para o Reynas rodar, sem Co-Authored-By.

## Review Focus

1. Vault sem nenhuma nota (ou pasta inexistente por um instante): página não quebra, mostra galáxia vazia; observador não derruba o processo.
2. `data.js` lido pela página no meio da escrita: `os.replace` impede arquivo parcial; se o script falhar ou `VAULT_DATA` vier inválido, a página mantém os dados antigos.
3. Renomear nota: some uma estrela (fade-out) e entra outra (fade-in); ligações para o id antigo desaparecem, nenhuma linha aponta para estrela inexistente.
4. Área nova ou área que esvazia: demais áreas não trocam de ângulo no anel.
5. Título com `<`, `&` ou `</script>`, e nota sem nenhuma ligação (grau 0): rótulo e estrela aparecem normalmente, sem HTML interpretado.

---

### Task 1: Observador em `gerar.py` (`--observar`)

**Files:**
- Modify: `gerar.py` (funções `salvar`, `main`; novas `assinatura`, `observar`)
- Test: `tests/test_gerar.py`

**Interfaces:**
- Produces: `assinatura(vault: Path) -> tuple` (tupla ordenada de `(caminho_relativo, mtime_ns, tamanho)` dos `.md` listados por `_listar_md`); `observar(vault: Path, saida: Path, intervalo: float = 2.0, parar: Callable[[], bool] | None = None) -> None` (gera uma vez ao iniciar, depois regrava só quando `assinatura` muda; sai quando `parar()` devolve True); CLI `python gerar.py --observar [--intervalo 2]`.
- Consumes: `gerar(vault)`, `_listar_md(vault)`.

- [ ] **Step 1: Write the failing tests** em `tests/test_gerar.py`, usando uma cópia temporária de `exemplo/` (`tempfile.TemporaryDirectory` + `shutil.copytree`):
  - `test_assinatura_muda_ao_criar_editar_remover`: cria nota, edita (muda tamanho), remove; a cada passo `assinatura` difere da anterior; sem mexer, é igual.
  - `test_assinatura_ignora_pasta_ignorada`: criar `.obsidian/x.md` não muda `assinatura`.
  - `test_salvar_nao_deixa_temporario`: após `salvar`, `data.js` e `data.json` existem, nenhum `*.tmp` sobra na saída, e `data.js` começa com `window.VAULT_DATA = `.
  - `test_observar_regrava_so_quando_muda`: rodar `observar(..., intervalo=0.05, parar=...)` numa thread; guardar `mtime` de `data.js`; esperar sem mexer e confirmar que não mudou; criar nota e confirmar (poll até 2 s) que `data.js` contém o título novo; remover a nota e confirmar que o título some.
  - `test_observar_sobrevive_vault_sumindo`: renomear a pasta do vault por 0,2 s e devolver; `observar` não levanta exceção e volta a gerar.

- [ ] **Step 2: Run to verify fail**

Run: `python -m unittest tests.test_gerar -v`
Expected: FAIL/ERROR com `AttributeError: module 'gerar' has no attribute 'assinatura'`.

- [ ] **Step 3: Implement** `assinatura` e `observar` em `gerar.py`, e trocar `salvar` para escrever em `data.js.tmp`/`data.json.tmp` na mesma pasta e `os.replace`. No Windows `os.replace` pode falhar com `PermissionError` se o navegador estiver lendo: tentar até 5 vezes com 50 ms de espera. Em `observar`, qualquer `OSError` ou erro de parse num ciclo vira uma linha em `stderr` e o laço segue (nunca encerra o processo). Imprimir uma linha por regeração: hora, notas, ligações. Adicionar `--observar` e `--intervalo` ao `main` (sem `--observar` o comportamento atual não muda); `KeyboardInterrupt` encerra com código 0. Atualizar o cabeçalho do script com o comando `python gerar.py --observar`.

- [ ] **Step 4: Run to verify pass**

Run: `python -m unittest tests.test_gerar -v`
Expected: todos PASS (os testes antigos continuam passando).

- [ ] **Step 5: Entregar bloco git**: `gerar.py`, `tests/test_gerar.py`; mensagem `feat(gerar): modo observar regrava data.js ao mudar o vault`.

---

### Task 2: Layout puro (`js/layout.js`)

**Files:**
- Create: `js/layout.js`
- Create: `tests/test_layout.js`
- Modify: `js/config.js` (bloco `layout`)

**Interfaces:**
- Produces: `SB.calcularLayout(dados) -> { notas: { [id]: [x, y, z] }, areas: [{ id, nome, cor, n, centro: [x, y, z], raio }] }` e `SB.hash32(texto) -> number` (uint32 estável). `SB.config.layout = { raioAnel: 120, inclinacao: 0.35, raioBase: 6, raioPorRaiz: 4, ordemAreas: ['projetos','dados','sistemas','pesquisa','seguranca','pessoal','diario','arquivo','Clippings','outros'] }`.
- Consumes: formato de `data.js` (`areas[]`, `notas[]` com `id`, `area`, `hub`, `grau`).

- [ ] **Step 1: Write the failing test** `tests/test_layout.js` (Node, `assert`, carrega `config.js` e `layout.js` com `vm` num contexto com `window = {}`; se `node --version` falhar, rodar os mesmos asserts numa página `tests/layout.html` aberta no navegador e conferir o console):
  - `raio_proporcional_a_raiz`: área com 100 notas tem raio ≈ `raioBase + raioPorRaiz * 10`; com 1 nota, `raioBase + raioPorRaiz`; raio de 100 notas é menos de 3 vezes o de 1.
  - `posicao_estavel`: mesma nota, mesmos dados, duas chamadas, mesma posição; remover outra nota da mesma área não muda a posição das restantes (tolerância: o ponto fica a mesma fração do raio; aceitar mudança só proporcional ao raio, nunca no ângulo).
  - `area_nova_nao_move_as_outras`: adicionar uma área desconhecida não muda `centro` das áreas em `ordemAreas`.
  - `todas_as_notas_tem_posicao`: `Object.keys(notas).length === dados.notas.length`, inclusive área fora de `ordemAreas` e nota com `grau` 0.
  - `hub_fica_perto_do_miolo`: com mesma área, distância média ao centro dos hubs menor que a das demais.
  - `dados_vazios`: `calcularLayout({areas:[], notas:[], links:[]})` devolve estruturas vazias, sem exceção.

- [ ] **Step 2: Run to verify fail**

Run: `node tests/test_layout.js`
Expected: FAIL (`SB.calcularLayout is not a function`).

- [ ] **Step 3: Implement** `calcularLayout` em `js/layout.js`. Centro da área: posição no anel pelo índice em `ordemAreas`; áreas fora da lista vão depois, ordenadas por `id`, em slots extras do mesmo anel sem mover os fixos (reservar `ordemAreas.length` ângulos fixos mais uma segunda órbita ligeiramente maior para extras). Anel inclinado por `inclinacao` rad em torno do eixo X. Posição da nota: direção e distância derivadas de `hash32(id)` (direção esférica uniforme, distância `raio * cbrt(u)`; hub usa `raio * 0.4 * cbrt(u)`). Uma passada curta de atração (fator 0,08, uma iteração) puxa nota para a média dos vizinhos da mesma área, sem sair do raio. Sem `Math.random`.

- [ ] **Step 4: Run to verify pass**

Run: `node tests/test_layout.js`
Expected: todos os casos PASS.

- [ ] **Step 5: Entregar bloco git**: `js/layout.js`, `js/config.js`, `tests/test_layout.js`; mensagem `feat(layout): posição estável das notas com raio pela raiz`.

---

### Task 3: Estrelas e ligações (`js/estrelas.js`)

**Files:**
- Create: `js/estrelas.js`
- Modify: `js/config.js` (bloco `estrelas3d`)

**Interfaces:**
- Consumes: `SB.calcularLayout(dados)` (Task 2).
- Produces: `SB.criarEstrelas(cena) -> { atualizar(t, dt), aplicarDados(dados), contagem() }`, onde `contagem()` devolve `{ estrelas, linhas }` visíveis (para a verificação). `SB.config.estrelas3d = { tamanhoMin: 2.2, tamanhoPorGrau: 0.35, tamanhoMax: 9, tamanhoHub: 1.6, corHub: '#FFC857', fadeMs: 700, opacidadeLinha: 0.12 }`.

- [ ] **Step 1: Verificação definida antes do código** (não há Node para WebGL): expor `SB.app.estrelas = parte` e registrar em `docs/verificacao-fase3.md` o roteiro: com `data.js` do vault real, `SB.app.estrelas.contagem().estrelas === VAULT_DATA.notas.length` e `.linhas === links com as duas pontas existentes`.

- [ ] **Step 2: Implement** `criarEstrelas`: um `THREE.Points` (atributos `position`, `cor`, `tamanho`, `alfa`; `ShaderMaterial` com `gl_PointSize` pelo tamanho e atenuação por distância, ponto redondo suave, `AdditiveBlending`, `depthWrite: false`) e um `THREE.LineSegments` (cor da área de uma ponta misturada, opacidade `opacidadeLinha`, aditivo). Estado por id em um `Map` (`alfa` atual, `alvo` 0 ou 1). `aplicarDados(dados)`: roda `calcularLayout`; nota nova entra com `alfa` 0 e alvo 1; nota que sumiu mantém o slot com alvo 0 até `alfa` chegar a 0 e só então sai do buffer; nota existente só atualiza tamanho/cor. Ligações só entre ids presentes e com `alfa` > 0; ligação some junto com a estrela. Realoca buffers com capacidade em potência de 2 e `setDrawRange`. `atualizar(t, dt)` anima `alfa` em direção ao alvo em `fadeMs`. Cor da estrela pela cor da área; hub com `corHub` e `tamanhoHub`. `aplicarDados` aceita `dados` sem notas.

- [ ] **Step 3: Verify**: abrir `index.html` via servidor local (o painel embutido não carrega scripts por `file://`), rodar o roteiro do Step 1 e conferir console sem erros.
Expected: contagens iguais às do roteiro, nenhuma mensagem de erro.

- [ ] **Step 4: Entregar bloco git**: `js/estrelas.js`, `js/config.js`, `docs/verificacao-fase3.md`; mensagem `feat(estrelas): notas e ligações em um draw call cada`.

---

### Task 4: Rótulos de área (`js/rotulos.js`)

**Files:**
- Create: `js/rotulos.js`
- Modify: `css/estilo.css` (classe `.rotulo-area`)

**Interfaces:**
- Consumes: `layout.areas` (Task 2): `{ id, nome, cor, n, centro, raio }`.
- Produces: `SB.criarRotulos(contenedor: HTMLElement, camera) -> { definirAreas(areas), atualizar() }`.

- [ ] **Step 1: Implement** `criarRotulos`: um `<div class="rotulo-area">` por área, preenchido só com `textContent` (`nome` e `n` em dois `<span>` criados com `createElement`). `atualizar()` projeta `centro` para a tela a cada quadro, esconde o rótulo atrás da câmera ou fora da tela, e o posiciona com `transform: translate`. `definirAreas` reaproveita os elementos existentes por `id`, cria os novos e remove os de áreas que sumiram. `pointer-events: none`. Tamanho de fonte menor no celular (`@media (max-width: 768px)`).

- [ ] **Step 2: Verify**: com a página no navegador, rótulo de cada área aparece junto ao aglomerado; área com título `<b>x</b>` (injetado pelo console em `VAULT_DATA.areas[0].nome`) aparece como texto literal.
Expected: texto literal, sem negrito, console sem erros.

- [ ] **Step 3: Entregar bloco git**: `js/rotulos.js`, `css/estilo.css`; mensagem `feat(rotulos): rótulos HTML por área seguindo a câmera`.

---

### Task 5: Sincronização da página (`js/sincronia.js`)

**Files:**
- Create: `js/sincronia.js`
- Modify: `js/config.js` (bloco `sincronia`)

**Interfaces:**
- Produces: `SB.iniciarSincronia(aoMudar: (dados) => void) -> { parar(), agora() }`. `SB.config.sincronia = { intervaloMs: 3000, atrasoAvisoMs: 15000 }`. Chama `aoMudar(window.VAULT_DATA)` uma vez ao iniciar e depois só quando `gerado_em` muda. Atualiza o elemento `#sync` com `textContent`: `atualizado há Xs`, ou `observador desligado` quando `gerado_em` passa de `atrasoAvisoMs` de idade e o `data.js` não muda.
- Consumes: elemento `#sync` do `index.html` (Task 6).

- [ ] **Step 1: Implement** `iniciarSincronia`. A cada ciclo, remover o `<script>` anterior e injetar `<script src="data.js?t=<Date.now()>">`; em `onload` comparar `VAULT_DATA.gerado_em` com o último visto e chamar `aoMudar` se diferente; em `onerror` ou se `VAULT_DATA` não for objeto com `notas` array, manter o estado anterior e seguir. Guardar uma cópia do último `VAULT_DATA` válido e restaurá-la em `window.VAULT_DATA` se o novo for inválido. Sem ciclo concorrente: só agenda o próximo depois do `onload`/`onerror`. Pausar com `document.hidden` e fazer um ciclo imediato ao voltar (`visibilitychange`). Texto de idade atualizado a cada segundo.

- [ ] **Step 2: Verify** (servidor local + `python gerar.py --observar` em outro terminal): criar `inbox/teste-sync.md` no vault; em até ~6 s `contagem().estrelas` sobe 1 e a estrela entra com fade; apagar o arquivo, desce 1. Parar o observador e esperar 15 s: `#sync` mostra `observador desligado`. Corromper `data.js` à mão (texto inválido) e confirmar que a página mantém a cena e não dá erro não tratado.
Expected: comportamento acima; no console só o erro de sintaxe do arquivo corrompido, sem quebrar o loop.

- [ ] **Step 3: Entregar bloco git**: `js/sincronia.js`, `js/config.js`; mensagem `feat(sincronia): página recarrega data.js e aplica mudanças do vault`.

---

### Task 6: Montagem em `index.html`, `app.js` e CSS

**Files:**
- Modify: `index.html`, `js/app.js`, `css/estilo.css`, `README.md`, `docs/PLANO.md` (status da Fase 3)

**Interfaces:**
- Consumes: `SB.criarEstrelas` (Task 3), `SB.criarRotulos` (Task 4), `SB.iniciarSincronia` (Task 5), `SB.calcularLayout` (Task 2).
- Produces: `SB.app.estrelas`, `SB.app.rotulos`, `SB.app.sincronia`.

- [ ] **Step 1: Implement**: em `index.html` carregar `data.js` antes dos scripts do projeto, depois `layout.js`, `estrelas.js`, `rotulos.js`, `sincronia.js` antes de `app.js`; adicionar `<div id="rotulos"></div>` e `<p id="sync"></p>` (texto discreto no canto superior). Em `app.js`: criar `estrelas` e `rotulos`, incluir `estrelas` em `partes`, chamar `rotulos.atualizar()` no `quadro`, e `SB.iniciarSincronia(function (dados) { estrelas.aplicarDados(dados); rotulos.definirAreas(SB.calcularLayout(dados).areas); })`. Atualizar o cabeçalho do `index.html` e do `app.js` (fase 3, comando `python gerar.py --observar`). Distância máxima da câmera ajustada em `config.js` se o anel (raio 120 mais raio de aglomerado) não couber em `camera.distMax`.

- [ ] **Step 2: Verify visual** em desktop e celular (375×812), com o vault real: todas as ~320 notas visíveis, Pesquisa maior mas as áreas pequenas legíveis, ligações visíveis sem poluir, rótulos corretos, fps registrado. Teste ao vivo: criar, editar, renomear e apagar uma nota no vault e ver a cena acompanhar em segundos. Console sem erros. Capturas reais em `docs/img/fase3-desktop.png` e `fase3-celular.png` (via canvas, como na Fase 2; nomes de terceiros não aparecem na cena).
Expected: critérios acima atendidos; `python -m unittest tests.test_gerar` e `node tests/test_layout.js` passando.

- [ ] **Step 3: Auditoria de segurança** (regra fixa antes de qualquer publicação): rodar a skill `security-audit` sobre `index.html`, `js/` e `gerar.py`; conferir `grep -n "innerHTML" js/*.js` sem resultados.
Expected: sem achados, ou achados corrigidos.

- [ ] **Step 4: Documentar**: README com as capturas novas e o fluxo "deixe `python gerar.py --observar` rodando e abra `index.html`"; status da Fase 3 em `docs/PLANO.md` e na nota `projetos/Second Brain 3D.md` do vault.

- [ ] **Step 5: Entregar bloco git** em commits pequenos: (a) `index.html`, `js/app.js`, `css/estilo.css` com `feat(cena): monta estrelas, rótulos e sincronização`; (b) `README.md`, `docs/img/fase3-desktop.png`, `docs/img/fase3-celular.png`, `docs/PLANO.md`, `docs/superpowers/specs/2026-12-15-fase3-estrelas-design.md`, `docs/superpowers/plans/2026-12-15-fase3-estrelas.md` com `docs(fase3): capturas, plano e status`.
