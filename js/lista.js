// Formulário da lista de espera: confere os campos e envia para o endereço em CONFIG.listaEsperaEndpoint.
// O envio usa fetch (pede ao navegador para mandar os dados sem recarregar a página) no formato JSON,
// que o Formspree aceita.
(function () {
  const form = document.querySelector(".lista-form");
  if (!form) return;
  const status = form.querySelector(".form-status");
  const botao = form.querySelector("button[type=submit]");

  function avisar(texto, tipo) {
    status.textContent = texto;
    status.className = "form-status " + (tipo || "");
  }

  // Confere cada campo e devolve a primeira mensagem de erro (ou null se estiver tudo certo).
  function validar(dados) {
    if (dados.nome.trim().length < 2) return ["nome", "Escreva seu nome."];
    const digitos = dados.whatsapp.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
    if (digitos.length < 10 || digitos.length > 11) return ["whatsapp", "Confira o WhatsApp: DDD + número, ex.: (15) 99999-9999."];
    if (dados.cidade.trim().length < 2) return ["cidade", "Escreva sua cidade."];
    if (!dados.encomendas) return ["encomendas", "Escolha quantas encomendas você recebe por semana."];
    return null;
  }

  form.addEventListener("submit", async function (evento) {
    evento.preventDefault(); // não recarrega a página

    const dados = Object.fromEntries(new FormData(form));
    form.querySelectorAll("[aria-invalid]").forEach(function (c) { c.removeAttribute("aria-invalid"); });

    const erro = validar(dados);
    if (erro) {
      const campo = form.elements[erro[0]];
      campo.setAttribute("aria-invalid", "true");
      campo.focus();
      avisar(erro[1], "erro");
      return;
    }

    if (dados._gotcha) return; // robô preencheu o campo-armadilha: ignora em silêncio

    if (!CONFIG.listaEsperaEndpoint) {
      console.warn("Lista de espera: CONFIG.listaEsperaEndpoint está vazio em js/config.js.");
      avisar("Obrigado! O envio da lista de espera ainda está sendo ligado. Volte em alguns dias para se inscrever.", "erro");
      return;
    }

    botao.disabled = true;
    avisar("Enviando…");
    try {
      const resposta = await fetch(CONFIG.listaEsperaEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          nome: dados.nome.trim(),
          whatsapp: dados.whatsapp.trim(),
          cidade: dados.cidade.trim(),
          encomendas_por_semana: dados.encomendas,
          origem: "landing Fornada"
        })
      });
      if (!resposta.ok) throw new Error("HTTP " + resposta.status);

      // Sucesso: troca o formulário por uma mensagem de confirmação.
      const sucesso = document.createElement("div");
      sucesso.className = "form-sucesso";
      sucesso.setAttribute("role", "status");
      sucesso.innerHTML = "<p class='form-sucesso-titulo'>Pronto! 🎉</p>";
      const texto = document.createElement("p");
      texto.textContent = dados.nome.trim().split(" ")[0] + ", você está na lista de espera da Fornada. " +
        "Vamos chamar no WhatsApp quando os testes abrirem.";
      sucesso.appendChild(texto);
      form.replaceWith(sucesso);
    } catch (e) {
      botao.disabled = false;
      avisar("Não deu para enviar agora. Confira sua internet e tente de novo em instantes.", "erro");
    }
  });
})();
