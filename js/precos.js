// Preenche a página com o que está no CONFIG (js/config.js):
// cartões de planos em #precos, oferta Fundadora, textos com data-config e contato do rodapé.
const areaPlanos = document.querySelector("#precos");

const listaPlanos = document.createElement("div");
listaPlanos.className = "planos";

CONFIG.planos.forEach(function (plano) {
  const cartao = document.createElement("div");
  cartao.className = plano.destaque ? "plano destaque" : "plano";

  // "R$ 49" com espaço não separável (&nbsp;): o valor nunca quebra em duas linhas.
  const textoPreco = plano.preco
    ? "R$&nbsp;" + plano.preco + "<span>/mês</span>"
    : "Em breve";

  // Lista de itens do plano (vem do CONFIG; plano sem itens fica sem lista).
  const itens = (plano.itens || []).map(function (item) {
    return "<li>" + item.replace("{produto}", CONFIG.produto) + "</li>";
  }).join("");

  // Plano sem preço ainda não abre teste: o botão só leva à lista de espera.
  const textoBotao = plano.preco ? "Quero testar" : "Avise-me";

  cartao.innerHTML =
    (plano.destaque ? "<span class='selo-plano'>Recomendado para docerias</span>" : "") +
    "<h3>" + plano.nome + "</h3>" +
    "<p class='preco'>" + textoPreco + "</p>" +
    "<p class='descricao'>" + plano.descricao + "</p>" +
    "<ul>" + itens + "</ul>" +
    "<a href='#lista-espera' class='botao" + (plano.destaque ? "" : " botao-secundario") + "'>" +
    textoBotao + "</a>";

  listaPlanos.appendChild(cartao);
});

areaPlanos.appendChild(listaPlanos);

const avisoPlanos = document.createElement("p");
avisoPlanos.className = "aviso-planos";
avisoPlanos.innerHTML =
  "<strong>Fundadora:</strong> as " + CONFIG.fundadora.vagas + " primeiras docerias pagam R$&nbsp;" +
  CONFIG.fundadora.preco + "/mês fixo, enquanto forem clientes. Todos os planos têm " +
  CONFIG.testeGratisDias + " dias grátis, sem cartão e sem fidelidade.";
areaPlanos.appendChild(avisoPlanos);

// Oferta da Fundadora repetida no convite final (#cta-final).
const ofertaFinal = document.querySelector(".cta-oferta");
if (ofertaFinal) {
  ofertaFinal.textContent =
    "As " + CONFIG.fundadora.vagas + " primeiras docerias entram como Fundadoras: R$ " +
    CONFIG.fundadora.preco + "/mês fixo, com " + CONFIG.testeGratisDias + " dias grátis.";
}

// Ano atual no rodapé.
document.querySelectorAll("[data-ano]").forEach(function (el) {
  el.textContent = new Date().getFullYear();
});

// Contato no rodapé: só aparece o que estiver preenchido em CONFIG.contato.
const areaContato = document.querySelector(".rodape-contato");
const contato = CONFIG.contato || {};
const links = [];
if (contato.whatsapp) links.push(["https://wa.me/" + contato.whatsapp.replace(/\D/g, ""), "WhatsApp"]);
if (contato.email) links.push(["mailto:" + contato.email, contato.email]);
if (contato.instagram) links.push(["https://instagram.com/" + contato.instagram.replace("@", ""), "@" + contato.instagram.replace("@", "")]);
if (areaContato && links.length) {
  links.forEach(function (link, i) {
    const a = document.createElement("a");
    a.href = link[0];
    a.textContent = link[1];
    if (i > 0) areaContato.append(" · ");
    areaContato.append(a);
  });
  areaContato.hidden = false;
}

// Qualquer <span data-config="nome"> na página recebe o valor do CONFIG com esse nome.
document.querySelectorAll("[data-config]").forEach(function (elemento) {
  const valor = CONFIG[elemento.dataset.config];
  if (valor !== undefined) elemento.textContent = valor;
});
