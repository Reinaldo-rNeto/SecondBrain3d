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

Depois abra o `index.html` no navegador.

## Telas

(capturas reais entram aqui quando a primeira versão estiver rodando)
