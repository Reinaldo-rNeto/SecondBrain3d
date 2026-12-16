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

Depois dê duplo clique no `index.html`. Ele abre por `file://`, sem servidor e sem internet: o Three.js r147 já está em `vendor/three/`. Arraste para girar a câmera e use a roda do mouse ou o gesto de pinça para dar zoom. A rotação automática volta 4 s depois que você solta.

Para ajustar cores, tamanhos e velocidades, edite `js/config.js` e recarregue a página.

## Telas

Fase 2 (cena base: buraco negro, estrelas, nebulosa e cometas; as notas entram na fase 3).

| Desktop | Celular |
|---|---|
| ![Cena base no desktop](docs/img/fase2-desktop.png) | ![Cena base no celular](docs/img/fase2-celular.png) |
