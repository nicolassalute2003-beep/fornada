// Formulário da lista de espera: confere os campos e envia para o endereço em CONFIG.listaEsperaEndpoint.
// O envio usa fetch (pede ao navegador para mandar os dados sem recarregar a página) no formato JSON,
// que o Formspree aceita.
(function () {
  const form = document.querySelector(".lista-form");
  if (!form) return;
  const status = form.querySelector(".form-status");
  const botao = form.querySelector("button[type=submit]");
  const textoBotao = botao.textContent;
  const campoWhats = form.elements.whatsapp;

  // DDDs que existem no Brasil (Anatel).
  const DDDS = [11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
    41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
    71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99];

  // O endereço só vale se for do Formspree com um código de verdade (letras e números) no fim.
  // "https://formspree.io/f/SEU_ID" ou vazio = ainda não configurado. Lido na hora, para valer a troca no config.
  function enderecoPronto() {
    return /^https:\/\/formspree\.io\/f\/[A-Za-z0-9]+$/.test(CONFIG.listaEsperaEndpoint || "");
  }

  // Sem endereço pronto, o formulário avisa logo de cara que as inscrições ainda não abriram.
  if (!enderecoPronto()) form.querySelector(".form-pendente").hidden = false;

  // ---------- WhatsApp ----------

  // Só os dígitos, sem o 55 do Brasil na frente (se a pessoa digitou).
  function digitosWhats(texto) {
    const d = texto.replace(/\D/g, "");
    return d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
  }

  // Máscara enquanto digita: 15999998888 -> (15) 99999-8888
  campoWhats.addEventListener("input", function () {
    const d = digitosWhats(campoWhats.value).slice(0, 11);
    let texto = d;
    if (d.length > 2) texto = "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length > 6) {
      const meio = d.length === 11 ? 7 : 6; // celular tem 5 dígitos antes do traço; fixo, 4
      texto = "(" + d.slice(0, 2) + ") " + d.slice(2, meio) + "-" + d.slice(meio);
    }
    campoWhats.value = texto;
  });

  function whatsValido(texto) {
    const d = digitosWhats(texto);
    if (DDDS.indexOf(Number(d.slice(0, 2))) === -1) return false;
    if (d.length === 11) return d[2] === "9"; // celular: 9 + 8 dígitos
    return d.length === 10;                  // fixo (WhatsApp Business também roda em fixo)
  }

  // ---------- Erros por campo ----------

  function marcarErro(nome, mensagem) {
    const campo = form.elements[nome];
    const aviso = form.querySelector("#erro-" + nome);
    if (mensagem) campo.setAttribute("aria-invalid", "true");
    else campo.removeAttribute("aria-invalid");
    aviso.textContent = mensagem || "";
  }

  // Confere todos os campos, mostra cada erro embaixo do seu campo e devolve o nome do primeiro errado.
  function validar() {
    const dados = Object.fromEntries(new FormData(form));
    const erros = {
      nome: dados.nome.trim().length < 2 ? "Escreva seu nome." : "",
      whatsapp: !dados.whatsapp.trim() ? "Escreva seu WhatsApp com DDD."
        : !whatsValido(dados.whatsapp) ? "Confira o número: DDD + celular, ex.: (15) 99999-9999." : "",
      cidade: dados.cidade.trim().length < 2 ? "Escreva sua cidade." : "",
      prioridade: !dados.prioridade ? "Escolha o que você mais quer resolver primeiro." : "",
      consentimento: !dados.consentimento ? "Marque esta caixa para podermos guardar seu contato." : ""
    };
    let primeiro = null;
    Object.keys(erros).forEach(function (nome) {
      marcarErro(nome, erros[nome]);
      if (erros[nome] && !primeiro) primeiro = nome;
    });
    return { dados: dados, primeiro: primeiro };
  }

  // Ao corrigir um campo, o erro dele some.
  form.addEventListener("change", function (e) {
    if (e.target.name && form.querySelector("#erro-" + e.target.name) && e.target.getAttribute("aria-invalid")) validar();
  });

  function avisar(texto, tipo) {
    status.textContent = texto;
    status.className = "form-status " + (tipo || "");
  }

  // ---------- Envio ----------

  form.addEventListener("submit", async function (evento) {
    evento.preventDefault(); // não recarrega a página

    const resultado = validar();
    if (resultado.primeiro) {
      form.elements[resultado.primeiro].focus();
      avisar("Confira os campos marcados.", "erro");
      return;
    }
    const dados = resultado.dados;

    if (dados._gotcha) return; // robô preencheu o campo-armadilha: ignora em silêncio

    if (!enderecoPronto()) {
      avisar("Obrigado! As inscrições ainda não abriram. Volte em alguns dias para se inscrever.", "erro");
      return;
    }

    botao.disabled = true;
    botao.textContent = "Enviando…";
    avisar("");
    try {
      const resposta = await fetch(CONFIG.listaEsperaEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          nome: dados.nome.trim(),
          whatsapp: dados.whatsapp.trim(),
          cidade: dados.cidade.trim(),
          resolver_primeiro: dados.prioridade,
          consentimento_lgpd: "sim",
          // "landing Fornada · calculadora" quando a pessoa chegou pelo convite da calculadora de preço mínimo
          origem: "landing " + CONFIG.produto + (document.documentElement.dataset.origem === "calculadora" ? " · calculadora" : "")
        })
      });
      if (!resposta.ok) throw new Error("HTTP " + resposta.status);

      // Sucesso: troca o formulário por uma mensagem de confirmação.
      const sucesso = document.createElement("div");
      sucesso.className = "form-sucesso";
      sucesso.setAttribute("role", "status");
      sucesso.setAttribute("tabindex", "-1");
      const titulo = document.createElement("p");
      titulo.className = "form-sucesso-titulo";
      titulo.textContent = "Pronto, " + dados.nome.trim().split(" ")[0] + "! 🎉";
      const texto = document.createElement("p");
      texto.textContent = "Você está na lista de espera da " + CONFIG.produto +
        ". Vamos chamar no WhatsApp quando os testes abrirem.";
      sucesso.append(titulo, texto);
      form.replaceWith(sucesso);
      sucesso.focus();
    } catch (e) {
      botao.disabled = false;
      botao.textContent = textoBotao;
      avisar("Não deu para enviar agora. Confira sua internet e tente de novo em instantes.", "erro");
    }
  });
})();
