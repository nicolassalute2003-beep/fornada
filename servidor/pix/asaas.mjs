// Adaptador do Asaas (provedor de PIX). Segue a mesma interface do provider falso (veja provedor.mjs),
// então dá para trocar pelo Mercado Pago depois sem mexer no resto do servidor.
//
// Como funciona: cria um QR Code PIX de valor fixo, ligado à chave PIX da padaria cadastrada no Asaas
// (POST /pix/qrCodes/static). Esse caminho não exige CPF da cliente, que a Fornada não pede.
// Quando a cliente paga, o Asaas chama o nosso webhook com o evento PAYMENT_RECEIVED.
//
// ATENÇÃO: escrito pela documentação do Asaas (docs.asaas.com), mas ainda NÃO testado contra o sandbox de
// verdade, porque a conta de testes ainda não existe. Os pontos a conferir no primeiro teste real estão
// marcados com "CONFERIR".

import crypto from "node:crypto";

const URLS = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  producao: "https://api.asaas.com/v3"
};

// opcoes: { chaveApi, ambiente ("sandbox" | "producao"), chavePix, tokenWebhook, fetch? (trocado nos testes) }
export function criarProvedorAsaas({ chaveApi, ambiente = "sandbox", chavePix, tokenWebhook, fetch: buscar = globalThis.fetch }) {
  if (!chaveApi) throw new Error("Falta ASAAS_API_KEY no arquivo .env");
  if (!chavePix) throw new Error("Falta ASAAS_CHAVE_PIX no arquivo .env (a chave PIX da padaria cadastrada no Asaas)");
  if (!tokenWebhook) throw new Error("Falta ASAAS_WEBHOOK_TOKEN no arquivo .env");
  const base = URLS[ambiente];
  if (!base) throw new Error("ASAAS_AMBIENTE deve ser sandbox ou producao");

  // Chama a API do Asaas. A chave vai no cabeçalho access_token e nunca aparece em mensagens de erro.
  async function chamar(caminho, corpo) {
    const resposta = await buscar(base + caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json", "access_token": chaveApi, "User-Agent": "fornada-servidor" },
      body: JSON.stringify(corpo)
    });
    let dados = {};
    try { dados = await resposta.json(); } catch { /* resposta sem JSON */ }
    if (!resposta.ok) {
      const motivo = (dados.errors && dados.errors[0] && dados.errors[0].description) || "erro " + resposta.status;
      throw new Error("Asaas recusou a cobrança: " + motivo);
    }
    return dados;
  }

  return {
    nome: "asaas",

    // valor em centavos → o Asaas quer reais com 2 casas (6000 → 60.00).
    async criarCobranca({ valor, referencia, descricao }) {
      if (!Number.isInteger(valor) || valor <= 0) throw new Error("valor da cobrança inválido");
      const dados = await chamar("/pix/qrCodes/static", {
        addressKey: chavePix,
        value: Number((valor / 100).toFixed(2)),
        description: String(descricao || "Sinal da encomenda").slice(0, 37), // CONFERIR: limite de caracteres
        format: "ALL",                    // devolve a imagem e o copia e cola
        allowsMultiplePayments: false,    // o mesmo QR não pode ser pago duas vezes
        expirationSeconds: 7 * 24 * 3600, // CONFERIR: o QR vale 7 dias (o prazo do sinal é controlado pela Fornada)
        externalReference: referencia     // CONFERIR: se o QR estático aceita este campo
      });
      return {
        idProvedor: dados.id,
        copiaECola: dados.payload,
        qrImagem: dados.encodedImage ? "data:image/png;base64," + dados.encodedImage : null
      };
    },

    // Aviso de pagamento (webhook). O Asaas manda o token que cadastramos no cabeçalho asaas-access-token.
    lerAviso({ cabecalhos, corpo }) {
      const recebido = String(cabecalhos["asaas-access-token"] || "");
      if (!iguais(recebido, tokenWebhook)) return { ok: false };
      let dados;
      try { dados = JSON.parse(corpo); } catch { return { ok: false }; }
      const pagamento = dados.payment || {};
      // O pagamento de um QR estático traz o id do QR em pixQrCodeId (CONFERIR no primeiro teste real).
      const idProvedor = pagamento.pixQrCodeId;
      if (!dados.event || !idProvedor) return { ok: false };
      return {
        ok: true,
        idEvento: String(dados.id || dados.event + ":" + pagamento.id),
        idProvedor: String(idProvedor),
        pago: dados.event === "PAYMENT_RECEIVED" || dados.event === "PAYMENT_CONFIRMED"
      };
    }
  };
}

// Compara dois textos sem vazar pelo tempo de resposta quanto deles bate.
function iguais(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
