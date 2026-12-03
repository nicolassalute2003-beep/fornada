// Chat da demo no hero. A interface fica aqui; quem decide o que a atendente responde é o
// motor (js/motor.js), com o cardápio fictício de js/cardapio.js.
(function () {
  const caixa = document.querySelector("#demo");
  if (!caixa || typeof Motor === "undefined" || typeof CARDAPIO === "undefined") return;

  const areaMensagens = caixa.querySelector(".demo-mensagens");
  const areaOpcoes = caixa.querySelector(".demo-opcoes");
  const botaoHumano = caixa.querySelector(".demo-humano");
  const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Cenário da demo ----------

  // Data de hoje no fuso de quem está vendo, no formato "AAAA-MM-DD".
  function hojeIso() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // Agenda de exemplo: o primeiro sábado da lista está lotado e o primeiro dia aberto já tem 4 bolos.
  // Assim quem testa pode ver a atendente recusando um dia cheio e sugerindo outro.
  function agendaExemplo(hoje) {
    const ocupacao = {};
    const dias = Motor.proximosDias({ cardapio: CARDAPIO, hoje: hoje, ocupacao: {} }, 6)
      .filter(function (d) { return !d.fechado; });
    const sabado = dias.find(function (d) { return Motor.diaDaSemana(d.data) === 6; });
    const lotado = sabado || dias[dias.length - 1];
    ocupacao[lotado.data] = CARDAPIO.limiteBolosPorDia;
    if (dias[0].data !== lotado.data) ocupacao[dias[0].data] = 4;
    return ocupacao;
  }

  // O nome da doceria fictícia vem do cardápio: todo [data-doceria] da página recebe esse nome.
  document.querySelectorAll("[data-doceria]").forEach(function (el) { el.textContent = CARDAPIO.doceria; });

  const hoje = hojeIso();
  const contextoInicial = { cardapio: CARDAPIO, hoje: hoje, ocupacao: agendaExemplo(hoje) };

  // ---------- Desenho das mensagens ----------

  // Protege o texto (nada vira HTML) e depois troca *negrito* do WhatsApp por <strong>.
  function formatar(texto) {
    const seguro = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return seguro.replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>");
  }

  // Hora atual "14:05", como aparece embaixo das mensagens do WhatsApp.
  function horaAgora() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function adicionarBolha(texto, quem) {
    const bolha = document.createElement("p");
    bolha.className = "bolha " + quem;
    bolha.innerHTML = formatar(texto) + "<span class='hora'>" + horaAgora() +
      (quem === "cliente" ? " <span class='lida' aria-hidden='true'>✓✓</span>" : "") + "</span>";
    areaMensagens.appendChild(bolha);
    // Rola só a caixa da conversa (não a página) até a última mensagem.
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
    return bolha;
  }

  // Cartão de "pedido anotado" que fecha a conversa: o que a doceria recebe, organizado.
  function adicionarCartao(a) {
    const cartao = document.createElement("div");
    cartao.className = "pedido-anotado";
    cartao.setAttribute("role", "group");
    cartao.setAttribute("aria-label", "Pedido anotado");

    const titulo = document.createElement("p");
    titulo.className = "pedido-titulo";
    titulo.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M5 12.5l4.5 4.5L19 7.5'/></svg>";
    titulo.append("Pedido anotado");
    cartao.appendChild(titulo);

    const lista = document.createElement("dl");
    // [rótulo, valor, preço (opcional), destaque?]
    const linhas = [["Bolo", a.bolo, a.precoBolo]];
    if (a.docinhos) linhas.push(["Docinhos", a.docinhos, a.precoDocinhos]);
    linhas.push(["Retirada", a.retirada]);
    linhas.push(["Total", a.total]);
    linhas.push(["Sinal (" + a.sinalPercentual + "%)", a.sinal + " · pago no PIX", null, true]);
    linhas.push(["Na retirada", a.restante]);
    linhas.forEach(function (l) {
      const linha = document.createElement("div");
      if (l[3]) linha.className = "pago";
      const dt = document.createElement("dt");
      dt.textContent = l[0];
      const dd = document.createElement("dd");
      dd.textContent = l[1];
      if (l[2]) {
        const preco = document.createElement("span");
        preco.className = "valor";
        preco.textContent = l[2];
        dd.append(" ", preco);
      }
      linha.append(dt, dd);
      lista.appendChild(linha);
    });
    cartao.appendChild(lista);
    areaMensagens.appendChild(cartao);
    // Rola a conversa até o TOPO do cartão, para o título "Pedido anotado" ficar à vista.
    areaMensagens.scrollTop = cartao.offsetTop - 8;
  }

  function mostrarDigitando() {
    const aviso = document.createElement("p");
    aviso.className = "bolha atendente digitando";
    aviso.setAttribute("aria-label", "A atendente está digitando");
    aviso.innerHTML = "<span></span><span></span><span></span>";
    areaMensagens.appendChild(aviso);
    areaMensagens.scrollTop = areaMensagens.scrollHeight;
    return aviso;
  }

  function esperar(ms) {
    return new Promise(function (resolver) { setTimeout(resolver, reduzirMovimento ? 0 : ms); });
  }

  // ---------- Conversa ----------

  let passoAtual = null;
  let ocupado = false; // evita dois cliques enquanto a atendente "digita"
  let rodada = 0;      // muda a cada "Recomeçar": mensagens de uma rodada antiga param de aparecer

  function desenharOpcoes(opcoes) {
    areaOpcoes.innerHTML = "";
    opcoes.forEach(function (opcao, i) {
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "demo-opcao";
      // Sugestão de data (primeiro botão depois de uma recusa) ganha destaque.
      if (i === 0 && /^Sim, /.test(opcao.rotulo)) botao.classList.add("sugerida");
      botao.textContent = opcao.rotulo;
      botao.addEventListener("click", function () { responder(opcao); });
      areaOpcoes.appendChild(botao);
    });
    botaoHumano.hidden = passoAtual.estado.etapa === "confirmado";
  }

  // Mostra as mensagens da atendente uma por vez, com "digitando..." entre elas.
  async function falar(passo) {
    const minhaRodada = rodada;
    ocupado = true;
    areaOpcoes.innerHTML = "";
    for (const texto of passo.mensagens) {
      const aviso = mostrarDigitando();
      await esperar(Math.min(1100, 350 + texto.length * 6));
      aviso.remove();
      if (minhaRodada !== rodada) return; // alguém clicou em "Recomeçar" no meio
      adicionarBolha(texto, "atendente");
    }
    if (passo.estado.etapa === "confirmado" && passo.estado.anotado) {
      await esperar(500);
      if (minhaRodada !== rodada) return;
      adicionarCartao(passo.estado.anotado);
    }
    passoAtual = passo;
    desenharOpcoes(passo.opcoes);
    ocupado = false;
  }

  // Começa a conversa do zero (botão do topo ou opção "Recomeçar").
  function recomecar() {
    rodada++;
    areaMensagens.innerHTML = "";
    falar(Motor.iniciarConversa(contextoInicial));
  }

  function responder(opcao) {
    if (ocupado) return;
    if (opcao.valor === "recomecar") return recomecar();
    adicionarBolha(opcao.rotulo, "cliente");
    falar(Motor.proximoPasso(passoAtual.estado, opcao.valor));
  }

  botaoHumano.addEventListener("click", function () {
    responder({ rotulo: "Quero falar com uma pessoa", valor: "humano" });
  });

  caixa.querySelector(".demo-recomecar").addEventListener("click", recomecar);

  recomecar();
})();
