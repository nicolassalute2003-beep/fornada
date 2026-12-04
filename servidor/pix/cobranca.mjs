// A função única de cobrança PIX que o resto do código usa: criarCobrancaPix(valor, pedido).
// Ela não sabe qual provedor está por trás; quem decide é o PIX_PROVEDOR do arquivo .env.
//
//   valor:  em centavos (R$ 60,00 = 6000)
//   pedido: { id, descricao } da encomenda
//   devolve: { provedor, idProvedor, copiaECola, qrImagem }
import { escolherProvedor } from "./provedor.mjs";

let provedorAtual = null;

// Monta o provedor uma vez (lendo o .env já carregado em process.env) e reaproveita nas próximas cobranças.
export function provedorPix(env = process.env) {
  if (!provedorAtual) provedorAtual = escolherProvedor(env.PIX_PROVEDOR || "falso", env);
  return provedorAtual;
}

export async function criarCobrancaPix(valor, pedido, provedor = provedorPix()) {
  if (!pedido || pedido.id === undefined) throw new Error("criarCobrancaPix precisa do pedido com id");
  const r = await provedor.criarCobranca({
    valor,
    referencia: "enc" + pedido.id,
    descricao: "Sinal da encomenda " + pedido.id
  });
  return { provedor: provedor.nome, idProvedor: r.idProvedor, copiaECola: r.copiaECola, qrImagem: r.qrImagem || null };
}
