/*
  Second Brain 3D: busca do topo, painel de ajustes e atalhos do teclado.

  O que faz: SB.criarAjustes({ aoAplicar(valores), aoEscolher(id), passeio, embutido }) devolve
  { valores(), definirDados(dados), esconder(sim), fecharBusca() }.
  - Busca: caixa no alto; "/" leva o cursor até ela; setas e Enter escolhem.
  - Ajustes: painel à direita. Cada opção muda a cena na hora e fica guardada neste navegador.

  Como usar: criado pelo app.js. Os elementos vêm do index.html.

  Perguntas rápidas:
  - Onde ficam guardados? No localStorage (chave sb3d-ajustes). Se o navegador bloquear, a página funciona
    igual e só não lembra na próxima vez.
  - Esconder uma área apaga notas? Não: ela só deixa de ser desenhada.
  - Por que o painel some quando abro uma nota? Os dois ficam no lado direito; a nota tem prioridade.
*/
window.SB = window.SB || {};

SB.criarAjustes = function (ops) {
  'use strict';

  var CHAVE = 'sb3d-ajustes';
  var largo = window.innerWidth >= 1100;
  // Valores de fábrica. No celular não há mouse, então os nomes das áreas já começam ligados.
  var val = { painel: largo && !ops.embutido, areas: !matchMedia('(hover: hover)').matches, perto: true, linhas: true, dicas: true, passeio: 0, qualidade: 'equilibrada', fora: [] };
  try {
    var g = JSON.parse(localStorage.getItem(CHAVE) || '{}');
    Object.keys(val).forEach(function (k) {
      if (typeof g[k] === typeof val[k] && Array.isArray(g[k]) === Array.isArray(val[k])) val[k] = g[k];
    });
  } catch (e) { /* sem armazenamento ou texto estragado: fica com os valores de fábrica */ }
  if (ops.embutido || !largo) val.painel = false;

  var elA = document.getElementById('ajustes'), btn = document.getElementById('btn-ajustes');
  var dados = { notas: [], areas: [] }, escondido = false;

  function el(tag, classe, texto, pai) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    if (pai) pai.appendChild(e);
    return e;
  }

  function mudar(k, v) {
    val[k] = v;
    try { localStorage.setItem(CHAVE, JSON.stringify(val)); } catch (e) { /* segue sem lembrar */ }
    montar();
    ops.aoAplicar(val);
  }

  // Linha com botões: um deles fica marcado
  function opcoes(pai, titulo, lista, atual, aoEscolher) {
    el('h4', '', titulo, pai);
    var l = el('div', 'aj-op', null, pai);
    lista.forEach(function (o) {
      var b = el('button', '', o[1], l);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(o[0] === atual));
      b.addEventListener('click', function () { aoEscolher(o[0]); });
    });
  }
  function chave(pai, titulo, k, tecla) {
    var b = el('button', 'aj-chave', null, pai);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(val[k]));
    el('span', '', titulo + (tecla ? '  ' + tecla : ''), b);
    el('i', '', val[k] ? 'LIG' : 'DESL', b);
    b.addEventListener('click', function () { mudar(k, !val[k]); });
  }
  function secao(nome) {
    var s = el('section', '', null, elA);
    el('h3', '', nome, s);
    return s;
  }

  function montar() {
    var rol = elA.scrollTop;
    elA.textContent = '';
    el('h2', '', 'Ajustes', elA);

    var s = secao('Passeio');
    opcoes(s, 'Quando parado', [[0, 'DESL'], [1, '1 MIN'], [2, '2 MIN'], [5, '5 MIN']], val.passeio, function (v) { mudar('passeio', v); });
    var p = el('button', 'aj-chave', null, s);
    p.type = 'button';
    el('span', '', 'Passear agora  T', p);
    p.addEventListener('click', ops.passeio);

    s = secao('Mapa');
    chave(s, 'Nomes das áreas', 'areas', 'N');
    chave(s, 'Nomes perto do mouse', 'perto');
    chave(s, 'Ligações ao fundo', 'linhas', 'L');
    chave(s, 'Dicas de teclas', 'dicas');
    opcoes(s, 'Qualidade', [['equilibrada', 'EQUILIBRADA'], ['alta', 'ALTA'], ['baixa', 'BAIXA']], val.qualidade, function (v) { mudar('qualidade', v); });

    s = secao('Áreas na tela');
    var l = el('div', 'aj-op', null, s);
    dados.areas.forEach(function (a) {
      if (!a.notas) return;
      var on = val.fora.indexOf(a.id) < 0;
      var b = el('button', '', (a.nome || a.id) + ' ' + a.notas, l);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', function () {
        mudar('fora', on ? val.fora.concat(a.id) : val.fora.filter(function (x) { return x !== a.id; }));
      });
    });
    elA.scrollTop = rol;
    pintar();
  }

  function pintar() {
    elA.hidden = !val.painel || escondido;
    btn.setAttribute('aria-pressed', String(val.painel));
    document.getElementById('rodape').hidden = !val.dicas || !!ops.embutido;
  }
  btn.addEventListener('click', function () { mudar('painel', !val.painel); });

  // ---- Busca do topo ---------------------------------------------------------
  var campo = document.getElementById('busca'), res = document.getElementById('resultados'), marcado = 0, achados = [];

  function listar() {
    var nomes = {};
    dados.areas.forEach(function (a) { nomes[a.id] = a.nome; });
    achados = campo.value.trim() ? SB.busca.filtrarNotas(dados.notas, campo.value, nomes).slice(0, 8) : [];
    marcado = 0;
    res.textContent = '';
    achados.forEach(function (n) {
      var b = el('button', '', null, res);
      b.type = 'button';
      el('span', '', n.titulo, b);
      el('i', '', nomes[n.area] || n.area, b);
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); escolher(n.id); }); // antes do blur
    });
    if (campo.value.trim() && !achados.length) el('p', '', 'Nenhuma nota encontrada', res);
    marcar();
    res.hidden = !campo.value.trim();
  }
  function marcar() { Array.prototype.forEach.call(res.children, function (c, i) { c.classList.toggle('on', i === marcado); }); }
  function fecharBusca() { campo.value = ''; listar(); campo.blur(); }
  function escolher(id) { fecharBusca(); ops.aoEscolher(id); }

  campo.addEventListener('input', listar);
  campo.addEventListener('blur', function () { res.hidden = true; });
  campo.addEventListener('focus', function () { res.hidden = !campo.value.trim(); });
  campo.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (achados.length) { marcado = (marcado + (e.key === 'ArrowDown' ? 1 : achados.length - 1)) % achados.length; marcar(); }
    } else if (e.key === 'Enter' && achados[marcado]) escolher(achados[marcado].id);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharBusca(); }
  });

  // ---- Atalhos: não valem enquanto se escreve --------------------------------
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    var k = e.key.toLowerCase();
    if (k === '/') { e.preventDefault(); campo.focus(); }
    else if (k === 'n') mudar('areas', !val.areas);
    else if (k === 'l') mudar('linhas', !val.linhas);
    else if (k === 't') ops.passeio();
  });

  montar();
  return {
    valores: function () { return val; },
    definirDados: function (d) { dados = d; montar(); },
    esconder: function (s) { if (s !== escondido) { escondido = s; pintar(); } },
    fecharBusca: fecharBusca
  };
};
