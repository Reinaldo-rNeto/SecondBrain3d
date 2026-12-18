# Verificação da Fase 4 (interação)

Página aberta por servidor local (`python -m http.server 8765 --bind 127.0.0.1`), conferida no navegador do painel embutido (viewport 587x585, que já ativa o layout de celular) via console (`SB.app.interacao`).

## Testes automáticos
- `node tests/test_busca.js`: ok
- `node tests/test_layout.js`: ok
- `node --check` em todos os `js/*.js`: sem erro

## Conferido
- [x] Página carrega e o botão "Páginas" aparece; sem erro de console com o servidor no ar.
- [x] Seleção por `SB.app.interacao.selecionar(id)`: painel abre com título, área, data, ligações e notas ligadas. Nota "memory": 7 ligações e 7 notas ligadas (igual ao `grau`).
- [x] Esc fecha o painel e limpa a seleção.
- [x] Lista de páginas: 617 itens; busca "seguranca" e "segurança" dão o mesmo resultado (16); busca sem resultado mostra "Nenhuma página encontrada".
- [x] Clicar num item da lista fecha a lista, seleciona a estrela e abre o painel.
- [x] Painel como bottom sheet e lista em tela cheia em largura estreita; campo de busca com 16 px (sem zoom ao focar).
- [x] `gerar.py` e formato do `data.js` sem mudança.

## Conferido em 2026-12-18 (eventos de ponteiro simulados no console)
- [x] Hover: título aparece em `#dica` e o cursor vira `pointer`; fora da estrela volta a `auto`.
- [x] Emulação 390x844: arrastar sobre a estrela não seleciona; toque curto seleciona e abre o painel como bottom sheet.
- [x] "Abrir no Obsidian": o `href` do painel é igual ao campo `obsidian` da nota (`obsidian://open?vault=Reynas&file=CLAUDE`).
- [x] Dados novos (`aoDados`): editar o título atualiza o painel; remover a nota fecha o painel e limpa a seleção.

## Ainda não conferido (fazer à mão)
- [ ] Pinça no celular real não seleciona.
- [ ] Apagar ou renomear uma nota de verdade com `gerar.py --observar` rodando (só testado via `aoDados`).
- [ ] Capturas reais em `docs/img/` (`fase4-painel-desktop.png`, `fase4-lista-desktop.png`, `fase4-painel-celular.png`).

## Observação
Alguns títulos da lista aparecem com caracteres quebrados (ex.: "AplicaÃ§Ãµes"). Vêm do título gravado na própria nota do vault, não do código da fase 4.
