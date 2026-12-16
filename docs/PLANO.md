# Plano de arquitetura — Second Brain 3D

Status: proposta, aguardando aprovação antes de codar.

## 1. Visão geral

```
vault (Reynas)  --gerar.py-->  data.js  --<script>-->  index.html (Three.js offline)
   só leitura                 metadados               galáxia + painel + Home
```

Dois pedaços independentes, ligados só pelo formato de dados (seção 4):

1. `gerar.py`: lê o vault, extrai metadados, escreve `data.js`. Só biblioteca padrão do Python (sem pip install).
2. `index.html`: abre direto com duplo clique (`file://`), sem servidor e sem internet.

## 2. Decisões e motivo

| Decisão | Motivo |
|---|---|
| Gerar `data.js` (`window.VAULT_DATA = {...}`) em vez de só `data.json` | Navegador bloqueia `fetch()` de arquivo local aberto por `file://`. Um `<script src="data.js">` funciona. O `data.json` também é gravado, para inspeção e testes. |
| Three.js r147 em scripts clássicos (`three.min.js` + `examples/js`) salvos em `vendor/` | `<script type="module">` também é bloqueado em `file://` no Chrome. A r147 é a última com `examples/js` (OrbitControls, EffectComposer, UnrealBloomPass) usáveis sem build. Alternativa: versão nova empacotada com esbuild, mas exige Node. |
| Layout calculado no JS, com semente fixa pelo caminho da nota | Mesma nota cai sempre no mesmo lugar entre execuções; o Python fica só com extração. |
| Python sem PyYAML | Frontmatter do vault é simples (title, area, tags, status, aliases). Um parser pequeno basta e evita dependência. |
| Links não resolvidos são ignorados (só contados) | Evita estrelas-fantasma; o total aparece no relatório do `gerar.py`. |
| Gráficos da Home em canvas 2D próprio | Sem lib de gráfico: menos peso e funciona offline. |
| Nenhum texto de nota sai do Python | O script lê o arquivo para achar links e frontmatter, mas grava só metadados. Testado (seção 8). |

## 3. `gerar.py`

Uso:
```powershell
python gerar.py
python gerar.py --vault "C:\Users\kingo\Documents\Reynas" --saida .
```

Passos:
1. Percorre o vault ignorando pastas `.claude`, `.claude-estado`, `.obsidian`, `.stfolder`, `setup-claude-code`, `.git`, e arquivos de segredo (`.env*`, `chave*`, `senha*`, `*.key`, `*.pem`, `*credenc*`, `*token*`). Lista no topo do script, fácil de editar.
2. Para cada `.md`: título (frontmatter `title` ou nome do arquivo), área (primeira pasta; raiz = `outros`), tags, aliases, `status`, data de alteração (mtime), hub (tag `hub`).
3. Links: regex `[[alvo]]`, `[[alvo|texto]]`, `[[alvo#seção]]` no frontmatter e no corpo. Resolve por nome de arquivo e aliases (sem diferenciar maiúsculas). Sem duplicatas, sem autolink.
4. Grau: nº de ligações de cada nota (entrada + saída).
5. Projetos ativos: itens da seção `## Ativos` de `projetos/index.md`.
6. Sessões: linhas de `## Registro de Sessões` do `memory.md` no formato `data · feito · próximo`, as 10 mais recentes, cada campo cortado em 160 caracteres.
7. Histórico de 30 dias: nº de notas alteradas por dia (pelo mtime).
8. Grava `data.json` e `data.js` e imprime resumo: notas, links, não resolvidos, ignorados.

## 4. Formato de dados

```json
{
  "gerado_em": "2026-12-15T10:00:00",
  "vault": "Reynas",
  "areas": [{"id": "projetos", "nome": "Projetos", "cor": "#FF7A59", "notas": 18}],
  "notas": [{
    "id": "projetos/Save do Toddy",
    "titulo": "Save do Toddy",
    "area": "projetos",
    "tags": ["youtube"],
    "hub": false,
    "status": "ativo",
    "alterada": "2026-12-14",
    "grau": 12,
    "obsidian": "obsidian://open?vault=Reynas&file=projetos%2FSave%20do%20Toddy"
  }],
  "links": [["projetos/Save do Toddy", "pesquisa/IA e Automação"]],
  "projetos_ativos": ["Save do Toddy", "Prospeccao RadixG"],
  "sessoes": [{"data": "2026-12-15", "feito": "...", "proximo": "..."}],
  "alteradas_30d": [{"dia": "2026-11-16", "n": 3}]
}
```

Cores: projetos `#FF7A59`, dados `#4895EF`, sistemas `#4CC9F0`, pesquisa `#9D8DF1`, segurança `#EF476F`, pessoal `#80ED99`, hubs dourado `#FFC857`. Áreas sem cor definida (diario, inbox, arquivo, Clippings, outros) ficam em tons de cinza-azulado, mais apagadas.

