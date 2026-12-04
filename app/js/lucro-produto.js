// Lucro real por produto (fase 3): só funções puras. Recebem o produto e a configuração da loja,
// devolvem quanto sobra em cada canal e qual aviso mostrar. Nenhuma taxa escrita aqui: tudo vem da configuração.
// A fórmula do preço mínimo é a mesma da calculadora da landing (js/preco-minimo.js).
//
// Dinheiro em centavos e porcentagens em pontos-base (1% = 100), como em js/preco-minimo.js.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) {
    module.exports = fabrica(require("../../js/preco-minimo.js"));
  } else {
    raiz.LucroProduto = fabrica(raiz.PrecoMinimo);
  }
})(typeof self !== "undefined" ? self : this, function (P) {
  const BASE = 10000;

  // Gravidade de cada aviso: serve para ordenar a lista do pior para o melhor.
  const PESO = { prejuizo: 0, abaixo: 1, ok: 2 };

  // Analisa um canal: preço → taxa → quanto recebe → quanto sobra depois do custo.
  function analisarCanal(precoCent, taxaBp, produto, margemMinBp) {
    const custoTotal = produto.custo + produto.custosFixos;
    const taxa = Math.round(precoCent * taxaBp / BASE);
    const recebe = precoCent - taxa;
    const resultado = recebe - custoTotal;
    let aviso = "ok";
    if (resultado < 0) aviso = "prejuizo";
    else if (resultado * BASE < precoCent * margemMinBp) aviso = "abaixo"; // conta exata, sem arredondar a margem

    const dados = { custo: produto.custo, custosFixos: produto.custosFixos, taxaCanal: taxaBp };
    return {
      preco: precoCent,
      taxaBp: taxaBp,
      taxa: taxa,
      recebe: recebe,
      resultado: resultado,
      margemBp: precoCent > 0 ? Math.round(resultado * BASE / precoCent) : 0,
      aviso: aviso,
      precoSemPrejuizo: P.calcular(Object.assign({ margem: 0 }, dados)),
      precoComMargem: P.calcular(Object.assign({ margem: margemMinBp }, dados))
    };
  }

  // Analisa o produto nos canais que têm preço. config: { comissaoBp, onlineBp, taxaBalcaoBp, margemMinBp }.
  function analisar(produto, config) {
    const canais = {};
    if (produto.precoIfood) {
      canais.ifood = analisarCanal(produto.precoIfood, config.comissaoBp + config.onlineBp, produto, config.margemMinBp);
    }
    if (produto.precoBalcao) {
      canais.balcao = analisarCanal(produto.precoBalcao, config.taxaBalcaoBp, produto, config.margemMinBp);
    }
    const lista = Object.keys(canais).map(function (k) { return canais[k]; });
    // O pior canal decide a posição do produto na lista.
    const pior = lista.reduce(function (a, b) {
      if (!a) return b;
      if (PESO[b.aviso] !== PESO[a.aviso]) return PESO[b.aviso] < PESO[a.aviso] ? b : a;
      return b.margemBp < a.margemBp ? b : a;
    }, null);
    return { produto: produto, canais: canais, pior: pior };
  }

  // Lista inteira, do pior para o melhor resultado.
  function analisarTodos(produtos, config) {
    return produtos.map(function (p) { return analisar(p, config); }).sort(function (a, b) {
      if (!a.pior) return 1;
      if (!b.pior) return -1;
      if (PESO[a.pior.aviso] !== PESO[b.pior.aviso]) return PESO[a.pior.aviso] - PESO[b.pior.aviso];
      return a.pior.margemBp - b.pior.margemBp;
    });
  }

  // Lê o formulário de produto (textos digitados) e devolve o produto em centavos ou a lista de erros.
  function lerProduto(campos) {
    const erros = [];
    const nome = String(campos.nome || "").trim();
    if (!nome) erros.push("nome");
    const opcional = function (texto) { return String(texto || "").trim() === "" ? null : P.lerReais(texto); };
    const precoIfood = opcional(campos.precoIfood);
    const precoBalcao = opcional(campos.precoBalcao);
    const custo = P.lerReais(campos.custo);
    const custosFixos = String(campos.custosFixos || "").trim() === "" ? 0 : P.lerReais(campos.custosFixos);
    if (Number.isNaN(precoIfood) || precoIfood === 0) erros.push("precoIfood");
    if (Number.isNaN(precoBalcao) || precoBalcao === 0) erros.push("precoBalcao");
    if (precoIfood === null && precoBalcao === null) erros.push("precoIfood", "precoBalcao");
    if (Number.isNaN(custo)) erros.push("custo");
    if (Number.isNaN(custosFixos)) erros.push("custosFixos");
    if (erros.length) return { ok: false, erros: erros.filter(function (e, i, a) { return a.indexOf(e) === i; }) };
    return { ok: true, produto: { nome: nome, precoIfood: precoIfood, precoBalcao: precoBalcao, custo: custo, custosFixos: custosFixos } };
  }

  return { analisar: analisar, analisarTodos: analisarTodos, lerProduto: lerProduto };
});
