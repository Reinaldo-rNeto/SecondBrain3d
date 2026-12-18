/*
  Testes do js/home.js (só a parte pura: SB.resumoHome, sem DOM nem WebGL).
  Como rodar (na pasta do projeto): node tests/test_home.js
*/
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const raiz = path.resolve(__dirname, '..');
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'js/home.js'), 'utf8'), ctx, { filename: 'js/home.js' });
const H = ctx.SB.resumoHome;
const arr = (x) => Array.from(x);

const dados = {
  areas: [
    { id: 'projetos', nome: 'Projetos', cor: '#FF7A59' },
    { id: 'dados', nome: 'Dados', cor: '#4895EF' },
    { id: 'vazia', nome: 'Vazia', cor: '#ffffff' }
  ],
  notas: [
    { id: 'a', titulo: 'A', area: 'projetos', hub: true, grau: 9 },
    { id: 'b', titulo: 'B', area: 'dados', hub: false, grau: 3 },
    { id: 'c', titulo: 'C', area: 'dados', hub: false, grau: 5 },
    { id: 'd', titulo: 'D', area: 'dados', hub: false, grau: 0 }
  ],
  links: [['a', 'b'], ['a', 'c']],
  projetos_ativos: ['P1', 'P2'],
  alteradas_7d: 4,
  alteradas_30d: [{ dia: '2026-12-01', n: 2 }, { dia: '2026-12-02', n: 7 }],
  sessoes: [
    { data: '2026-12-10', feito: 'x', proximo: 'y' },
    { data: '2026-12-15', feito: 'novo', proximo: 'z' }
  ]
};

const r = H(dados);
assert.strictEqual(r.notas, 4);
assert.strictEqual(r.ligacoes, 2);
assert.strictEqual(r.hubs, 1);
assert.strictEqual(r.projetosAtivos, 2);
assert.strictEqual(r.alteradasSemana, 4);

// por área: maior primeiro, áreas sem nota ficam fora
assert.deepStrictEqual(arr(r.porArea).map((a) => [a.id, a.n]), [['dados', 3], ['projetos', 1]]);
assert.strictEqual(r.porArea[0].cor, '#4895EF');

// mais conectadas: por grau decrescente, sem grau 0, respeitando o limite
assert.deepStrictEqual(arr(r.maisConectadas).map((n) => n.id), ['a', 'c', 'b']);
assert.strictEqual(H(dados, { limiteConectadas: 2 }).maisConectadas.length, 2);

// sessões: mais recente primeiro
assert.deepStrictEqual(arr(r.sessoes).map((s) => s.data), ['2026-12-15', '2026-12-10']);

// série dos 30 dias e o maior valor (para a escala do gráfico)
assert.strictEqual(r.serie.length, 2);
assert.strictEqual(r.maxSerie, 7);

// dados vazios ou ausentes não quebram
const v = H(null);
assert.strictEqual(v.notas, 0);
assert.deepStrictEqual(arr(v.porArea), []);
assert.strictEqual(v.maxSerie, 1, 'escala mínima 1 evita divisão por zero');

console.log('test_home.js: ok');
