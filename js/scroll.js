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
    // Uma "linha de leitura" atravessa a tela: o passo ativo é o último cujo topo já passou dela.
    // No computador a linha fica no meio da tela. No celular fica a 70% da altura, logo abaixo do
    // aparelho fixo, onde o texto do passo aparece.
    const celular = window.matchMedia("(max-width: 800px)");
    let observadorPassos = null;

    function escolherPasso() {
      const linha = window.innerHeight * (celular.matches ? 0.7 : 0.5);
      let ativo = 0;
      passos.forEach(function (passo, i) {
        if (passo.getBoundingClientRect().top <= linha) ativo = i;
      });
      ativar(ativo);
    }

    // O observador só avisa quando algum passo cruza a faixa da linha; aí recalculamos o ativo.
    function observarPassos() {
      if (observadorPassos) observadorPassos.disconnect();
      const margem = celular.matches ? "-69% 0px -30% 0px" : "-49% 0px -50% 0px";
      observadorPassos = new IntersectionObserver(escolherPasso, { rootMargin: margem, threshold: 0 });
      passos.forEach(function (passo) { observadorPassos.observe(passo); });
    }

    observarPassos();
    celular.addEventListener("change", observarPassos); // girou o aparelho ou mudou a janela
  }

  // ---------- 3) Faixa de atividade rolando ----------
  const trilho = document.querySelector(".faixa-trilho");
  const botaoPausa = document.querySelector(".faixa-pausa");
  if (trilho && !reduzirMovimento) {
    // Duplica os itens: quando a primeira metade sai pela esquerda, a cópia já está no lugar,
    // e a volta ao início fica invisível. A cópia é escondida de leitores de tela.
    Array.prototype.slice.call(trilho.children).forEach(function (item) {
      const copia = item.cloneNode(true);
      copia.setAttribute("aria-hidden", "true");
      trilho.appendChild(copia);
    });
    trilho.parentElement.classList.add("faixa-rolando");

    // Botão de pausa: movimento automático precisa poder ser parado (acessibilidade).
    if (botaoPausa) {
      botaoPausa.hidden = false;
      botaoPausa.addEventListener("click", function () {
        const pausado = trilho.parentElement.classList.toggle("faixa-pausada");
        botaoPausa.setAttribute("aria-pressed", String(pausado));
        botaoPausa.textContent = pausado ? "Continuar" : "Pausar";
      });
    }
  }
})();