## 5. Página (`index.html`)

Estrutura de arquivos (scripts clássicos, namespace `window.SB`):

```
index.html
css/estilo.css
js/config.js        cores, tamanhos, velocidades
js/layout.js        posição das áreas e das notas (semente fixa)
js/buracoNegro.js   esfera, disco de acreção, anel de fótons
js/fundo.js         estrelas distantes, nebulosa, cometas em arco
js/estrelas.js      notas (Points + shader) e ligações (LineSegments)
js/interacao.js     hover, clique, foco de câmera, rótulos
js/painel.js        painel de detalhes e lista de páginas
js/home.js          cartões e gráficos da Home
js/app.js           monta tudo e roda o loop
vendor/three/       three.min.js, OrbitControls, EffectComposer, UnrealBloomPass
```

### Cena
- Buraco negro: esfera preta; disco de acreção num `RingGeometry` com shader (ruído girando, mais claro de um lado para imitar o efeito Doppler); um anel vertical voltado à câmera para imitar a lente gravitacional (visual "Interstellar" das referências); bloom.
- Galáxia: cada área é um aglomerado numa posição de um anel inclinado em volta do centro. Notas espalhadas em volta do centro da área; hubs mais perto do miolo e maiores. Uma passada curta de força puxa notas ligadas para perto.
- Notas: um único `THREE.Points` com shader (brilho redondo, tamanho pelo grau, cor por área). Hubs maiores e dourados.
- Ligações: um único `LineSegments`, quase transparente. No clique, as ligações da nota acendem (atualiza o buffer de cor).
- Fundo: campo de estrelas distantes, nebulosa suave, cometas em arco animados.
- Rotação lenta automática; pausa ao interagir.

### Interface (sem emoji, ícones em SVG simples)
- Topo: título "Second Brain" e fps à esquerda; botão Home no meio; botão Páginas à direita (lista com busca).
- Rótulos de área (nome + nº de notas) como HTML posicionado sobre a cena.
- Hover: nome da nota ao lado do cursor.
- Clique: câmera voa até a nota, ligações acendem, painel mostra título, área, tags, data, nº de links, lista de ligações (clicáveis) e botão "Abrir no Obsidian".
- Barra inferior: zoom -, zoom +, recentralizar, pausar rotação, tela cheia.
- Home sobreposta (vidro escuro, como a 3ª referência): cartões (notas, ligações, hubs, projetos ativos, alteradas na semana); gráfico de alteradas nos últimos 30 dias; notas por área (clique voa até a área); mais conectadas (clique abre a nota); últimas sessões.
- Mobile-first: no celular, painel vira folha de baixo, Home em coluna única, toque para girar e pinça para zoom.
- localStorage: guarda preferências (rotação pausada, Home aberta ou não, última nota).

### Desempenho
- ~320 notas hoje; a arquitetura aguenta alguns milhares (um draw call para notas, um para links).
- Pixel ratio limitado a 2; bloom em meia resolução no celular.

## 6. Segurança e privacidade
- `data.json`/`data.js` têm títulos e sessões pessoais: estão no `.gitignore`.
- O repositório público terá um `exemplo/` com um vault fictício para quem quiser testar.
- Capturas no README com nomes de terceiros censurados.
- Auditoria de segurança (skill security-audit) ao fim da fase 1 e antes de qualquer publicação.
- Fase 1 auditada (2026-12-15): sem achados. O `data.js` é JSON puro carregado por `<script src>` (não inline), então `</script>` em título não quebra nada.
- Regras para as fases 2 a 5, vindas da auditoria: título, tag e texto de sessão entram na página só por `textContent` (nunca `innerHTML`); o botão do Obsidian só aceita URL que comece com `obsidian://open?`.

## 7. Fases

1. `gerar.py` + testes com vault de exemplo.
2. Cena base: fundo, buraco negro, bloom, controles de câmera.
3. Notas, layout por área, ligações, rótulos. **Feita** (2026-12-15): estrelas em 1 draw call, ligações em 1, rótulos HTML, sincronia ao vivo com `gerar.py --observar`. Conferida no navegador: 308 estrelas e 1279 ligações, criação de nota aparece em ~2 s, ~30 fps no painel embutido.
4. Interação: hover, clique com voo de câmera, painel, Obsidian, lista de páginas com busca. **Implementada** (2026-12-15), conferência manual restante em `docs/verificacao-fase4.md`.
5. Home com cartões e gráficos.
6. Ajuste fino: mobile, desempenho, capturas no README.
7. (fase 2 do projeto) Empacotar como app.

## 8. Testes
- `tests/test_gerar.py` (unittest, sem dependência) sobre `exemplo/`: exclusões funcionam, links resolvem por nome e alias, hubs detectados, sessões lidas, e nenhum trecho de corpo de nota aparece no `data.json`.
- Página: conferência visual no navegador embutido, desktop e celular, e console sem erros.
