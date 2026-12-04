// Configurações da landing: nome, contato, oferta e lista de espera. Mude aqui, e só aqui.
// A página não mostra preço nem plano (decisão do Nicolas, 03/12/2026): só a oferta da lista de espera.
// Nos textos, {produto} vira o nome do produto.
// Atenção: o <title> e as metas de compartilhamento (og:) do index.html não passam por JavaScript;
// se trocar o nome, troque lá também (o scripts/check-site.mjs avisa se ficarem diferentes).
const CONFIG = {
  // Nome do produto (provisório). Os textos da página vêm daqui.
  produto: "Fornada",

  // Contato que aparece no rodapé. Campo vazio = não aparece. Use só dados reais.
  //   email: "contato@exemplo.com"   whatsapp: "5515999999999" (só números, com 55 e DDD)
  //   instagram: "fornada.app" (sem @)
  contato: { email: "", whatsapp: "", instagram: "" },

  // Endereço que recebe a lista de espera, no Formspree.
  // COMO TROCAR: crie o formulário em formspree.io, copie o código que aparece no fim do endereço
  // (ex.: em https://formspree.io/f/xyzabcde o código é "xyzabcde") e ponha no lugar de SEU_ID.
  // Enquanto estiver SEU_ID (ou vazio), o formulário não envia nada e avisa que as inscrições ainda não abriram.
  listaEsperaEndpoint: "https://formspree.io/f/SEU_ID",

  // Oferta para quem entra na lista. Aparece perto do botão do topo, no convite final e no formulário
  // (todo elemento com data-config="oferta").
  oferta: "Quem entrar na lista usa antes de todo mundo e ganha o primeiro mês grátis.",

  // Valores que já vêm preenchidos na calculadora de preço mínimo (o visitante pode mudar todos).
  // As taxas do iFood não têm tabela oficial pública: estes são os valores mais citados em 2026.
  // Mude aqui se descobrir valores mais certos; js/calculadora.js não tem nenhuma taxa escrita.
  calculadora: {
    comissaoIfood: { valor: "23", fonte: "Plusdin (29/11/2026) e Serasa (19/06/2026), Plano Entrega" },
    pagamentoOnline: { valor: "3,2", fonte: "Plusdin (29/11/2026) e Serasa (19/06/2026)" },
    margemSugerida: "30",
    // Exemplo para a conta já aparecer pronta ao abrir a página
    custoExemplo: "9,20",
    custosFixosExemplo: "0,80"
  }
};
