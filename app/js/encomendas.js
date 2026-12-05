// Encomendas com sinal por PIX e ofertas de sobras, rodando só no navegador (sem servidor, sem custo).
// Só funções puras: a tela (tela-encomendas.js) chama estas funções e guarda o resultado no aparelho.
//
// O PIX é o "copia e cola" estático do Banco Central (BR Code): monta um texto com a chave PIX da padaria,
// o valor e um código do pedido. A cliente cola no app do banco e o dinheiro cai direto na conta da padaria.
// Sem servidor, nenhum banco avisa o app que o sinal entrou: o dono confere no banco e toca "sinal pago".
//
// Dinheiro em centavos e porcentagens em pontos-base (1% = 100), como em js/preco-minimo.js.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) {
    module.exports = fabrica(require("../../js/preco-minimo.js"));
  } else {
    raiz.Encomendas = fabrica(raiz.PrecoMinimo);
  }
})(typeof self !== "undefined" ? self : this, function (P) {
  const BASE = 10000;
  const HORA = 60 * 60 * 1000;
  const DIA = 24 * HORA;
  const INTERVALO_OFERTA_DIAS = 30;

  // ---------- PIX copia e cola (BR Code) ----------

  // Cada campo do BR Code é: código (2 dígitos) + tamanho (2 dígitos) + valor.
  function campo(id, valor) {
    return id + String(valor.length).padStart(2, "0") + valor;
  }

  // CRC16-CCITT (polinômio 0x1021, começa em 0xFFFF): os 4 últimos caracteres do código, que o banco confere.
  function crc16(texto) {
    let crc = 0xffff;
    for (let i = 0; i < texto.length; i++) {
      crc ^= texto.charCodeAt(i) << 8;
      for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  // Nome e cidade vão sem acento e em maiúsculas (o padrão só aceita letras simples).
  function semAcento(texto, max) {
    return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().toUpperCase().slice(0, max);
  }

  // Confere e arruma a chave conforme o tipo escolhido. Devolve a chave no formato do PIX ou null.
  function normalizarChave(tipo, texto) {
    const t = String(texto || "").trim();
    const digitos = t.replace(/\D/g, "");
    if (tipo === "cpf") return digitos.length === 11 ? digitos : null;
    if (tipo === "cnpj") return digitos.length === 14 ? digitos : null;
    if (tipo === "celular") {
      const d = digitos.length === 10 || digitos.length === 11 ? "55" + digitos : digitos;
      return /^55\d{10,11}$/.test(d) ? "+" + d : null;
    }
    if (tipo === "email") return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t) && t.length <= 77 ? t.toLowerCase() : null;
    if (tipo === "aleatoria") return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t) ? t.toLowerCase() : null;
    return null;
  }

  // Monta o copia e cola. recebedor = { tipo, chave, nome, cidade }; valor em centavos; pedido = texto curto.
  function pixCopiaECola(recebedor, valorCent, pedido) {
    const chave = normalizarChave(recebedor.tipo, recebedor.chave);
    const nome = semAcento(recebedor.nome, 25);
    const cidade = semAcento(recebedor.cidade, 15);
    if (!chave || !nome || !cidade || !Number.isInteger(valorCent) || valorCent <= 0) return null;
    const txid = String(pedido || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
    const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave);
    const corpo = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986") +
      campo("54", (valorCent / 100).toFixed(2)) + campo("58", "BR") + campo("59", nome) + campo("60", cidade) +
      campo("62", campo("05", txid)) + "6304";
    return corpo + crc16(corpo);
  }

  // ---------- Telefone e WhatsApp ----------

  function normalizarTelefone(texto) {
    let d = String(texto || "").replace(/\D/g, "");
    if (d.length === 10 || d.length === 11) d = "55" + d;
    return /^55\d{10,11}$/.test(d) ? d : null;
  }

  function linkWame(telefone, texto) {
    const numero = normalizarTelefone(telefone);
    return numero ? "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto) : null;
  }

  const dataBr = function (iso) { return String(iso).split("-").reverse().join("/"); };

  // ---------- Encomendas ----------

  // Lê o formulário (textos como a pessoa digitou). Devolve { ok, dados } ou { ok: false, erros: [campos] }.
  function lerEncomenda(campos) {
    const erros = [];
    const descricao = String(campos.descricao || "").trim().slice(0, 300);
    const cliente = String(campos.cliente || "").trim().slice(0, 80);
    const retirada = String(campos.retirada || "");
    const total = P.lerReais(campos.total);
    const pct = P.lerPercentual(campos.pct);
    const prazo = Number(String(campos.prazo || "").trim());
    const telefoneTexto = String(campos.telefone || "").trim();
    const telefone = telefoneTexto ? normalizarTelefone(telefoneTexto) : null;
    if (!descricao) erros.push("descricao");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(retirada)) erros.push("retirada");
    if (Number.isNaN(total) || total <= 0) erros.push("total");
    if (Number.isNaN(pct) || pct <= 0 || pct > BASE) erros.push("pct");
    if (!Number.isInteger(prazo) || prazo < 1 || prazo > 168) erros.push("prazo");
    if (telefoneTexto && !telefone) erros.push("telefone");
    if (erros.length) return { ok: false, erros: erros };
    return {
      ok: true,
      dados: { descricao: descricao, cliente: cliente, retirada: retirada, total: total, sinalPctBp: pct,
        sinal: Math.round(total * pct / BASE), prazoHoras: prazo, telefone: telefone }
    };
  }

  // Situação de uma encomenda agora: entregue, pago, vencido (passou o prazo do sinal) ou pendente.
  function situacao(enc, agora) {
    if (enc.entregueEm) return "entregue";
    if (enc.pagoEm) return "pago";
    return agora > enc.criadoEm + enc.prazoHoras * HORA ? "vencido" : "pendente";
  }

  // Quando vence o prazo do sinal (milissegundos).
  function venceEm(enc) { return enc.criadoEm + enc.prazoHoras * HORA; }

  function textoPedidoSinal(loja, enc, copiaECola) {
    return "Oi" + (enc.cliente ? ", " + enc.cliente.split(" ")[0] : "") + "! Aqui é da " + loja + ". " +
      "Sua encomenda nº " + enc.numero + " (" + enc.descricao + ", retirada " + dataBr(enc.retirada) + ") ficou em " +
      P.formatarReais(enc.total) + ". Para confirmar, o sinal é de " + P.formatarReais(enc.sinal) +
      ". É só copiar o código abaixo e colar no app do seu banco, na opção PIX copia e cola:\n\n" + copiaECola;
  }

  function textoLembreteSinal(loja, enc) {
    return "Oi! Aqui é da " + loja + ". Sobre a sua encomenda nº " + enc.numero + " (retirada " + dataBr(enc.retirada) + "): " +
      "o sinal de " + P.formatarReais(enc.sinal) + " ainda não apareceu para nós. " +
      "Se já pagou, pode desconsiderar. Se precisar do PIX de novo, é só responder aqui.";
  }

  // ---------- Desconto com teto e ofertas ----------

  const CANAIS = ["balcao", "pix", "whatsapp"];

  // Mesma regra do servidor (servidor/desconto.mjs): nunca no iFood e nunca abaixo do preço mínimo.
  function calcularDesconto(d) {
    if (d.canal === "ifood") return { ok: false, motivo: "ifood" };
    if (CANAIS.indexOf(d.canal) < 0) return { ok: false, motivo: "canal" };
    const teto = P.descontoMaximo(d.preco, { custo: d.custo, custosFixos: d.custosFixos || 0, taxaCanal: d.taxaCanalBp || 0, margem: d.margemBp });
    if (!teto.ok) return { ok: false, motivo: "invalido" };
    const pedido = Number.isInteger(d.pedidoBp) ? Math.round(d.preco * d.pedidoBp / BASE) : teto.desconto;
    const aplicado = Math.min(pedido, teto.desconto);
    return { ok: true, teto: teto.desconto, precoMinimo: teto.precoMinimo, aplicado: aplicado,
      travado: pedido > teto.desconto, precoFinal: d.preco - aplicado };
  }

  // clientes = { "<telefone>": { aceitoEm, origem, saiuEm } }; ofertas = [{ telefone, em }].
  // Só quem aceitou e não saiu; no máximo 1 oferta a cada 30 dias por cliente (qualquer produto).
  function podeOfertar(clientes, ofertas, telefoneTexto, agora) {
    const tel = normalizarTelefone(telefoneTexto);
    if (!tel) return { ok: false, motivo: "telefone" };
    const c = clientes[tel];
    if (!c || c.saiuEm) return { ok: false, motivo: c && c.saiuEm ? "saiu" : "sem-consentimento" };
    const ultima = ofertas.filter(function (o) { return o.telefone === tel; })
      .reduce(function (m, o) { return Math.max(m, o.em); }, -Infinity);
    if (ultima > -Infinity && agora - ultima < INTERVALO_OFERTA_DIAS * DIA) {
      return { ok: false, motivo: "intervalo", liberaEm: ultima + INTERVALO_OFERTA_DIAS * DIA };
    }
    return { ok: true, telefone: tel };
  }

  function textoOferta(loja, produto, precoAntigo, precoNovo) {
    return "Oi! Aqui é da " + loja + ". Hoje sobrou " + produto + ": de " + P.formatarReais(precoAntigo) + " por " +
      P.formatarReais(precoNovo) + ", só até fecharmos. Responda SAIR para não receber mais ofertas.";
  }

  return {
    crc16: crc16, normalizarChave: normalizarChave, pixCopiaECola: pixCopiaECola,
    normalizarTelefone: normalizarTelefone, linkWame: linkWame, dataBr: dataBr,
    lerEncomenda: lerEncomenda, situacao: situacao, venceEm: venceEm,
    textoPedidoSinal: textoPedidoSinal, textoLembreteSinal: textoLembreteSinal,
    calcularDesconto: calcularDesconto, podeOfertar: podeOfertar, textoOferta: textoOferta,
    INTERVALO_OFERTA_DIAS: INTERVALO_OFERTA_DIAS
  };
});
