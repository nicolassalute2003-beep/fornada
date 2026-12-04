// Demo do agente de IA para motoboys (aba Motoboys). Mesmo visual do chat do atendimento, mas aqui
// o visitante faz o papel do motoboy próprio da loja. Quem decide o que a IA responde é js/motor-entregas.js.
(function () {
  const caixa = document.querySelector("#demo-moto");
  if (!caixa || typeof MotorEntregas === "undefined") return;

  const M = MotorEntregas;
  const areaMensagens = caixa.querySelector(".demo-mensagens");
  const areaOpcoes = caixa.querySelector(".demo-opcoes");
  const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nomeLoja = typeof CARDAPIO !== "undefined" ? CARDAPIO.doceria : "padaria";

  // Protege o texto (nada vira HTML) e troca *negrito* do WhatsApp por <strong>.
  function formatar(texto) {
    const seguro = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return seguro.replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
  }

  // Bolha de conversa: "atendente" = IA de entregas; "cliente" = o motoboy (lado direito, verde).
  function adicionarBolha(texto, quem, minuto) {
    const bolha = document.createElement("p");
    bolha.className = "bolha " + quem;
    bolha.innerHTML = formatar(texto) + "<span class='hora'>" + M.hora(minuto) +
      (quem === "cliente" ? " <span class='lida' aria-hidden='true'>✓✓</span>" : "") + "</span>";
    areaMensagens.appendChild(bolha);
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
  }

  // Aviso que vai para o dono (não para o motoboy): faixa no meio da conversa.
  function adicionarAviso(texto, minuto) {
    const aviso = document.createElement("p");
    aviso.className = "aviso-dono";
    const rotulo = document.createElement("strong");
    rotulo.textContent = "Aviso para o dono · " + M.hora(minuto);
    aviso.append(rotulo, document.createTextNode(texto));
    areaMensagens.appendChild(aviso);
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
  }

  function mostrarDigitando() {
    const aviso = document.createElement("p");
    aviso.className = "bolha atendente digitando";
    aviso.setAttribute("aria-label", "A IA de entregas está digitando");
    aviso.innerHTML = "<span></span><span></span><span></span>";
    areaMensagens.appendChild(aviso);
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
    return aviso;
  }

  function esperar(ms) {
    return new Promise(function (resolver) { setTimeout(resolver, reduzirMovimento ? 0 : ms); });
  }

  let passoAtual = null;
  let ocupado = false;
  let rodada = 0;

  function desenharOpcoes(opcoes) {
    areaOpcoes.innerHTML = "";
    opcoes.forEach(function (opcao) {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "demo-opcao";
      botao.textContent = opcao.rotulo;
      botao.addEventListener("click", function () { responder(opcao); });
      areaOpcoes.appendChild(botao);
    });
  }

  // Mostra as mensagens uma por vez: a IA "digita" antes; o aviso para o dono aparece direto.
  async function falar(passo) {
    const minhaRodada = rodada;
    ocupado = true;
    areaOpcoes.innerHTML = "";
    for (const m of passo.mensagens) {
      if (m.de === "ia") {
        const digitando = mostrarDigitando();
        await esperar(Math.min(1000, 350 + m.texto.length * 5));
        digitando.remove();
        if (minhaRodada !== rodada) return;
        adicionarBolha(m.texto, "atendente", m.minuto);
      } else {
        await esperar(350);
        if (minhaRodada !== rodada) return;
        adicionarAviso(m.texto, m.minuto);
      }
    }
    passoAtual = passo;
    desenharOpcoes(passo.opcoes);
    ocupado = false;
  }

  function recomecar() {
    rodada++;
    areaMensagens.innerHTML = "";
    falar(M.iniciarConversa({ doceria: nomeLoja }));
  }

  function responder(opcao) {
    if (ocupado) return;
    if (opcao.valor === "recomecar") return recomecar();
    const proximo = M.proximoPasso(passoAtual.estado, opcao.valor);
    // A fala do motoboy leva o horário da resposta que vem logo depois (ex.: "Entreguei" às 14:47, não às 14:33).
    adicionarBolha(opcao.rotulo, "cliente", proximo.mensagens.length ? proximo.mensagens[0].minuto : passoAtual.estado.minuto);
    falar(proximo);
  }

  caixa.querySelector(".demo-recomecar").addEventListener("click", recomecar);

  recomecar();
})();
