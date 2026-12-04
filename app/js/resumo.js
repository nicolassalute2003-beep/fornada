// Resumo do dia em 3 linhas simples, montado com os números do fechamento (sem IA nesta fase).
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("../../js/preco-minimo.js"));
  else raiz.Resumo = fabrica(raiz.PrecoMinimo);
})(typeof self !== "undefined" ? self : this, function (P) {
  const r = (c) => P.formatarReais(c);

  // Devolve sempre 3 frases: o que entrou, o que as taxas levaram (e onde mais), o que ficou.
  function tresLinhas(dia) {
    const linha1 = "Hoje entraram " + r(dia.bruto) + " em vendas.";
    let linha2;
    if (!dia.maiorTaxa) {
      linha2 = "Nenhuma venda pagou taxa hoje.";
    } else {
      const m = dia.maiorTaxa;
      linha2 = "As taxas levaram " + r(dia.taxas) + "; quem mais cobrou foi " + m.nome + " (" + r(m.taxa) +
        (m.origem === "estimado" ? ", estimado até chegar o relatório do mês" : "") + ").";
    }
    const linha3 = "Ficaram " + r(dia.liquido) + " antes do custo dos produtos.";
    return [linha1, linha2, linha3];
  }

  return { tresLinhas: tresLinhas };
});
