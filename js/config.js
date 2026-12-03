// Configurações da landing: nome, contato, preços e lista de espera. Mude aqui, e só aqui.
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
  testeGratisDias: 7,
  fundadora: { vagas: 30, preco: 99 },
  planos: [
    {
      nome: "Confeiteira", preco: 49, descricao: "Para quem produz em casa e atende sozinha.",
      itens: ["Atendente no WhatsApp", "Cardápio por kg e por cento", "Sinal de 50% por PIX",
        "Lembrete de retirada", "Passa a conversa para você"]
    },
    {
      nome: "Doceria", preco: 129, descricao: "Para docerias com loja e equipe pequena.", destaque: true,
      itens: ["Tudo do plano Confeiteira", "Painel de produção do dia", "Limite de bolos por dia",
        "Conversa passada para quem estiver na loja", "{produto} Lucro (em breve)"]
    },
    {
      nome: "Padaria", preco: null, descricao: "Várias lojas e encomendas de fim de ano. Em breve.",
      itens: ["Várias lojas de retirada", "Campanhas de Natal e Páscoa", "Produção central"]
    }
  ]
};
