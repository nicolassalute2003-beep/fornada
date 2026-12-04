// Provedor de PIX falso: imita um provedor de verdade sem mexer em dinheiro. Serve para os testes e para mostrar
// o fluxo. O aviso de pagamento (webhook) vem assinado com HMAC: um código calculado com um segredo combinado
// entre o provedor e o servidor. Sem o segredo, ninguém consegue forjar um "sinal pago".
import crypto from "node:crypto";

export function criarProvedorFalso({ segredo }) {
  if (!segredo) throw new Error("provedor falso precisa de um segredo de webhook");
  let contador = 0;

  // Assinatura do corpo do aviso. O provedor de verdade faz parecido (cada um com seu cabeçalho).
  const assinar = (corpo) => crypto.createHmac("sha256", segredo).update(corpo).digest("hex");

  return {
    nome: "falso",

    async criarCobranca({ valor, referencia }) {
      contador++;
      const idProvedor = "falso-" + referencia + "-" + contador;
      // "Copia e cola" de mentira, marcado como teste: não paga nada em banco nenhum.
      return { idProvedor, copiaECola: "PIX-DE-TESTE|" + idProvedor + "|" + valor, qrImagem: null };
    },

    lerAviso({ cabecalhos, corpo }) {
      const recebida = String(cabecalhos["x-assinatura"] || "");
      const esperada = assinar(corpo);
      if (recebida.length !== esperada.length ||
        !crypto.timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada))) return { ok: false };
      let dados;
      try { dados = JSON.parse(corpo); } catch { return { ok: false }; }
      if (!dados.idEvento || !dados.idProvedor) return { ok: false };
      return { ok: true, idEvento: String(dados.idEvento), idProvedor: String(dados.idProvedor), pago: dados.status === "pago" };
    },

    // Só para testes e demonstração: monta um aviso de pagamento assinado, como o provedor mandaria.
    montarAvisoDeTeste(idProvedor, idEvento) {
      const corpo = JSON.stringify({ idEvento, idProvedor, status: "pago" });
      return { corpo, cabecalhos: { "x-assinatura": assinar(corpo) } };
    }
  };
}
