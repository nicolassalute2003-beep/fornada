// Animações ligadas à rolagem da página.
// 1) Entradas: blocos aparecem subindo quando chegam na tela.
// 2) Barra fixa do celular: aparece só quando o botão do topo e o formulário não estão na tela.
// Se a pessoa ligou "reduzir movimento" no sistema, nada disso anima: tudo aparece parado.

(function () {
  const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const temObservador = "IntersectionObserver" in window;

  // ---------- 1) Entradas ao rolar ----------
  if (!reduzirMovimento && temObservador) {
    const alvos = document.querySelectorAll(
      "main section > .sobretitulo, main section > h2, main section > .intro, .secao-cabeca > *, .canal-cartao, .modulo, .aviso-cartao, #faq details, #cta-final, .lista-form, .dor-dia, .dor-fatos li"
    );

    // Números do exemplo contam de zero até o valor quando o cartão entra na tela.
    // O valor final já está escrito no HTML (sem JavaScript, ou com "reduzir movimento", ele aparece parado);
    // durante a contagem, o leitor de tela continua lendo o valor final pelo aria-label.
    function contarAte(el) {
      const texto = el.textContent;
      const m = texto.match(/([\d.]+,\d{2})/);
      if (!m) return;
      const alvo = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
      el.setAttribute("aria-label", texto);
      const inicio = performance.now(), duracao = 900;
      function passo(agora) {
        const t = Math.min(Math.max((agora - inicio) / duracao, 0), 1);
        const v = alvo * (1 - Math.pow(1 - t, 3)); // começa rápido e freia no fim
        el.textContent = texto.replace(m[1], v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        if (t < 1) requestAnimationFrame(passo);
        else { el.textContent = texto; el.removeAttribute("aria-label"); }
      }
      requestAnimationFrame(passo);
    }

    // Avisa quando pelo menos 15% do bloco entrou na tela.
    const observadorEntrada = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) {
          entrada.target.classList.add("visivel");
          observadorEntrada.unobserve(entrada.target); // anima só uma vez
          if (entrada.target.matches(".canal-cartao")) entrada.target.querySelectorAll(".par-barras strong").forEach(contarAte);
        }
      });
    }, { threshold: 0.15 });

    // Os scripts usam "defer" (rodam depois da primeira pintura). O que já está visível nessa hora
    // não anima: sem isso, um título já na tela piscaria (aparece, some e volta animado).
    const alturaTela = window.innerHeight;
    alvos.forEach(function (alvo) {
      if (alvo.getBoundingClientRect().top < alturaTela) return;
      // Em grupos (cartões, canais lado a lado, dúvidas), cada item entra um pouquinho depois do anterior.
      const pai = alvo.parentElement;
      if (pai.matches(".modulos, .canais-lado, .avisos-grade, #faq .secao-corpo, .dor-fatos")) {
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

  // ---------- 2) Barra fixa do celular ----------
  // A barra some enquanto o botão do topo, o formulário ou o rodapé estão na tela:
  // nunca aparecem dois botões iguais ao mesmo tempo e ela não cobre o formulário.
  const barra = document.querySelector(".barra-acao");
  if (barra && temObservador) {
    const linkBarra = barra.querySelector("a");
    const vigiados = [".hero-botoes", "#painel", "#lista-espera", "footer"]
      .map(function (seletor) { return document.querySelector(seletor); })
      .filter(Boolean);
    const naTela = new Set();

    function atualizarBarra() {
      const esconder = naTela.size > 0;
      barra.classList.toggle("escondida", esconder);
      // Escondida também para teclado e leitor de tela, não só para os olhos.
      barra.setAttribute("aria-hidden", String(esconder));
      linkBarra.tabIndex = esconder ? -1 : 0;
    }

    const observadorBarra = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (entrada) {
        if (entrada.isIntersecting) naTela.add(entrada.target);
        else naTela.delete(entrada.target);
      });
      atualizarBarra();
    });

    barra.classList.add("escondida"); // começa escondida: o botão do topo está na tela
    barra.hidden = false;
    // Com a barra funcionando, o botão "Lista de espera" do menu sai no celular (seria o mesmo botão duas vezes).
    document.documentElement.classList.add("com-barra");
    vigiados.forEach(function (alvo) { observadorBarra.observe(alvo); });
  }
})();
