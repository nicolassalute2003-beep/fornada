// Preenche a página com o que está no CONFIG (js/config.js):
// textos com data-config (nome do produto, oferta), ano e contato do rodapé.
// O HTML já vem com os textos escritos: sem JavaScript, a página continua completa.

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

// Qualquer elemento com data-config="nome" recebe o valor do CONFIG com esse nome
// (ex.: data-config="produto" vira "Fornada"; data-config="oferta" vira o texto da oferta).
document.querySelectorAll("[data-config]").forEach(function (elemento) {
  const valor = CONFIG[elemento.dataset.config];
  if (valor !== undefined) elemento.textContent = valor;
});
