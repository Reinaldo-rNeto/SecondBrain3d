/*
  Testes do js/layout.js (função pura, sem WebGL).

  Como rodar (na pasta do projeto):
    node tests/test_layout.js

  Perguntas rápidas:
  - Por que vm? Os scripts são clássicos (window.SB), não módulos; o vm carrega
    config.js e layout.js num contexto com window próprio, igual ao navegador.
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
['js/config.js', 'js/layout.js'].forEach((f) => {
  vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx, { filename: f });
});
const SB = ctx.SB;

// Monta dados sintéticos: { area: quantidade } e hubs opcionais
function dados(areas, hubs) {
  const notas = [];
  Object.keys(areas).forEach((a) => {
    for (let i = 0; i < areas[a]; i++) {
      notas.push({ id: a + '/n' + i, titulo: 'n' + i, area: a, hub: !!(hubs && hubs[a + '/n' + i]), grau: i % 5 });
    }
  });
  return {
    areas: Object.keys(areas).map((a) => ({ id: a, nome: a, cor: '#fff', notas: areas[a] })),
    notas: notas, links: []
  };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const casos = [];
const caso = (nome, fn) => casos.push([nome, fn]);

caso('raio_proporcional_a_raiz', () => {
  const L = SB.calcularLayout(dados({ pesquisa: 100, projetos: 1 }));
  const c = SB.config.layout;
  const r = {};
  L.areas.forEach((a) => { r[a.id] = a.raio; });
  assert.ok(Math.abs(r.pesquisa - (c.raioBase + c.raioPorRaiz * 10)) < 1e-9);
  assert.ok(Math.abs(r.projetos - (c.raioBase + c.raioPorRaiz)) < 1e-9);
  // 100x mais notas dá bem menos que 100x de raio (com a raiz e a base: 4,6x)
  assert.ok(r.pesquisa < 10 * r.projetos);
});

caso('posicao_estavel_e_sem_mudar_angulo', () => {
  const d1 = dados({ pesquisa: 30, projetos: 5 });
  const d2 = dados({ pesquisa: 30, projetos: 5 });
  const a = SB.calcularLayout(d1), b = SB.calcularLayout(d2);
  assert.deepStrictEqual(a.notas['projetos/n2'], b.notas['projetos/n2']);
  // remover outras notas da mesma área só escala o raio: a direção a partir do centro é a mesma
  const d3 = dados({ pesquisa: 30, projetos: 3 });
  const c = SB.calcularLayout(d3);
  const cen = (L) => L.areas.find((x) => x.id === 'projetos').centro;
  const dir = (L) => {
    const p = L.notas['projetos/n2'], o = cen(L);
    const v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    const m = Math.hypot(v[0], v[1], v[2]);
    return v.map((x) => x / m);
  };
  dir(a).forEach((x, i) => assert.ok(Math.abs(x - dir(c)[i]) < 1e-9));
  assert.deepStrictEqual(cen(a), cen(c));
});

caso('area_nova_nao_move_as_outras', () => {
  const a = SB.calcularLayout(dados({ pesquisa: 10, dados: 4 }));
  const b = SB.calcularLayout(dados({ pesquisa: 10, dados: 4, zzNova: 3, aaNova: 2 }));
  ['pesquisa', 'dados'].forEach((id) => {
    assert.deepStrictEqual(a.areas.find((x) => x.id === id).centro, b.areas.find((x) => x.id === id).centro);
  });
});

caso('todas_as_notas_tem_posicao', () => {
  const d = dados({ pesquisa: 7, desconhecida: 3 });
  d.notas.push({ id: 'solta', titulo: 'solta', area: 'outros', hub: false, grau: 0 });
  const L = SB.calcularLayout(d);
  assert.strictEqual(Object.keys(L.notas).length, d.notas.length);
  Object.values(L.notas).forEach((p) => p.forEach((x) => assert.ok(Number.isFinite(x))));
  assert.ok(L.areas.find((a) => a.id === 'outros'), 'área vinda só das notas também existe');
});

caso('hub_fica_perto_do_miolo', () => {
  const hubs = {};
  for (let i = 0; i < 20; i++) hubs['pesquisa/n' + i] = true;
  const d = dados({ pesquisa: 200 }, hubs);
  const L = SB.calcularLayout(d);
  const c = L.areas[0].centro;
  const media = (filtro) => {
    const ns = d.notas.filter(filtro);
    return ns.reduce((s, n) => s + dist(L.notas[n.id], c), 0) / ns.length;
  };
  assert.ok(media((n) => n.hub) < media((n) => !n.hub));
});

caso('dados_vazios', () => {
  const L = SB.calcularLayout({ areas: [], notas: [], links: [] });
  // JSON porque os objetos vêm de outro contexto vm (protótipos diferentes)
  assert.strictEqual(JSON.stringify(L.areas), '[]');
  assert.strictEqual(JSON.stringify(L.notas), '{}');
});

let falhas = 0;
casos.forEach(([nome, fn]) => {
  try { fn(); console.log('ok   ' + nome); } catch (e) { falhas++; console.log('FAIL ' + nome + ': ' + e.message); }
});
process.exit(falhas ? 1 : 0);
