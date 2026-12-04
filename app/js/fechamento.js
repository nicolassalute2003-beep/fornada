// Fechamento do dia: soma por canal, desconta as taxas e diz quanto ficou. Só funções puras, em centavos.
// Nenhuma taxa escrita aqui: tudo vem da configuração (pontos-base, 1% = 100).
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.Fechamento = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  const BASE = 10000;
  const taxaDe = (valor, bp) => Math.round(valor * bp / BASE);
  const soma = (lista, f) => lista.reduce((t, x) => t + f(x), 0);

  const NOMES = {
    debito: "Maquininha · débito", credito: "Maquininha · crédito", "pix-maquininha": "Maquininha · PIX",
    pix: "PIX na conta", dinheiro: "Dinheiro", ifood: "iFood"
  };

  // dia: { maquininha: [{forma, valor, liquido?}], banco: [{classe, valor}], manuais: {dinheiro, pix, ifood} }
  // taxas: { debitoBp, creditoBp, pixMaquininhaBp, pixChaveBp, ifoodBp }
  function calcularDia(dia, taxas) {
    const maq = (dia.maquininha || []).filter((l) => l.valor > 0);
    const banco = dia.banco || [];
    const man = dia.manuais || {};
    const canais = [];

    // Maquininha: se o arquivo traz o líquido em todas as linhas, a taxa é a real (bruto − líquido).
    // Forma desconhecida conta como crédito (a taxa mais alta), para não esconder custo.
    const formaDe = (l) => (l.forma === "outro" ? "credito" : l.forma);
    [["debito", "debitoBp", "debito"], ["credito", "creditoBp", "credito"], ["pix", "pixMaquininhaBp", "pix-maquininha"]].forEach(([forma, chave, id]) => {
      const linhas = maq.filter((l) => formaDe(l) === forma);
      if (!linhas.length) return;
      const real = linhas.every((l) => Number.isInteger(l.liquido));
      const bruto = soma(linhas, (l) => l.valor);
      const taxa = real ? soma(linhas, (l) => l.valor - l.liquido) : soma(linhas, (l) => taxaDe(l.valor, taxas[chave]));
      canais.push({ id: id, bruto: bruto, taxa: taxa, origem: real ? "arquivo" : "configuracao", vendas: linhas.length });
    });

    // PIX na conta: só o que o extrato classificou como venda + o que o dono lançou à mão.
    const pixExtrato = banco.filter((l) => l.classe === "venda-pix");
    const pixBruto = soma(pixExtrato, (l) => l.valor) + (man.pix || 0);
    if (pixBruto > 0) canais.push({ id: "pix", bruto: pixBruto, taxa: taxaDe(pixBruto, taxas.pixChaveBp), origem: "configuracao", vendas: pixExtrato.length });

    if (man.dinheiro > 0) canais.push({ id: "dinheiro", bruto: man.dinheiro, taxa: 0, origem: "sem-taxa", vendas: 0 });

    // iFood no dia é estimado: o relatório de verdade só chega no mês seguinte. Depois da conferência do mês,
    // a taxa usa a proporção exata do relatório (ifoodConferido: { taxaReal, brutoReal }), sem arredondar a
    // porcentagem, e guarda o valor estimado para comparar.
    if (man.ifood > 0) {
      const estimada = taxaDe(man.ifood, taxas.ifoodBp);
      const conf = taxas.ifoodConferido;
      const conferido = !!(conf && conf.brutoReal > 0);
      canais.push({ id: "ifood", bruto: man.ifood, taxa: conferido ? Math.round(man.ifood * conf.taxaReal / conf.brutoReal) : estimada,
        taxaEstimada: estimada, origem: conferido ? "conferido" : "estimado", vendas: 0 });
    }

    canais.forEach((c) => { c.nome = NOMES[c.id]; c.liquido = c.bruto - c.taxa; });

    // Entradas do extrato que NÃO contam como venda: mostradas à parte, para o dono ver que não foram esquecidas.
    const foraDaConta = {};
    banco.filter((l) => l.classe !== "venda-pix" && l.classe !== "saida").forEach((l) => {
      foraDaConta[l.classe] = (foraDaConta[l.classe] || 0) + l.valor;
    });

    const bruto = soma(canais, (c) => c.bruto);
    const taxasTotal = soma(canais, (c) => c.taxa);
    const maiorTaxa = canais.filter((c) => c.taxa > 0).sort((a, b) => b.taxa - a.taxa)[0] || null;
    return {
      canais: canais, bruto: bruto, taxas: taxasTotal, liquido: bruto - taxasTotal,
      maiorTaxa: maiorTaxa, temEstimado: canais.some((c) => c.origem === "estimado"), foraDaConta: foraDaConta
    };
  }

  // Conferência do mês do iFood: compara a taxa estimada nos dias com a do relatório (.xlsx) do mês.
  // relatorio: [{data, valor, liquido}] (já mapeado); estimados: [{data, bruto, taxa}] (um por dia fechado).
  function conferirIfoodMes(relatorio, estimados) {
    const brutoReal = soma(relatorio, (l) => l.valor);
    const repasse = soma(relatorio, (l) => l.liquido || 0);
    const taxaReal = brutoReal - repasse;
    const brutoEstimado = soma(estimados, (e) => e.bruto);
    const taxaEstimada = soma(estimados, (e) => e.taxa);
    return {
      brutoReal: brutoReal, repasse: repasse, taxaReal: taxaReal,
      brutoEstimado: brutoEstimado, taxaEstimada: taxaEstimada,
      diferenca: taxaReal - taxaEstimada,           // positivo = o iFood levou mais do que o estimado
      taxaRealBp: brutoReal > 0 ? Math.round(taxaReal * BASE / brutoReal) : 0
    };
  }

  return { calcularDia: calcularDia, conferirIfoodMes: conferirIfoodMes, NOMES: NOMES };
});
