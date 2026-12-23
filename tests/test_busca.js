/*
  Testes do js/busca.js (funções puras, sem WebGL nem DOM).
  Como rodar (na pasta do projeto): node tests/test_busca.js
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
vm.runInContext(fs.readFileSync(path.join(raiz, 'js/busca.js'), 'utf8'), ctx, { filename: 'js/busca.js' });
const B = ctx.SB.busca;
// Arrays criados dentro do vm têm outro prototype; Array.from traz para o realm do teste
const arr = (x) => Array.from(x);

// maisProximo: escolhe a estrela mais perto do ponteiro dentro do raio
const pontos = [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 110, y: 100 }, { id: 'c', x: 300, y: 300 }];
assert.strictEqual(B.maisProximo(pontos, 108, 100, 18), 'b');
assert.strictEqual(B.maisProximo(pontos, 101, 100, 18), 'a');
assert.strictEqual(B.maisProximo(pontos, 200, 200, 18), null, 'fora do raio não escolhe nada');
assert.strictEqual(B.maisProximo([], 0, 0, 18), null, 'lista vazia');

// vizinhos: ids ligados à nota, sem repetir e sem ela mesma
const links = [['a', 'b'], ['c', 'a'], ['a', 'b'], ['x', 'y'], ['a', 'a']];
assert.deepStrictEqual(arr(B.vizinhos(links, 'a')).sort(), ['b', 'c']);
assert.deepStrictEqual(arr(B.vizinhos(links, 'z')), []);
assert.deepStrictEqual(arr(B.vizinhos(null, 'a')), []);

// filtrarNotas: sem acento, sem maiúscula, casa título, área e tag; mais ligações primeiro
const notas = [
  { id: '1', titulo: 'Segurança de API', area: 'seguranca', tags: ['api'], grau: 2 },
  { id: '2', titulo: 'Pipeline de dados', area: 'dados', tags: ['seguranca'], grau: 5 },
  { id: '3', titulo: 'Diário', area: 'diario', tags: [], grau: 0 }
];
const areas = { seguranca: 'Segurança', dados: 'Dados', diario: 'Diário' };
assert.deepStrictEqual(B.filtrarNotas(notas, 'SEGURANCA', areas).map((n) => n.id), ['2', '1']);
assert.deepStrictEqual(B.filtrarNotas(notas, 'diario', areas).map((n) => n.id), ['3']);
assert.deepStrictEqual(B.filtrarNotas(notas, '', areas).map((n) => n.id), ['2', '1', '3'], 'termo vazio lista tudo');
assert.deepStrictEqual(arr(B.filtrarNotas(notas, 'inexistente', areas)), []);

// haQuanto: minutos e horas só quando existe mtime; sem ele, só o dia
const agora = new Date(2026, 11, 23, 15, 0, 0).getTime(), s0 = agora / 1000;
assert.strictEqual(B.haQuanto({ mtime: s0 - 39 * 60, alterada: '2026-12-23' }, agora), 'há 39 min');
assert.strictEqual(B.haQuanto({ mtime: s0 - 5 * 3600, alterada: '2026-12-23' }, agora), 'há 5 h');
assert.strictEqual(B.haQuanto({ alterada: '2026-12-23' }, agora), 'hoje');
assert.strictEqual(B.haQuanto({ alterada: '2026-12-22' }, agora), 'ontem');
assert.strictEqual(B.haQuanto({ alterada: '2026-12-20' }, agora), 'há 3 dias');
assert.strictEqual(B.haQuanto({ alterada: '2026-01-02' }, agora), 'em 02/01/2026');
assert.strictEqual(B.haQuanto({}, agora), '');

console.log('test_busca: ok');
