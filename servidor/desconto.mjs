// Fase 5: desconto com teto. Usa a mesma fórmula da calculadora da landing (js/preco-minimo.js):
// preço mínimo = (custo + custos fixos) ÷ (1 − taxa do canal − margem mínima); desconto máximo = preço − mínimo.
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../js/preco-minimo.js");

const BASE = 10000;

// Canais da própria padaria. iFood fica de fora (decisão: desconto nunca dentro do iFood).
export const CANAIS = ["balcao", "pix", "whatsapp"];

// Calcula o teto e trava o pedido nele. Entrada em centavos e pontos-base; pedidoBp = desconto que o dono quer (opcional).
export function calcularDesconto({ preco, custo, custosFixos = 0, taxaCanalBp = 0, margemBp, canal, pedidoBp }) {
  if (canal === "ifood") return { ok: false, motivo: "ifood", mensagem: "desconto só nos canais da sua padaria" };
  if (!CANAIS.includes(canal)) return { ok: false, motivo: "canal" };
  const teto = P.descontoMaximo(preco, { custo, custosFixos, taxaCanal: taxaCanalBp, margem: margemBp });
  if (!teto.ok) return { ok: false, motivo: "invalido" };
  const pedido = Number.isInteger(pedidoBp) ? Math.round(preco * pedidoBp / BASE) : teto.desconto;
  const aplicado = Math.min(pedido, teto.desconto);
  return {
    ok: true, teto: teto.desconto, tetoBp: teto.descontoBp, precoMinimo: teto.precoMinimo,
    aplicado, travado: pedido > teto.desconto, precoFinal: preco - aplicado
  };
}

// Brinde: só se o custo dele cabe na folga de margem do pedido (o que sobra acima da margem mínima).
export function avaliarBrinde({ preco, custo, custosFixos = 0, taxaCanalBp = 0, margemBp, custoBrinde }) {
  const taxa = Math.round(preco * taxaCanalBp / BASE);
  const margemMinima = Math.ceil(preco * margemBp / BASE);
  const folga = preco - taxa - custo - custosFixos - margemMinima;
  return { ok: custoBrinde <= folga, folga: Math.max(0, folga) };
}
