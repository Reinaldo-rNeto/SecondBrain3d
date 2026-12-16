# Fase 3 — Estrelas, ligações e sincronização automática (design curto)

Status: aguardando aprovação. Nada de código foi escrito.

## Intenção
Mostrar cada nota do vault como uma estrela na galáxia, com as ligações entre elas, e manter a cena igual ao vault sem ação manual: nota criada, editada, renomeada ou removida aparece (ou some) sozinha.

## Metas
- Todas as notas `.md` do vault viram estrelas (hoje ~320), inclusive áreas pequenas e a pasta `Userskingocellovault` (existe de verdade no vault, com um README).
- Alteração no vault reflete na página em poucos segundos, sem recarregar e sem rodar nada à mão além de deixar o observador ligado.
- Pesquisa (193 notas) não esmaga as outras áreas.

## Não metas
- Hover, clique e painel (Fase 4). Home (Fase 5).
- Ler corpo de nota para dentro da página: continua só metadados.

## Anti-metas
- Página que precisa de servidor, internet ou instalar pacote para funcionar.
- Estrelas pulando de lugar a cada atualização.

## Abordagens consideradas
1. **Observador em Python + página que recarrega `data.js` por polling (escolhida).** `gerar.py --observar` confere o vault a cada ~2 s (só biblioteca padrão) e regrava `data.js` de forma atômica quando algo muda. A página recarrega o `data.js` a cada ~3 s injetando um `<script src="data.js?t=...">`, que funciona em `file://`, e compara `gerado_em`. Troca: dois processos (observador e página), mas mantém tudo offline e sem dependência.
2. Página lendo o vault direto (File System Access API). Exige Chrome/Edge, permissão a cada abertura e não funciona no celular. Descartada.
3. Servidor local com SSE/WebSocket. Atualização instantânea, mas quebra o duplo clique em `file://`. Descartada.

## Design
**Raio dos aglomerados:** proporcional à raiz do número de notas da área (Pesquisa fica maior, mas não 6 vezes maior que Projetos). Posição de cada nota por semente fixa do caminho (já no plano), então nota existente não muda de lugar quando outras entram ou saem; só o raio do aglomerado se ajusta de leve.

**Estrelas e ligações:** um `THREE.Points` com shader (tamanho pelo grau, cor por área, hub dourado e maior) e um `LineSegments` quase transparente, como no plano. Rótulos de área em HTML posicionado, preenchidos só por `textContent`.

**Sincronização:**
- `gerar.py --observar [--intervalo 2]`: loop que compara a lista de `.md` com mtime e tamanho; ao mudar, gera de novo e troca `data.js`/`data.json` por escrita em arquivo temporário seguido de `os.replace` (a página nunca lê arquivo pela metade). Ctrl+C encerra.
- Página: laço de polling a cada ~3 s. Se `gerado_em` mudou, recalcula as listas e atualiza os buffers no lugar. Nota nova entra com fade-in, nota removida some com fade-out, aglomerado e rótulos reajustam. Pausa o polling com a aba escondida.
- Indicador discreto no topo: "atualizado há Xs", ou "observador desligado" se o `data.js` não mudar e o `gerado_em` ficar velho.

## Chamadas minhas (corrija se discordar)
- "Todos os itens" = todas as notas `.md`. Pastas de configuração e arquivos de segredo (`.claude`, `.obsidian`, `*token*`, `*senha*`...) continuam excluídos por segurança. Anexos (imagens, PDFs) não viram estrelas.
- Intervalos de 2 s (observador) e 3 s (página) são ponto de partida; ajustáveis em `js/config.js`.
- Testes: unittest do observador (nota criada, editada, removida, renomeada) e conferência visual no navegador desktop e celular.

## Deixado ao construtor
Fórmula exata do raio, animações de entrada e saída, posição dos rótulos, forma do indicador de atualização.
