// Interface dos provedores de PIX. Cada provedor (Mercado Pago, Asaas, Efí...) vira um "adaptador" com as mesmas
// duas funções, e o resto do servidor não precisa saber qual é:
//
//   criarCobranca({ valor, referencia, descricao }) → Promise<{ idProvedor, copiaECola, qrImagem? }>
//     valor em centavos; o dinheiro cai direto na conta da padaria (a Fornada nunca recebe nem guarda dinheiro).
//
//   lerAviso({ cabecalhos, corpo }) → { ok: false } se a assinatura não bater,
//     ou { ok: true, idEvento, idProvedor, pago } com o aviso de pagamento (webhook) já conferido.
//
// No MVP só existe o provedor falso (testes e demonstração). Um adaptador real entra quando o Nicolas escolher o
// provedor do piloto e criar a conta de testes (sandbox) — decisão em aberto na spec.
import { criarProvedorFalso } from "./falso.mjs";

export function escolherProvedor(nome, opcoes = {}) {
  if (nome === "falso") return criarProvedorFalso(opcoes);
  throw new Error("provedor PIX ainda não implementado: " + nome);
}
