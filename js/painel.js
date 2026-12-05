// Painel do app com abas (seção #painel).
// Sem JavaScript, os 4 painéis aparecem um embaixo do outro, e os textos das 4 partes logo depois.
// Este arquivo transforma isso em abas: mostra a fileira de botões, deixa só um painel visível e cuida do teclado.
// Teclado (padrão das abas acessíveis): Tab entra na aba escolhida e depois vai para o conteúdo;
// setas esquerda/direita trocam de aba; Home vai para a primeira e End para a última.
// Rolagem (redesenho de 05/12/2026): a janela do app fica parada (sticky, no CSS) e cada texto de parte
// (.parte), ao cruzar uma linha imaginária na tela, troca a aba sozinho. Quem avisa é o IntersectionObserver.
(function () {
  const caixa = document.querySelector(".painel-app");
  if (!caixa) return;
  const lista = caixa.querySelector('[role="tablist"]');
  const abas = Array.prototype.slice.call(lista.querySelectorAll('[role="tab"]'));
  const paineis = abas.map(function (aba) { return document.getElementById(aba.getAttribute("aria-controls")); });
  const palco = document.querySelector(".painel-palco");
  const partes = Array.prototype.slice.call(document.querySelectorAll(".parte"));
  const progresso = caixa.querySelector(".painel-progresso");
  const barra = progresso && progresso.querySelector(".progresso-trilho span");
  const textoProgresso = progresso && progresso.querySelector(".progresso-texto");
  const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)");
  let atual = 0;
  let travadoAte = 0;   // depois de um clique, a rolagem automática espera a página parar de rolar
  let naLinha = null;   // a parte que está na linha agora (mesmo durante a trava)

  // Escolhe a aba de número "indice": só o painel dela aparece.
  // "Tabindex roving": só a aba escolhida entra no Tab (0); as outras ficam de fora (-1) e são alcançadas pelas setas.
  function escolher(indice, levarFoco) {
    if (indice !== atual) {
      // Classe que dispara a animação de entrada do painel (o CSS só anima sem "reduzir movimento")
      paineis[indice].classList.remove("entrando");
      void paineis[indice].offsetWidth; // reinicia a animação
      paineis[indice].classList.add("entrando");
    }
    abas.forEach(function (aba, i) {
      const escolhida = i === indice;
      aba.setAttribute("aria-selected", String(escolhida));
      aba.tabIndex = escolhida ? 0 : -1;
      paineis[i].hidden = !escolhida;
    });
    partes.forEach(function (parte, i) { parte.classList.toggle("ativa", i === indice); });
    if (barra) barra.style.setProperty("--p", (indice + 1) / abas.length);
    if (textoProgresso) textoProgresso.textContent = (indice + 1) + " de " + abas.length;
    paineis[indice].scrollTop = 0;
    atual = indice;
    if (levarFoco) abas[indice].focus({ preventScroll: true });
  }

  // Linha imaginária: o texto de parte que a cruza manda na janela.
  // Computador: meio da tela. Celular: logo abaixo da janela parada no alto.
  function linhaDeTroca() {
    if (window.matchMedia("(min-width: 900px)").matches) return Math.round(window.innerHeight / 2);
    const topo = parseFloat(getComputedStyle(caixa).top) || 0;
    return Math.round(topo + caixa.getBoundingClientRect().height + 56);
  }

  // Leva a página até o texto da parte escolhida (a janela continua parada)
  function rolarAte(indice) {
    if (!partes[indice] || !palco.classList.contains("com-rolagem")) return;
    const alvo = window.scrollY + partes[indice].getBoundingClientRect().top - linhaDeTroca() + 8;
    travadoAte = Date.now() + 900;
    window.scrollTo({ top: alvo, behavior: reduzir.matches ? "auto" : "smooth" });
  }

  abas.forEach(function (aba, i) {
    aba.addEventListener("click", function () { escolher(i, false); rolarAte(i); });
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
        rolarAte(nova);
      }
    });
  });

  // Links de fora do painel (ex.: "Testar a conversa de exemplo", na grade "Tudo em um só lugar")
  // abrem a aba certa e rolam até ela. Sem JavaScript, o link leva ao painel pelo #endereço.
  document.querySelectorAll("[data-abrir-aba]").forEach(function (link) {
    link.addEventListener("click", function (evento) {
      const indice = abas.findIndex(function (aba) { return aba.id === link.dataset.abrirAba; });
      if (indice < 0) return;
      evento.preventDefault();
      escolher(indice, false);
      if (palco && palco.classList.contains("com-rolagem")) rolarAte(indice);
      else caixa.scrollIntoView({ block: "start" });
      abas[indice].focus({ preventScroll: true }); // o teclado continua de onde a pessoa chegou
    });
  });

  // Troca pela rolagem. rootMargin encolhe a "área vista" do observador até uma faixa de 1px na altura da linha:
  // só o texto que está passando por ela conta.
  let observador = null;
  function observar() {
    if (observador) observador.disconnect();
    const linha = linhaDeTroca();
    const margem = "-" + linha + "px 0px -" + Math.max(0, window.innerHeight - linha - 1) + "px 0px";
    observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) naLinha = Number(entrada.target.dataset.aba);
      });
      if (Date.now() >= travadoAte && naLinha !== null && naLinha !== atual) escolher(naLinha, false);
    }, { rootMargin: margem });
    partes.forEach(function (parte) { observador.observe(parte); });
  }

  // Liga o modo abas: mostra a fileira, esconde os títulos repetidos (continuam para leitores de tela)
  // e abre o Financeiro, que é a primeira aba.
  lista.hidden = false;
  caixa.classList.add("com-abas");
  caixa.querySelectorAll(".aba-titulo").forEach(function (titulo) { titulo.classList.add("visualmente-oculto"); });
  escolher(0, false);

  if (palco && partes.length === abas.length && "IntersectionObserver" in window) {
    palco.classList.add("com-rolagem"); // o CSS só deixa a janela parada (sticky) com esta classe
    if (progresso) progresso.hidden = false;
    observar();
    let espera = null;
    window.addEventListener("resize", function () { clearTimeout(espera); espera = setTimeout(observar, 150); });
    // Quando a trava do clique acaba, a janela volta a seguir a rolagem
    window.addEventListener("scrollend", function () {
      if (Date.now() >= travadoAte && naLinha !== null && naLinha !== atual) escolher(naLinha, false);
    });
  }
})();
