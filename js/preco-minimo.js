// Preço mínimo e teto de desconto da Fornada: só funções puras (recebem números, devolvem resultado).
// Mesma fórmula na calculadora da landing, no lucro por produto (fase 3) e no desconto com teto (fase 5):
//
//   preço mínimo = (custo + custos fixos da venda) ÷ (1 − taxa do canal − margem mínima)
//
// Dinheiro em centavos (inteiros). Porcentagens em pontos-base, também inteiros: 1% = 100, 23% = 2300, 3,2% = 320.
// Assim nenhuma conta sofre com o arredondamento de números quebrados do JavaScript.
// Nenhuma taxa fica escrita aqui: quem chama informa a taxa do canal (vem de js/config.js ou do dono).
(function (raiz, fabrica) {
  const precoMinimo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = precoMinimo;
  else raiz.PrecoMinimo = precoMinimo;
})(typeof self !== "undefined" ? self : this, function () {
  const BASE = 10000; // 100% em pontos-base

  // "9,20", "9.20" ou "R$ 9,20" → 920 centavos. Campo vazio ou texto inválido → NaN.
  function lerReais(texto) {
    const limpo = String(texto).replace(/R\$|\s/g, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
    return Math.round(Number(limpo) * 100);
  }

  // "3,2" ou "3.2" → 320 pontos-base. Aceita de 0 a 100%. Fora disso → NaN.
  function lerPercentual(texto) {
    const limpo = String(texto).replace(/%|\s/g, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return NaN;
    const bp = Math.round(Number(limpo) * 100);
    return bp <= BASE ? bp : NaN;
  }

  // Quanto a taxa leva de um preço, arredondado para o centavo mais próximo.
  function valorDaTaxa(precoCent, taxaBp) {
    return Math.round(precoCent * taxaBp / BASE);
  }

  // Calcula o preço mínimo. Entrada: { custo, custosFixos } em centavos e { taxaCanal, margem } em pontos-base.
  // Saída: { ok: true, preco } ou { ok: false, motivo: "invalido" | "sem-preco" }.
  function calcular(dados) {
    const custoTotal = dados.custo + (dados.custosFixos || 0);
    const valores = [dados.custo, dados.custosFixos || 0, dados.taxaCanal, dados.margem];
    if (valores.some(function (v) { return !Number.isInteger(v) || v < 0; })) return { ok: false, motivo: "invalido" };

    // O que sobra de cada real depois da taxa e da margem. Se for zero ou menos, nenhum preço resolve.
    const sobraBp = BASE - dados.taxaCanal - dados.margem;
    if (sobraBp <= 0) return { ok: false, motivo: "sem-preco" };

    // Divisão arredondada PARA CIMA, só com inteiros: (a + b − 1) ÷ b, sem casas decimais.
    let preco = Math.floor((custoTotal * BASE + sobraBp - 1) / sobraBp);

    // A taxa real é arredondada no centavo; se esse meio centavo tirar a margem do mínimo, sobe 1 centavo.
    while ((preco - valorDaTaxa(preco, dados.taxaCanal) - custoTotal) * BASE < preco * dados.margem) preco++;

    return { ok: true, preco: preco };
  }

  // Quebra um preço em: quanto o canal leva, quanto é custo e quanto sobra (em R$ e em % do preço).
  function detalhar(precoCent, dados) {
    const taxa = valorDaTaxa(precoCent, dados.taxaCanal);
    const custoTotal = dados.custo + (dados.custosFixos || 0);
    const sobra = precoCent - taxa - custoTotal;
    return { taxa: taxa, custoTotal: custoTotal, sobra: sobra, margemBp: precoCent > 0 ? Math.round(sobra * BASE / precoCent) : 0 };
  }

  // Teto de desconto: o máximo que dá para tirar do preço atual sem passar da margem mínima.
  // Saída: { ok: true, desconto, descontoBp, precoMinimo } ou { ok: false, motivo }. Desconto nunca é negativo.
  function descontoMaximo(precoAtualCent, dados) {
    const minimo = calcular(dados);
    if (!minimo.ok) return minimo;
    const desconto = Math.max(0, precoAtualCent - minimo.preco);
    return {
      ok: true,
      desconto: desconto,
      descontoBp: precoAtualCent > 0 ? Math.floor(desconto * BASE / precoAtualCent) : 0,
      precoMinimo: minimo.preco
    };
  }

  // 1539 → "R$ 15,39" (com espaço que não quebra a linha entre "R$" e o número).
  function formatarReais(centavos) {
    const negativo = centavos < 0;
    const abs = Math.abs(centavos);
    const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (negativo ? "−" : "") + "R$ " + reais + "," + String(abs % 100).padStart(2, "0");
  }

  // 2620 → "26,2%"
  function formatarPercentual(bp) {
    return (bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
  }

  return {
    lerReais: lerReais,
    lerPercentual: lerPercentual,
    calcular: calcular,
    detalhar: detalhar,
    descontoMaximo: descontoMaximo,
    formatarReais: formatarReais,
    formatarPercentual: formatarPercentual
  };
});
