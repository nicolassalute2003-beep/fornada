// Calculadora de preço mínimo no iFood (seção #calculadora). A conta é feita aqui no navegador: nada é enviado.
// A fórmula fica em js/preco-minimo.js; os valores iniciais vêm de js/config.js. Nenhuma taxa escrita aqui.
(function () {
  const form = document.querySelector(".calc");
  if (!form || typeof PrecoMinimo === "undefined" || typeof CONFIG === "undefined") return;

  const P = PrecoMinimo;
  const campos = {
    custo: form.querySelector("#calc-custo"),
    fixos: form.querySelector("#calc-fixos"),
    comissao: form.querySelector("#calc-comissao"),
    online: form.querySelector("#calc-online"),
    margem: form.querySelector("#calc-margem")
  };
  const saida = document.querySelector(".calc-resultado");

  // 1) Preenche os campos com os valores do config (o visitante pode trocar todos).
  const ini = CONFIG.calculadora;
  campos.custo.value = ini.custoExemplo;
  campos.fixos.value = ini.custosFixosExemplo;
  campos.comissao.value = ini.comissaoIfood.valor;
  campos.online.value = ini.pagamentoOnline.valor;
  campos.margem.value = ini.margemSugerida;

  // Cria um elemento com classe e texto (sem innerHTML: nada digitado vira HTML).
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    return e;
  }

  // 2) Lê os campos. Campo inválido ganha aria-invalid e entra na lista de problemas.
  function ler() {
    const leitura = {
      custo: P.lerReais(campos.custo.value),
      custosFixos: campos.fixos.value.trim() === "" ? 0 : P.lerReais(campos.fixos.value),
      comissao: P.lerPercentual(campos.comissao.value),
      online: campos.online.value.trim() === "" ? 0 : P.lerPercentual(campos.online.value),
      margem: campos.margem.value.trim() === "" ? 0 : P.lerPercentual(campos.margem.value)
    };
    const nomes = { custo: "custo", custosFixos: "fixos", comissao: "comissao", online: "online", margem: "margem" };
    const invalidos = [];
    Object.keys(nomes).forEach(function (chave) {
      const campo = campos[nomes[chave]];
      const ruim = Number.isNaN(leitura[chave]);
      campo.setAttribute("aria-invalid", String(ruim));
      if (ruim) invalidos.push(campo.labels[0].textContent.replace(/\s*\(.*\)$/, ""));
    });
    return { leitura: leitura, invalidos: invalidos };
  }

  // 3) Calcula e desenha o resultado.
  function atualizar() {
    const r = ler();
    saida.replaceChildren();

    if (r.invalidos.length) {
      saida.append(el("p", "calc-aviso", "Confira: " + r.invalidos.join(", ") + ". Use só números, como no exemplo cinza de cada campo."));
      return;
    }

    const l = r.leitura;
    const dados = { custo: l.custo, custosFixos: l.custosFixos, taxaCanal: l.comissao + l.online, margem: l.margem };
    const conta = P.calcular(dados);

    if (!conta.ok) {
      saida.append(el("p", "calc-aviso", "Com essa taxa e essa margem não existe preço possível: juntas elas passam de 100% do preço."));
      return;
    }

    const d = P.detalhar(conta.preco, dados);
    saida.append(
      el("p", "calc-rotulo", "Preço mínimo no iFood"),
      el("p", "calc-preco", P.formatarReais(conta.preco))
    );
    const lista = el("dl", "calc-detalhe");
    [
      ["O iFood fica com", P.formatarReais(d.taxa) + " (" + P.formatarPercentual(dados.taxaCanal) + ")"],
      ["Custo + custos fixos", P.formatarReais(d.custoTotal)],
      ["Sobra para você", P.formatarReais(d.sobra) + " (" + P.formatarPercentual(d.margemBp) + ")"]
    ].forEach(function (linha, i) {
      const div = el("div", i === 2 ? "calc-sobra" : "");
      div.append(el("dt", "", linha[0]), el("dd", "", linha[1]));
      lista.append(div);
    });
    saida.append(lista);
  }

  // 4) Recalcula a cada tecla; o Enter não recarrega a página.
  form.addEventListener("input", atualizar);
  form.addEventListener("submit", function (evento) { evento.preventDefault(); atualizar(); });

  // 5) Quem clica no convite chega ao formulário marcado como vindo da calculadora (js/lista.js envia isso).
  const convite = document.querySelector(".calc-convite a");
  if (convite) convite.addEventListener("click", function () { document.documentElement.dataset.origem = "calculadora"; });

  atualizar();
})();
