// Tela de encomendas e ofertas (app/encomendas.html). As contas e regras estão em encomendas.js;
// aqui só lê os formulários, guarda no aparelho (armazenamento.js) e desenha a lista.
(function () {
  const E = window.Encomendas;
  const P = window.PrecoMinimo;
  const $ = function (s) { return document.querySelector(s); };
  const HORA = 60 * 60 * 1000;

  // Cria um elemento com classe e texto (sem innerHTML: o texto digitado nunca vira código).
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function horaBr(ms) {
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + " de " +
      String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
  }

  async function copiar(texto, botao) {
    try {
      await navigator.clipboard.writeText(texto);
    } catch (erro) {
      const area = el("textarea"); area.value = texto; document.body.appendChild(area); area.select();
      document.execCommand("copy"); area.remove();
    }
    const antes = botao.textContent;
    botao.textContent = "Copiado!";
    setTimeout(function () { botao.textContent = antes; }, 1600);
  }

  // ---------- 1) Onde o sinal vai cair ----------
  const camposRec = { loja: $("#rec-loja"), tipo: $("#rec-tipo"), chave: $("#rec-chave"), nome: $("#rec-nome"), cidade: $("#rec-cidade") };
  let recebimento = Armazenamento.ler("recebimento", { loja: "", tipo: "cnpj", chave: "", nome: "", cidade: "" });
  Object.keys(camposRec).forEach(function (k) { camposRec[k].value = recebimento[k] || camposRec[k].value; });

  // Confere os dados de recebimento. Devolve true se dá para gerar PIX.
  function recebimentoPronto(mostrar) {
    const problemas = [];
    if (!recebimento.loja.trim()) problemas.push("loja");
    if (!E.normalizarChave(recebimento.tipo, recebimento.chave)) problemas.push("chave");
    if (!recebimento.nome.trim()) problemas.push("nome");
    if (!recebimento.cidade.trim()) problemas.push("cidade");
    if (mostrar) {
      Object.keys(camposRec).forEach(function (k) {
        camposRec[k].setAttribute("aria-invalid", String(problemas.indexOf(k) > -1 && camposRec[k].value.trim() !== ""));
      });
      const chaveRuim = problemas.indexOf("chave") > -1 && recebimento.chave.trim();
      $("#erro-recebimento").textContent = chaveRuim ? "Confira a chave: ela não parece um " + camposRec.tipo.selectedOptions[0].text + " válido." : "";
      $("#status-recebimento").textContent = problemas.length ? "" : "Pronto: os PIX dos sinais vão cair nesta chave.";
    }
    return problemas.length === 0;
  }

  $("#form-recebimento").addEventListener("input", function () {
    Object.keys(camposRec).forEach(function (k) { recebimento[k] = camposRec[k].value; });
    Armazenamento.gravar("recebimento", recebimento);
    recebimentoPronto(true);
  });
  $("#form-recebimento").addEventListener("submit", function (e) { e.preventDefault(); });
  recebimentoPronto(true);

  // ---------- 2) Encomendas ----------
  let encomendas = Armazenamento.ler("encomendas", []);
  let filtro = "abertas";
  const camposEnc = {
    descricao: $("#enc-descricao"), cliente: $("#enc-cliente"), telefone: $("#enc-telefone"), retirada: $("#enc-retirada"),
    total: $("#enc-total"), pct: $("#enc-pct"), prazo: $("#enc-prazo")
  };

  function salvarEncomendas() {
    const ok = Armazenamento.gravar("encomendas", encomendas);
    desenhar();
    return ok;
  }

  $("#form-encomenda").addEventListener("submit", function (evento) {
    evento.preventDefault();
    const erro = $("#erro-encomenda");
    if (!recebimentoPronto(true)) {
      erro.textContent = "Antes, preencha lá em cima onde o sinal vai cair (nome da padaria, chave PIX, titular e cidade).";
      camposRec.loja.focus();
      return;
    }
    const textos = {};
    Object.keys(camposEnc).forEach(function (k) { textos[k] = camposEnc[k].value; });
    const r = E.lerEncomenda(textos);
    Object.keys(camposEnc).forEach(function (k) { camposEnc[k].setAttribute("aria-invalid", String(!r.ok && r.erros.indexOf(k) > -1)); });
    if (!r.ok) {
      erro.textContent = "Confira os campos marcados: total maior que zero, sinal de 1% a 100%, prazo de 1 a 168 horas" +
        (r.erros.indexOf("telefone") > -1 ? " e WhatsApp com DDD" : "") + ".";
      camposEnc[r.erros[0]].focus();
      return;
    }
    const numero = Armazenamento.ler("proximoNumero", 1);
    const enc = Object.assign({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), numero: numero, criadoEm: Date.now() }, r.dados);
    enc.pix = E.pixCopiaECola(recebimento, enc.sinal, "ENC" + numero);
    encomendas.push(enc);
    Armazenamento.gravar("proximoNumero", numero + 1);
    erro.textContent = salvarEncomendas() ? "" : "O navegador não deixou salvar (modo anônimo?). A encomenda some ao fechar a página.";
    $("#form-encomenda").reset();
    camposEnc.descricao.focus();
  });

  document.querySelectorAll(".filtro").forEach(function (b) {
    b.addEventListener("click", function () {
      filtro = b.dataset.filtro;
      document.querySelectorAll(".filtro").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      desenhar();
    });
  });

  const NOMES = { pendente: "Sinal pendente", vencido: "Sinal vencido", pago: "Sinal pago", entregue: "Entregue" };
  const SELOS = { pendente: "selo-abaixo", vencido: "selo-prejuizo", pago: "selo-ok", entregue: "selo-neutro" };

  function mudar(id, mudanca) {
    encomendas = encomendas.map(function (e) { return e.id === id ? Object.assign({}, e, mudanca) : e; });
    salvarEncomendas();
  }

  function botao(texto, classe, aoClicar) {
    const b = el("button", classe, texto);
    b.type = "button";
    b.addEventListener("click", aoClicar);
    return b;
  }

  function linkWhats(texto, telefone, mensagem) {
    const href = E.linkWame(telefone, mensagem);
    if (!href) return null;
    const a = el("a", "botao-secundario", texto);
    a.href = href; a.target = "_blank"; a.rel = "noopener";
    return a;
  }

  function itemEncomenda(enc, agora) {
    const sit = E.situacao(enc, agora);
    const li = el("li", "produto encomenda encomenda-" + sit);
    const topo = el("div", "produto-topo");
    topo.append(el("h3", null, "Nº " + enc.numero + " · " + enc.descricao), el("span", "selo " + SELOS[sit], NOMES[sit]));
    li.append(topo);
    const partes = [];
    if (enc.cliente) partes.push(enc.cliente);
    partes.push("retirada " + E.dataBr(enc.retirada), "total " + P.formatarReais(enc.total), "sinal " + P.formatarReais(enc.sinal));
    li.append(el("p", "produto-custo", partes.join(" · ")));
    if (sit === "pendente") li.append(el("p", "nota", "O prazo do sinal vence às " + horaBr(E.venceEm(enc)) + "."));
    if (sit === "vencido") li.append(el("p", "nota nota-alerta", "O prazo do sinal venceu às " + horaBr(E.venceEm(enc)) + ". Confira no banco ou mande um lembrete."));

    const acoes = el("div", "acoes acoes-encomenda");
    if (sit === "pendente" || sit === "vencido") {
      const caixaPix = el("details", "pix-caixa");
      caixaPix.append(el("summary", null, "Código PIX do sinal (copia e cola)"));
      const area = el("textarea", "pix-codigo"); area.readOnly = true; area.rows = 3; area.value = enc.pix || "";
      area.setAttribute("aria-label", "Código PIX do sinal da encomenda " + enc.numero);
      caixaPix.append(area);
      li.append(caixaPix);
      acoes.append(botao("Copiar PIX", "botao-secundario", function (e) { copiar(enc.pix, e.currentTarget); }));
      if (enc.telefone) {
        const texto = sit === "vencido" ? E.textoLembreteSinal(recebimento.loja, enc) : E.textoPedidoSinal(recebimento.loja, enc, enc.pix);
        const l = linkWhats(sit === "vencido" ? "Mandar lembrete no WhatsApp" : "Mandar o PIX no WhatsApp", enc.telefone, texto);
        if (l) acoes.append(l);
      }
      acoes.append(botao("Sinal pago", "botao", function () { mudar(enc.id, { pagoEm: Date.now() }); }));
    }
    if (sit === "pago") {
      acoes.append(botao("Marcar como entregue", "botao", function () { mudar(enc.id, { entregueEm: Date.now() }); }));
      acoes.append(botao("Desfazer pagamento", "botao-link", function () { mudar(enc.id, { pagoEm: null }); }));
    }
    if (sit === "entregue") acoes.append(botao("Desfazer entrega", "botao-link", function () { mudar(enc.id, { entregueEm: null }); }));
    acoes.append(botao("Remover", "botao-link", function () {
      if (window.confirm("Remover a encomenda nº " + enc.numero + " (" + enc.descricao + ")?")) {
        encomendas = encomendas.filter(function (e) { return e.id !== enc.id; });
        salvarEncomendas();
      }
    }));
    li.append(acoes);
    return li;
  }

  function desenhar() {
    const agora = Date.now();
    const lista = $("#encomendas");
    const visiveis = encomendas
      .filter(function (e) { return filtro === "todas" || E.situacao(e, agora) !== "entregue"; })
      .sort(function (a, b) { return a.retirada < b.retirada ? -1 : a.retirada > b.retirada ? 1 : a.numero - b.numero; });
    lista.replaceChildren.apply(lista, visiveis.map(function (e) { return itemEncomenda(e, agora); }));
    $("#vazio-encomendas").hidden = visiveis.length > 0;

    const conta = { pendente: 0, vencido: 0, pago: 0, entregue: 0 };
    encomendas.forEach(function (e) { conta[E.situacao(e, agora)]++; });
    $("#resumo-encomendas").textContent = encomendas.length
      ? conta.pendente + " com sinal pendente · " + conta.vencido + " vencidos · " + conta.pago + " pagos · " + conta.entregue + " entregues"
      : "";

    const avisos = $("#avisos");
    const vencidos = encomendas.filter(function (e) { return E.situacao(e, agora) === "vencido"; });
    if (!vencidos.length) {
      avisos.replaceChildren(el("li", "aviso-vazio", "Nenhum aviso. Quando um sinal passar do prazo, ele aparece aqui."));
    } else {
      avisos.replaceChildren.apply(avisos, vencidos.map(function (e) {
        const li = el("li", "aviso-item", "Encomenda nº " + e.numero + " (" + e.descricao + ", retirada " + E.dataBr(e.retirada) +
          "): o sinal de " + P.formatarReais(e.sinal) + " não foi marcado como pago no prazo. ");
        const l = e.telefone && linkWhats("Mandar lembrete", e.telefone, E.textoLembreteSinal(recebimento.loja, e));
        if (l) { l.className = "botao-link"; li.append(l); }
        return li;
      }));
    }
  }

  desenhar();
  setInterval(desenhar, 60 * 1000); // o prazo do sinal vence com a página aberta

  // ---------- 3) Desconto com teto ----------
  const lerBp = function (t) { return P.lerPercentual(t); };
  let ultimoDesconto = null;
  function calcularDesconto() {
    const saida = $("#resultado-desconto");
    const pedido = $("#des-pedido").value.trim();
    const d = {
      preco: P.lerReais($("#des-preco").value), custo: P.lerReais($("#des-custo").value),
      custosFixos: $("#des-fixos").value.trim() ? P.lerReais($("#des-fixos").value) : 0,
      canal: $("#des-canal").value, taxaCanalBp: lerBp($("#des-taxa").value || "0"), margemBp: lerBp($("#des-margem").value),
      pedidoBp: pedido ? lerBp(pedido) : undefined, produto: $("#des-produto").value.trim()
    };
    ultimoDesconto = null;
    if (!$("#des-preco").value.trim() || !$("#des-custo").value.trim()) { saida.textContent = ""; return; }
    if (["preco", "custo", "custosFixos", "taxaCanalBp", "margemBp"].some(function (k) { return Number.isNaN(d[k]); }) || Number.isNaN(d.pedidoBp)) {
      saida.textContent = "Confira os números: use só números, como 18,00 ou 35.";
      return;
    }
    const r = E.calcularDesconto(d);
    if (!r.ok) { saida.textContent = r.motivo === "ifood" ? "No iFood, não: desconto só nos canais da sua padaria." : "Com essa taxa e essa margem não existe preço possível."; return; }
    if (r.teto <= 0) { saida.textContent = "Sem espaço para desconto: o preço já está no mínimo para a sua margem (" + P.formatarReais(r.precoMinimo) + ")."; return; }
    ultimoDesconto = Object.assign({}, d, r);
    saida.textContent = "Preço mínimo " + P.formatarReais(r.precoMinimo) + " · desconto máximo " + P.formatarReais(r.teto) + ". " +
      (r.travado ? "O desconto que você pediu passa do teto: fica em " + P.formatarReais(r.aplicado) + "." : "Desconto aplicado: " + P.formatarReais(r.aplicado) + ".") +
      " Preço da oferta: " + P.formatarReais(r.precoFinal) + ".";
  }
  $("#form-desconto").addEventListener("input", calcularDesconto);
  $("#form-desconto").addEventListener("change", calcularDesconto);
  $("#form-desconto").addEventListener("submit", function (e) { e.preventDefault(); });

  // ---------- 4) Ofertas ----------
  let clientes = Armazenamento.ler("clientes", {});
  let ofertas = Armazenamento.ler("ofertas", []);
  const saidaOferta = $("#resultado-oferta");

  function resumoClientes() {
    const lista = Object.keys(clientes).map(function (k) { return clientes[k]; });
    const aceitas = lista.filter(function (c) { return c.aceitoEm && !c.saiuEm; }).length;
    const sairam = lista.filter(function (c) { return c.saiuEm; }).length;
    $("#resumo-clientes").textContent = lista.length ? aceitas + " clientes aceitaram receber ofertas · " + sairam + " pediram para sair." : "";
  }
  resumoClientes();

  function telefoneOferta() {
    const tel = E.normalizarTelefone($("#ofe-telefone").value);
    $("#ofe-telefone").setAttribute("aria-invalid", String(!tel));
    if (!tel) saidaOferta.textContent = "Escreva o WhatsApp da cliente com DDD, ex.: (15) 99999-9999.";
    return tel;
  }

  $("#botao-aceite").addEventListener("click", function () {
    const tel = telefoneOferta();
    if (!tel) return;
    clientes[tel] = { aceitoEm: Date.now(), origem: $("#ofe-origem").value.trim().slice(0, 120) || "não informado", saiuEm: null };
    Armazenamento.gravar("clientes", clientes);
    saidaOferta.textContent = "Aceite registrado com a data de hoje.";
    resumoClientes();
  });

  $("#botao-saiu").addEventListener("click", function () {
    const tel = telefoneOferta();
    if (!tel) return;
    clientes[tel] = Object.assign({ aceitoEm: null, origem: "saiu sem aceite" }, clientes[tel], { saiuEm: Date.now() });
    Armazenamento.gravar("clientes", clientes);
    saidaOferta.textContent = "Pronto: esta cliente não recebe mais ofertas.";
    resumoClientes();
  });

  $("#form-oferta").addEventListener("submit", function (evento) {
    evento.preventDefault();
    const tel = telefoneOferta();
    if (!tel) return;
    if (!recebimento.loja.trim()) { saidaOferta.textContent = "Preencha o nome da padaria lá em cima: ele vai na mensagem."; return; }
    if (!ultimoDesconto || !ultimoDesconto.produto) { saidaOferta.textContent = "Preencha o produto e os preços em \"Sobras do dia\" primeiro."; return; }
    const pode = E.podeOfertar(clientes, ofertas, tel, Date.now());
    if (!pode.ok) {
      saidaOferta.textContent = {
        "sem-consentimento": "Esta cliente ainda não aceitou receber ofertas. Registre o aceite antes.",
        saiu: "Esta cliente pediu para sair: não dá para mandar ofertas para ela.",
        intervalo: "Esta cliente já recebeu uma oferta nos últimos 30 dias. Libera em " + new Date(pode.liberaEm).toLocaleDateString("pt-BR") + "."
      }[pode.motivo] || "Não dá para mandar a oferta.";
      return;
    }
    const texto = E.textoOferta(recebimento.loja, ultimoDesconto.produto, ultimoDesconto.preco, ultimoDesconto.precoFinal);
    ofertas.push({ telefone: tel, em: Date.now(), produto: ultimoDesconto.produto });
    Armazenamento.gravar("ofertas", ofertas);
    saidaOferta.replaceChildren(el("span", null, texto + " "));
    const a = linkWhats("Abrir oferta no WhatsApp", tel, texto);
    if (a) { a.className = "botao-link"; saidaOferta.append(a); }
  });
})();
