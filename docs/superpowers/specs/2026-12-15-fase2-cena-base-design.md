# Fase 2 — Cena base (design curto)

Aprovado em 2026-12-15.

## Intenção
Montar a base visual da galáxia: fundo, buraco negro, bloom e câmera. É o palco das fases 3 a 5 (notas, interação, Home). Nada de dados do vault ainda.

## Objetivos
- Buraco negro: esfera preta, disco de acreção com shader (ruído girando, mais claro de um lado, efeito Doppler) e anel vertical sempre virado para a câmera (lente gravitacional).
- Fundo: campo de estrelas distantes, nebulosa suave, cometas em arco.
- Bloom com `UnrealBloomPass`.
- `OrbitControls` com rotação lenta automática que pausa ao interagir e volta depois de alguns segundos parado.
- Pixel ratio no máximo 2; bloom em meia resolução no celular.

## Referência visual (vídeo enviado pelo Reynas em 2026-12-15, "quero igualzinho")
- Paleta quase monocromática: estrelas e ligações brancas/cinza-claras sobre preto; a única cor quente é o buraco negro. Substitui as cores por área da seção 4 do PLANO (decisão a revisar na fase 3).
- Buraco negro estilo Interstellar: disco fino quase de perfil, dourado-branco, estourando de brilho no lado esquerdo; anel de fótons fino em volta da esfera preta; halo escuro granulado em volta (poeira).
- Nebulosa: fumaça cinza suave, não roxa.
- Cometas: arcos longos e finos em volta da cena, quase concêntricos ao centro, cabeça brilhante e cauda que some.
- Pílula "Home" logo abaixo do buraco negro e botão "Home" no canto superior esquerdo (fases 4 e 5).
- Home em vidro escuro com cartões e gráficos roxos, cor dos gráficos escolhível (fase 5).

## Fora do escopo
Notas, ligações, rótulos, painel, Home, barra de botões (fases 3 a 5).

## Restrições
- Abre por duplo clique (`file://`): scripts clássicos, sem módulos ES, sem CDN, sem servidor.
- Three.js r147 salvo em `vendor/three/` (baixado uma vez do pacote npm `three@0.147.0`).
- Sem emoji na interface. Mobile-first.

## Abordagens consideradas
1. **r147 em scripts clássicos (escolhida):** funciona em `file://` sem build.
2. Three.js atual com módulos ES: bloqueado em `file://`.
3. Three.js atual empacotado com esbuild: exige Node.

## Arquivos
```
index.html
css/estilo.css
js/config.js        cores, tamanhos, velocidades
js/buracoNegro.js   esfera, disco, anel de lente
js/fundo.js         estrelas, nebulosa, cometas
js/app.js           renderer, câmera, controles, bloom, loop
vendor/three/       three.min.js + extras
```
Tudo pendurado em `window.SB`.

## Verificação
Sem teste automático de JS (sem Node). Abrir por `file://` no navegador: console sem erro, fps estável, prints no desktop e no celular.
