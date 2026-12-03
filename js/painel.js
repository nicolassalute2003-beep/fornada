// Painel do app com abas (seção #painel).
// Sem JavaScript, os 4 painéis aparecem um embaixo do outro. Este arquivo transforma isso em abas:
// mostra a fileira de botões, deixa só um painel visível e cuida do teclado.
// Teclado (padrão das abas acessíveis): Tab entra na aba escolhida e depois vai para o conteúdo;
// setas esquerda/direita trocam de aba; Home vai para a primeira e End para a última.
(function () {
  const caixa = document.querySelector(".painel-app");
  if (!caixa) return;
  const lista = caixa.querySelector('[role="tablist"]');
  const abas = Array.prototype.slice.call(lista.querySelectorAll('[role="tab"]'));
  const paineis = abas.map(function (aba) { return document.getElementById(aba.getAttribute("aria-controls")); });

  // Escolhe a aba de número "indice": só o painel dela aparece.
  // "Tabindex roving": só a aba escolhida entra no Tab (0); as outras ficam de fora (-1) e são alcançadas pelas setas.
  function escolher(indice, levarFoco) {
    abas.forEach(function (aba, i) {
      const escolhida = i === indice;
      aba.setAttribute("aria-selected", String(escolhida));
      aba.tabIndex = escolhida ? 0 : -1;
      paineis[i].hidden = !escolhida;
    });
    if (levarFoco) abas[indice].focus();
  }

  abas.forEach(function (aba, i) {
    aba.addEventListener("click", function () { escolher(i, false); });
    aba.addEventListener("keydown", function (evento) {
      const ultima = abas.length - 1;
      let nova = null;
      if (evento.key === "ArrowRight") nova = i === ultima ? 0 : i + 1;
      else if (evento.key === "ArrowLeft") nova = i === 0 ? ultima : i - 1;
      else if (evento.key === "Home") nova = 0;
      else if (evento.key === "End") nova = ultima;
      if (nova !== null) {
        evento.preventDefault(); // a seta não rola a página
        escolher(nova, true);
      }
    });
  });

  // Links de fora do painel (ex.: "Testar a conversa de exemplo", na grade "Tudo em um só lugar")
  // abrem a aba certa e rolam até o painel. Sem JavaScript, o link leva ao painel pelo #endereço.
  document.querySelectorAll("[data-abrir-aba]").forEach(function (link) {
    link.addEventListener("click", function (evento) {
      const indice = abas.findIndex(function (aba) { return aba.id === link.dataset.abrirAba; });
      if (indice < 0) return;
      evento.preventDefault();
      escolher(indice, false);
      caixa.scrollIntoView({ block: "start" });
      abas[indice].focus({ preventScroll: true }); // o teclado continua de onde a pessoa chegou
    });
  });

  // Liga o modo abas: mostra a fileira, esconde os títulos repetidos (continuam para leitores de tela)
  // e abre o Financeiro, que é a primeira aba.
  lista.hidden = false;
  caixa.classList.add("com-abas");
  caixa.querySelectorAll(".aba-titulo").forEach(function (titulo) { titulo.classList.add("visualmente-oculto"); });
  escolher(0, false);
})();
