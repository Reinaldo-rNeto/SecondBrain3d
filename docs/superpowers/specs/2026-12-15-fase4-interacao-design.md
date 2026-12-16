# Fase 4 — Interação: hover, clique, painel e lista de páginas (design curto)

Status: escopo aprovado pelo usuário ("pode mandar"). Nada de código foi escrito.

## Intenção
Fazer cada estrela responder ao usuário: mostrar o nome ao passar o mouse, voar até ela ao clicar, acender as ligações e abrir um painel com os dados da nota e o botão para abri-la no Obsidian. Uma lista de páginas com busca dá outro caminho até a mesma nota.

## Metas
- Hover (desktop): tooltip com o título da nota sob o cursor.
- Clique ou toque: a câmera voa até a estrela, a estrela e suas ligações acendem e o painel abre.
- Painel: título, área, tags, data de alteração, número de ligações, lista de notas ligadas (clicáveis) e botão "Abrir no Obsidian".
- Botão "Páginas" na barra superior abre uma lista com busca por título, área e tag. Escolher um item faz o mesmo que clicar na estrela.
- No celular o painel vira bottom sheet, e um toque nunca é confundido com arrastar a câmera.

## Não metas
- Home e barra inferior (zoom, recentralizar, pausar, tela cheia): fases 5 e 6.
- Ler o corpo da nota dentro da página: continua só metadados.
- Mudanças em `gerar.py`: o `data.js` já traz `titulo`, `area`, `tags`, `status`, `alterada`, `grau` e `obsidian`.

## Anti-metas
- Criar um objeto 3D por nota (pesa no celular).
- Painel que bloqueia o arrastar da câmera fora dele.
- Qualquer `innerHTML` com texto vindo do vault.

## Abordagens consideradas
1. **Raycast manual contra o buffer de posições (escolhida).** Em cada evento, projeta as posições das estrelas visíveis para a tela e escolhe a mais próxima do ponteiro dentro de um raio em pixels. Custo O(n) com n ~ 320, desprezível. Sem objeto por nota, sem `Raycaster` de pontos (que depende do tamanho do ponto em mundo, não em pixels).
2. `THREE.Raycaster` com `params.Points.threshold`. Descartada: o tamanho do ponto no shader é em pixels e muda com a distância, então o limiar em mundo não bate com o que o usuário vê.
3. Picking por cor em um render offscreen. Preciso, mas dobra o custo de render e complica o bloom. Descartada.

## Design
**Módulos novos (scripts clássicos pendurados em `window.SB`):**
- `js/busca.js`: funções puras e testáveis em Node: `maisProximo(pontos, x, y, raio)`, `filtrarNotas(notas, termo)`, `vizinhos(links, id)`.
- `js/painel.js`: `SB.criarPainel(...)` monta o painel de detalhe e a lista de páginas. Todo texto entra por `textContent`. O link do Obsidian só é atribuído se começar com `obsidian://open?`.
- `js/interacao.js`: `SB.criarInteracao(...)` liga ponteiro, tooltip, seleção e voo de câmera.

**`estrelas.js` ganha:** `projetar(camera, largura, altura)` (lista de `{id, x, y}` das estrelas com alfa > 0.5), `destacar(id | null)` (aumenta a estrela e vizinhas e acende as ligações dela numa segunda `LineSegments` mais opaca), `posicaoDe(id)`.

**Toque contra arrasto:** o evento vira clique só se o ponteiro andou menos de 6 px e levou menos de 400 ms entre `pointerdown` e `pointerup`. Caso contrário é arrasto da câmera e nada é selecionado.

**Voo da câmera:** interpolação suave (~1,2 s) de `controles.target` até a estrela e da câmera até uma distância fixa dela, mantendo a direção de onde o usuário olhava. Rotação automática pausada enquanto há nota selecionada. Fechar o painel volta o alvo para a origem e retoma a rotação.

**Sincronia ao vivo:** se a nota aberta some do vault, o painel fecha e a seleção é limpa. Se ela só muda de dados, o painel se atualiza.

**Mobile:** painel como bottom sheet (até 55% da altura, rolável). Lista de páginas em tela cheia. Sem tooltip de hover (não existe hover em toque).

## Chamadas minhas (corrija se discordar)
- Raio de captura: 18 px no desktop, 28 px no toque. Ajustável em `js/config.js` (`interacao`).
- Distância de voo: 45 unidades da estrela.
- Busca sem acento e sem diferenciar maiúscula; casa título, área e tags.
- Ordem da lista: mais ligações primeiro, depois alfabética.

## Deixado ao construtor
Animação exata de abertura do painel, estilo visual do tooltip, curva de easing do voo.

## Verificação
Teste Node das funções puras (`tests/test_busca.js`), conferência manual no navegador desktop e celular (hover, clique, toque, arrasto sem selecionar, nota removida com painel aberto) e capturas de tela para o README.
