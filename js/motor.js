// Motor de encomendas da Fornada: só funções puras (recebem dados, devolvem resultado,
// não mexem na página). Por isso funciona igual no navegador (variável global Motor)
// e no Node, onde os testes de tests/ usam com require.
//
// Datas são textos no formato "AAAA-MM-DD" (ex.: "2026-12-12").
// Dinheiro é calculado em centavos (números inteiros) para não ter erro de arredondamento.
(function (raiz, fabrica) {
  const motor = fabrica();
  if (typeof module === "object" && module.exports) module.exports = motor;
  else raiz.Motor = motor;
})(typeof self !== "undefined" ? self : this, function () {
  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_EXTENSO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

  // ---------- Datas ----------

  // Usa UTC para o fuso horário do computador não mudar o dia.
  function paraData(iso) {
    const p = iso.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  }

  function paraIso(data) {
    return data.toISOString().slice(0, 10);
  }

  function adicionarDias(iso, dias) {
    const d = paraData(iso);
    d.setUTCDate(d.getUTCDate() + dias);
    return paraIso(d);
  }

  function diaDaSemana(iso) {
    return paraData(iso).getUTCDay();
  }

  // "2026-12-12" -> "sáb, 12/12"
  function formatarData(iso) {
    const p = iso.split("-");
    return DIAS[diaDaSemana(iso)] + ", " + p[2] + "/" + p[1];
  }

  // ---------- Dinheiro ----------

  function emCentavos(reais) {
    return Math.round(reais * 100);
  }

  // 1234.5 -> "R$ 1.234,50". O espaço depois de R$ é "não separável" ( ):
  // assim o valor nunca quebra em duas linhas.
  function formatarReais(reais) {
    const centavos = emCentavos(reais);
    const inteiro = Math.floor(Math.abs(centavos) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const resto = String(Math.abs(centavos) % 100).padStart(2, "0");
    return (centavos < 0 ? "-" : "") + "R$ " + inteiro + "," + resto;
  }

  // 1.5 -> "1,5 kg"
  function formatarKg(kg) {
    return String(kg).replace(".", ",") + " kg";
  }

  // ---------- Pedido ----------

  function acharBolo(cardapio, id) {
    return cardapio.bolos.find(function (b) { return b.id === id; });
  }

  // Preço de um item: bolo = preço do kg × kg; docinho = preço do cento × centos.
  function precoItem(item, cardapio) {
    if (item.tipo === "bolo") {
      const bolo = acharBolo(cardapio, item.sabor);
      if (!bolo) throw new Error("Sabor desconhecido: " + item.sabor);
      return emCentavos(bolo.precoKg * item.kg) / 100;
    }
    if (item.tipo === "docinho") {
      return emCentavos(cardapio.docinhos.precoCento * item.centos) / 100;
    }
    throw new Error("Tipo de item desconhecido: " + item.tipo);
  }

  // Soma dos itens, em reais (com centavos certos).
  function calcularTotal(itens, cardapio) {
    const centavos = itens.reduce(function (soma, item) {
      return soma + emCentavos(precoItem(item, cardapio));
    }, 0);
    return centavos / 100;
  }

  // Sinal = percentual do total (padrão 50%), arredondado para o centavo mais próximo.
  function calcularSinal(total, percentual) {
    const p = percentual === undefined ? 50 : percentual;
    return Math.round(emCentavos(total) * p / 100) / 100;
  }

  // Itens do pedido montado na conversa: o bolo e, se pediu, os docinhos.
  function itensDoPedido(pedido) {
    const itens = [{ tipo: "bolo", sabor: pedido.sabor, kg: pedido.kg }];
    if (pedido.centos > 0) itens.push({ tipo: "docinho", centos: pedido.centos });
    return itens;
  }

  // ---------- Agenda e capacidade ----------
  // contexto = { cardapio, ocupacao, hoje }
  //   ocupacao: quantos bolos já estão marcados em cada data, ex.: { "2026-12-12": 6 }
  //   hoje: a data de hoje, "AAAA-MM-DD"

  function primeiraDataPossivel(contexto) {
    return adicionarDias(contexto.hoje, contexto.cardapio.antecedenciaMinimaDias);
  }

  function estaFechado(iso, cardapio) {
    return cardapio.diasFechados.indexOf(diaDaSemana(iso)) !== -1;
  }

  function estaLotado(iso, contexto) {
    return (contexto.ocupacao[iso] || 0) >= contexto.cardapio.limiteBolosPorDia;
  }

  function vagasNoDia(iso, contexto) {
    return Math.max(0, contexto.cardapio.limiteBolosPorDia - (contexto.ocupacao[iso] || 0));
  }

  // Próxima data aberta e com vaga, a partir de "aPartirDe" (inclusive). Procura até 90 dias.
  function proximaDataLivre(aPartirDe, contexto) {
    let data = aPartirDe < primeiraDataPossivel(contexto) ? primeiraDataPossivel(contexto) : aPartirDe;
    for (let i = 0; i < 90; i++) {
      if (!estaFechado(data, contexto.cardapio) && !estaLotado(data, contexto)) return data;
      data = adicionarDias(data, 1);
    }
    return null;
  }

  // Confere uma data. Se não der, diz o motivo e sugere a próxima data livre.
  function verificarData(iso, contexto) {
    let motivo = null;
    if (iso < primeiraDataPossivel(contexto)) motivo = "antecedencia";
    else if (estaFechado(iso, contexto.cardapio)) motivo = "fechado";
    else if (estaLotado(iso, contexto)) motivo = "lotado";

    if (!motivo) return { ok: true, data: iso };
    return { ok: false, data: iso, motivo: motivo, sugestao: proximaDataLivre(adicionarDias(iso, 1), contexto) };
  }

  // Os próximos "quantos" dias a partir da primeira data possível, com a situação de cada um.
  function proximosDias(contexto, quantos) {
    const lista = [];
    let data = primeiraDataPossivel(contexto);
    for (let i = 0; i < quantos; i++) {
      lista.push({
        data: data,
        fechado: estaFechado(data, contexto.cardapio),
        lotado: estaLotado(data, contexto)
      });
      data = adicionarDias(data, 1);
    }
    return lista;
  }

  // ---------- Pedido anotado ----------
  // Todos os dados do pedido já em texto pronto, para montar o cartão de "pedido anotado" na tela.
  function pedidoAnotado(pedido, cardapio) {
    const bolo = acharBolo(cardapio, pedido.sabor);
    const total = calcularTotal(itensDoPedido(pedido), cardapio);
    const sinal = calcularSinal(total, cardapio.sinalPercentual);
    return {
      bolo: "Bolo de " + formatarKg(pedido.kg) + " – " + bolo.nome,
      precoBolo: formatarReais(precoItem({ tipo: "bolo", sabor: pedido.sabor, kg: pedido.kg }, cardapio)),
      docinhos: pedido.centos > 0
        ? pedido.centos + (pedido.centos === 1 ? " cento" : " centos") + " de " + cardapio.docinhos.nome
        : null,
      precoDocinhos: pedido.centos > 0
        ? formatarReais(precoItem({ tipo: "docinho", centos: pedido.centos }, cardapio))
        : null,
      retirada: formatarData(pedido.data) + (pedido.horario ? " às " + pedido.horario : ""),
      total: formatarReais(total),
      sinal: formatarReais(sinal),
      sinalPercentual: cardapio.sinalPercentual,
      restante: formatarReais((emCentavos(total) - emCentavos(sinal)) / 100)
    };
  }

  // ---------- Resumo para WhatsApp ----------
  // *texto* fica em negrito no WhatsApp.
  function resumoPedido(pedido, cardapio) {
    const a = pedidoAnotado(pedido, cardapio);
    const linhas = ["*Encomenda – " + cardapio.doceria + "*"];
    linhas.push("• " + a.bolo + ": " + a.precoBolo);
    if (a.docinhos) linhas.push("• " + a.docinhos + ": " + a.precoDocinhos);
    linhas.push("Retirada: " + a.retirada);
    linhas.push("Total: " + a.total);
    linhas.push("Sinal (" + a.sinalPercentual + "%) por PIX: " + a.sinal);
    linhas.push("Restante na retirada: " + a.restante);
    return linhas.join("\n");
  }

  // ---------- Conversa da demo ----------
  // A conversa anda por etapas: sabor -> tamanho -> docinhos -> data -> horario -> confirmar -> confirmado.
  // iniciarConversa(contexto) e proximoPasso(estado, resposta) devolvem sempre:
  //   { estado, mensagens: [textos da atendente], opcoes: [{ rotulo, valor }] }
  // O estado recebido nunca é alterado: cada passo devolve um estado novo.

  const MOTIVOS = {
    antecedencia: function (c) { return "Para esse dia não dá tempo de preparar: precisamos de pelo menos " + c.antecedenciaMinimaDias + " dias."; },
    fechado: function () { return "Nesse dia a doceria não abre (fechamos domingo e segunda)."; },
    lotado: function (c) { return "Esse dia já está com a produção cheia (" + c.limiteBolosPorDia + " bolos) 😕"; }
  };

  function opcoesDeDatas(contexto) {
    return proximosDias(contexto, 6).map(function (dia) {
      let rotulo = formatarData(dia.data);
      if (dia.fechado) rotulo += " (fechado)";
      else if (dia.lotado) rotulo += " (lotado)";
      return { rotulo: rotulo, valor: dia.data };
    });
  }

  // A pergunta de cada etapa e os botões de resposta.
  function perguntar(estado) {
    const c = estado.contexto.cardapio;
    const p = estado.pedido;
    switch (estado.etapa) {
      case "sabor":
        return {
          mensagens: ["Qual sabor de bolo você quer?"],
          opcoes: c.bolos.map(function (b) { return { rotulo: b.nome, valor: b.id }; })
        };
      case "tamanho":
        return {
          mensagens: ["Ótima escolha! Qual o tamanho? O " + acharBolo(c, p.sabor).nome.toLowerCase() +
            " sai a " + formatarReais(acharBolo(c, p.sabor).precoKg) + " o kg."],
          opcoes: c.tamanhosKg.map(function (kg) { return { rotulo: formatarKg(kg), valor: String(kg) }; })
        };
      case "docinhos":
        return {
          mensagens: ["Quer " + c.docinhos.nome + " também? O cento sai a " + formatarReais(c.docinhos.precoCento) + "."],
          opcoes: c.docinhos.opcoesCentos.map(function (n) {
            return { rotulo: n === 0 ? "Só o bolo" : n + (n === 1 ? " cento" : " centos"), valor: String(n) };
          })
        };
      case "data":
        return {
          mensagens: ["Para qual dia é a retirada?"],
          opcoes: opcoesDeDatas(estado.contexto)
        };
      case "horario":
        return {
          mensagens: ["Que horas você vem buscar?"],
          opcoes: c.horariosRetirada.map(function (h) { return { rotulo: h, valor: h }; })
        };
      case "confirmar": {
        const total = calcularTotal(itensDoPedido(p), c);
        return {
          mensagens: [
            "Confere o resumo:\n\n" + resumoPedido(p, c),
            "Para garantir a data, o sinal é de " + c.sinalPercentual + "% (" +
              formatarReais(calcularSinal(total, c.sinalPercentual)) + ") por PIX. Posso confirmar?"
          ],
          opcoes: [
            { rotulo: "Confirmar e pagar o sinal", valor: "confirmar" },
            { rotulo: "Trocar sabor", valor: "trocar-sabor" },
            { rotulo: "Recomeçar", valor: "recomecar" }
          ]
        };
      }
      default: // confirmado
        return { mensagens: [], opcoes: [{ rotulo: "Fazer outro pedido", valor: "recomecar" }] };
    }
  }

  function montarResposta(estado, mensagensAntes) {
    const pergunta = perguntar(estado);
    return { estado: estado, mensagens: (mensagensAntes || []).concat(pergunta.mensagens), opcoes: pergunta.opcoes };
  }

  function iniciarConversa(contexto) {
    const estado = { etapa: "sabor", pedido: {}, respostas: 0, contexto: contexto };
    return montarResposta(estado, [
      "Oi! 😊 Eu sou a atendente virtual da " + contexto.cardapio.doceria + ". Vou montar sua encomenda rapidinho."
    ]);
  }

  function proximoPasso(estadoAtual, resposta) {
    // Cópia rasa do estado e do pedido: o estado antigo continua intacto.
    const estado = Object.assign({}, estadoAtual, {
      pedido: Object.assign({}, estadoAtual.pedido),
      respostas: estadoAtual.respostas + 1
    });
    const c = estado.contexto.cardapio;
    const p = estado.pedido;
    const valor = String(resposta);

    if (valor === "recomecar") return iniciarConversa(estado.contexto);

    if (valor === "humano") {
      return montarResposta(estado, [
        "Na versão real, a conversa passa agora para a equipe da doceria, com tudo o que já foi anotado. " +
        "Nesta demo, eu continuo com você 🙂"
      ]);
    }

    const naoEntendi = ["Não entendi 🙈 Pode escolher uma das opções?"];

    switch (estado.etapa) {
      case "sabor":
        if (!acharBolo(c, valor)) return montarResposta(estado, naoEntendi);
        p.sabor = valor;
        // Se veio do resumo ("Trocar sabor"), volta direto para o resumo com o resto do pedido.
        if (estado.revisando) {
          estado.revisando = false;
          estado.etapa = "confirmar";
          return montarResposta(estado, ["Trocado! Agora é " + acharBolo(c, valor).nome.toLowerCase() + "."]);
        }
        estado.etapa = "tamanho";
        return montarResposta(estado);

      case "tamanho": {
        const kg = Number(valor);
        if (c.tamanhosKg.indexOf(kg) === -1) return montarResposta(estado, naoEntendi);
        p.kg = kg;
        estado.etapa = "docinhos";
        return montarResposta(estado);
      }

      case "docinhos": {
        const centos = Number(valor);
        if (c.docinhos.opcoesCentos.indexOf(centos) === -1) return montarResposta(estado, naoEntendi);
        p.centos = centos;
        estado.etapa = "data";
        return montarResposta(estado);
      }

      case "data": {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return montarResposta(estado, naoEntendi);
        const checagem = verificarData(valor, estado.contexto);
        if (!checagem.ok) {
          // Recusa com o motivo e oferece a próxima data livre como primeiro botão.
          const resultado = montarResposta(estado, [
            MOTIVOS[checagem.motivo](c) + " A próxima data com vaga é " + formatarData(checagem.sugestao) + ". Pode ser?"
          ]);
          resultado.mensagens.pop(); // tira o "Para qual dia...?" repetido
          resultado.opcoes = [{ rotulo: "Sim, " + formatarData(checagem.sugestao), valor: checagem.sugestao }]
            .concat(resultado.opcoes.filter(function (o) { return o.valor !== checagem.sugestao; }));
          return resultado;
        }
        p.data = valor;
        estado.etapa = "horario";
        return montarResposta(estado, ["Perfeito, " + formatarData(valor) + " tem vaga! ✅"]);
      }

      case "horario":
        if (c.horariosRetirada.indexOf(valor) === -1) return montarResposta(estado, naoEntendi);
        p.horario = valor;
        estado.etapa = "confirmar";
        return montarResposta(estado);

      case "confirmar": {
        if (valor === "trocar-sabor") {
          estado.etapa = "sabor";
          estado.revisando = true;
          return montarResposta(estado, ["Claro! O tamanho, a data e o horário continuam iguais."]);
        }
        if (valor !== "confirmar") return montarResposta(estado, naoEntendi);
        const total = calcularTotal(itensDoPedido(p), c);
        const sinal = calcularSinal(total, c.sinalPercentual);
        // Ocupa uma vaga do dia (num objeto novo, sem mexer no antigo).
        const ocupacao = Object.assign({}, estado.contexto.ocupacao);
        ocupacao[p.data] = (ocupacao[p.data] || 0) + 1;
        estado.contexto = Object.assign({}, estado.contexto, { ocupacao: ocupacao });
        estado.etapa = "confirmado";
        estado.resumo = resumoPedido(p, c);
        // O cartão de "pedido anotado" que a demo mostra no fim da conversa.
        estado.anotado = pedidoAnotado(p, c);
        return montarResposta(estado, [
          "PIX do sinal: " + formatarReais(sinal) + "\nChave: " + c.chavePix,
          "Na versão real, a data só fica garantida quando o PIX cai na conta (print de comprovante não vale). " +
            "Nesta demo, vamos fingir que caiu 😉",
          "Encomenda confirmada! 🎉 Ela já entrou na produção de " + DIAS_EXTENSO[diaDaSemana(p.data)] +
            ", e na véspera eu mando o lembrete da retirada."
        ]);
      }

      default:
        return montarResposta(estado);
    }
  }

  return {
    adicionarDias: adicionarDias,
    diaDaSemana: diaDaSemana,
    formatarData: formatarData,
    formatarReais: formatarReais,
    formatarKg: formatarKg,
    precoItem: precoItem,
    calcularTotal: calcularTotal,
    calcularSinal: calcularSinal,
    itensDoPedido: itensDoPedido,
    vagasNoDia: vagasNoDia,
    proximaDataLivre: proximaDataLivre,
    verificarData: verificarData,
    proximosDias: proximosDias,
    pedidoAnotado: pedidoAnotado,
    resumoPedido: resumoPedido,
    iniciarConversa: iniciarConversa,
    proximoPasso: proximoPasso
  };
});
