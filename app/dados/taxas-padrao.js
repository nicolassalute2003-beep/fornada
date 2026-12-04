// Valores iniciais das taxas do app. NÃO são regras: o dono troca todos na tela de configuração.
// Nenhum deles vem de tabela oficial (o iFood não publica a dele). Cada valor guarda a fonte e a data,
// e começa como "confirmado: false", para a tela avisar "valor estimado, confira no seu contrato".
// Fonte geral: docs/Fornada Lucro taxas e concorrência.md (pesquisa de dezembro de 2026).
// Porcentagens em texto no formato brasileiro ("3,2"), como o dono digitaria.
(function (raiz, dados) {
  if (typeof module === "object" && module.exports) module.exports = dados;
  else raiz.TAXAS_PADRAO = dados;
})(typeof self !== "undefined" ? self : this, {
  ifood: {
    planos: {
      entrega: { nome: "Plano Entrega (entregador do iFood)", comissao: "23", mensalidade: "150,00" },
      basico: { nome: "Plano Básico (entrega própria)", comissao: "12", mensalidade: "110,00" }
    },
    pagamentoOnline: "3,2",
    limiteMensalidade: "1.800,00",
    fonte: "Plusdin (29/11/2026) e Serasa (19/06/2026)"
  },
  balcao: {
    // Taxa média do balcão: 0% para PIX direto na chave; com maquininha, o dono informa a dele.
    taxa: "0",
    exemplos: "PIX na chave 0%; na faixa de entrada, débito ~1,99% e crédito ~4,98%",
    fonte: "Mercado Pago, PagBank e Cielo (páginas de taxas, 2026)"
  },
  margemMinima: "30"
});
