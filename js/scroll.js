// Animações ligadas à rolagem da página.
// 1) Entradas: blocos aparecem subindo quando chegam na tela.
// 2) "Como funciona": o passo que está no meio da tela acende e o celular troca para a tela dele.
// 3) Faixa de atividade: os exemplos ficam rolando de lado.
// Se a pessoa ligou "reduzir movimento" no sistema, nada disso anima: tudo aparece parado.

(function () {
  const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const temObservador = "IntersectionObserver" in window;

  // ---------- 1) Entradas ao rolar ----------
  if (!reduzirMovimento && temObservador) {
    const alvos = document.querySelectorAll(
      "main section > h2, main section > .intro, .coluna, .cartao, .plano, .aviso-planos, #faq details, #cta-final, .lista-form"
    );

    // Avisa quando pelo menos 15% do bloco entrou na tela.
    const observadorEntrada = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) {
          entrada.target.classList.add("visivel");
          observadorEntrada.unobserve(entrada.target); // anima só uma vez
        }
      });
    }, { threshold: 0.15 });

    alvos.forEach(function (alvo) {
      // Em grupos (cartões, planos, colunas, dúvidas), cada item entra um pouquinho depois do anterior.
      const pai = alvo.parentElement;
      if (pai.matches(".cartoes, .planos, .comparacao, #faq")) {
        const irmaos = Array.prototype.filter.call(pai.children, function (el) {
          return el.tagName === alvo.tagName;
        });
        const posicao = irmaos.indexOf(alvo);
        if (posicao > 0) alvo.style.animationDelay = Math.min(posicao, 5) * 90 + "ms";
      }

      alvo.classList.add("revelar");
      observadorEntrada.observe(alvo);
    });
  }

  // ---------- 2) "Como funciona": passo ativo = tela ativa ----------
  const passos = document.querySelectorAll("#como-funciona .passo");
  const telas = document.querySelectorAll("#como-funciona .tela");

  function ativar(indice) {
    passos.forEach(function (passo, i) { passo.classList.toggle("ativo", i === indice); });
    telas.forEach(function (tela, i) { tela.classList.toggle("ativa", i === indice); });
  }

  if (temObservador && passos.length === telas.length) {
    // A "faixa de detecção" é uma linha no meio da tela: o passo que cruza essa linha fica ativo.
    const observadorPassos = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) {
          ativar(Array.prototype.indexOf.call(passos, entrada.target));
        }
      });
    }, { rootMargin: "-45% 0px -45% 0px", threshold: 0 });

    passos.forEach(function (passo) { observadorPassos.observe(passo); });
  }

  // Clicar num passo também troca a tela (útil no celular, onde o aparelho não fica fixo).
  passos.forEach(function (passo, i) {
    passo.addEventListener("click", function () { ativar(i); });
  });

  // ---------- 3) Faixa de atividade rolando ----------
  const trilho = document.querySelector(".faixa-trilho");
  if (trilho && !reduzirMovimento) {
    // Duplica os itens: quando a primeira metade sai pela esquerda, a cópia já está no lugar,
    // e a volta ao início fica invisível. A cópia é escondida de leitores de tela.
    Array.prototype.slice.call(trilho.children).forEach(function (item) {
      const copia = item.cloneNode(true);
      copia.setAttribute("aria-hidden", "true");
      trilho.appendChild(copia);
    });
    trilho.parentElement.classList.add("faixa-rolando");
  }
})();
