// Motor da conversa de exemplo do agente de IA para motoboys: só funções puras, como o js/motor.js.
// Quem conversa é o motoboy PRÓPRIO da padaria (nunca o entregador do iFood, que segue o app do iFood).
// A IA não tem nome próprio: ela é a "IA de entregas" da loja.
//
// Cada passo devolve { estado, mensagens, opcoes }:
//   mensagens: [{ de: "ia" | "loja", texto, minuto }]  ("loja" = aviso que vai para o dono, não para o motoboy)
//   opcoes:    [{ rotulo, valor }]                       (respostas rápidas do motoboy)
// O relógio é de mentira e começa às 14:00 (minuto 0), para a demo ter horários coerentes.
(function (raiz, fabrica) {
  const motor = fabrica();
  if (typeof module === "object" && module.exports) module.exports = motor;
  else raiz.MotorEntregas = motor;
})(typeof self !== "undefined" ? self : this, function () {
  // Pedido fictício da demo.
  const PEDIDO = {
    numero: 127,
    itens: "100 docinhos",
    endereco: "Av. Brasil, 45, ap. 12",
    referencia: "portão azul, ao lado da farmácia",
    observacao: "caixa frágil, levar na horizontal",
    minutoPronto: 20 // fica pronto às 14:20
  };

  // Minuto do relógio de mentira → "14:05".
  function hora(minuto) {
    const total = 14 * 60 + minuto;
    return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }

  const OP = {
    aceitar: { rotulo: "Pego, sim", valor: "aceitar" },
    recusar: { rotulo: "Agora não consigo", valor: "recusar" },
    cheguei: { rotulo: "Cheguei na loja", valor: "cheguei" },
    atrasar: { rotulo: "Vou atrasar", valor: "atrasar" },
    dez: { rotulo: "10 minutos", valor: "10" },
    vinte: { rotulo: "20 minutos", valor: "20" },
    retirei: { rotulo: "Retirei", valor: "retirei" },
    entreguei: { rotulo: "Entreguei", valor: "entreguei" },
    endereco: { rotulo: "Não acho o endereço", valor: "endereco" },
    achei: { rotulo: "Achei, obrigado", valor: "achei" },
    chamarLoja: { rotulo: "Chamar a loja", valor: "chamar-loja" },
    recomecar: { rotulo: "Recomeçar", valor: "recomecar" }
  };

  // Respostas rápidas de cada etapa.
  function opcoesDa(etapa) {
    return {
      oferta: [OP.aceitar, OP.recusar],
      pronto: [OP.cheguei, OP.atrasar],
      "na-loja": [OP.retirei],
      "a-caminho": [OP.entreguei, OP.endereco, OP.atrasar],
      endereco: [OP.achei, OP.chamarLoja],
      atraso: [OP.dez, OP.vinte],
      fim: [OP.recomecar]
    }[etapa];
  }

  function passo(estado, mensagens) {
    return { estado: estado, mensagens: mensagens, opcoes: opcoesDa(estado.etapa) };
  }

  function iniciarConversa(contexto) {
    const loja = (contexto && contexto.doceria) || "padaria";
    const estado = { etapa: "oferta", minuto: 2, saida: null, voltarPara: null, loja: loja };
    return passo(estado, [{
      de: "ia",
      minuto: 2,
      texto: "Oi! Aqui é a IA de entregas da *" + loja + "*. Tem entrega nova:\n*Pedido " + PEDIDO.numero + "* · " +
        PEDIDO.itens + "\nFica pronto às " + hora(PEDIDO.minutoPronto) + ". Você pega?"
    }]);
  }

  function proximoPasso(estadoAnterior, resposta) {
    const e = Object.assign({}, estadoAnterior); // não muda o estado antigo
    const n = PEDIDO.numero;

    if (e.etapa === "oferta" && resposta === "aceitar") {
      e.minuto += 1;
      const aceite = e.minuto;
      e.minuto = Math.max(e.minuto, PEDIDO.minutoPronto);
      e.etapa = "pronto";
      return passo(e, [
        { de: "ia", minuto: aceite, texto: "Combinado! Te aviso quando o pedido estiver pronto." },
        { de: "loja", minuto: aceite, texto: "Pedido " + n + ": motoboy aceitou a entrega." },
        { de: "ia", minuto: e.minuto, texto: "Pedido " + n + " pronto. Pode vir buscar.\n*Entrega:* " + PEDIDO.endereco +
          "\n*Observação:* " + PEDIDO.observacao }
      ]);
    }

    if (e.etapa === "oferta" && resposta === "recusar") {
      e.minuto += 1;
      e.etapa = "fim";
      return passo(e, [
        { de: "ia", minuto: e.minuto, texto: "Tudo bem! Vou oferecer para outro motoboy da loja." },
        { de: "loja", minuto: e.minuto, texto: "Pedido " + n + ": motoboy não pôde pegar. Oferecido ao próximo da lista." }
      ]);
    }

    if ((e.etapa === "pronto" || e.etapa === "a-caminho") && resposta === "atrasar") {
      e.voltarPara = e.etapa;
      e.etapa = "atraso";
      return passo(e, [{ de: "ia", minuto: e.minuto, texto: "Sem problema. Quanto tempo de atraso?" }]);
    }

    if (e.etapa === "atraso" && (resposta === "10" || resposta === "20")) {
      const minutos = Number(resposta);
      const naRetirada = e.voltarPara === "pronto";
      e.etapa = e.voltarPara;
      e.voltarPara = null;
      e.minuto += minutos;
      return passo(e, [
        { de: "ia", minuto: e.minuto - minutos, texto: "Certo, já avisei a loja." },
        { de: "loja", minuto: e.minuto - minutos, texto: naRetirada
          ? "Pedido " + n + ": motoboy vai chegar " + minutos + " min atrasado para a retirada."
          : "Pedido " + n + ": a entrega vai atrasar " + minutos + " min." }
      ]);
    }

    if (e.etapa === "pronto" && resposta === "cheguei") {
      e.minuto += 2;
      e.etapa = "na-loja";
      return passo(e, [{ de: "ia", minuto: e.minuto, texto: "Ótimo! O pedido está no balcão. Me avise quando estiver com ele." }]);
    }

    if (e.etapa === "na-loja" && resposta === "retirei") {
      e.minuto += 1;
      e.saida = e.minuto;
      e.etapa = "a-caminho";
      return passo(e, [
        { de: "ia", minuto: e.minuto, texto: "Retirada confirmada às " + hora(e.minuto) + ". Boa entrega! Se precisar, é só falar." },
        { de: "loja", minuto: e.minuto, texto: "Pedido " + n + " saiu para entrega às " + hora(e.minuto) + "." }
      ]);
    }

    if (e.etapa === "a-caminho" && resposta === "endereco") {
      e.etapa = "endereco";
      return passo(e, [{ de: "ia", minuto: e.minuto, texto: "O endereço é *" + PEDIDO.endereco + "*.\nReferência: " + PEDIDO.referencia + "." }]);
    }

    if (e.etapa === "endereco" && resposta === "achei") {
      e.etapa = "a-caminho";
      return passo(e, [{ de: "ia", minuto: e.minuto, texto: "Boa! Me avise quando entregar." }]);
    }

    if (e.etapa === "endereco" && resposta === "chamar-loja") {
      e.etapa = "a-caminho";
      return passo(e, [
        { de: "loja", minuto: e.minuto, texto: "Pedido " + n + ": motoboy pediu ajuda com o endereço. Ligue para ele." },
        { de: "ia", minuto: e.minuto, texto: "Avisei a loja. Alguém vai te ligar em instantes." }
      ]);
    }

    if (e.etapa === "a-caminho" && resposta === "entreguei") {
      e.minuto += 14;
      e.etapa = "fim";
      return passo(e, [
        { de: "ia", minuto: e.minuto, texto: "Entrega confirmada. Obrigado! A próxima entrega chega por aqui." },
        { de: "loja", minuto: e.minuto, texto: "Pedido " + n + " entregue às " + hora(e.minuto) + ", " + (e.minuto - e.saida) +
          " min depois da retirada." }
      ]);
    }

    // Resposta que não serve para esta etapa: repete as opções sem mudar nada.
    return passo(e, [{ de: "ia", minuto: e.minuto, texto: "Não entendi. Escolha uma das opções abaixo." }]);
  }

  return { PEDIDO: PEDIDO, hora: hora, iniciarConversa: iniciarConversa, proximoPasso: proximoPasso };
});
