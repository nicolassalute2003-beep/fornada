// Interface dos provedores de PIX. Cada provedor (Asaas, Mercado Pago...) vira um "adaptador" com as mesmas
// duas funções, e o resto do servidor não precisa saber qual é:
//
//   criarCobranca({ valor, referencia, descricao }) → Promise<{ idProvedor, copiaECola, qrImagem? }>
//     valor em centavos; o dinheiro cai direto na conta da padaria (a Fornada nunca recebe nem guarda dinheiro).
//
//   lerAviso({ cabecalhos, corpo }) → { ok: false } se o aviso não for autêntico,
//     ou { ok: true, idEvento, idProvedor, pago } com o aviso de pagamento (webhook) já conferido.
import { criarProvedorFalso } from "./falso.mjs";
import { criarProvedorAsaas } from "./asaas.mjs";
import { criarProvedorMercadoPago } from "./mercadopago.mjs";

// Escolhe o provedor pelo nome (vem de PIX_PROVEDOR no .env). env: as variáveis de ambiente (process.env).
export function escolherProvedor(nome, env = {}) {
  if (nome === "falso") return criarProvedorFalso({ segredo: env.FORNADA_SEGREDO_WEBHOOK });
  if (nome === "asaas") {
    return criarProvedorAsaas({
      chaveApi: env.ASAAS_API_KEY, ambiente: env.ASAAS_AMBIENTE || "sandbox",
      chavePix: env.ASAAS_CHAVE_PIX, tokenWebhook: env.ASAAS_WEBHOOK_TOKEN
    });
  }
  if (nome === "mercadopago") return criarProvedorMercadoPago(env);
  throw new Error("PIX_PROVEDOR desconhecido: " + nome + " (use falso, asaas ou mercadopago)");
}
