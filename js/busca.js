/*
  Second Brain 3D: funções puras de escolha e busca (fase 4).

  O que faz: SB.busca.maisProximo escolhe a estrela sob o ponteiro (em pixels de tela),
  SB.busca.vizinhos lista as notas ligadas a uma nota e SB.busca.filtrarNotas filtra a lista de páginas.

  Como usar: carregar antes de painel.js e interacao.js. Testes: node tests/test_busca.js

  Perguntas rápidas:
  - Por que separado? Não toca em WebGL nem DOM, então roda em Node e fica fácil de testar.
  - Como a busca ignora acento? Normaliza para NFD e remove as marcas combinantes.
*/
window.SB = window.SB || {};

SB.busca = (function () {
  'use strict';

  // Minúsculas e sem acento: "Segurança" vira "seguranca"
  function normalizar(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // Estrela mais próxima de (x, y) dentro de raio px; null se nenhuma
  function maisProximo(pontos, x, y, raio) {
    var melhor = null, menor = raio * raio;
    for (var i = 0; i < pontos.length; i++) {
      var dx = pontos[i].x - x, dy = pontos[i].y - y, d2 = dx * dx + dy * dy;
      if (d2 <= menor) { menor = d2; melhor = pontos[i].id; }
    }
    return melhor;
  }

  // Ids ligados a `id`, sem repetir e sem a própria nota
  function vizinhos(links, id) {
    var vistos = {}, saida = [];
    (links || []).forEach(function (l) {
      var outro = l[0] === id ? l[1] : (l[1] === id ? l[0] : null);
      if (outro !== null && outro !== id && !vistos[outro]) { vistos[outro] = true; saida.push(outro); }
    });
    return saida;
  }

  // Filtra por título, nome da área ou tag; mais ligações primeiro, depois ordem alfabética
  function filtrarNotas(notas, termo, nomeArea) {
    var t = normalizar(termo).trim();
    var lista = (notas || []).filter(function (n) {
      if (!t) return true;
      var alvo = normalizar(n.titulo) + ' ' + normalizar((nomeArea || {})[n.area] || n.area) + ' ' +
        normalizar((n.tags || []).join(' '));
      return alvo.indexOf(t) !== -1;
    });
    lista.sort(function (a, b) {
      return (b.grau || 0) - (a.grau || 0) || String(a.titulo).localeCompare(String(b.titulo), 'pt-BR');
    });
    return lista;
  }

  // Há quanto tempo a nota mudou: "há 39 min", "há 5 h", "há 3 dias" ou a data.
  // mtime = segundos (campo do data.js); sem ele só existe o dia, e aí não invento minuto.
  function haQuanto(nota, agoraMs) {
    var seg = typeof nota.mtime === 'number' ? agoraMs / 1000 - nota.mtime : null;
    if (seg !== null && seg < 60) return 'agora mesmo';
    if (seg !== null && seg < 3600) return 'há ' + Math.floor(seg / 60) + ' min';
    if (seg !== null && seg < 86400) return 'há ' + Math.floor(seg / 3600) + ' h';
    var p = String(nota.alterada || '').split('-');
    if (p.length !== 3) return '';
    var h = new Date(agoraMs), dias = Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(+p[0], p[1] - 1, +p[2])) / 864e5);
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'ontem';
    return dias < 30 ? 'há ' + dias + ' dias' : 'em ' + p[2] + '/' + p[1] + '/' + p[0];
  }

  return { haQuanto: haQuanto, maisProximo: maisProximo, vizinhos: vizinhos, filtrarNotas: filtrarNotas };
})();
