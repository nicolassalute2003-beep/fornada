// Painel do servidor: conversa com a API (fetch) e desenha a tela. Nada que vem do servidor vira HTML (textContent).
(function () {
  const $ = (s) => document.querySelector(s);
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  // Dinheiro e porcentagem: textos brasileiros ↔ centavos e pontos-base (1% = 100).
  const reais = (c) => (c < 0 ? "−" : "") + "R$ " + (Math.abs(c) / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  function lerCentavos(t) {
    const limpo = String(t).replace(/R\$|\s|\./g, "").replace(",", ".");
    return /^\d+(\.\d{1,2})?$/.test(limpo) ? Math.round(Number(limpo) * 100) : NaN;
  }
  function lerBp(t) {
    const limpo = String(t).replace(/%|\s/g, "").replace(",", ".");
    return /^\d+(\.\d{1,2})?$/.test(limpo) ? Math.round(Number(limpo) * 100) : NaN;
  }
  const dataBr = (iso) => iso.split("-").reverse().join("/");

  async function api(metodo, caminho, corpo) {
    const r = await fetch(caminho, { method: metodo, headers: { "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
    let dados = {};
    try { dados = await r.json(); } catch { /* resposta sem corpo */ }
    return { status: r.status, dados };
  }

  // ---------- Entrar / criar conta ----------
  let criando = false;
  $("#botao-trocar").addEventListener("click", () => {
    criando = !criando;
    $("#campo-loja").hidden = !criando;
    $("#titulo-entrar").textContent = criando ? "Criar conta" : "Entrar";
    $("#botao-entrar").textContent = criando ? "Criar conta" : "Entrar";
    $("#botao-trocar").textContent = criando ? "Já tenho conta" : "Criar conta";
    $("#ent-senha").autocomplete = criando ? "new-password" : "current-password";
  });
  $("#form-entrar").addEventListener("submit", async (e) => {
    e.preventDefault();
    const corpo = { email: $("#ent-email").value.trim(), senha: $("#ent-senha").value };
    if (criando) corpo.loja = $("#ent-loja").value.trim();
    const r = await api("POST", criando ? "/api/conta" : "/api/entrar", corpo);
    if (r.status >= 300) { $("#erro-entrar").textContent = r.dados.erro || "Não deu certo. Tente de novo."; return; }
    $("#erro-entrar").textContent = "";
    iniciar();
  });
  $("#botao-sair").addEventListener("click", async () => { await api("POST", "/api/sair"); iniciar(); });

  let demo = false;
  async function iniciar() {
    let r;
    try { r = await api("GET", "/api/eu"); } catch { r = { status: 0 }; }
    // Sem o servidor da Fornada (ex.: página aberta no GitHub Pages), a API não existe: avisa em vez de pedir login.
    if (r.status !== 200 && r.status !== 401) {
      $("#tela-entrar").hidden = true;
      $("#tela-painel").hidden = true;
      const aviso = el("section", "bloco");
      aviso.append(el("h1", "", "Painel fora do ar"),
        el("p", "", "Este painel só funciona com o servidor da Fornada rodando. Ele ainda está em teste e não foi publicado."));
      document.querySelector("main").replaceChildren(aviso);
      return;
    }
    const logado = r.status === 200;
    $("#tela-entrar").hidden = logado;
    $("#tela-painel").hidden = !logado;
    $("#botao-sair").hidden = !logado;
    $("#loja").hidden = !logado;
    if (!logado) { $("#ent-email").focus(); return; }
    $("#loja").textContent = r.dados.loja;
    demo = r.dados.demo;
    atualizar();
  }

  // ---------- Encomendas ----------
  const camposEnc = { descricao: "#enc-descricao", retirada: "#enc-retirada", total: "#enc-total", sinalPctBp: "#enc-pct", prazoHoras: "#enc-prazo", telefone: "#enc-telefone" };
  $("#form-encomenda").addEventListener("submit", async (e) => {
    e.preventDefault();
    const corpo = {
      descricao: $("#enc-descricao").value, retirada: $("#enc-retirada").value, total: lerCentavos($("#enc-total").value),
      sinalPctBp: lerBp($("#enc-pct").value), prazoHoras: Number($("#enc-prazo").value), telefone: $("#enc-telefone").value.trim() || null,
      aceiteAvisos: $("#enc-aceite").checked
    };
    const r = await api("POST", "/api/encomendas", corpo);
    Object.keys(camposEnc).forEach((k) => $(camposEnc[k]).setAttribute("aria-invalid", String(!!(r.dados.erros && r.dados.erros.includes(k)))));
    if (r.status !== 201) { $("#erro-encomenda").textContent = "Confira os campos marcados (o telefone é obrigatório se a cliente aceitou avisos)."; return; }
    $("#erro-encomenda").textContent = "";
    $("#form-encomenda").reset();
    atualizar();
  });

  async function atualizar() {
    const [enc, avisos] = await Promise.all([api("GET", "/api/encomendas"), api("GET", "/api/avisos")]);
    desenharEncomendas(enc.dados.encomendas || []);
    desenharAvisos(avisos.dados.avisos || []);
  }

  function desenharEncomendas(lista) {
    const ul = $("#encomendas");
    ul.replaceChildren();
    if (!lista.length) { ul.append(el("li", "vazio", "Nenhuma encomenda ainda.")); return; }
    lista.forEach((e) => {
      const li = el("li");
      const topo = el("p");
      topo.append(el("strong", "", "Nº " + e.id + " · " + e.descricao + " "), el("span", "chip chip-" + e.status_sinal, e.status_sinal === "pago" ? "Sinal pago" : "Sinal pendente"));
      li.append(topo, el("p", "", "Retirada " + dataBr(e.retirada) + " · total " + reais(e.total) + " · sinal " + reais(e.sinal)));
      if (e.status_sinal === "pendente" && e.copia_e_cola) {
        li.append(el("code", "copia", e.copia_e_cola));
        const acoes = el("div", "acoes");
        const copiar = el("button", "botao-secundario", "Copiar PIX");
        copiar.type = "button";
        copiar.addEventListener("click", async () => {
          try { await navigator.clipboard.writeText(e.copia_e_cola); copiar.textContent = "Copiado"; } catch { copiar.textContent = "Selecione e copie"; }
        });
        acoes.append(copiar);
        if (demo) {
          const pagar = el("button", "botao-secundario", "Simular pagamento (teste)");
          pagar.type = "button";
          pagar.addEventListener("click", async () => { await api("POST", "/api/demo/pagar/" + e.id); atualizar(); });
          acoes.append(pagar);
        }
        li.append(acoes);
      }
      ul.append(li);
    });
  }

  function desenharAvisos(lista) {
    const ul = $("#avisos");
    ul.replaceChildren();
    if (!lista.length) { ul.append(el("li", "vazio", "Nenhum aviso. Quando um sinal passar do prazo, ele aparece aqui.")); return; }
    lista.forEach((a) => {
      const li = el("li");
      li.append(el("p", "", a.texto));
      if (a.lembrete) {
        const link = el("a", "botao-whats", "Abrir lembrete no WhatsApp");
        link.href = a.lembrete;
        link.target = "_blank";
        link.rel = "noopener";
        link.addEventListener("click", () => { api("POST", "/api/encomendas/" + a.encomendaId + "/lembrete-aberto").then(atualizar); });
        li.append(link);
      } else if (a.lembreteAberto) {
        li.append(el("p", "ajuda", "Lembrete já aberto no WhatsApp."));
      } else {
        li.append(el("p", "ajuda", "Sem lembrete: a cliente não aceitou avisos pelo WhatsApp. Fale com ela como preferir."));
      }
      ul.append(li);
    });
  }

  // ---------- Desconto com teto ----------
  function dadosDesconto() {
    const pedido = $("#des-pedido").value.trim();
    return {
      preco: lerCentavos($("#des-preco").value), custo: lerCentavos($("#des-custo").value),
      custosFixos: $("#des-fixos").value.trim() ? lerCentavos($("#des-fixos").value) : 0,
      canal: $("#des-canal").value, taxaCanalBp: lerBp($("#des-taxa").value || "0"), margemBp: lerBp($("#des-margem").value),
      pedidoBp: pedido ? lerBp(pedido) : undefined, produto: $("#des-produto").value.trim()
    };
  }
  let ultimoDesconto = null;
  $("#form-desconto").addEventListener("input", async () => {
    const d = dadosDesconto();
    const saida = $("#resultado-desconto");
    if (["preco", "custo", "custosFixos", "taxaCanalBp", "margemBp"].some((k) => Number.isNaN(d[k])) || Number.isNaN(d.pedidoBp)) { saida.textContent = ""; ultimoDesconto = null; return; }
    const r = (await api("POST", "/api/desconto", d)).dados;
    ultimoDesconto = r.ok ? d : null;
    if (!r.ok) { saida.textContent = r.motivo === "ifood" ? "No iFood, não: desconto só nos canais da sua padaria." : "Confira os números."; return; }
    if (r.teto <= 0) { saida.textContent = "Sem espaço para desconto: o preço já está no mínimo para a sua margem (" + reais(r.precoMinimo) + ")."; return; }
    saida.textContent = "Preço mínimo " + reais(r.precoMinimo) + " · desconto máximo " + reais(r.teto) + ". " +
      (r.travado ? "O desconto que você pediu passa do teto: fica em " + reais(r.aplicado) + "." : "Desconto aplicado: " + reais(r.aplicado) + ".") +
      " Preço da oferta: " + reais(r.precoFinal) + ".";
  });

  // ---------- Ofertas, aceite e SAIR ----------
  const MOTIVOS = {
    "sem-consentimento": "Esta cliente ainda não aceitou receber ofertas. Registre o aceite antes.",
    saiu: "Esta cliente pediu para sair. Nenhuma oferta para ela.",
    telefone: "Confira o número de WhatsApp.",
    "sem-margem": "Não há espaço para desconto com essa margem.",
    ifood: "No iFood, não: desconto só nos canais da sua padaria.",
    produto: "Escreva o nome do produto lá em cima."
  };
  const saidaOferta = $("#resultado-oferta");
  $("#form-oferta").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!ultimoDesconto) { saidaOferta.textContent = "Preencha o desconto acima primeiro."; return; }
    const r = await api("POST", "/api/ofertas", Object.assign({}, ultimoDesconto, { telefone: $("#ofe-telefone").value }));
    saidaOferta.replaceChildren();
    if (!r.dados.ok) {
      saidaOferta.textContent = r.dados.motivo === "intervalo"
        ? "Esta cliente já recebeu uma oferta nos últimos 30 dias. Libera em " + new Date(r.dados.liberaEm).toLocaleDateString("pt-BR") + "."
        : MOTIVOS[r.dados.motivo] || "Não deu para gerar a oferta.";
      return;
    }
    const link = el("a", "botao-whats", "Abrir oferta no WhatsApp");
    link.href = r.dados.link;
    link.target = "_blank";
    link.rel = "noopener";
    saidaOferta.append(el("p", "", r.dados.texto), link);
  });
  $("#botao-aceite").addEventListener("click", async () => {
    const r = await api("POST", "/api/consentimentos", { telefone: $("#ofe-telefone").value, origem: "painel: dono registrou o aceite da cliente" });
    saidaOferta.textContent = r.dados.ok ? "Aceite registrado com a data de hoje." : MOTIVOS.telefone;
  });
  $("#botao-saiu").addEventListener("click", async () => {
    const r = await api("POST", "/api/consentimentos/sair", { telefone: $("#ofe-telefone").value });
    saidaOferta.textContent = r.dados.ok ? "Pronto: esta cliente não recebe mais ofertas." : MOTIVOS.telefone;
  });

  iniciar();
})();
