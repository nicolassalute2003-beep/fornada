// Mensagens prontas para o dono enviar do WhatsApp da própria padaria (decisão do Nicolas, 04/12/2026).
// No MVP não há API do WhatsApp: o app monta um link wa.me; o dono toca, o WhatsApp abre com o texto e ele envia.
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../js/preco-minimo.js");

// Telefone digitado → só dígitos com o 55 do Brasil na frente. Devolve null se não parecer celular/fixo do Brasil.
export function normalizarTelefone(texto) {
  let d = String(texto || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

// Link wa.me com o texto já escrito. encodeURIComponent troca espaços e acentos por códigos que o link aceita.
export function linkWame(telefone, texto) {
  const numero = normalizarTelefone(telefone);
  if (!numero) return null;
  return "https://wa.me/" + numero + "?text=" + encodeURIComponent(texto);
}

// "2026-12-06" → "06/12/2026", como a cliente lê.
export const dataBr = (iso) => String(iso).split("-").reverse().join("/");

// Lembrete do sinal (mensagem de utilidade: sobre um pedido que a cliente fez).
export function textoLembreteSinal({ loja, encomenda }) {
  return "Oi! Aqui é da " + loja + ". Sobre a sua encomenda nº " + encomenda.id + " (retirada " + dataBr(encomenda.retirada) + "): " +
    "o sinal de " + P.formatarReais(encomenda.sinal) + " ainda não apareceu para nós. " +
    "Se já pagou, pode desconsiderar. Se precisar do PIX de novo, é só responder aqui.";
}

// Oferta de sobra do dia (promoção): só para quem aceitou receber, sempre com a opção de sair.
export function textoOferta({ loja, produto, precoNovo, precoAntigo }) {
  return "Oi! Aqui é da " + loja + ". Hoje sobrou " + produto + ": de " + P.formatarReais(precoAntigo) + " por " +
    P.formatarReais(precoNovo) + ", só até fecharmos. Responda SAIR para não receber mais ofertas.";
}
