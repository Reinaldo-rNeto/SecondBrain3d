/*
  Second Brain 3D: rótulos HTML das áreas, que acompanham a câmera.

  O que faz: SB.criarRotulos(contenedor, camera) mantém um <div class="rotulo-area"> por área,
  posicionado sobre o centro do aglomerado na tela. Devolve { definirAreas(areas), atualizar() }.
  - definirAreas(areas): areas vem de SB.calcularLayout(dados).areas ({ id, nome, cor, n, centro, raio }).
    Reaproveita os elementos existentes por id, cria os novos e remove os de áreas que sumiram.
  - atualizar(): projeta cada centro para a tela; chamar a cada quadro depois de mover a câmera.

  Como usar: carregar depois de layout.js e antes de app.js.
    var rotulos = SB.criarRotulos(document.getElementById('rotulos'), camera);
    rotulos.definirAreas(SB.calcularLayout(VAULT_DATA).areas);

  Perguntas rápidas:
  - Por que HTML e não texto dentro do WebGL? Fica nítido em qualquer zoom e é texto de verdade.
  - É seguro com título esquisito (ex.: "<b>x</b>")? Sim: nome e contagem entram só por textContent,
    nunca por innerHTML; o navegador mostra o texto literal.
  - Por que esconder o rótulo atrás da câmera? A projeção devolve z > 1 nesse caso; sem esconder,
    o texto apareceria espelhado na tela.
*/

window.SB = window.SB || {};

// aoClicar(idDaArea) é chamado ao clicar/tocar (ou Enter/Espaço) num rótulo: abre a lista da categoria
SB.criarRotulos = function (contenedor, camera, aoClicar) {
  'use strict';

  var itens = new Map();        // id -> { el, nome, contagem, area }
  var v = new THREE.Vector3();  // reaproveitado a cada projeção

  // Cria o elemento de uma área: nome e contagem em dois <span>, sempre via textContent
  function criarItem() {
    var el = document.createElement('button'); // botão de verdade: foco e teclado de graça
    el.type = 'button';
    el.className = 'rotulo-area';
    var nome = document.createElement('span');
    nome.className = 'rotulo-nome';
    var contagem = document.createElement('span');
    contagem.className = 'rotulo-contagem';
    el.appendChild(nome);
    el.appendChild(contagem);
    contenedor.appendChild(el);
    var item = { el: el, nome: nome, contagem: contagem, area: null };
    el.addEventListener('click', function () {
      if (aoClicar && item.area) aoClicar(item.area.id);
    });
    return item;
  }

  function definirAreas(areas) {
    var vistas = {};
    (areas || []).forEach(function (a) {
      vistas[a.id] = true;
      var it = itens.get(a.id);
      if (!it) { it = criarItem(); itens.set(a.id, it); }
      it.area = a;
      it.nome.textContent = a.nome;
      it.contagem.textContent = a.n + (a.n === 1 ? ' nota' : ' notas');
      it.el.style.color = a.cor;
      it.el.style.borderColor = a.cor; // a etiqueta neon usa a cor da área na borda e no texto
    });
    // áreas que sumiram: remove o elemento
    itens.forEach(function (it, id) {
      if (!vistas[id]) { contenedor.removeChild(it.el); itens.delete(id); }
    });
  }

  function atualizar() {
    var w = contenedor.clientWidth, h = contenedor.clientHeight;
    itens.forEach(function (it) {
      var c = it.area.centro;
      v.set(c[0], c[1], c[2]).project(camera);
      // atrás da câmera (z > 1) ou fora da tela: esconde
      var fora = v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1;
      it.el.style.visibility = fora ? 'hidden' : 'visible';
      if (fora) return;
      var x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      it.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)';
    });
  }

  return { definirAreas: definirAreas, atualizar: atualizar };
};
