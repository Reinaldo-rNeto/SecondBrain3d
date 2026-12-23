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
const casos = [];
const caso = (nome, fn) => casos.push([nome, fn]);

const R = (p) => Math.hypot(p[0], p[2]);           // distância ao centro, no plano dos anéis
const cfg = SB.config.layout;

caso('cada_area_no_seu_anel', () => {
  const L = SB.calcularLayout(dados({ pesquisa: 60, projetos: 40, novidade: 5 }));
  const perto = (id, raio) => Object.keys(L.notas).filter((k) => k.startsWith(id + '/')).forEach((k) => {
    assert.ok(Math.abs(R(L.notas[k]) - raio) <= cfg.espessura, k);
  });
  perto('pesquisa', cfg.anelPesquisa.raio);
  perto('projetos', cfg.anelAreas);
  perto('novidade', cfg.extra.raio);               // área fora da config vai para a órbita de fora
});

caso('nota_dentro_do_setor_da_area', () => {
  const L = SB.calcularLayout(dados({ dados: 50 }));
  const [ini, larg] = cfg.setores.dados;
  Object.values(L.notas).forEach((p) => {
    const ang = (Math.atan2(p[2], p[0]) * 180 / Math.PI + 360) % 360;
    assert.ok(ang >= ini - 1e-6 && ang <= ini + larg + 1e-6);
  });
});

caso('setores_nao_se_sobrepoem', () => {
  const s = Object.values(cfg.setores).sort((a, b) => a[0] - b[0]);
  s.forEach((x, i) => assert.ok(x[0] + x[1] <= (i + 1 < s.length ? s[i + 1][0] : 360)));
});

caso('posicao_estavel_quando_outras_notas_mudam', () => {
  const a = SB.calcularLayout(dados({ pesquisa: 30, projetos: 5 }));
  const b = SB.calcularLayout(dados({ pesquisa: 90, projetos: 3, nova: 8 }));
  ['projetos/n2', 'pesquisa/n7'].forEach((id) => assert.deepStrictEqual(a.notas[id], b.notas[id]));
});

caso('centro_da_area_fica_em_cima_do_anel', () => {
  const L = SB.calcularLayout(dados({ pesquisa: 5, projetos: 5, nova: 1 }));
  L.areas.forEach((a) => assert.ok(R(a.centro) > cfg.hubs.raioMax, a.id)); // nunca no globo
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

caso('hub_fica_perto_do_globo', () => {
  const hubs = {};
  for (let i = 0; i < 20; i++) hubs['pesquisa/n' + i] = true;
  const L = SB.calcularLayout(dados({ pesquisa: 200 }, hubs));
  Object.keys(hubs).forEach((id) => {
    const r = R(L.notas[id]);
    assert.ok(r >= cfg.hubs.raioMin && r <= cfg.hubs.raioMax);
    assert.ok(r > SB.config.globo.raio);
  });
});

caso('nota_muito_ligada_fica_perto_do_globo_mesmo_sem_a_tag', () => {
  const d = dados({ pesquisa: 5 });
  d.notas[0].grau = cfg.hubs.grauMin;
  const L = SB.calcularLayout(d);
  assert.ok(R(L.notas['pesquisa/n0']) <= cfg.hubs.raioMax);
  assert.ok(R(L.notas['pesquisa/n1']) > cfg.hubs.raioMax);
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
