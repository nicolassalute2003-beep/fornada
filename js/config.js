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

  // Endereço que recebe a lista de espera (ex.: "https://formspree.io/f/abcdwxyz").
  // Vazio = formulário pronto, mas sem envio: a página avisa que o envio ainda não está ligado.
  listaEsperaEndpoint: "",

  // Oferta para quem entra na lista. Aparece perto do botão do topo, no convite final e no formulário
  // (todo elemento com data-config="oferta").
  oferta: "Quem entrar na lista usa antes de todo mundo e ganha o primeiro mês grátis."
};
