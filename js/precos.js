// Monta os cartões de planos na seção #precos, lendo os valores do CONFIG.
const areaPlanos = document.querySelector("#precos");

const listaPlanos = document.createElement("div");
listaPlanos.className = "planos";

CONFIG.planos.forEach(function (plano) {
  const cartao = document.createElement("div");
  cartao.className = plano.destaque ? "plano destaque" : "plano";

  const textoPreco = plano.preco ? "R$" + plano.preco + "/mês" : "Em breve";

  cartao.innerHTML =
    "<h3>" + plano.nome + "</h3>" +
    "<p class='preco'>" + textoPreco + "</p>" +
    "<p>" + plano.descricao + "</p>";

  listaPlanos.appendChild(cartao);
});

areaPlanos.appendChild(listaPlanos);

const avisoPlanos = document.createElement("p");
avisoPlanos.className = "aviso-planos";
avisoPlanos.textContent =
  "Fundadora: as " + CONFIG.fundadora.vagas + " primeiras docerias pagam R$" +
  CONFIG.fundadora.preco + "/mês fixo. Todos os planos têm " +
  CONFIG.testeGratisDias + " dias grátis, sem cartão e sem fidelidade.";
areaPlanos.appendChild(avisoPlanos);
