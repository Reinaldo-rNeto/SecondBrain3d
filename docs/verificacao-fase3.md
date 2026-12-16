# Verificação da Fase 3 (roteiros manuais)

WebGL não roda no Node, então estas conferências são feitas no navegador, com a página aberta por
servidor local (`python -m http.server 8000` na pasta do projeto, depois `http://localhost:8000/index.html`).
O painel embutido não carrega scripts por `file://`.

## Tarefa 3: estrelas e ligações

No console do navegador (depois da Tarefa 6 expor `SB.app.estrelas`):

```js
var c = SB.app.estrelas.contagem();
var ids = new Set(VAULT_DATA.notas.map(n => n.id));
var ligOk = VAULT_DATA.links.filter(l => ids.has(l[0]) && ids.has(l[1])).length;
console.log(c, VAULT_DATA.notas.length, ligOk);
```

Esperado: `c.estrelas === VAULT_DATA.notas.length` e `c.linhas === ligOk`, console sem erros.

Dados vazios (não deve dar erro, estrelas apagam):

```js
SB.app.estrelas.aplicarDados({ areas: [], notas: [], links: [] });
SB.app.estrelas.contagem(); // { estrelas: 0, linhas: 0 }
```

Depois recarregar a página (F5) para voltar ao vault real.

## Tarefa 4: rótulos das áreas

Depois da Tarefa 6: cada área mostra um rótulo HTML (classe `.rotulo-area`) que segue a câmera ao
girar e dar zoom. Conferir que o texto acompanha a área e some quando ela fica atrás da câmera.

## Tarefa 5: sincronia com o vault

Em dois terminais, na pasta do projeto:

```
python gerar.py --observar
python -m http.server 8000
```

1. Abrir `http://localhost:8000/index.html`. O elemento `#sync` mostra "atualizado há Xs".
2. Criar uma nota nova em `inbox/` do vault. Em até ~3 s uma estrela nova aparece, sem recarregar a
   página e sem as outras estrelas se moverem.
3. Apagar a nota: a estrela some, as demais continuam no lugar.
4. Parar o observador (Ctrl+C no primeiro terminal). Em ~15 s `#sync` passa a mostrar
   "observador desligado". Religar: volta a "atualizado".
