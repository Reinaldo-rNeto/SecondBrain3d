# Second Brain 3D

Visualizador 3D, com visual de galáxia, de um vault do Obsidian. Um script Python lê só os metadados das notas (título, pasta, tags, data, ligações) e uma página Three.js, que funciona offline, mostra as notas como estrelas em volta de um buraco negro.

## Como rodar

```powershell
python gerar.py
```

Por padrão ele lê o vault em `C:\Users\kingo\Documents\Reynas` e grava `data.json` e `data.js` na pasta do projeto. Para outro vault ou outra pasta de saída:

```powershell
python gerar.py --vault "C:\caminho\do\vault" --saida .
```

Testes (rodam sobre o vault fictício em `exemplo/`):

```powershell
python -m unittest discover -s tests -v
```

Para a cena acompanhar o vault ao vivo, deixe o observador rodando em outro terminal e abra o `index.html`. Ele regrava `data.js` quando uma nota muda e a página recarrega os dados sozinha em poucos segundos (o canto superior mostra "atualizado há Xs", ou "observador desligado" se ele parar):

```powershell
python gerar.py --observar
```

Depois dê duplo clique no `index.html`. Ele abre por `file://`, sem servidor e sem internet: o Three.js r147 já está em `vendor/three/`. Arraste para girar a câmera e use a roda do mouse ou o gesto de pinça para dar zoom. A rotação automática volta 4 s depois que você solta.

Para ajustar cores, tamanhos e velocidades, edite `js/config.js` e recarregue a página.

## Interação

Passe o mouse sobre uma estrela para ver o título. Clique (ou toque) para a câmera voar até ela: as ligações acendem e o painel mostra título, área, tags, data, ligações, notas ligadas e o botão para abrir no Obsidian. Clique numa nota ligada para pular para ela. Esc, clique no vazio ou "Fechar" voltam a câmera. O botão "Páginas" abre a lista com busca por título, área e tag (com ou sem acento). Teste das funções de busca: `node tests/test_busca.js`.

## Telas

Fase 5 (Home de abertura com cartões, gráfico dos últimos 30 dias e notas por área; "Explorar" ou Esc fecha e mostra a galáxia).

| Home no desktop | Galáxia no desktop |
|---|---|
| ![Home no desktop](docs/img/fase5-home-desktop.png) | ![Galáxia no desktop](docs/img/fase5-galaxia-desktop.png) |

| Home no celular | Galáxia no celular |
|---|---|
| ![Home no celular](docs/img/fase5-home-celular.png) | ![Galáxia no celular](docs/img/fase5-galaxia-celular.png) |

Fase 3 (cada nota é uma estrela, agrupada por área, com ligações entre notas e rótulos por área; os rótulos são HTML e não aparecem nas capturas do canvas).

| Desktop | Celular |
|---|---|
| ![Notas como estrelas no desktop](docs/img/fase3-desktop.png) | ![Notas como estrelas no celular](docs/img/fase3-celular.png) |

Fase 2 (cena base: buraco negro, estrelas, nebulosa e cometas).

| Desktop | Celular |
|---|---|
| ![Cena base no desktop](docs/img/fase2-desktop.png) | ![Cena base no celular](docs/img/fase2-celular.png) |
