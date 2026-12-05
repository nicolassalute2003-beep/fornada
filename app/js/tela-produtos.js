// Tela do lucro por produto: liga os formulários à conta (lucro-produto.js) e desenha a lista com os avisos.
(function () {
  if (typeof LucroProduto === "undefined" || typeof PrecoMinimo === "undefined" || typeof TAXAS_PADRAO === "undefined") return;
  const P = PrecoMinimo;
  const T = TAXAS_PADRAO;
  const $ = function (seletor) { return document.querySelector(seletor); };

  // Cria um elemento com classe e texto (sem innerHTML: nada digitado vira HTML).
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  // ---------- 1) Configuração: taxas e margem ----------
  const padraoConfig = {
    plano: "entrega",
    comissao: T.ifood.planos.entrega.comissao,
    online: T.ifood.pagamentoOnline,
    balcao: T.balcao.taxa,
    margem: T.margemMinima,
    confirmado: false
  };
  let configTexto = Object.assign({}, padraoConfig, Armazenamento.ler("config", {}));

  const campoPlano = $("#cfg-plano");
  Object.keys(T.ifood.planos).forEach(function (chave) {
    const opcao = el("option", "", T.ifood.planos[chave].nome);
    opcao.value = chave;
    campoPlano.append(opcao);
  });
  const outro = el("option", "", "Outro (digito a comissão)");
  outro.value = "outro";
  campoPlano.append(outro);

  const camposConfig = { comissao: $("#cfg-comissao"), online: $("#cfg-online"), balcao: $("#cfg-balcao"), margem: $("#cfg-margem") };
  campoPlano.value = configTexto.plano;
  Object.keys(camposConfig).forEach(function (k) { camposConfig[k].value = configTexto[k]; });
  $("#cfg-confirmado").checked = configTexto.confirmado;
  $("#ajuda-balcao").textContent = "PIX na chave: 0%. Com maquininha, use a sua taxa (" + T.balcao.exemplos.split("; ")[1] + ").";

  // Lê a configuração em pontos-base. Devolve null se algum campo estiver errado.
  function configNumeros() {
    const c = {
      comissaoBp: P.lerPercentual(camposConfig.comissao.value),
      onlineBp: camposConfig.online.value.trim() === "" ? 0 : P.lerPercentual(camposConfig.online.value),
      taxaBalcaoBp: camposConfig.balcao.value.trim() === "" ? 0 : P.lerPercentual(camposConfig.balcao.value),
      margemMinBp: camposConfig.margem.value.trim() === "" ? 0 : P.lerPercentual(camposConfig.margem.value)
    };
    const nomes = { comissaoBp: "comissao", onlineBp: "online", taxaBalcaoBp: "balcao", margemMinBp: "margem" };
    let ok = true;
    Object.keys(nomes).forEach(function (k) {
      const ruim = Number.isNaN(c[k]);
      camposConfig[nomes[k]].setAttribute("aria-invalid", String(ruim));
      if (ruim) ok = false;
    });
    $("#erro-config").textContent = ok ? "" : "Confira os campos marcados: use números de 0 a 100, como 23 ou 3,2.";
    return ok ? c : null;
  }

  function atualizarAvisoConfig() {
    const plano = T.ifood.planos[campoPlano.value];
    $("#alerta-estimado").hidden = $("#cfg-confirmado").checked;
    $("#nota-mensalidade").textContent = plano
      ? "Mensalidade do " + plano.nome.split(" (")[0] + ": R$ " + plano.mensalidade + " nos meses acima de R$ " +
        T.ifood.limiteMensalidade + " no iFood. Ela não entra na conta de cada produto: é um custo do mês."
      : "";
  }

  function salvarConfig() {
    // Junta com o que já está salvo: a tela do fechamento guarda as taxas da maquininha no mesmo lugar.
    configTexto = Object.assign({}, Armazenamento.ler("config", {}), { plano: campoPlano.value, confirmado: $("#cfg-confirmado").checked });
    Object.keys(camposConfig).forEach(function (k) { configTexto[k] = camposConfig[k].value; });
    Armazenamento.gravar("config", configTexto);
    atualizarAvisoConfig();
    desenharLista();
  }

  // Trocar o plano preenche a comissão daquele plano; mudar a comissão à mão vira "Outro".
  campoPlano.addEventListener("change", function () {
    const plano = T.ifood.planos[campoPlano.value];
    if (plano) camposConfig.comissao.value = plano.comissao;
    salvarConfig();
  });
  camposConfig.comissao.addEventListener("input", function () {
    const plano = T.ifood.planos[campoPlano.value];
    if (plano && camposConfig.comissao.value !== plano.comissao) campoPlano.value = "outro";
  });
  $("#form-config").addEventListener("input", salvarConfig);
  $("#form-config").addEventListener("submit", function (e) { e.preventDefault(); });

  // ---------- 2) Produtos ----------
  let produtos = Armazenamento.ler("produtos", []);
  let editando = null; // id do produto em edição

  const formProduto = $("#form-produto");
  const camposProduto = {
    nome: $("#prod-nome"), precoIfood: $("#prod-ifood"), precoBalcao: $("#prod-balcao"),
    custo: $("#prod-custo"), custosFixos: $("#prod-fixos")
  };

  function salvarProdutos() {
    Armazenamento.gravar("produtos", produtos);
    desenharLista();
  }

  function limparForm() {
    formProduto.reset();
    editando = null;
    $("#botao-salvar").textContent = "Adicionar produto";
    $("#botao-cancelar").hidden = true;
    Object.keys(camposProduto).forEach(function (k) { camposProduto[k].removeAttribute("aria-invalid"); });
    $("#erro-produto").textContent = "";
  }

  formProduto.addEventListener("submit", function (evento) {
    evento.preventDefault();
    const textos = {};
    Object.keys(camposProduto).forEach(function (k) { textos[k] = camposProduto[k].value; });
    const r = LucroProduto.lerProduto(textos);
    Object.keys(camposProduto).forEach(function (k) {
      camposProduto[k].setAttribute("aria-invalid", String(!r.ok && r.erros.indexOf(k) > -1));
    });
    if (!r.ok) {
      $("#erro-produto").textContent = "Confira os campos marcados. Preencha o nome, o custo e o preço de pelo menos um canal.";
      camposProduto[r.erros[0]].focus();
      return;
    }
    // Dois produtos com o mesmo nome confundem a lista (qual dos dois dá prejuízo?): pede outro nome.
    const nomeNovo = r.produto.nome.trim().toLocaleLowerCase("pt-BR");
    const repetido = produtos.some(function (p) { return p.id !== editando && p.nome.trim().toLocaleLowerCase("pt-BR") === nomeNovo; });
    camposProduto.nome.setAttribute("aria-invalid", String(repetido));
    if (repetido) {
      $("#erro-produto").textContent = "Já existe um produto com esse nome. Edite o da lista ou diferencie o nome, por exemplo com o tamanho ou o sabor.";
      camposProduto.nome.focus();
      return;
    }
    if (editando) {
      produtos = produtos.map(function (p) { return p.id === editando ? Object.assign({ id: editando }, r.produto) : p; });
    } else {
      produtos.push(Object.assign({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6) }, r.produto));
    }
    limparForm();
    salvarProdutos();
  });

  $("#botao-cancelar").addEventListener("click", limparForm);

  // Centavos → texto do campo ("1200" → "12,00").
  function paraCampo(centavos) {
    return centavos === null || centavos === undefined ? "" : P.formatarReais(centavos).replace(/^R\$\s/, "");
  }

  function editar(produto) {
    editando = produto.id;
    camposProduto.nome.value = produto.nome;
    camposProduto.precoIfood.value = paraCampo(produto.precoIfood);
    camposProduto.precoBalcao.value = paraCampo(produto.precoBalcao);
    camposProduto.custo.value = paraCampo(produto.custo);
    camposProduto.custosFixos.value = produto.custosFixos ? paraCampo(produto.custosFixos) : "";
    $("#botao-salvar").textContent = "Salvar alterações";
    $("#botao-cancelar").hidden = false;
    camposProduto.nome.focus();
  }

  // Exemplo para ver o app funcionando (marcado como exemplo no nome).
  $("#botao-exemplo").addEventListener("click", function () {
    produtos = [
      { id: "ex1", nome: "Torta de limão, fatia (exemplo)", precoIfood: 1200, precoBalcao: 1000, custo: 920, custosFixos: 80 },
      { id: "ex2", nome: "Bolo de pote (exemplo)", precoIfood: 1800, precoBalcao: 1500, custo: 720, custosFixos: 60 },
      { id: "ex3", nome: "Brigadeiro gourmet (exemplo)", precoIfood: 450, precoBalcao: 400, custo: 160, custosFixos: 20 }
    ];
    salvarProdutos();
  });

  // ---------- 3) Lista com os avisos ----------
  const TEXTO_AVISO = { prejuizo: "Prejuízo", abaixo: "Abaixo da margem", ok: "Dentro da margem" };
  const NOME_CANAL = { ifood: "iFood", balcao: "Balcão" };

  function linhaCanal(chave, c, margemMinBp) {
    const li = el("li", "canal canal-" + c.aviso);
    const topo = el("p", "canal-topo");
    topo.append(el("strong", "", NOME_CANAL[chave] + " a " + P.formatarReais(c.preco)), el("span", "selo selo-" + c.aviso, TEXTO_AVISO[c.aviso]));
    li.append(topo);

    const conta = el("p", "canal-conta");
    conta.textContent = "Taxa " + P.formatarReais(c.taxa) + " (" + P.formatarPercentual(c.taxaBp) + ") · você recebe " +
      P.formatarReais(c.recebe) + " · " + (c.resultado < 0 ? "perde " + P.formatarReais(-c.resultado) : "sobram " +
      P.formatarReais(c.resultado) + " (" + P.formatarPercentual(c.margemBp) + ")");
    li.append(conta);

    if (c.aviso !== "ok") {
      const dica = el("p", "canal-dica");
      const partes = [];
      if (c.aviso === "prejuizo" && c.precoSemPrejuizo.ok) partes.push("sem prejuízo: " + P.formatarReais(c.precoSemPrejuizo.preco));
      if (c.precoComMargem.ok) partes.push("com " + P.formatarPercentual(margemMinBp) + " de margem: " + P.formatarReais(c.precoComMargem.preco));
      else partes.push("com essa taxa, a margem de " + P.formatarPercentual(margemMinBp) + " não é possível");
      dica.textContent = "Preço mínimo " + partes.join(" · ") + ".";
      li.append(dica);
    }
    return li;
  }

  function desenharLista() {
    const cfg = configNumeros();
    const lista = $("#produtos");
    lista.replaceChildren();
    $("#vazio").hidden = produtos.length > 0;
    if (!cfg) {
      $("#resumo").textContent = "Corrija as taxas para ver o resultado.";
      return;
    }
    const analises = LucroProduto.analisarTodos(produtos, cfg);
    const conta = { prejuizo: 0, abaixo: 0 };
    analises.forEach(function (a) {
      if (a.pior && a.pior.aviso !== "ok") conta[a.pior.aviso]++;
      const item = el("li", "produto");
      const cab = el("div", "produto-topo");
      cab.append(el("h3", "", a.produto.nome));
      const botoes = el("div", "produto-botoes");
      const bEditar = el("button", "botao-link", "Editar");
      bEditar.type = "button";
      bEditar.setAttribute("aria-label", "Editar " + a.produto.nome);
      bEditar.addEventListener("click", function () { editar(a.produto); });
      const bRemover = el("button", "botao-link", "Remover");
      bRemover.type = "button";
      bRemover.setAttribute("aria-label", "Remover " + a.produto.nome);
      bRemover.addEventListener("click", function () {
        if (!window.confirm("Remover " + a.produto.nome + "?")) return;
        produtos = produtos.filter(function (p) { return p.id !== a.produto.id; });
        if (editando === a.produto.id) limparForm();
        salvarProdutos();
      });
      botoes.append(bEditar, bRemover);
      cab.append(botoes);
      item.append(cab);
      item.append(el("p", "produto-custo", "Custo " + P.formatarReais(a.produto.custo) +
        (a.produto.custosFixos ? " + custos fixos " + P.formatarReais(a.produto.custosFixos) : "")));
      const canais = el("ul", "canais");
      Object.keys(a.canais).forEach(function (k) { canais.append(linhaCanal(k, a.canais[k], cfg.margemMinBp)); });
      item.append(canais);
      lista.append(item);
    });
    $("#resumo").textContent = produtos.length === 0 ? "" :
      produtos.length + (produtos.length === 1 ? " produto" : " produtos") + ": " + conta.prejuizo + " com prejuízo, " +
      conta.abaixo + " abaixo da margem.";
  }

  atualizarAvisoConfig();
  desenharLista();
})();
