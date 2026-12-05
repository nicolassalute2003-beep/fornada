// Tela do fechamento do dia: lê os arquivos, pede o mapeamento das colunas quando precisa,
// junta com as vendas lançadas à mão e mostra o resultado (fechamento.js + resumo.js).
(function () {
  const precisa = [typeof PrecoMinimo, typeof TAXAS_PADRAO, typeof Armazenamento, typeof Valores, typeof LerCsv,
    typeof LerOfx, typeof LerXlsx, typeof Mapeamento, typeof Fechamento, typeof Resumo];
  if (precisa.indexOf("undefined") > -1) return;
  const P = PrecoMinimo, T = TAXAS_PADRAO, M = Mapeamento, F = Fechamento;
  const $ = (s) => document.querySelector(s);
  const r = (c) => P.formatarReais(c);

  // Cria um elemento com classe e texto (sem innerHTML: nada que vem de arquivo vira HTML).
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  const dataBr = (iso) => iso.split("-").reverse().join("/");
  const hoje = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  // ---------- Estado do dia na tela ----------
  // descricoes: só na memória, para conferir o extrato; nunca é salva.
  let estado = novoEstado();
  function novoEstado() { return { maquininha: [], banco: [], descricoes: [], manuais: {} }; }

  // ---------- 1) Taxas (mesma configuração da tela de lucro por produto) ----------
  const camposTaxa = {
    debito: [$("#tx-debito"), T.maquininha.debito], credito: [$("#tx-credito"), T.maquininha.credito],
    pixMaq: [$("#tx-pixmaq"), T.maquininha.pix], pixChave: [$("#tx-pixchave"), T.pixChave],
    comissao: [$("#tx-comissao"), T.ifood.planos.entrega.comissao], online: [$("#tx-online"), T.ifood.pagamentoOnline]
  };
  const config = Armazenamento.ler("config", {});
  Object.keys(camposTaxa).forEach((k) => { camposTaxa[k][0].value = k in config ? config[k] : camposTaxa[k][1]; });
  $("#tx-confirmado").checked = !!config.confirmado;

  // Lê as taxas em pontos-base; null se algum campo estiver errado (e marca o campo).
  function lerTaxas() {
    const bp = {};
    let ok = true;
    Object.keys(camposTaxa).forEach((k) => {
      const campo = camposTaxa[k][0];
      const v = campo.value.trim() === "" ? 0 : P.lerPercentual(campo.value);
      campo.setAttribute("aria-invalid", String(Number.isNaN(v)));
      if (Number.isNaN(v)) ok = false;
      bp[k] = v;
    });
    $("#erro-taxas").textContent = ok ? "" : "Confira os campos marcados: use números de 0 a 100, como 4,98.";
    if (!ok) return null;
    return { debitoBp: bp.debito, creditoBp: bp.credito, pixMaquininhaBp: bp.pixMaq, pixChaveBp: bp.pixChave, ifoodBp: bp.comissao + bp.online };
  }

  $("#form-taxas").addEventListener("input", () => {
    const salvo = Armazenamento.ler("config", {});
    Object.keys(camposTaxa).forEach((k) => { salvo[k] = camposTaxa[k][0].value; });
    salvo.confirmado = $("#tx-confirmado").checked;
    Armazenamento.gravar("config", salvo);
    $("#alerta-estimado").hidden = salvo.confirmado;
    desenhar();
  });
  $("#form-taxas").addEventListener("submit", (e) => e.preventDefault());
  $("#alerta-estimado").hidden = $("#tx-confirmado").checked;

  // ---------- 2) Vendas sem arquivo ----------
  const camposManuais = { dinheiro: $("#man-dinheiro"), pix: $("#man-pix"), ifood: $("#man-ifood") };
  const paraCampo = (c) => (c ? r(c).replace(/^R\$\s/, "") : "");

  function lerManuais() {
    let ok = true;
    const man = {};
    Object.keys(camposManuais).forEach((k) => {
      const campo = camposManuais[k];
      const v = campo.value.trim() === "" ? 0 : P.lerReais(campo.value.replace(/\./g, ""));
      campo.setAttribute("aria-invalid", String(Number.isNaN(v)));
      if (Number.isNaN(v)) ok = false; else man[k] = v;
    });
    $("#erro-manuais").textContent = ok ? "" : "Confira os campos marcados: use valores de zero para cima, como 150,00.";
    return man;
  }
  $("#form-manuais").addEventListener("input", () => { estado.manuais = lerManuais(); desenhar(); });
  $("#form-manuais").addEventListener("submit", (e) => e.preventDefault());

  // ---------- 3) Dia: abrir um dia salvo ou começar vazio ----------
  const campoDia = $("#dia");
  campoDia.value = hoje();

  function abrirDia() {
    const salvo = (Armazenamento.ler("dias", {}))[campoDia.value];
    estado = novoEstado();
    if (salvo) {
      estado.maquininha = salvo.maquininha || [];
      estado.banco = salvo.banco || [];
      estado.descricoes = estado.banco.map(() => "");
      estado.manuais = salvo.manuais || {};
    }
    Object.keys(camposManuais).forEach((k) => { camposManuais[k].value = paraCampo(estado.manuais[k]); });
    $("#lidos").replaceChildren();
    if (salvo) $("#lidos").append(el("li", "lido", "Fechamento salvo em " + dataBr(campoDia.value) + " aberto. Envie arquivos para substituir."));
    $("#status-salvo").textContent = "";
    desenharExtrato();
    desenhar();
  }
  campoDia.addEventListener("change", abrirDia);

  // ---------- 4) Ler arquivos ----------
  // Lê um arquivo (File ou {nome, texto/bytes}) e devolve a tabela + se é OFX.
  async function lerTabela(nome, conteudo) {
    if (/\.xlsx$/i.test(nome)) return { tabela: await LerXlsx.lerXlsx(conteudo.bytes), ofx: false };
    if (LerOfx.pareceOfx(conteudo.texto)) return { tabela: LerOfx.lerOfx(conteudo.texto), ofx: true };
    return { tabela: LerCsv.lerCsv(conteudo.texto), ofx: false };
  }

  async function conteudoDe(arquivo) {
    if (/\.xlsx$/i.test(arquivo.name)) return { bytes: new Uint8Array(await arquivo.arrayBuffer()) };
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    let texto = new TextDecoder("utf-8").decode(bytes);
    if (texto.indexOf("�") > -1) texto = new TextDecoder("windows-1252").decode(bytes); // arquivo de banco antigo
    return { texto: texto };
  }

  // Processa um arquivo: acha o perfil (ou pergunta as colunas) e junta os lançamentos do dia escolhido.
  async function processar(nome, conteudo) {
    const item = el("li", "lido");
    $("#lidos").append(item);
    let lido;
    try {
      lido = await lerTabela(nome, conteudo);
    } catch (erro) {
      item.textContent = nome + ": não consegui ler este arquivo. Confira se é .csv, .ofx ou .xlsx.";
      item.classList.add("lido-erro");
      return;
    }
    const { tabela, ofx } = lido;
    if (!tabela.linhas.length) { item.textContent = nome + ": o arquivo está vazio."; item.classList.add("lido-erro"); return; }

    let escolha;
    if (ofx) {
      escolha = { origem: "banco", mapa: { data: 0, valor: 1, descricao: 2 } };
    } else {
      const assinatura = M.assinatura(tabela.cabecalho);
      const perfis = Armazenamento.ler("perfis", []);
      const perfil = perfis.find((p) => p.assinatura === assinatura && p.origem !== "ifood-mes");
      escolha = perfil || await pedirMapa(nome, tabela);
      if (!escolha) { item.textContent = nome + ": pulado."; return; }
      if (!perfil) Armazenamento.gravar("perfis", perfis.concat([{ assinatura: assinatura, origem: escolha.origem, mapa: escolha.mapa }]));
    }

    const res = M.aplicar(tabela, escolha.mapa, escolha.origem);
    const doDia = [], descricoesDoDia = [];
    res.lancamentos.forEach((l, i) => {
      if (l.data !== campoDia.value) return;
      doDia.push(l);
      if (escolha.origem === "banco") descricoesDoDia.push(res.descricoes[i]);
    });
    const outrosDias = res.lancamentos.length - doDia.length;
    if (escolha.origem === "maquininha") estado.maquininha = estado.maquininha.concat(doDia);
    else { estado.banco = estado.banco.concat(doDia); estado.descricoes = estado.descricoes.concat(descricoesDoDia); }

    item.textContent = nome + ": " + doDia.length + (doDia.length === 1 ? " lançamento" : " lançamentos") + " de " +
      dataBr(campoDia.value) + " (" + (escolha.origem === "banco" ? "extrato do banco" : "maquininha") + ")" +
      (outrosDias ? "; " + outrosDias + " de outros dias ficaram de fora" : "") +
      (res.naoVendas ? "; " + res.naoVendas + " linhas que não são venda (saldo, saque, devolução) ficaram de fora" : "") +
      (res.ignoradas ? "; " + res.ignoradas + " linhas sem data ou valor foram puladas" : "") + ".";
    desenharExtrato();
    desenhar();
  }

  $("#arquivos").addEventListener("change", async (e) => {
    const arquivos = Array.from(e.target.files || []);
    for (const a of arquivos) await processar(a.name, await conteudoDe(a));
    e.target.value = "";
  });

  // Arquivos de exemplo (inventados) da pasta amostras-ficticias. Só funciona pelo site (não em arquivo aberto direto).
  $("#botao-amostras").addEventListener("click", async () => {
    try {
      campoDia.value = "2026-12-04";
      abrirDia();
      for (const nome of ["maquininha.csv", "extrato.ofx"]) {
        const resp = await fetch("amostras-ficticias/" + nome);
        if (!resp.ok) throw new Error("sem-arquivo");
        await processar(nome + " (exemplo)", { texto: await resp.text() });
      }
    } catch (erro) {
      $("#lidos").append(el("li", "lido lido-erro", "Os arquivos de exemplo só abrem pelo site, não com o arquivo aberto direto no computador."));
    }
  });

  // ---------- 5) Mapeamento de colunas ----------
  // Mostra o formulário e espera o dono escolher. Devolve { origem, mapa } ou null (pulou).
  function pedirMapa(nome, tabela) {
    return new Promise((resolver) => {
      const form = $("#mapeamento");
      const origem = $("#mapa-origem");
      $("#mapa-titulo").textContent = nome + ": em qual coluna está cada informação?";
      const sugestao = M.sugerir(tabela.cabecalho);
      origem.value = Number.isInteger(sugestao.descricao) && !Number.isInteger(sugestao.forma) ? "banco" : "maquininha";

      function montarCampos() {
        const caixa = $("#mapa-campos");
        caixa.replaceChildren();
        const campos = M.CAMPOS[origem.value];
        campos.obrigatorios.concat(campos.opcionais).forEach((campo) => {
          const div = el("div", "campo");
          const id = "mapa-" + campo;
          const label = el("label", "", M.NOMES[campo] + (campos.opcionais.indexOf(campo) > -1 ? " (se tiver)" : ""));
          label.htmlFor = id;
          const sel = el("select");
          sel.id = id;
          sel.dataset.campo = campo;
          const vazio = el("option", "", "— escolha —");
          vazio.value = "-1";
          sel.append(vazio);
          tabela.cabecalho.forEach((nomeCol, i) => {
            const op = el("option", "", nomeCol || "Coluna " + (i + 1));
            op.value = String(i);
            sel.append(op);
          });
          sel.value = Number.isInteger(sugestao[campo]) ? String(sugestao[campo]) : "-1";
          sel.addEventListener("change", desenharPrevia);
          div.append(label, sel);
          caixa.append(div);
        });
        desenharPrevia();
      }

      function mapaAtual() {
        const mapa = {};
        document.querySelectorAll("#mapa-campos select").forEach((s) => { if (s.value !== "-1") mapa[s.dataset.campo] = Number(s.value); });
        return mapa;
      }

      // Prévia das 3 primeiras linhas, só com as colunas escolhidas.
      function desenharPrevia() {
        const mapa = mapaAtual();
        const campos = Object.keys(mapa);
        const tabelaHtml = el("table", "tabela-previa");
        const cab = el("tr");
        campos.forEach((c) => { const th = el("th", "", M.NOMES[c]); th.scope = "col"; cab.append(th); });
        const thead = el("thead");
        thead.append(cab);
        const tbody = el("tbody");
        tabela.linhas.slice(0, 3).forEach((linha) => {
          const tr = el("tr");
          campos.forEach((c) => tr.append(el("td", "", linha[mapa[c]] || "")));
          tbody.append(tr);
        });
        tabelaHtml.append(thead, tbody);
        $("#mapa-previa").replaceChildren(campos.length ? tabelaHtml : el("p", "ajuda", "Escolha as colunas para ver a prévia."));
      }

      function fechar(resultado) {
        form.hidden = true;
        form.onsubmit = null;
        $("#mapa-pular").onclick = null;
        origem.onchange = null;
        $("#mapa-erro").textContent = "";
        resolver(resultado);
      }

      origem.onchange = montarCampos;
      form.onsubmit = (e) => {
        e.preventDefault();
        const mapa = mapaAtual();
        if (!M.completo(mapa, origem.value)) {
          $("#mapa-erro").textContent = "Escolha uma coluna para cada informação obrigatória.";
          return;
        }
        fechar({ origem: origem.value, mapa: mapa });
      };
      $("#mapa-pular").onclick = () => fechar(null);
      montarCampos();
      form.hidden = false;
      origem.focus();
    });
  }

  // ---------- 6) Entradas do extrato (o dono corrige a classificação) ----------
  function desenharExtrato() {
    const lista = $("#extrato-lista");
    lista.replaceChildren();
    $("#extrato").hidden = estado.banco.length === 0;
    estado.banco.forEach((l, i) => {
      const li = el("li", "extrato-item");
      const texto = el("p", "extrato-texto");
      texto.append(el("strong", "", r(l.valor)), document.createTextNode(" " + (estado.descricoes[i] || "(descrição não guardada)")));
      const sel = el("select");
      sel.id = "classe-" + i;
      sel.setAttribute("aria-label", "Tipo da entrada de " + r(l.valor));
      Object.keys(M.NOMES_CLASSE).forEach((k) => { const op = el("option", "", M.NOMES_CLASSE[k]); op.value = k; sel.append(op); });
      sel.value = l.classe;
      sel.addEventListener("change", () => { l.classe = sel.value; desenhar(); });
      li.append(texto, sel);
      lista.append(li);
    });
  }

  // ---------- 7) Resultado ----------
  const ETIQUETA = { arquivo: "taxa do arquivo", configuracao: "pela sua taxa", estimado: "estimado", conferido: "conferido", "sem-taxa": "sem taxa" };
  const NOMES_FORA = { "repasse-maquininha": "repasse da maquininha", "repasse-ifood": "repasse do iFood",
    "transferencia-propria": "transferência entre contas suas", outro: "outras entradas" };

  // Taxas do dia, com a taxa real do iFood se o mês já foi conferido.
  function taxasDoDia() {
    const t = lerTaxas();
    if (!t) return null;
    const conf = (Armazenamento.ler("conferencias", {}))[campoDia.value.slice(0, 7)];
    if (conf) t.ifoodConferido = { taxaReal: conf.taxaReal, brutoReal: conf.brutoReal };
    return t;
  }

  let ultimoDia = null;
  function desenhar() {
    const taxas = taxasDoDia();
    const corpo = $("#tabela-canais");
    corpo.replaceChildren();
    $("#tabela-total").replaceChildren();
    if (!taxas) { $("#resumo-dia").replaceChildren(el("li", "", "Corrija as taxas para ver o resultado.")); return; }
    const dia = F.calcularDia(estado, taxas);
    ultimoDia = dia;
    $("#resumo-dia").replaceChildren(...(dia.bruto ? Resumo.tresLinhas(dia) : ["Nenhuma venda neste dia ainda: envie os arquivos ou lance à mão."])
      .map((t) => el("li", "", t)));

    dia.canais.forEach((c) => {
      const tr = el("tr", "linha-" + c.origem);
      const th = el("th");
      th.scope = "row";
      th.append(document.createTextNode(c.nome + " "), el("span", "etiqueta etiqueta-" + c.origem, ETIQUETA[c.origem]));
      if (c.origem === "conferido" && c.taxaEstimada !== c.taxa) {
        th.append(el("span", "nota-conferido", "Estimado no dia: " + r(c.taxaEstimada) + " · diferença " + r(c.taxa - c.taxaEstimada)));
      }
      tr.append(th, el("td", "", r(c.bruto)), el("td", "", r(c.taxa)), el("td", "", r(c.liquido)));
      corpo.append(tr);
    });
    if (dia.canais.length) {
      const tr = el("tr");
      const th = el("th", "", "Total");
      th.scope = "row";
      tr.append(th, el("td", "", r(dia.bruto)), el("td", "", r(dia.taxas)), el("td", "", r(dia.liquido)));
      $("#tabela-total").append(tr);
    }
    const fora = Object.keys(dia.foraDaConta).map((k) => NOMES_FORA[k] + " " + r(dia.foraDaConta[k]));
    $("#fora-da-conta").textContent = fora.length ? "Não contado como venda (já está em outro arquivo ou não é venda): " + fora.join(" · ") + "." : "";
  }

  $("#botao-salvar-dia").addEventListener("click", () => {
    if (!ultimoDia || !ultimoDia.bruto) { $("#status-salvo").textContent = "Nada para salvar ainda."; return; }
    const dias = Armazenamento.ler("dias", {});
    const ifood = ultimoDia.canais.find((c) => c.id === "ifood");
    // Só os campos do fechamento: nada de descrição, nome ou telefone.
    dias[campoDia.value] = {
      maquininha: estado.maquininha.map((l) => ({ data: l.data, valor: l.valor, forma: l.forma, liquido: l.liquido })),
      banco: estado.banco.map((l) => ({ data: l.data, valor: l.valor, classe: l.classe })),
      manuais: estado.manuais,
      ifood: ifood ? { bruto: ifood.bruto, taxa: ifood.taxaEstimada } : null
    };
    const ok = Armazenamento.gravar("dias", dias);
    $("#status-salvo").textContent = ok ? "Fechamento de " + dataBr(campoDia.value) + " salvo neste aparelho." :
      "O navegador não deixou salvar (modo anônimo?). O resultado continua na tela.";
  });

  // ---------- 8) Conferência do mês do iFood ----------
  const campoMes = $("#mes");
  { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); campoMes.value = d.toISOString().slice(0, 7); }
  const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const mesBr = (m) => NOMES_MES[Number(m.slice(5, 7)) - 1] + " de " + m.slice(0, 4);

  function pedirMapaIfood(tabela) {
    return new Promise((resolver) => {
      const form = $("#mapa-ifood");
      const caixa = $("#mapa-ifood-campos");
      caixa.replaceChildren();
      const sugestao = M.sugerir(tabela.cabecalho);
      M.CAMPOS["ifood-mes"].obrigatorios.forEach((campo) => {
        const div = el("div", "campo");
        const label = el("label", "", M.NOMES[campo]);
        label.htmlFor = "ifood-" + campo;
        const sel = el("select");
        sel.id = "ifood-" + campo;
        sel.dataset.campo = campo;
        const vazio = el("option", "", "— escolha —");
        vazio.value = "-1";
        sel.append(vazio);
        tabela.cabecalho.forEach((n, i) => { const op = el("option", "", n || "Coluna " + (i + 1)); op.value = String(i); sel.append(op); });
        sel.value = Number.isInteger(sugestao[campo]) ? String(sugestao[campo]) : "-1";
        div.append(label, sel);
        caixa.append(div);
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const mapa = {};
        caixa.querySelectorAll("select").forEach((s) => { if (s.value !== "-1") mapa[s.dataset.campo] = Number(s.value); });
        if (!M.completo(mapa, "ifood-mes")) { $("#mapa-ifood-erro").textContent = "Escolha as 3 colunas."; return; }
        form.hidden = true;
        $("#mapa-ifood-erro").textContent = "";
        resolver(mapa);
      };
      form.hidden = false;
      caixa.querySelector("select").focus();
    });
  }

  $("#arquivo-ifood").addEventListener("change", async (e) => {
    const arquivo = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!arquivo) return;
    const saida = $("#conferencia");
    let tabela;
    try {
      tabela = (await lerTabela(arquivo.name, await conteudoDe(arquivo))).tabela;
    } catch (erro) {
      saida.replaceChildren(el("p", "erro", "Não consegui ler este arquivo. Confira se é o .xlsx ou .csv do iFood."));
      return;
    }
    const assinatura = M.assinatura(tabela.cabecalho);
    const perfis = Armazenamento.ler("perfis", []);
    const perfil = perfis.find((p) => p.assinatura === assinatura && p.origem === "ifood-mes");
    const mapa = perfil ? perfil.mapa : await pedirMapaIfood(tabela);
    if (!perfil) Armazenamento.gravar("perfis", perfis.concat([{ assinatura: assinatura, origem: "ifood-mes", mapa: mapa }]));

    const mes = campoMes.value;
    const linhas = M.aplicar(tabela, mapa, "ifood-mes").lancamentos.filter((l) => l.data.slice(0, 7) === mes);
    const dias = Armazenamento.ler("dias", {});
    const estimados = Object.keys(dias).filter((d) => d.slice(0, 7) === mes && dias[d].ifood).map((d) => Object.assign({ data: d }, dias[d].ifood));
    if (!linhas.length) {
      saida.replaceChildren(el("p", "erro", "O relatório não tem vendas de " + mesBr(mes) + ". Confira o mês escolhido."));
      return;
    }
    const c = F.conferirIfoodMes(linhas, estimados);
    const conferencias = Armazenamento.ler("conferencias", {});
    conferencias[mes] = { taxaRealBp: c.taxaRealBp, taxaReal: c.taxaReal, brutoReal: c.brutoReal, taxaEstimada: c.taxaEstimada, em: new Date().toISOString() };
    Armazenamento.gravar("conferencias", conferencias);

    const blocoDif = el("p", "diferenca " + (c.diferenca > 0 ? "diferenca-mais" : c.diferenca < 0 ? "diferenca-menos" : "diferenca-igual"));
    blocoDif.textContent = !estimados.length ? "Nenhum dia de " + mesBr(mes) + " foi fechado com vendas do iFood, então não há estimado para comparar." :
      c.diferenca === 0 ? "A taxa real foi igual à estimada." :
      "O iFood levou " + r(Math.abs(c.diferenca)) + (c.diferenca > 0 ? " a mais" : " a menos") + " do que o estimado nos dias.";
    const lista = el("dl", "conferencia-numeros");
    [["Vendas no relatório", r(c.brutoReal)], ["Repasse do iFood", r(c.repasse)],
      ["Taxa real (conferido)", r(c.taxaReal) + " (" + P.formatarPercentual(c.taxaRealBp) + ")"],
      ["Taxa estimada nos dias", r(c.taxaEstimada) + " em " + estimados.length + (estimados.length === 1 ? " dia" : " dias")]]
      .forEach(([t, d]) => { const div = el("div"); div.append(el("dt", "", t), el("dd", "", d)); lista.append(div); });
    const avisos = [];
    if (estimados.length && c.brutoEstimado !== c.brutoReal) {
      avisos.push(el("p", "ajuda", "As vendas lançadas nos dias somam " + r(c.brutoEstimado) + " e o relatório mostra " + r(c.brutoReal) +
        ": confira se faltou fechar algum dia."));
    }
    avisos.push(el("p", "ajuda", "Os dias de " + mesBr(mes) + " agora mostram o iFood como conferido, com a taxa real de " +
      P.formatarPercentual(c.taxaRealBp) + ". Se ela for a sua de sempre, atualize a comissão em Taxas."));
    saida.replaceChildren(el("h3", "", "iFood · " + mesBr(mes)), blocoDif, lista, ...avisos);
    desenhar();
  });

  abrirDia();
})();
