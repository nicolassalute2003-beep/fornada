// Cardápio e regras de uma doceria FICTÍCIA, usada só na demo.
// Funciona no navegador (vira a variável global CARDAPIO) e no Node (require), para os testes.
(function (raiz, fabrica) {
  const cardapio = fabrica();
  if (typeof module === "object" && module.exports) module.exports = cardapio;
  else raiz.CARDAPIO = cardapio;
})(typeof self !== "undefined" ? self : this, function () {
  return {
    doceria: "Doceria Dona Glacê",

    // Bolos: preço por kg (em reais)
    bolos: [
      { id: "brigadeiro-morango", nome: "Brigadeiro com morango", precoKg: 98 },
      { id: "ninho-avela", nome: "Ninho com creme de avelã", precoKg: 112 },
      { id: "coco-chocolate", nome: "Coco com chocolate", precoKg: 96 },
      { id: "doce-de-leite-nozes", nome: "Doce de leite com nozes", precoKg: 118 }
    ],

    // Tamanhos que a doceria aceita (kg)
    tamanhosKg: [1.5, 2, 3, 4],

    // Docinhos vendidos por cento (100 unidades)
    docinhos: { nome: "brigadeiros", precoCento: 150, opcoesCentos: [0, 1, 2] },

    // Capacidade e agenda
    limiteBolosPorDia: 6,
    diasFechados: [0, 1],        // 0 = domingo, 1 = segunda
    antecedenciaMinimaDias: 2,   // pedido para daqui a pelo menos 2 dias
    horariosRetirada: ["10h", "14h", "17h"],

    // Pagamento
    sinalPercentual: 50,
    chavePix: "pix@doceria.exemplo"
  };
});
